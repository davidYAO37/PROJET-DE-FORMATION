import { createHash } from "node:crypto";
import { Connection, Types } from "mongoose";
import { getTenantModel } from "@/lib/tenantModels";
import { importerNfs, NfsImportError } from "@/lib/nfsImportService";
import { IParamBiochimie } from "@/models/paramBiochimie";
import { IActeClinique } from "@/models/acteclinique";
import { IFamilleActe } from "@/models/familleActe";

export type FamilleAutomate = "nfs" | "hormones" | "vs" | "biochimie" | "labo";

const CONFIG = {
    hormones: { model: "HormoneTraitement", id: "id", parametre: "article", titre: "Hormones" },
    vs: { model: "VitesseTraitement", id: "id", parametre: "parametres", titre: "VS" },
    biochimie: { model: "BiochimieTraitement", id: "id_biochimie", parametre: "chim", titre: "Biochimie" },
} as const;

const LOT_PARALLEL = 100;

const normaliser = (value: string) => value.trim().toUpperCase();

function identifiant(value: unknown): string | null {
    if ((typeof value !== "string" && typeof value !== "number") || String(value).trim() === "" || (typeof value === "number" && (!Number.isSafeInteger(value) || value < 0))) {
        return null;
    }
    return String(value).trim();
}

function parametre(value: unknown): string {
    return typeof value === "string" ? normaliser(value) : "";
}

function dateValide(value: unknown): boolean {
    if (value === undefined || value === null || value === "") return true;
    return typeof value === "string" && Number.isFinite(new Date(value).getTime());
}

export async function importerAutomate(connection: Connection, entrepriseId: string, filter: Record<string, string>, famille: FamilleAutomate, lignes: unknown) {
    if (famille === "nfs") return importerNfs(connection, entrepriseId, filter, lignes);
    if (famille === "labo") return importerLabo(connection, entrepriseId, filter, lignes);
    if (!entrepriseId) throw new NfsImportError("Une entreprise est requise pour recevoir les résultats", 403);
    if (!Array.isArray(lignes)) {
        throw new NfsImportError("Réponse Easy Connect invalide : tableau de résultats attendu", 502);
    }
    const cfg = CONFIG[famille];
    const Model = getTenantModel(connection, cfg.model);
    const params = famille === "biochimie" ? await getTenantModel<IParamBiochimie>(connection, "ParamBiochimie").find() : [];
    const familleHormones = famille === "hormones" ? await getTenantModel<IFamilleActe>(connection, "FamilleActe").findOne({ Description: "HORMONES" }) : null;
    const acteVs = famille === "vs" ? await getTenantModel<IActeClinique>(connection, "ActeClinique").findOne({ designationacte: "VITESSE DE SEDIMENTATION" }) : null;
    const ignores = new Set<string>();
    const documents: { doc: InstanceType<typeof Model> }[] = [];
    for (const ligne of lignes as Record<string, unknown>[]) {
        if (!ligne || typeof ligne !== "object" || Array.isArray(ligne)) { ignores.add("(ligne invalide)"); continue; }
        const code = parametre(famille === "hormones" ? ligne.Article : famille === "vs" ? ligne.parametres : ligne.chim);
        const id = identifiant(famille === "hormones" ? ligne.Id : famille === "biochimie" ? ligne.idBiochimie ?? ligne.id : ligne.id);
        if (id === null) { ignores.add(`(id invalide: ${code || "?"})`); continue; }
        if (famille === "biochimie" && ligne.idBiochimie !== undefined && ligne.id !== undefined && identifiant(ligne.id) !== id) {
            ignores.add(`(identifiants contradictoires: ${code})`);
            continue;
        }
        if (!code) { ignores.add("(code vide)"); continue; }
        const designation = famille === "vs" ? (code === "VS(18°)" ? "1ERE HEURE" : code === "KATZ" || code === "2HESR" ? "2EME HEURE" : "") : "";
        if (famille === "vs" && !designation) { ignores.add(code); continue; }
        const resultat = famille === "hormones" ? ligne.Resultat : ligne.resultat;
        if ((typeof resultat !== "string" && typeof resultat !== "number") || (typeof resultat === "string" && !resultat.trim()) || (typeof resultat === "number" && !Number.isFinite(resultat))) {
            ignores.add(`(résultat invalide: ${code})`);
            continue;
        }
        if (!dateValide(famille === "hormones" ? ligne.DateHormone : famille === "vs" ? ligne.dateVitesse : ligne.date_analyse)) {
            ignores.add(`(date invalide: ${code})`);
            continue;
        }
        const _id = new Types.ObjectId(createHash("sha256").update(JSON.stringify([famille, entrepriseId, id, code])).digest("hex").slice(0, 24));
        let fields: Record<string, unknown>;
        if (famille === "hormones") {
            const morceaux = String(ligne.Plage || "").split("-");
            fields = {
                status: ligne.Status, dateHormone: ligne.DateHormone || null, id,
                numPatient: ligne.NumPatient, article: code, echantillon: ligne.Echantillon,
                resultathor: String(resultat), unitehorm: ligne.Unite, plagehormone: ligne.Plage,
                IDFAMILLE_ACTE_BIOLOGIE: familleHormones?._id, CodePrestation: ligne.NumPatient,
                ValeurMinNormale: Number(morceaux[0]) || 0, ValeurMaxNormale: Number(morceaux[1]) || 0,
                DejaUtilise: false,
            };
        } else if (famille === "vs") {
            fields = {
                parametres: designation, resultat: String(resultat).split("\\")[0], id,
                unite: ligne.unite, dateVitesse: ligne.dateVitesse || null, CodePrestation: ligne.numDossier,
                IDFAMILLE_ACTE_BIOLOGIE: acteVs?.IDFAMILLE_ACTE_BIOLOGIE, DejaUtilise: false,
            };
        } else {
            if (!dateValide(ligne.date_naissance)) { ignores.add(`(date invalide: ${code})`); continue; }
            const mapping = params.find(p => p.CodeB && normaliser(p.CodeB) === code);
            fields = {
                type_echantillon: ligne.type_echantillon, cdbar: ligne.cdbar, service: ligne.service,
                Sexe: ligne.sexe, Age_partient: Number(ligne.ages) || 0,
                date_analyse: ligne.date_analyse, Diagnostic: ligne.diagnostic,
                id_patient: ligne.idPatient, date_naissance: ligne.date_naissance || null,
                IDMEDECIN: ligne.medecins, chim: mapping?.LibelleB || code,
                resultat: String(resultat), unite: ligne.unite, marque: ligne.marque, plage: ligne.plage,
                id_biochimie: id, CodePrestation: ligne.idEchantillon,
            };
        }
        const doc = new Model({ _id, entrepriseId, ...fields });
        if (doc.validateSync()) { ignores.add(`(données invalides: ${code})`); continue; }
        documents.push({ doc });
    }
    // Une seule requête pour repérer les anciens résultats (même identifiant + paramètre)
    const legacyDocs = await Model.find({ ...filter, [cfg.id]: { $in: documents.map(d => (d.doc as unknown as Record<string, unknown>)[cfg.id]) } }).select(`${cfg.id} ${cfg.parametre}`).lean() as Record<string, unknown>[];
    const legacySet = new Set(legacyDocs.map(d => `${d[cfg.id]}|${d[cfg.parametre]}`));
    let importes = 0;
    let dejaImportes = 0;
    const aInserer = documents.filter(({ doc }) => {
        const o = doc as unknown as Record<string, unknown>;
        if (legacySet.has(`${o[cfg.id]}|${o[cfg.parametre]}`)) { dejaImportes++; return false; }
        return true;
    });
    for (let i = 0; i < aInserer.length; i += LOT_PARALLEL) {
        await Promise.all(aInserer.slice(i, i + LOT_PARALLEL).map(async ({ doc }) => {
            try {
                const result = await Model.updateOne({ _id: doc._id, entrepriseId }, { $setOnInsert: doc.toObject() }, { upsert: true, runValidators: true });
                if (result.upsertedCount) importes++;
                else dejaImportes++;
            } catch (error) {
                if ((error as { code?: number }).code !== 11000 || !await Model.exists({ _id: doc._id, entrepriseId })) throw error;
                dejaImportes++;
            }
        }));
    }
    const ignoresArr = [...ignores];
    const ignoresTxt = ignoresArr.length ? ` ${ignoresArr.length} élément(s) ignoré(s) : ${ignoresArr.join(", ")}.` : "";
    return { total: lignes.length, importes, dejaImportes, ignores: ignoresArr, progression: lignes.length ? 100 : 0,
        message: lignes.length ? `${cfg.titre} : ${importes} nouveau(x) résultat(s), ${dejaImportes} déjà reçu(s).${ignoresTxt} Historique conservé.` : `Aucun résultat ${cfg.titre} disponible ; historique conservé` };
}

/**
 * Canal générique "labo" — remplit la zone tampon AutreExamenTraitement, comme
 * les autres familles remplissent leur table Traitement. Couvre toutes les
 * familles d'actes (immunologie, bactériologie, parasitologie…) : la saisie
 * résultat consomme le tampon, qui peut être purgé puis réimporté.
 *
 * Contrat d'une ligne : { id, echantillon, param, resultat, unite?, plage?,
 * dateAnalyse?, statut? } — `echantillon` = CodePrestation (ou prestation /
 * idHospitalisation), `param` = Param_designation du paramètre d'acte.
 *
 * Idempotent : _id déterministe (famille + entreprise + id + param) — une
 * retransmission ne crée ni doublon ni modification du tampon déjà reçu.
 */
async function importerLabo(connection: Connection, entrepriseId: string, filter: Record<string, string>, lignes: unknown) {
    if (!entrepriseId) throw new NfsImportError("Une entreprise est requise pour recevoir les résultats", 403);
    if (!Array.isArray(lignes)) {
        throw new NfsImportError("Réponse Easy Connect invalide : tableau de résultats attendu", 502);
    }
    const Model = getTenantModel(connection, "AutreExamenTraitement");
    const ignores = new Set<string>();
    const documents: InstanceType<typeof Model>[] = [];

    for (const ligne of lignes as Record<string, unknown>[]) {
        if (!ligne || typeof ligne !== "object" || Array.isArray(ligne)) { ignores.add("(ligne invalide)"); continue; }
        const echantillon = typeof ligne.echantillon === "string" && ligne.echantillon.trim() ? ligne.echantillon.trim()
            : typeof ligne.idEchantillon === "string" ? ligne.idEchantillon.trim() : "";
        const code = parametre(ligne.param ?? ligne.Param_designation ?? ligne.chim ?? ligne.Article);
        const id = identifiant(ligne.id ?? ligne.Id);
        const resultat = ligne.resultat ?? ligne.Resultat;
        if (!echantillon) { ignores.add(`(échantillon vide: ${code || "?"})`); continue; }
        if (!code) { ignores.add("(code vide)"); continue; }
        if (id === null) { ignores.add(`(id invalide: ${code})`); continue; }
        if ((typeof resultat !== "string" && typeof resultat !== "number") || (typeof resultat === "string" && !resultat.trim()) || (typeof resultat === "number" && !Number.isFinite(resultat))) {
            ignores.add(`(résultat invalide: ${code})`);
            continue;
        }
        if (!dateValide(ligne.dateAnalyse ?? ligne.date_analyse ?? ligne.DateHormone)) { ignores.add(`(date invalide: ${code})`); continue; }

        const _id = new Types.ObjectId(createHash("sha256").update(JSON.stringify(["labo", entrepriseId, id, code, echantillon])).digest("hex").slice(0, 24));
        const doc = new Model({
            _id,
            entrepriseId,
            id,
            echantillon,
            CodePrestation: echantillon,
            param: code,
            resultat: String(resultat),
            unite: typeof ligne.unite === "string" ? ligne.unite : "",
            plage: typeof ligne.plage === "string" ? ligne.plage : "",
            statut: typeof ligne.statut === "string" ? ligne.statut : "",
            dateAnalyse: (ligne.dateAnalyse ?? ligne.date_analyse ?? ligne.DateHormone) ? new Date(String(ligne.dateAnalyse ?? ligne.date_analyse ?? ligne.DateHormone)) : null,
            DejaUtilise: false,
        });
        if (doc.validateSync()) { ignores.add(`(données invalides: ${code})`); continue; }
        documents.push(doc);
    }

    // Une seule requête pour repérer les anciens résultats (même id + param + échantillon)
    const legacyDocs = await Model.find({ ...filter, id: { $in: documents.map(d => d.get("id")) } }).select("id param echantillon").lean() as Record<string, unknown>[];
    const legacySet = new Set(legacyDocs.map(d => `${d.id}|${d.param}|${d.echantillon}`));
    let importes = 0;
    let dejaImportes = 0;
    const aInserer = documents.filter(doc => {
        if (legacySet.has(`${doc.get("id")}|${doc.get("param")}|${doc.get("echantillon")}`)) { dejaImportes++; return false; }
        return true;
    });
    for (let i = 0; i < aInserer.length; i += LOT_PARALLEL) {
        await Promise.all(aInserer.slice(i, i + LOT_PARALLEL).map(async (doc) => {
            try {
                const result = await Model.updateOne({ _id: doc._id, entrepriseId }, { $setOnInsert: doc.toObject() }, { upsert: true, runValidators: true });
                if (result.upsertedCount) importes++;
                else dejaImportes++;
            } catch (error) {
                if ((error as { code?: number }).code !== 11000 || !await Model.exists({ _id: doc._id, entrepriseId })) throw error;
                dejaImportes++;
            }
        }));
    }

    const ignoresArr = [...ignores];
    const ignoresTxt = ignoresArr.length ? ` ${ignoresArr.length} élément(s) ignoré(s) : ${ignoresArr.join(", ")}.` : "";
    return { total: lignes.length, importes, dejaImportes, ignores: ignoresArr, progression: lignes.length ? 100 : 0,
        message: lignes.length ? `Labo : ${importes} nouveau(x) résultat(s), ${dejaImportes} déjà reçu(s).${ignoresTxt} Historique conservé.` : `Aucun résultat Labo disponible ; historique conservé` };
}
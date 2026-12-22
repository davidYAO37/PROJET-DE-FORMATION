import { createHash } from "node:crypto";
import { Connection, Types } from "mongoose";
import { getTenantModel } from "@/lib/tenantModels";
import { accentInsensitiveRegex, normalizeText } from "@/lib/searchText";
import { IActeClinique } from "@/models/acteclinique";
import { IParametreNfs } from "@/models/parametreNfs";
import { INfsTraitement } from "@/models/nfsTraitement";

export class NfsImportError extends Error {
    constructor(message: string, public status = 422) { super(message); }
}

const LOT_PARALLEL = 100;

export async function importerNfs(connection: Connection, entrepriseId: string, filter: Record<string, string>, lignes: unknown) {
    if (!entrepriseId) throw new NfsImportError("Une entreprise est requise pour recevoir les résultats NFS", 403);
    if (!Array.isArray(lignes)) {
        throw new NfsImportError("Réponse Easy Connect NFS invalide : tableau de résultats attendu", 502);
    }
    const Nfs = getTenantModel<INfsTraitement>(connection, "NfsTraitement");
    const Parametre = getTenantModel<IParametreNfs>(connection, "ParametreNfs");
    const Acte = getTenantModel<IActeClinique>(connection, "ActeClinique");
    const normaliser = (value: unknown) => String(value ?? "").trim().toUpperCase();
    const params = await Parametre.find();
    const parCode = new Map(params.filter(p => normaliser(p.PARAMETRE) && p.DESCRIPTION).map((p, i) => [normaliser(p.PARAMETRE), { description: p.DESCRIPTION!, ordre: i }]));
    const ignores = new Set<string>();
    // Recherche tolérante aux accents et à la casse : l'acte en base peut
    // s'écrire « NUMÉRATION FORMULE SANGUINE (NFS) ».
    const designationNfs = normalizeText("NUMERATION FORMULE SANGUINE (NFS)");
    const actesCandidats = await Acte.find({
        designationacte: accentInsensitiveRegex("NUMERATION FORMULE SANGUINE"),
    }).lean();
    const acte = actesCandidats.find(
        (a) => normalizeText(a.designationacte) === designationNfs
    ) || actesCandidats[0] || null;
    const documents: { doc: INfsTraitement; ordre: number }[] = [];
    for (const ligne of lignes as Record<string, unknown>[]) {
        if (!ligne || typeof ligne !== "object" || Array.isArray(ligne)) { ignores.add("(ligne invalide)"); continue; }
        const code = normaliser(ligne.parametres);
        const param = parCode.get(code);
        if (!param) { ignores.add(code || "(code vide)"); continue; }
        if ((typeof ligne.id !== "number" && typeof ligne.id !== "string") || String(ligne.id).trim() === "" || !Number.isSafeInteger(Number(ligne.id)) || Number(ligne.id) < 0) {
            ignores.add(`(id invalide: ${code})`);
            continue;
        }
        const morceaux = String(ligne.plageRef || "").split("-");
        const _id = new Types.ObjectId(createHash("sha256").update(JSON.stringify(["nfs", entrepriseId, Number(ligne.id), code])).digest("hex").slice(0, 24));
        const doc = new Nfs({
            _id, entrepriseId,
            Patient_Nom: ligne.nom, Patient_prenom: ligne.prenom,
            PatientP: `${ligne.nom || ""} ${ligne.prenom || ""}`.trim(),
            Patient_ages: ligne.ages, Patient_Sexe: ligne.sexe,
            Patient_numDossier: ligne.numDossier, NumNFs: ligne.idNfs,
            NFS_dateAnalyse: ligne.dateAnalyse, NFS_service: ligne.service,
            NFS_idEchantillon: ligne.idEchantillon, diagnostiQ: ligne.diagnostic,
            NFS_status: ligne.status, NFS_unite: ligne.unite,
            NFS_resultat: ligne.resultat, NFS_plageRef: ligne.plageRef,
            NFS_id: Number(ligne.id), NFS_parametres: param.description,
            IDFAMILLE_ACTE_BIOLOGIE: acte?.IDFAMILLE_ACTE_BIOLOGIE,
            CodePrestation: ligne.idEchantillon,
            ValeurMinNormale: Number(morceaux[0]) || 0,
            ValeurMaxNormale: Number(morceaux[1]) || 0,
        });
        if (doc.validateSync()) { ignores.add(`(données invalides: ${code})`); continue; }
        documents.push({ doc, ordre: param.ordre });
    }
    // Ordre d'insertion = ordre de la table ParametreNfs (comme le WinDev)
    documents.sort((a, b) => a.ordre - b.ordre);
    // Une seule requête pour repérer les anciens résultats déjà importés (id + paramètre)
    const legacyDocs = await Nfs.find({ ...filter, NFS_id: { $in: documents.map(d => d.doc.NFS_id) } }).select("NFS_id NFS_parametres").lean();
    const legacySet = new Set(legacyDocs.map(d => `${d.NFS_id}|${d.NFS_parametres}`));
    let importes = 0;
    let dejaImportes = 0;
    const aInserer = documents.filter(({ doc }) => {
        if (legacySet.has(`${doc.NFS_id}|${doc.NFS_parametres}`)) { dejaImportes++; return false; }
        return true;
    });
    for (let i = 0; i < aInserer.length; i += LOT_PARALLEL) {
        await Promise.all(aInserer.slice(i, i + LOT_PARALLEL).map(async ({ doc }) => {
            try {
                const result = await Nfs.updateOne({ _id: doc._id, entrepriseId }, { $setOnInsert: doc.toObject() }, { upsert: true, runValidators: true });
                if (result.upsertedCount) importes++;
                else dejaImportes++;
            } catch (error) {
                if ((error as { code?: number }).code !== 11000 || !await Nfs.exists({ _id: doc._id, entrepriseId })) throw error;
                dejaImportes++;
            }
        }));
    }
    const ignoresArr = [...ignores];
    const ignoresTxt = ignoresArr.length ? ` ${ignoresArr.length} élément(s) ignoré(s) : ${ignoresArr.join(", ")}.` : "";
    return { total: lignes.length, importes, dejaImportes, ignores: ignoresArr, progression: lignes.length ? 100 : 0,
        message: lignes.length ? `NFS : ${importes} nouveau(x) résultat(s), ${dejaImportes} déjà reçu(s).${ignoresTxt} Historique conservé.` : "Aucun résultat NFS disponible ; historique conservé" };
}

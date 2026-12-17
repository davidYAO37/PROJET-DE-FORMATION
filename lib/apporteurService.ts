import mongoose, { Connection } from "mongoose";
import { NextResponse } from "next/server";
import { getTenantModel } from "@/lib/tenantModels";
import { Entreprise, IEntreprise } from "@/models/entreprise";
import { ILignePrestation } from "@/models/lignePrestation";
import { ILigneHonoraireApporteur } from "@/models/LigneHonoraireApporteur";
import { IHonoraireApporteur } from "@/models/HonoraireApporteur";
import { IConsultation } from "@/models/consultation";

export const CODE_ACTE_BORDEREAU_APPORTEUR = "ACTE_BORDEREAU_APPORTEUR";
const MESSAGE_ACTE_BORDEREAU = "Acte(s) déjà inclus dans un bordereau d'honoraires apporteur : annulez d'abord le bordereau.";

// Tous les montants doivent être des entiers
const toInt = (v: any) => Math.round(Number(v) || 0);

export async function checkApporteurActif(entrepriseId?: string) {
    if (!entrepriseId) return true;
    const entreprise = await Entreprise.findById(entrepriseId).lean<IEntreprise | null>();
    return !!entreprise?.travailleAvecApporteur;
}

// Champs d'une LignePrestation verrouillés tant qu'elle est incluse dans un bordereau actif
export const CHAMPS_PROTEGES_APPORTEUR = ["prixTotal", "idApporteur", "acteApporteur", "tauxApporteur", "montantApporteur", "actePayeCaisse"] as const;
const CHAMPS_NUMERIQUES_APPORTEUR = new Set<string>(["prixTotal", "tauxApporteur", "montantApporteur"]);

export function extraireChampsProtegesApporteur(doc: Record<string, unknown>): Record<string, unknown> {
    const extrait: Record<string, unknown> = {};
    for (const champ of CHAMPS_PROTEGES_APPORTEUR) {
        if (champ in doc) extrait[champ] = doc[champ];
    }
    return extrait;
}

// Une ligne est verrouillée tant qu'une LigneHonoraireApporteur la référence
// (l'annulation d'un bordereau supprime ses lignes)
export async function idsLignesEnBordereauApporteur(connection: Connection, ids: string[]): Promise<Set<string>> {
    const objectIds = ids.filter((id) => mongoose.isValidObjectId(id)).map((id) => new mongoose.Types.ObjectId(id));
    if (!objectIds.length) return new Set();
    const LigneHonoraire = getTenantModel<ILigneHonoraireApporteur>(connection, "LigneHonoraireApporteur");
    const trouves = await LigneHonoraire.find({ LignePrestation: { $in: objectIds } }).distinct("LignePrestation");
    return new Set(trouves.map((id) => String(id)));
}

// Refuse toute modification d'un champ protégé ou suppression d'une ligne déjà
// incluse dans un bordereau d'honoraires apporteur actif
export async function verifierModificationsLignesApporteur(
    connection: Connection,
    modifs: Array<{ id: string; doc?: Record<string, unknown>; suppression?: boolean }>
): Promise<NextResponse | null> {
    const candidats = modifs.filter(
        (m) => m.id && mongoose.isValidObjectId(m.id) && (m.suppression || (m.doc && Object.keys(extraireChampsProtegesApporteur(m.doc)).length > 0))
    );
    if (!candidats.length) return null;

    const verrouillees = await idsLignesEnBordereauApporteur(connection, candidats.map((m) => m.id));
    if (!verrouillees.size) return null;

    const LignePrestation = getTenantModel<ILignePrestation>(connection, "LignePrestation");
    const existantes = await LignePrestation.find({ _id: { $in: [...verrouillees] } }).lean();
    const parId = new Map(existantes.map((l: any) => [String(l._id), l]));

    const lignesRefusees: string[] = [];
    for (const m of candidats) {
        if (!verrouillees.has(String(m.id))) continue;
        if (m.suppression) {
            lignesRefusees.push(m.id);
            continue;
        }
        const existante: any = parId.get(String(m.id));
        if (!existante) continue;
        const entrant = extraireChampsProtegesApporteur(m.doc!);
        const modifie = Object.keys(entrant).some((champ) => {
            const ancienne = existante[champ];
            const nouvelle = entrant[champ];
            if (CHAMPS_NUMERIQUES_APPORTEUR.has(champ)) return toInt(ancienne) !== toInt(nouvelle);
            return String(ancienne ?? "") !== String(nouvelle ?? "");
        });
        if (modifie) lignesRefusees.push(m.id);
    }

    if (!lignesRefusees.length) return null;
    return NextResponse.json(
        { error: MESSAGE_ACTE_BORDEREAU, code: CODE_ACTE_BORDEREAU_APPORTEUR, message: MESSAGE_ACTE_BORDEREAU, lignes: lignesRefusees },
        { status: 409 }
    );
}

// Consultations référencées par un bordereau d'honoraires apporteur actif
export async function idsConsultationsEnBordereauApporteur(connection: Connection, ids: string[]): Promise<Set<string>> {
    const objectIds = ids.filter((id) => mongoose.isValidObjectId(id)).map((id) => new mongoose.Types.ObjectId(id));
    if (!objectIds.length) return new Set();
    const LigneHonoraire = getTenantModel<ILigneHonoraireApporteur>(connection, "LigneHonoraireApporteur");
    const trouves = await LigneHonoraire.find({ Consultation: { $in: objectIds } }).distinct("Consultation");
    return new Set(trouves.map((id) => String(id)));
}

// Champs d'une Consultation verrouillés tant qu'elle est incluse dans un bordereau actif
const CHAMPS_PROTEGES_CONSULTATION = ["PrixClinique", "idApporteur", "acteApporteur", "tauxApporteur", "montantApporteur", "StatutC"] as const;
const CHAMPS_NUMERIQUES_CONSULTATION = new Set<string>(["PrixClinique", "tauxApporteur", "montantApporteur"]);

// Refuse la modification d'un champ protégé ou la suppression d'une consultation
// déjà incluse dans un bordereau d'honoraires apporteur actif
export async function verifierModificationsConsultationsApporteur(
    connection: Connection,
    modifs: Array<{ id: string; doc?: Record<string, unknown>; suppression?: boolean }>
): Promise<NextResponse | null> {
    const candidats = modifs.filter(
        (m) => m.id && mongoose.isValidObjectId(m.id) && (m.suppression || (m.doc && CHAMPS_PROTEGES_CONSULTATION.some((c) => c in m.doc!)))
    );
    if (!candidats.length) return null;

    const verrouillees = await idsConsultationsEnBordereauApporteur(connection, candidats.map((m) => m.id));
    if (!verrouillees.size) return null;

    const Consultation = getTenantModel<IConsultation>(connection, "Consultation");
    const existantes = await Consultation.find({ _id: { $in: [...verrouillees] } }).lean();
    const parId = new Map(existantes.map((c: any) => [String(c._id), c]));

    const refusees: string[] = [];
    for (const m of candidats) {
        if (!verrouillees.has(String(m.id))) continue;
        if (m.suppression) {
            refusees.push(m.id);
            continue;
        }
        const existante: any = parId.get(String(m.id));
        if (!existante) continue;
        const modifie = CHAMPS_PROTEGES_CONSULTATION.some((champ) => {
            if (!(champ in m.doc!)) return false;
            const ancienne = existante[champ];
            const nouvelle = m.doc![champ];
            if (CHAMPS_NUMERIQUES_CONSULTATION.has(champ)) return toInt(ancienne) !== toInt(nouvelle);
            return String(ancienne ?? "") !== String(nouvelle ?? "");
        });
        if (modifie) refusees.push(m.id);
    }

    if (!refusees.length) return null;
    return NextResponse.json(
        { error: MESSAGE_ACTE_BORDEREAU, code: CODE_ACTE_BORDEREAU_APPORTEUR, message: MESSAGE_ACTE_BORDEREAU, lignes: refusees },
        { status: 409 }
    );
}

// apporteurPaye = bordereau non annulé et entièrement payé
export async function synchroniserApporteurPaye(connection: Connection, honoraireId: string | mongoose.Types.ObjectId) {
    const Honoraire = getTenantModel<IHonoraireApporteur>(connection, "HonoraireApporteur");
    const LigneHonoraire = getTenantModel<ILigneHonoraireApporteur>(connection, "LigneHonoraireApporteur");
    const LignePrestation = getTenantModel<ILignePrestation>(connection, "LignePrestation");
    const Consultation = getTenantModel<IConsultation>(connection, "Consultation");
    const honoraire = await Honoraire.findById(honoraireId).lean();
    const lignes = await LigneHonoraire.find({ HonoraireApporteur: honoraireId }).select("LignePrestation Consultation").lean();
    const paye = !!honoraire && !honoraire.annule && toInt(honoraire.resteAPayer) === 0;
    const idsLignes = lignes.map((l: any) => l.LignePrestation).filter(Boolean);
    const idsConsultations = lignes.map((l: any) => l.Consultation).filter(Boolean);
    if (idsLignes.length) await LignePrestation.updateMany({ _id: { $in: idsLignes } }, { apporteurPaye: paye });
    if (idsConsultations.length) await Consultation.updateMany({ _id: { $in: idsConsultations } }, { apporteurPaye: paye });
}

const indexLigneHonoraireAssures = new WeakSet<Connection>();

// Crée les index uniques anti double inclusion ; un échec (doublons existants) est loggué sans planter.
// En cas de conflit avec un ancien index non clairsemé du même nom, il est supprimé puis recréé.
export async function assurerIndexLigneHonoraireApporteur(connection: Connection) {
    if (indexLigneHonoraireAssures.has(connection)) return;
    indexLigneHonoraireAssures.add(connection);
    const LigneHonoraire = getTenantModel<ILigneHonoraireApporteur>(connection, "LigneHonoraireApporteur");
    try {
        await LigneHonoraire.createIndexes();
    } catch (error: any) {
        if (error?.codeName === "IndexOptionsConflict" || error?.code === 85) {
            try {
                await LigneHonoraire.collection.dropIndex("LignePrestation_1");
                await LigneHonoraire.createIndexes();
                return;
            } catch (retryError) {
                console.error("Index unique LigneHonoraireApporteur non créé après dropIndex:", retryError);
                return;
            }
        }
        console.error("Index unique LigneHonoraireApporteur non créé:", error);
    }
}

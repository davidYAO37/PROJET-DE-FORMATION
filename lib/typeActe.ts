// Utilitaires TypeActe : normalisation des lettres clés et paramétrage par défaut.

// Normalise une liste de lettres clés : trim, majuscules, sans doublons ni vides.
export function normaliserLettresCles(input: unknown): string[] {
    if (!input) return [];
    const brut = Array.isArray(input)
        ? input
        : String(input)
            .split(/[,\s;]+/);
    const vues = new Set<string>();
    for (const v of brut) {
        const cle = String(v ?? "").trim().toUpperCase();
        if (cle) vues.add(cle);
    }
    return [...vues];
}

// Règles du paramétrage par défaut. L'ordre compte : la première règle dont un
// motifActe correspond à la désignation de l'acte gagne (les natures les plus
// spécifiques avant les génériques, ex. OPHTALMOLOGIE avant HONORAIRES).
//
// - motifType : repère le type d'acte concerné sur sa désignation.
// - cle : lettre clé unique attribuée aux actes correspondants (ex. "ACC").
// - motifsActe : motifs sur `ActeClinique.designationacte`.
export interface RegleDefaut {
    motifType: RegExp;
    cle: string;
    motifsActe: RegExp[];
}

export const REGLES_DEFAUT: RegleDefaut[] = [
    { motifType: /ACCOUCH/i, cle: "ACC", motifsActe: [/ACCOUCH|CESARIENNE/] },
    { motifType: /MATERNITE/i, cle: "MAT", motifsActe: [/MATERNITE|PRENATAL|POST.?NATAL|GROSSESSE|SAGE.?FEMME|FAUSSE COUCHE|\bGEU\b|CERCLAGE/] },
    { motifType: /PEDIATRI|NEONAT/i, cle: "PED", motifsActe: [/PEDIATRI|NEONAT|COUVEUSE|BERCEAU/] },
    { motifType: /BIOPSIE/i, cle: "BIOP", motifsActe: [/BIOPSIE|PONCTION/] },
    { motifType: /OPHTALMO/i, cle: "OPHT", motifsActe: [/OPHTALM|OCULAIRE|CATARACTE|PTERYGION|ORGELET|CHALAZION|ENUCLEATION|EVISCR|OEIL|CHAMP VISUEL|REFRACTO|BIOMETRIE|KERATO|RETINO|ORTHOPT|MONTURE|VERRES|LENTILLE|AFOCAUX/] },
    { motifType: /DENT/i, cle: "D", motifsActe: [/\bDENT|PULP|COMPOSITE|AMALGAME|ORTHODONT|OCCLUSION|IMPLANT|DEVITALISATION|OBTURATION|PARODONT/] },
    { motifType: /HOSPITALISATION CHIRURGICALE/i, cle: "HOSC", motifsActe: [/HOSPITALISATION CHIRURGICALE/] },
    { motifType: /CHIRURGIE/i, cle: "K", motifsActe: [/ECTOMIE|OSTOMIE|CHIRURG|PANSEMENT OPERATOIRE|PLATRE|HYDROCELE|PERITONITE|APPENDIC/] },
    { motifType: /RADIO|IMAGERIE|ECHOGRAPH/i, cle: "Z", motifsActe: [/RADIOGRAPH|ECHOGRAPH|SCANNER|MAMMO|DOPPLER|ANGIOGRAPH|ELECTROCARDIO|AUDIOGRAMME|ELECTROMYOGRAMME|EPREUVE D.EFFORT/] },
    { motifType: /BIOLOG/i, cle: "B", motifsActe: [/SEROLOG|PRELEVEMENT|AG HIV|DEPISTAGE|PCR/] },
    { motifType: /HOSPITALISATION|OBSERVATION/i, cle: "HOSM", motifsActe: [/HOSPITALISATION|CHAMBRE|LIT D|OBSERVATION|OXYGENE|PERFUSION/] },
    { motifType: /REANIMATION/i, cle: "REA", motifsActe: [/REANIMATION|SOINS INTENSIFS|SURVEILLANCE.*REANIMATION/] },
    { motifType: /TRANSPORT/i, cle: "TRAN", motifsActe: [/TRANSPORT|AMBULANCE|AVION|SAMU|EVAC/] },
    { motifType: /EXPLORATION/i, cle: "EXPL", motifsActe: [/EXPLORATION|ELECTROENCEPHAL|POTENTIELS|HOLTER|TYMPANO|MONITORING|ENDOSCOPI|FIBROSCOPIE|COLOSCOPIE|RECTOSIGMO|ANORECTO|ELECTROCOAG|HEMODIALYSE|CHIMIOTHERAPIE/] },
    { motifType: /PREVENTIF|TRAVAIL/i, cle: "PRE", motifsActe: [/VACCIN|BILAN DE SANTE|MEDECINE DU TRAVAIL|EMBAUCHE|REPRISE|SYSTEMATIQUE|CURES|PREVENTORIUM|SANATORIUM|DESINTOXICATION/] },
    { motifType: /AUXILIAIRE/i, cle: "AUX", motifsActe: [/REEDUCATION|ORTHOPHONIE|KINESI|MASSAGE|GYMNASTIQUE|PODOLOGIE|PEDICURIE|PSYCHOTHERAP|ACUPUNCTURE|CHIROPRACTIE|SOINS INFIRMIERS|INJECTION|INFILTRATION|INSUFFLATION|PANSEMENT/] },
    { motifType: /HONORAIRE/i, cle: "HON", motifsActe: [/CONSULTATION|VISITE|HONORAIRE/] },
    { motifType: /SPECIAL/i, cle: "SPE", motifsActe: [/AUTRES EXAMENS|ACTE DIVERS|SPECIALISE/] },
];

// Liste standard des types d'acte (vérifiée sur la base bd_esaymed) : le
// paramétrage par défaut crée ceux qui manquent et unionne leurs LettresCles.
export interface TypeActeDefaut {
    designation: string;
    hospitalisation: boolean;
    lettresCles: string[];
}

export const TYPES_DEFAUT: TypeActeDefaut[] = [
    { designation: "ACCOUCHEMENT", hospitalisation: false, lettresCles: ["AMH", "ACT", "ASH", "ACC"] },
    { designation: "ACTE DE BIOPSIE", hospitalisation: false, lettresCles: ["BIOP"] },
    { designation: "ACTE DE CHIRURGIE", hospitalisation: false, lettresCles: ["K", "KC", "KA"] },
    { designation: "ACTE DE RADIOLOGIE", hospitalisation: false, lettresCles: ["Z"] },
    { designation: "ACTES SPECIALISES", hospitalisation: false, lettresCles: ["SPE"] },
    { designation: "AUXILIAIRES MEDICAUX", hospitalisation: false, lettresCles: ["AUX"] },
    { designation: "DENTISTERIE", hospitalisation: false, lettresCles: ["D"] },
    { designation: "EXAMEN BIOLOGIQUE", hospitalisation: false, lettresCles: ["B"] },
    { designation: "EXPLORATIONS FONCTIONNELLES", hospitalisation: false, lettresCles: ["EXPL"] },
    { designation: "HONORAIRES MEDICAUX", hospitalisation: false, lettresCles: ["HON"] },
    { designation: "HOSPITALISATION", hospitalisation: false, lettresCles: ["HOSM"] },
    { designation: "HOSPITALISATION CHIRURGICALE", hospitalisation: true, lettresCles: ["K", "KC", "HOSC"] },
    { designation: "HOSPITALISATION MEDICALE", hospitalisation: true, lettresCles: ["HOSM"] },
    { designation: "MATERNITE", hospitalisation: false, lettresCles: ["MAT"] },
    { designation: "OPHTALMOLOGIE", hospitalisation: false, lettresCles: ["OPHT"] },
    { designation: "PEDIATRIE /NEONAT", hospitalisation: false, lettresCles: ["PED"] },
    { designation: "REANIMATION", hospitalisation: false, lettresCles: ["REA"] },
    { designation: "TRAITEMENT PREVENTIF", hospitalisation: false, lettresCles: ["PRE"] },
    { designation: "TRANSPORT MEDICALISE", hospitalisation: false, lettresCles: ["TRAN"] },
];

// Normalisation de comparaison des désignations de types (accents, casse,
// espaces) pour repérer un type déjà présent en base.
export function normaliserDesignationType(designation: string): string {
    return (designation || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toUpperCase()
        .replace(/\s+/g, " ")
        .trim();
}

// Règle applicable à la désignation d'un type d'acte (undefined si aucune).
export function reglePourType(designation: string): RegleDefaut | undefined {
    return REGLES_DEFAUT.find((r) => r.motifType.test(designation || ""));
}

// Règle applicable à la désignation d'un acte (première qui gagne).
export function reglePourActe(designation: string): RegleDefaut | undefined {
    return REGLES_DEFAUT.find((r) => r.motifsActe.some((m) => m.test(designation || "")));
}

// Forme du type d'acte côté filtrage (champs tolérés en snake_case ou PascalCase).
export interface FiltreTypeActe {
    LettresCles?: string[];
    lettresCles?: string[];
    ActesInclus?: string[];
    actesInclus?: string[];
    ActesExclus?: string[];
    actesExclus?: string[];
}

// Un acte appartient au type s'il est inclus manuellement, ou si sa lettre clé
// est rattachée au type sans être exclu individuellement. Si le type n'a ni
// lettre clé ni inclusion, tous les actes (hors exclus) sont proposés.
export function acteAppartientAuType(
    acte: { _id: string; LettreCle?: string; lettreCle?: string },
    filtre?: FiltreTypeActe | null
): boolean {
    if (!filtre) return true;
    const lettresCles = filtre.LettresCles ?? filtre.lettresCles ?? [];
    const inclus = filtre.ActesInclus ?? filtre.actesInclus ?? [];
    const exclus = filtre.ActesExclus ?? filtre.actesExclus ?? [];
    const id = String(acte._id);
    if (inclus.includes(id)) return true;
    if (exclus.includes(id)) return false;
    if (lettresCles.length === 0) return inclus.length === 0;
    const cle = (acte.LettreCle ?? acte.lettreCle ?? "").toUpperCase();
    return !!cle && lettresCles.includes(cle);
}

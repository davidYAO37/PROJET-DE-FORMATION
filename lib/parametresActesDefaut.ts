import { normalizeText } from "@/lib/searchText";
import { PARAMETRES_BIOLOGIE_DEFAUT } from "@/lib/parametresBiologieDefaut";

/**
 * Paramètres par défaut PAR ACTE biologique.
 * Chaque règle associe un motif de désignation d'acte (testé sur le texte
 * normalisé : majuscules, sans accents — insensible au formatage RTF/HTML
 * puisque la comparaison porte sur la clé nettoyée) à un gabarit de
 * paramètres avec vraies unités et plages de référence par sexe/âge.
 *
 * La première règle correspondante gagne. Les gabarits « à exclusion »
 * (anapath, bactério, parasito, liquides, sérologie, hormones) passent avant
 * les analytes de biochimie — sinon « ECBU + MYCOPLASME + CHLAMYDIA »
 * tomberait dans la sérologie ou « RIVALTA + PROTÉINES + CHOLESTÉROL » dans
 * les protides.
 */
export interface ParametreActeDefaut {
    designation: string;
    abrege?: string;
    unite?: string;
    /** Plage affichée dans la colonne « Valeur Normale ». */
    normale?: string;
    min?: number;
    max?: number;
    homme?: string;
    femme?: string;
    enfant?: string;
    ne?: string;
    typeTexte?: boolean;
    estLibelle?: boolean;
}

export interface RegleParametresActe {
    nom: string;
    motif: RegExp;
    params: ParametreActeDefaut[];
}

const p = (
    designation: string,
    extra: Omit<ParametreActeDefaut, "designation"> = {}
): ParametreActeDefaut => ({ designation, ...extra });

const TEXTE = (designation: string, normale = ""): ParametreActeDefaut =>
    p(designation, { typeTexte: true, normale });

// ---- Gabarits réutilisables ------------------------------------------------

const NFS: ParametreActeDefaut[] = PARAMETRES_BIOLOGIE_DEFAUT.map((d) => ({
    designation: d.designationActe,
    abrege: d.code,
    unite: d.unite,
    normale: `${d.normale.min}-${d.normale.max} ${d.unite}`,
    min: d.normale.min,
    max: d.normale.max,
    homme: d.homme ? `${d.homme.min}-${d.homme.max} ${d.unite}` : undefined,
    femme: d.femme ? `${d.femme.min}-${d.femme.max} ${d.unite}` : undefined,
    enfant: d.enfant ? `${d.enfant.min}-${d.enfant.max} ${d.unite}` : undefined,
    ne: d.nouveauNe ? `${d.nouveauNe.min}-${d.nouveauNe.max} ${d.unite}` : undefined,
}));

const SEROLOGIE = [TEXTE("Résultat", "Négatif")];
const SEROLOGIE_TITRE = [
    TEXTE("Résultat", "Négatif"),
    p("Titre"),
];
const PCR_QUALITATIVE = [TEXTE("Résultat qualitatif", "Négatif")];
const PCR_QUANTITATIVE = [
    TEXTE("Résultat qualitatif", "Négatif"),
    p("Charge virale", { unite: "UI/ml" }),
    p("Log10"),
];
const BACTERIO_GENERALE = [
    TEXTE("Examen direct"),
    TEXTE("Culture / Germe isolé"),
    TEXTE("Antibiogramme"),
];
const ECBU = [
    TEXTE("Examen direct"),
    p("Leucocytes", { unite: "/mm³", normale: "< 10 /mm³", max: 10 }),
    p("Hématies", { unite: "/mm³", normale: "< 5 /mm³", max: 5 }),
    TEXTE("Germe isolé"),
    p("Numération", { unite: "UFC/ml" }),
    TEXTE("Antibiogramme"),
];
const HEMOCULTURE = [
    TEXTE("Culture", "Stérile"),
    TEXTE("Antibiogramme"),
];
const PARASITO_SELLES = [
    TEXTE("Examen parasitologique (œufs, larves, kystes)", "Négatif"),
];
const ANAPATH = [TEXTE("Conclusion histologique")];
const CYTOPATHO = [TEXTE("Conclusion cytologique")];
const MYELOGRAMME = [
    TEXTE("Cellularité"),
    p("Lignée granuleuse", { unite: "%" }),
    p("Lignée érythroblastique", { unite: "%" }),
    p("Lignée lymphocytaire", { unite: "%" }),
    p("Lignée monocytaire", { unite: "%" }),
    p("Plasmocytes", { unite: "%" }),
    p("Mégacaryocytes", { unite: "%" }),
    p("Cellules blastiques", { unite: "%", normale: "< 5 %", max: 5 }),
    p("Ratio G/E", { normale: "2-4" }),
    TEXTE("Conclusion"),
];
const SPERMOGRAMME = [
    p("Volume", { unite: "ml", normale: "≥ 1,5 ml", min: 1.5 }),
    p("Concentration", { unite: "M/ml", normale: "≥ 20 M/ml", min: 20 }),
    p("Motilité totale (a+b)", { unite: "%", normale: "≥ 40 %", min: 40 }),
    p("Motilité progressive (a)", { unite: "%", normale: "≥ 32 %", min: 32 }),
    p("Formes typiques", { unite: "%", normale: "≥ 4 %", min: 4 }),
    p("Vitalité", { unite: "%", normale: "≥ 58 %", min: 58 }),
    p("Leucocytes", { unite: "M/ml", normale: "< 1 M/ml", max: 1 }),
    p("pH", { normale: "7,2-8,0", min: 7.2, max: 8 }),
    TEXTE("Viscosité"),
    TEXTE("Conclusion"),
];
const GAZOMETRIE = [
    p("pH", { normale: "7,38-7,42", min: 7.38, max: 7.42 }),
    p("pCO2", { unite: "mmHg", normale: "38-42 mmHg", min: 38, max: 42 }),
    p("pO2", { unite: "mmHg", normale: "90-100 mmHg", min: 90, max: 100 }),
    p("HCO3-", { unite: "mmol/l", normale: "22-26 mmol/l", min: 22, max: 26 }),
    p("SaO2", { unite: "%", normale: "95-98 %", min: 95, max: 98 }),
];
const LCR_CHIMIE = [
    p("Glucose", { unite: "mmol/l", normale: "2,2-3,9 mmol/l", min: 2.2, max: 3.9 }),
    p("Protéines", { unite: "g/l", normale: "0,15-0,45 g/l", min: 0.15, max: 0.45 }),
    p("Chlorures", { unite: "mmol/l", normale: "118-132 mmol/l", min: 118, max: 132 }),
    p("Éléments", { unite: "/mm³", normale: "< 5 /mm³", max: 5 }),
];

// ---- Règles ordonnées ------------------------------------------------------

export const REGLES_PARAMETRES_ACTES: RegleParametresActe[] = [
    // == 1) Hématologie : numération / formule ===============================
    { nom: "NFS", motif: /NUMERATION (FORMULE SANGUINE|GLOBULAIRE)|FORMULE SANGUINE/, params: NFS },
    {
        nom: "CD4/CD8",
        motif: /CD4/,
        params: [
            p("Lymphocytes CD3 (%)", { unite: "%", normale: "60-80 %", min: 60, max: 80 }),
            p("Lymphocytes CD3 (valeur absolue)", { unite: "/mm³", normale: "700-2200 /mm³", min: 700, max: 2200 }),
            p("Lymphocytes CD4 (%)", { unite: "%", normale: "30-60 %", min: 30, max: 60 }),
            p("Lymphocytes CD4 (valeur absolue)", { unite: "/mm³", normale: "≥ 500 /mm³", min: 500 }),
            p("Lymphocytes CD8 (%)", { unite: "%", normale: "20-40 %", min: 20, max: 40 }),
            p("Lymphocytes CD8 (valeur absolue)", { unite: "/mm³", normale: "200-800 /mm³", min: 200, max: 800 }),
            p("Rapport CD4/CD8", { normale: "1-3", min: 1, max: 3 }),
        ],
    },
    { nom: "Frottis sanguin", motif: /FROTTIS SANGUIN/, params: [TEXTE("Lecture du frottis")] },
    {
        nom: "Globules blancs",
        motif: /GLOBULES BLANCS/,
        params: [p("Globules blancs (GB)", { unite: "10³/mm³", normale: "4-10 10³/mm³", enfant: "4,5-13,5 10³/mm³", ne: "10-25 10³/mm³", min: 4, max: 10 })],
    },
    { nom: "Myélogramme / adénogramme", motif: /MYELOGRAMME|MYOLOGRAMME|MYOLEGRAMME|ADENOGRAMME/, params: MYELOGRAMME },
    {
        nom: "VS",
        motif: /SEDIMENTATION|\bVS\b/,
        params: [
            p("VS 1ère heure", { unite: "mm", homme: "< 15 mm", femme: "< 20 mm", min: 0, max: 15 }),
            p("VS 2ème heure", { unite: "mm", homme: "< 30 mm", femme: "< 40 mm", min: 0, max: 30 }),
        ],
    },
    {
        nom: "Réticulocytes",
        motif: /RETICULOCYTE/,
        params: [p("Réticulocytes", { unite: "‰", normale: "5-15 ‰", min: 5, max: 15 })],
    },
    {
        nom: "Groupe / rhésus / phénotype",
        motif: /GROUPE.*RHESUS|PHENOTYPE|COMPATIBILITE|COMPTABILITE/,
        params: [TEXTE("Groupe ABO"), TEXTE("Rhésus"), TEXTE("Phénotype")],
    },
    {
        nom: "Coombs / RAI / agglutinines",
        motif: /COOMBS|COCOMBS|AGGLO|AGGLUTININE|ANTICORPS IRREGULIER|\bRAI\b/,
        params: [TEXTE("Résultat", "Négatif"), p("Titre")],
    },
    { nom: "Drépanocytose", motif: /FALCIFORMATION|DREPANOCYTO/, params: [TEXTE("Résultat", "Absence d'hématies falciformes")] },
    { nom: "Kleihauer", motif: /KLEIHAUER/, params: [p("Hématies fœtales", { unite: "%", normale: "< 0,05 %", max: 0.05 })] },
    { nom: "Corps de Heinz / granulations", motif: /HEINZ|GRANULATIONS BASOPHILE/, params: [TEXTE("Résultat", "Absents")] },
    { nom: "Cellules LE", motif: /HARGRAVES/, params: [TEXTE("Résultat", "Absentes")] },
    { nom: "Goutte épaisse / parasites sanguicoles", motif: /PLASMODIUM|GOUTTE EPAISSE|MICROFILAIRE|TRYPANOSOME|PARASITES SANGUICOLES|QBC/, params: [TEXTE("Examen direct", "Négatif"), p("Densité parasitaire", { unite: "‰" })] },

    // == 2) Coagulation =======================================================
    {
        nom: "TP / TQ",
        motif: /PROTHROMBINE|TEMPS DE QUICK|\bTP\b|\bTQ\b/,
        params: [
            p("TP (%)", { unite: "%", normale: "70-120 %", min: 70, max: 120 }),
            p("TP (secondes)", { unite: "s", normale: "12-14 s", min: 12, max: 14 }),
            p("INR", { normale: "0,9-1,2", min: 0.9, max: 1.2 }),
        ],
    },
    {
        nom: "TCA",
        motif: /CEPHALINE|\bTCA\b/,
        params: [
            p("TCA", { unite: "s", normale: "28-38 s", min: 28, max: 38 }),
            p("TCA (ratio témoin)", { normale: "0,8-1,2", min: 0.8, max: 1.2 }),
        ],
    },
    { nom: "Temps de thrombine", motif: /THROMBINE/, params: [p("Temps de thrombine", { unite: "s", normale: "14-20 s", min: 14, max: 20 })] },
    { nom: "Temps de reptilase", motif: /REPTILASE/, params: [p("Temps de reptilase", { unite: "s", normale: "18-22 s", min: 18, max: 22 })] },
    { nom: "Fibrinogène", motif: /FIBRINOGENE/, params: [p("Fibrinogène", { unite: "g/l", normale: "2-4 g/l", min: 2, max: 4 })] },
    { nom: "D-dimères / PDF", motif: /DEGRADATION.*FIBRIN|FIBRINE \(PDF\)|D-DIM|\bPDF\b/, params: [p("D-dimères", { unite: "µg/ml", normale: "< 0,5 µg/ml", max: 0.5 })] },
    { nom: "Héparine", motif: /HEPARINE/, params: [p("Activité anti-Xa", { unite: "UI/ml", normale: "0,3-0,7 UI/ml", min: 0.3, max: 0.7 })] },
    { nom: "Antithrombine III", motif: /ANTITHROMBINE/, params: [p("Antithrombine III", { unite: "%", normale: "80-120 %", min: 80, max: 120 })] },
    { nom: "Facteurs de coagulation", motif: /COFACTEURS DE COAGULATION|FACTEUR \(/, params: [p("Facteur", { unite: "%", normale: "70-120 %", min: 70, max: 120 })] },
    { nom: "Temps de saignement", motif: /TEMPS DE SAIGNEMENT/, params: [p("Temps de saignement", { unite: "min", normale: "2-9 min", min: 2, max: 9 })] },
    { nom: "Temps de coagulation / Howell", motif: /TEMPS DE COAGULATION|HOWELL/, params: [p("Temps de coagulation", { unite: "min", normale: "5-10 min", min: 5, max: 10 })] },

    // == 3) Anatomie / cytopathologie (avant bactério : « FROTTIS CERVICO-
    //        VAGINAL » contient VAGINAL) =======================================
    { nom: "Anatomopathologie", motif: /ANAPATH|ANAPAHT|HISTOPATHO|PIECE OPERATOIRE|CHROMATINIEN/, params: ANAPATH },
    { nom: "Cytopathologie", motif: /CYTOPATHO|CERVICO|CYTOLOGIE/, params: CYTOPATHO },

    // == 4) Spermologie (avant bactério : « TEST DE HÜNER ») ===================
    { nom: "Spermologie", motif: /SPERMATO|SPERMOGRAMME|SEMINAL|PROSTATO-VESICULAIRE|TEST POST|HUNER|HOUHNER|HÜNER/, params: SPERMOGRAMME },

    // == 5) Bactériologie / mycologie (avant sérologie : « ECBU + MYCOPLASME +
    //        CHLAMYDIA » contient CHLAMYDIA) ====================================
    { nom: "ECBU", motif: /ECBU|CYTOBACT.*URINAIRE|EXAMEN CYTOBACTERIOLOGIE URINAIRE/, params: ECBU },
    { nom: "Hémoculture", motif: /HEMOCULTURE/, params: HEMOCULTURE },
    { nom: "BK / mycobactéries", motif: /\bBK\b|MYCOBACT/, params: BACTERIO_GENERALE },
    {
        nom: "Bactériologie générale",
        motif: /ECB|CYTOBACTER|CULTURE|ANTIBIOGRAMME|ANTIFUNG|ANTIFONG|RECHERCHE DE GERME|PRELEVEMENT|PRELEMENT|VAGINAL|URETAL|PUS\b|PLAIE|GORGE|CRACHAT|EXSUDAT|SECRETION|SPERMOCULTURE|MYCOPLASME.*CULTURE|MYCOLOG|PEAU|PHANERE|ONGLES|CHEVEUX|POILS|OREILLE|^NEZ$|OEIL|ŒIL/,
        params: BACTERIO_GENERALE,
    },

    // == 6) Parasitologie ======================================================
    { nom: "Parasitologie", motif: /SELLES|COPROLOGIE|SCOTCH|SCOTH|FECALO|PARASIT|OEUFS|TRANSIT DIGESTIF|SANG DANS LES|BIHARZ|MUCUS/, params: PARASITO_SELLES },

    // == 7) Liquides de ponction (avant biochimie : « RIVALTA + PROTÉINES +
    //        CHOLESTÉROL », « CHIMIE (GLUCOSE…) », « POTASSIUM (LCR) ») =========
    { nom: "Chimie LCR", motif: /LCR|CHIMIE \(GLUCOSE/, params: LCR_CHIMIE },
    {
        nom: "Liquide pleural / épanchement",
        motif: /PLEURAL|RIVALTA|EPANCHEM|SEROSITE|SYNOVIAL|LIQUIDE/,
        params: [
            TEXTE("Aspect"),
            TEXTE("Réaction de Rivalta", "Négative"),
            p("Protéines", { unite: "g/l" }),
            p("Glucose", { unite: "mmol/l" }),
            p("Éléments", { unite: "/mm³" }),
            TEXTE("Conclusion"),
        ],
    },

    // == 8) Biologie moléculaire (avant sérologie : PCR/quantification) ========
    { nom: "PCR quantitative", motif: /QUANTIFICATION|CHARGE VIRALE/, params: PCR_QUANTITATIVE },
    { nom: "PCR qualitative", motif: /PCR|RECHERCHE A[DR]N|ADN VIRUS|ARN |GENOTYPAGE|MULTIPLEX|DIAGNOSTIC DIRECT.*PAR/, params: PCR_QUALITATIVE },

    // == 9) Sérologie / immunologie qualitative ================================
    { nom: "Sérologie avec titre", motif: /TITRAGE/, params: SEROLOGIE_TITRE },
    {
        nom: "Sérologie qualitative",
        motif: /SEROLOGIE|SERODIAGNOSTIC|ANTI ?[- ]|AC ANTI|\bAG |^AG |WESTERN|\bVIH\b|\bHIV\b|HBS|HBC|HBE|HAV|HEPATITE|ELISA|HTLV|RUBEOLE|TOXO|CYTOMEGALO|HERPES|CHLAMYD|CHLAMYI|MYCOPLASM|UREAPLASMA|BRUCELL|WRIGHT|MNI|MONONUCLEOSE|HELICOBACTER|ECHINO|HYDATI|LESHMAN|CANDID|ARBOVIRUS|FIEVRE JAUNE|ROUGEOLE|OREILLONS|VARICELLE|BILHARZ|DISTOMATOSE|AMIBIASE|AMYBIASE|SNIP|DELTA|ANTICORPS|ANTIGENE|ROTAVIRUS|ADENOVIRUS|AENOVIRUS|ANTI.?MUSCLE|CARDIOLIPIDE|INTRINSEQUE|SLA|TPO|CYTO HEPATIQUE|IMMUNO-HYSTO|IMMUNOFLUORESCENCE|ALLERGIE|TYPAGE HLA|FACTEURS SOLUBLES|IGE SPECIFIQUE|IG E SPECIFIQUE/,
        params: SEROLOGIE,
    },

    // == 10) Immunologie quantitative ==========================================
    { nom: "IgE totales", motif: /IG E|IGE/, params: [p("IgE totales", { unite: "UI/ml", normale: "< 100 UI/ml", max: 100 })] },
    { nom: "IgG", motif: /^IGG$/, params: [p("IgG", { unite: "g/l", normale: "7-16 g/l", min: 7, max: 16 })] },
    { nom: "IgA", motif: /^IGA$/, params: [p("IgA", { unite: "g/l", normale: "0,7-4,0 g/l", min: 0.7, max: 4 })] },
    { nom: "IgM", motif: /^IGM$/, params: [p("IgM", { unite: "g/l", normale: "0,4-2,3 g/l", min: 0.4, max: 2.3 })] },
    { nom: "Complément C3c", motif: /C3C|COMPLEMENT.*C3/, params: [p("Complément C3c", { unite: "g/l", normale: "0,9-1,8 g/l", min: 0.9, max: 1.8 })] },
    { nom: "Complément C4", motif: /^C4$|COMPLEMENT.*C4/, params: [p("Complément C4", { unite: "g/l", normale: "0,1-0,4 g/l", min: 0.1, max: 0.4 })] },
    { nom: "ASLO", motif: /ASLO|STREPTOLYSINE/, params: [p("ASLO", { unite: "UI/ml", normale: "< 200 UI/ml", max: 200 })] },
    { nom: "Anti-DNase B / ASK", motif: /STREPTODO|STREPTOOD|DRNASE|DNASE|STREPTOKINASE/, params: [p("Résultat", { unite: "UI/ml", normale: "< 200 UI/ml", max: 200 })] },
    { nom: "Chaînes légères", motif: /CHAINES? LEGERES?/, params: [p("Chaîne légère", { unite: "mg/l" })] },

    // == 11) Hormones (avant urines : « ŒSTROGÈNES TOTAUX URINAIRES »,
    //         « CORTISOL LIBRE URINAIRE », « VMA » sont des dosages hormonaux) ==
    {
        nom: "Bilan thyroïdien T3+T4+TSH",
        motif: /T3.*T4.*TSH|F\.?T3.*F\.?T4.*TSH/,
        params: [
            p("T3", { unite: "nmol/l", normale: "1,2-2,8 nmol/l", min: 1.2, max: 2.8 }),
            p("T4", { unite: "nmol/l", normale: "58-161 nmol/l", min: 58, max: 161 }),
            p("TSH", { unite: "µUI/ml", normale: "0,27-4,2 µUI/ml", min: 0.27, max: 4.2 }),
        ],
    },
    { nom: "TSH", motif: /\bTSH\b/, params: [p("TSH", { unite: "µUI/ml", normale: "0,27-4,2 µUI/ml", min: 0.27, max: 4.2 })] },
    { nom: "FT4", motif: /FT4|T4 LIBRE/, params: [p("FT4", { unite: "ng/dl", normale: "0,93-1,70 ng/dl", min: 0.93, max: 1.7 })] },
    { nom: "FT3", motif: /FT3|T3 LIBRE/, params: [p("FT3", { unite: "pg/ml", normale: "2,0-4,4 pg/ml", min: 2, max: 4.4 })] },
    { nom: "T4", motif: /\bT4\b|THYROXINE/, params: [p("T4", { unite: "nmol/l", normale: "58-161 nmol/l", min: 58, max: 161 })] },
    { nom: "T3", motif: /\bT3\b|TRIIODOTHYRONINE/, params: [p("T3", { unite: "nmol/l", normale: "1,2-2,8 nmol/l", min: 1.2, max: 2.8 })] },
    { nom: "TBG", motif: /\bTBG\b/, params: [p("TBG", { unite: "mg/l", normale: "13-28 mg/l", min: 13, max: 28 })] },
    { nom: "Thyroglobuline", motif: /TYROGLOBULINE|THYROGLOBULINE/, params: [p("Thyroglobuline", { unite: "ng/ml", normale: "< 55 ng/ml", max: 55 })] },
    { nom: "Calcitonine", motif: /CALCITONINE/, params: [p("Calcitonine", { unite: "pg/ml", normale: "< 10 pg/ml", max: 10 })] },
    { nom: "PTH (parathormone)", motif: /PIH INTACT|\bPTH\b|PARATHORMONE/, params: [p("PTH intacte", { unite: "pg/ml", normale: "15-65 pg/ml", min: 15, max: 65 })] },
    { nom: "FSH", motif: /\bFSH\b/, params: [p("FSH", { unite: "UI/l", femme: "3,5-12,5 UI/l (phase folliculaire)", homme: "1,5-12,4 UI/l" })] },
    { nom: "Estradiol", motif: /ESTRADIOL|OESTRADIOL/, params: [p("Estradiol (E2)", { unite: "pg/ml", femme: "30-400 pg/ml selon cycle", homme: "< 50 pg/ml" })] },
    { nom: "Estrone", motif: /OESTRONE|ESTRONE/, params: [p("Estrone (E1)", { unite: "pg/ml" })] },
    { nom: "Oestriol", motif: /OESTRIOL|ESTRIOL/, params: [p("Œstriol (E3)", { unite: "nmol/l" })] },
    { nom: "Œstrogènes urinaires", motif: /OESTROGENES TOTAUX/, params: [p("Œstrogènes totaux", { unite: "µg/24h" })] },
    { nom: "17OH-progestérone", motif: /^170H|17OH/, params: [p("17OH-progestérone", { unite: "ng/ml", normale: "0,4-2,4 ng/ml (phase folliculaire)", min: 0.4, max: 2.4 })] },
    { nom: "Progestérone", motif: /PROGESTERONE/, params: [p("Progestérone", { unite: "ng/ml", femme: "0,2-27 ng/ml selon cycle", homme: "< 1 ng/ml" })] },
    { nom: "Testostérone", motif: /TESTOSTERONE/, params: [p("Testostérone", { unite: "ng/ml", homme: "3-10 ng/ml", femme: "0,3-0,9 ng/ml", min: 0.3, max: 10 })] },
    { nom: "Prolactine", motif: /PROLACTINE/, params: [p("Prolactine", { unite: "ng/ml", homme: "< 20 ng/ml", femme: "< 25 ng/ml", max: 25 })] },
    { nom: "Cortisol libre urinaire", motif: /CORTISOL.*URIN/, params: [p("Cortisol libre urinaire", { unite: "µg/24h", normale: "20-90 µg/24h", min: 20, max: 90 })] },
    { nom: "Cortisol", motif: /CORTISOL|CORTISONE/, params: [p("Cortisol (8h)", { unite: "nmol/l", normale: "171-536 nmol/l", min: 171, max: 536 })] },
    { nom: "Aldostérone urinaire", motif: /ALDOSTERONE.*URIN/, params: [p("Aldostérone urinaire", { unite: "µg/24h", normale: "2-16 µg/24h", min: 2, max: 16 })] },
    { nom: "Aldostérone", motif: /ALDOSTERONE/, params: [p("Aldostérone", { unite: "pg/ml", normale: "30-160 pg/ml", min: 30, max: 160 })] },
    { nom: "ACTH", motif: /\bACTH\b/, params: [p("ACTH", { unite: "pg/ml", normale: "< 46 pg/ml", max: 46 })] },
    { nom: "STH / GH", motif: /\bSTH\b|HORMONE DE CROISSANCE/, params: [p("GH (STH)", { unite: "ng/ml", normale: "< 5 ng/ml", max: 5 })] },
    { nom: "Insuline", motif: /INSULINE/, params: [p("Insuline", { unite: "µUI/ml", normale: "2-25 µUI/ml", min: 2, max: 25 })] },
    { nom: "Peptide C", motif: /PEPTIDE C/, params: [p("Peptide C", { unite: "ng/ml", normale: "0,8-3,1 ng/ml", min: 0.8, max: 3.1 })] },
    { nom: "βHCG urinaire", motif: /HCG URINAIRE|HCG.*URINE/, params: [TEXTE("Résultat", "Négatif")] },
    { nom: "βHCG quantitatif", motif: /HCG/, params: [p("β-HCG", { unite: "UI/l", normale: "< 5 UI/l", max: 5 })] },
    { nom: "AMH", motif: /\bAMH\b/, params: [p("AMH", { unite: "ng/ml", normale: "1-7 ng/ml (femme en âge de procréer)", min: 1, max: 7 })] },
    { nom: "Érythropoïétine", motif: /ERYTHROPO|ERYTHROPROTEINE/, params: [p("Érythropoïétine", { unite: "mUI/ml", normale: "4-24 mUI/ml", min: 4, max: 24 })] },
    { nom: "Vitamine B12", motif: /VITAMINE B12|\bB12\b/, params: [p("Vitamine B12", { unite: "pg/ml", normale: "200-900 pg/ml", min: 200, max: 900 })] },
    { nom: "Folates", motif: /FOLATES|ACIDE FOLIQUE/, params: [p("Folates", { unite: "ng/ml", normale: "3-17 ng/ml", min: 3, max: 17 })] },
    { nom: "DHEA / androgènes", motif: /SULFATE DH|ANDROST|DEHYDROEPIANDROSTERONE|DHEA/, params: [p("DHEA-S", { unite: "µg/l" })] },
    { nom: "Catécholamines", motif: /CATECHOLAMINE/, params: [p("Catécholamines", { unite: "µg/24h" })] },
    { nom: "VMA", motif: /VANILMAND|\bVMA\b/, params: [p("Acide vanilmandélique (VMA)", { unite: "mg/24h", normale: "< 7 mg/24h", max: 7 })] },
    { nom: "Stéroïdes surrénaliens", motif: /CORTICOSTERO|CORICOSTERO|DESOXYCORT|PREGNANETRIOL/, params: [p("Résultat", { unite: "µg/24h" })] },
    { nom: "ADH / sérotonine", motif: /ANTI-DIURETIQUE|SEROTONINE/, params: [p("Résultat", { unite: "pg/ml" })] },
    { nom: "Dépistage trisomie 21", motif: /TRISOMIE/, params: [p("β-HCG libre", { unite: "MoM" }), p("PAPP-A", { unite: "MoM" }), TEXTE("Risque estimé")] },
    { nom: "FibroTest / ActiTest", motif: /FIBROTEST/, params: [p("FibroTest", { unite: "score" }), p("ActiTest", { unite: "score" })] },

    // == 12) Marqueurs tumoraux ================================================
    { nom: "PSA", motif: /\bPSA\b|PROSTATIQUE SPECIFIQUE/, params: [p("PSA total", { unite: "ng/ml", normale: "< 4 ng/ml", max: 4 })] },
    { nom: "ACE", motif: /CARCINO.EMBRYO|^ACE$/, params: [p("ACE", { unite: "ng/ml", normale: "< 5 ng/ml", max: 5 })] },
    { nom: "CA 15-3", motif: /CA ?15/, params: [p("CA 15-3", { unite: "UI/ml", normale: "< 30 UI/ml", max: 30 })] },
    { nom: "CA 19-9", motif: /CA ?19/, params: [p("CA 19-9", { unite: "UI/ml", normale: "< 37 UI/ml", max: 37 })] },
    { nom: "CA 125", motif: /CA ?12-?5|CA125/, params: [p("CA 125", { unite: "UI/ml", normale: "< 35 UI/ml", max: 35 })] },
    { nom: "AFP", motif: /FOETOPROT|ALPHA FOETO|\bAFP\b/, params: [p("α-fœtoprotéine (AFP)", { unite: "ng/ml", normale: "< 10 ng/ml", max: 10 })] },
    { nom: "PAP", motif: /PHOSPHATASE ACIDE PROSTATIQUE|\bPAP\b/, params: [p("PAP", { unite: "ng/ml", normale: "< 3 ng/ml", max: 3 })] },

    // == 13) Toxicologie / TDM ================================================
    { nom: "Digoxine", motif: /DIGOXINE/, params: [p("Digoxine", { unite: "ng/ml", normale: "0,8-2,0 ng/ml", min: 0.8, max: 2 })] },
    { nom: "Théophylline", motif: /THEOPHYL/, params: [p("Théophylline", { unite: "µg/ml", normale: "10-20 µg/ml", min: 10, max: 20 })] },
    { nom: "Phénytoïne", motif: /PHENYTO|PHENITO/, params: [p("Phénytoïne", { unite: "µg/ml", normale: "10-20 µg/ml", min: 10, max: 20 })] },
    { nom: "Phénobarbital", motif: /PHENOBARBIT/, params: [p("Phénobarbital", { unite: "µg/ml", normale: "15-40 µg/ml", min: 15, max: 40 })] },
    { nom: "Carbamazépine", motif: /CARBAMAZEP/, params: [p("Carbamazépine", { unite: "µg/ml", normale: "4-12 µg/ml", min: 4, max: 12 })] },
    { nom: "Valproate", motif: /VALPRO/, params: [p("Acide valproïque", { unite: "µg/ml", normale: "50-100 µg/ml", min: 50, max: 100 })] },
    { nom: "Ciclosporine", motif: /CICLOSPORINE/, params: [p("Ciclosporine", { unite: "ng/ml", normale: "100-400 ng/ml selon protocole" })] },
    { nom: "Méthotrexate", motif: /METHOTREXATE/, params: [p("Méthotrexate", { unite: "µmol/l" })] },
    { nom: "Caféine", motif: /CAFEINE/, params: [p("Caféine", { unite: "µg/ml" })] },
    { nom: "INH", motif: /INONIAZIDE|\bINH\b/, params: [p("Isoniazide", { unite: "µg/ml" })] },
    { nom: "Lithium", motif: /LITHIUM/, params: [p("Lithium", { unite: "mmol/l", normale: "0,5-0,8 mmol/l", min: 0.5, max: 0.8 })] },
    { nom: "Dépistage drogues", motif: /DROGUE/, params: SEROLOGIE },

    // == 14) Urines (chimie 24h puis qualitatif) ===============================
    {
        nom: "Compte d'Addis",
        motif: /ADDIS/,
        params: [
            p("Leucocytes", { unite: "/min", normale: "< 12000 /min", max: 12000 }),
            p("Hématies", { unite: "/min", normale: "< 4000 /min", max: 4000 }),
            p("Cylindres", { unite: "/min", normale: "< 250 /min", max: 250 }),
        ],
    },
    {
        nom: "Protéinurie / albuminurie",
        motif: /PROTEINE.*URINE|PROTEINES DE 24|MICRO ?ALBUMINE|ALBUMINE.*URINE/,
        params: [
            p("Protéinurie", { unite: "g/24h", normale: "< 0,15 g/24h", max: 0.15 }),
            p("Microalbuminurie", { unite: "mg/24h", normale: "< 30 mg/24h", max: 30 }),
        ],
    },
    { nom: "Urée urinaire", motif: /UREE.*URINE/, params: [p("Urée urinaire", { unite: "g/24h", normale: "15-30 g/24h", min: 15, max: 30 })] },
    { nom: "Sodium urinaire", motif: /SODIUM.*URINE/, params: [p("Sodium urinaire", { unite: "mmol/24h", normale: "100-250 mmol/24h", min: 100, max: 250 })] },
    { nom: "Potassium urinaire", motif: /POTASSIUM.*URINE/, params: [p("Potassium urinaire", { unite: "mmol/24h", normale: "25-100 mmol/24h", min: 25, max: 100 })] },
    { nom: "Chlorure urinaire", motif: /CHLORURE.*URINE/, params: [p("Chlorure urinaire", { unite: "mmol/24h", normale: "110-250 mmol/24h", min: 110, max: 250 })] },
    { nom: "Calcium urinaire", motif: /CALCIUM.*URINE/, params: [p("Calcium urinaire", { unite: "mg/24h", normale: "100-300 mg/24h", min: 100, max: 300 })] },
    { nom: "Phosphore urinaire", motif: /PHOSPHORE.*URINE/, params: [p("Phosphore urinaire", { unite: "g/24h", normale: "0,4-1,3 g/24h", min: 0.4, max: 1.3 })] },
    { nom: "Magnésium urinaire", motif: /MAGNES.*URIN/, params: [p("Magnésium urinaire", { unite: "mg/24h", normale: "70-120 mg/24h", min: 70, max: 120 })] },
    { nom: "Glucose urinaire", motif: /GLUCOSE.*URINE|SUCRE.*URINE|RECHERCHE DES SUCRES/, params: [p("Glucose urinaire", { unite: "g/24h", normale: "< 0,5 g/24h", max: 0.5 })] },
    { nom: "Bence Jones", motif: /BENCES JONES/, params: [TEXTE("Protéines de Bence Jones", "Absentes")] },
    {
        nom: "Bandelette urinaire qualitative",
        motif: /URINE|URINAIRE|ACETONE|CETON|CORPS CETON|UROBILIN|NITRITES|^SANG$|DENSITE|\bPH\b|PIGMENTS|SELS BILIAIRES|CALCUL URINAIRE/,
        params: [TEXTE("Résultat", "Négatif")],
    },

    // == 15) Biochimie sanguine ================================================
    {
        nom: "HGPO / O'Sullivan / cycle glycémique",
        motif: /O.SULLIVAN|HYPERGLYC|HYPERGLIC|CYCLE GLYCEMIQUE/,
        params: [
            p("Glycémie à jeun", { unite: "g/l", normale: "0,70-1,10 g/l", min: 0.7, max: 1.1 }),
            p("Glycémie T60", { unite: "g/l", normale: "< 1,80 g/l", max: 1.8 }),
            p("Glycémie T120", { unite: "g/l", normale: "< 1,40 g/l", max: 1.4 }),
        ],
    },
    { nom: "Glycémie", motif: /GLYCEMIE|GLUCOSE|^GLUCOSE$/, params: [p("Glycémie", { unite: "g/l", normale: "0,70-1,10 g/l", min: 0.7, max: 1.1 })] },
    { nom: "HbA1c", motif: /GLYQUEE|GLYCOSYLEE/, params: [p("Hémoglobine glyquée (HbA1c)", { unite: "%", normale: "4-6 %", min: 4, max: 6 })] },
    { nom: "Fructosamine", motif: /FRUCTOSAMINE/, params: [p("Fructosamine", { unite: "µmol/l", normale: "205-285 µmol/l", min: 205, max: 285 })] },
    {
        nom: "Clairance créatinine",
        motif: /CLAIRANCE.*CREAT|CRAIRANCE/,
        params: [
            p("Créatininémie", { unite: "mg/l", homme: "7-13 mg/l", femme: "6-11 mg/l", min: 6, max: 13 }),
            p("Créatininurie /24h", { unite: "g/24h", normale: "1-2 g/24h", min: 1, max: 2 }),
            p("Clairance de la créatinine", { unite: "ml/min", normale: "90-140 ml/min", min: 90, max: 140 }),
        ],
    },
    { nom: "Clairance urée", motif: /CLAIRANCE.*UREE/, params: [p("Clairance de l'urée", { unite: "ml/min", normale: "40-65 ml/min", min: 40, max: 65 })] },
    { nom: "Urée", motif: /\bUREE\b/, params: [p("Urée", { unite: "g/l", normale: "0,15-0,45 g/l", min: 0.15, max: 0.45 })] },
    { nom: "Créatinine", motif: /CREATININE/, params: [p("Créatinine", { unite: "mg/l", homme: "7-13 mg/l", femme: "6-11 mg/l", enfant: "3-8 mg/l", min: 6, max: 13 })] },
    { nom: "Acide urique", motif: /ACIDE URIQUE/, params: [p("Acide urique", { unite: "mg/l", homme: "40-70 mg/l", femme: "25-55 mg/l", min: 25, max: 70 })] },
    {
        nom: "Ionogramme Na+K",
        motif: /SODIUM.*POTASSIUM|POTASSIUM.*SODIUM|\bIONO\b/,
        params: [
            p("Sodium (Na+)", { unite: "mmol/l", normale: "136-145 mmol/l", min: 136, max: 145 }),
            p("Potassium (K+)", { unite: "mmol/l", normale: "3,5-5,0 mmol/l", min: 3.5, max: 5 }),
        ],
    },
    { nom: "Sodium", motif: /SODIUM/, params: [p("Sodium (Na+)", { unite: "mmol/l", normale: "136-145 mmol/l", min: 136, max: 145 })] },
    { nom: "Potassium", motif: /POTASSIUM/, params: [p("Potassium (K+)", { unite: "mmol/l", normale: "3,5-5,0 mmol/l", min: 3.5, max: 5 })] },
    { nom: "Chlorure", motif: /CHLORURE/, params: [p("Chlorure (Cl-)", { unite: "mmol/l", normale: "98-106 mmol/l", min: 98, max: 106 })] },
    { nom: "Calcium ionisé", motif: /CALCIUM IONISE/, params: [p("Calcium ionisé", { unite: "mmol/l", normale: "1,12-1,32 mmol/l", min: 1.12, max: 1.32 })] },
    { nom: "Calcium", motif: /CALCIUM|CALCIEMIE/, params: [p("Calcium total", { unite: "mg/l", normale: "85-105 mg/l", enfant: "90-110 mg/l", min: 85, max: 105 })] },
    { nom: "Magnésium", motif: /MAGNES/, params: [p("Magnésium", { unite: "mg/l", normale: "17-26 mg/l", min: 17, max: 26 })] },
    { nom: "Phosphore", motif: /PHOSPHORE/, params: [p("Phosphore minéral", { unite: "mg/l", normale: "25-45 mg/l", enfant: "40-65 mg/l", min: 25, max: 45 })] },
    { nom: "Bicarbonates / CO2", motif: /BICARBONATE|CO2 TOTALE|RESERVE ALCALINE/, params: [p("Bicarbonates (HCO3-)", { unite: "mmol/l", normale: "22-29 mmol/l", min: 22, max: 29 })] },
    { nom: "Osmolarité", motif: /OSMOLARITE/, params: [p("Osmolarité", { unite: "mOsm/kg", normale: "275-295 mOsm/kg", min: 275, max: 295 })] },
    { nom: "Gazométrie", motif: /GAZ:|PO2|PCO2/, params: GAZOMETRIE },
    {
        nom: "Protides / albumine",
        motif: /^PROTEINE|ALBUMINE/,
        params: [
            p("Protéines totales", { unite: "g/l", normale: "65-80 g/l", min: 65, max: 80 }),
            p("Albumine", { unite: "g/l", normale: "38-52 g/l", min: 38, max: 52 }),
        ],
    },
    {
        nom: "Bilirubine T/D/I",
        motif: /BILIRUBINE/,
        params: [
            p("Bilirubine totale", { unite: "mg/l", normale: "3-17 mg/l", min: 3, max: 17 }),
            p("Bilirubine directe", { unite: "mg/l", normale: "< 3 mg/l", max: 3 }),
            p("Bilirubine indirecte", { unite: "mg/l", normale: "< 14 mg/l", max: 14 }),
        ],
    },
    {
        nom: "Fer + transaminases + ferritine",
        motif: /FER.*TRANSAMINASE.*FERR|METABOLISME DU FER|FIXATION DU FER/,
        params: [
            p("Fer sérique", { unite: "µg/l", homme: "750-1750 µg/l", femme: "600-1400 µg/l", min: 600, max: 1750 }),
            p("ASAT (TGO)", { unite: "UI/l", homme: "< 37 UI/l", femme: "< 31 UI/l", max: 37 }),
            p("ALAT (TGP)", { unite: "UI/l", homme: "< 41 UI/l", femme: "< 31 UI/l", max: 41 }),
            p("Ferritine", { unite: "ng/ml", homme: "30-300 ng/ml", femme: "15-150 ng/ml", min: 15, max: 300 }),
        ],
    },
    {
        nom: "Transaminases TGO+TGP",
        motif: /TRANSAMINASE/,
        params: [
            p("ASAT (TGO)", { unite: "UI/l", homme: "< 37 UI/l", femme: "< 31 UI/l", max: 37 }),
            p("ALAT (TGP)", { unite: "UI/l", homme: "< 41 UI/l", femme: "< 31 UI/l", max: 41 }),
        ],
    },
    { nom: "ASAT (TGO/SGOT)", motif: /\bSGOT\b|\bTGO\b/, params: [p("ASAT (TGO)", { unite: "UI/l", homme: "< 37 UI/l", femme: "< 31 UI/l", max: 37 })] },
    { nom: "ALAT (TGP/SGPT)", motif: /\bSGPT\b|\bTGP\b/, params: [p("ALAT (TGP)", { unite: "UI/l", homme: "< 41 UI/l", femme: "< 31 UI/l", max: 41 })] },
    {
        nom: "Enzymes musculaires",
        motif: /ENZYMES MUSCULAIRES|ABDOLASES/,
        params: [
            p("CPK", { unite: "UI/l", homme: "< 190 UI/l", femme: "< 167 UI/l", max: 190 }),
            p("LDH", { unite: "UI/l", normale: "125-220 UI/l", min: 125, max: 220 }),
            p("Aldolase", { unite: "UI/l", normale: "< 7,6 UI/l", max: 7.6 }),
        ],
    },
    { nom: "CPK-MB", motif: /CPK-MB/, params: [p("CPK-MB", { unite: "UI/l", normale: "< 24 UI/l", max: 24 })] },
    { nom: "CPK", motif: /CPK|CREATINE (PHOSPHO)?KINASE|PHOSKINANSE/, params: [p("CPK", { unite: "UI/l", homme: "< 190 UI/l", femme: "< 167 UI/l", max: 190 })] },
    { nom: "LDH", motif: /LDH|HDBH/, params: [p("LDH", { unite: "UI/l", normale: "125-220 UI/l", min: 125, max: 220 })] },
    { nom: "Aldolase", motif: /ALDOLASE/, params: [p("Aldolase", { unite: "UI/l", normale: "< 7,6 UI/l", max: 7.6 })] },
    { nom: "Amylase + lipase", motif: /AMYLASE.*LIPASE/, params: [p("Amylase", { unite: "UI/l", normale: "25-100 UI/l", min: 25, max: 100 }), p("Lipase", { unite: "UI/l", normale: "< 70 UI/l", max: 70 })] },
    { nom: "Amylase", motif: /AMYLASE/, params: [p("Amylase", { unite: "UI/l", normale: "25-100 UI/l", min: 25, max: 100 })] },
    { nom: "Lipase", motif: /LIPASE|LYPASE/, params: [p("Lipase", { unite: "UI/l", normale: "< 70 UI/l", max: 70 })] },
    { nom: "Phosphatases alcalines", motif: /PHOSTASES ALCALINES|PHOSPHATASES? ALCALINES/, params: [p("Phosphatases alcalines", { unite: "UI/l", normale: "40-150 UI/l", enfant: "< 350 UI/l", min: 40, max: 150 })] },
    { nom: "Phosphatases acides", motif: /PHSOPHATASES|PHOSPHATASES ACIDES/, params: [p("Phosphatases acides", { unite: "UI/l", normale: "< 6 UI/l", max: 6 })] },
    { nom: "GGT", motif: /GAMMA GT|\bGGT\b/, params: [p("Gamma-GT", { unite: "UI/l", homme: "< 55 UI/l", femme: "< 38 UI/l", max: 55 })] },
    { nom: "Cholinestérase", motif: /ESTERASE/, params: [p("Cholinestérase", { unite: "UI/l", normale: "5000-12000 UI/l", min: 5000, max: 12000 })] },
    { nom: "Troponine", motif: /TROPONINE/, params: [p("Troponine I", { unite: "ng/ml", normale: "< 0,04 ng/ml", max: 0.04 })] },
    { nom: "Myoglobine", motif: /MYOGLOBINE/, params: [p("Myoglobine", { unite: "ng/ml", homme: "20-90 ng/ml", femme: "10-75 ng/ml", min: 10, max: 90 })] },
    {
        nom: "Bilan lipidique complet",
        motif: /HDL.*LDL|CHOLESTEROL.*HDL|LIPOPROTEINE/,
        params: [
            p("Cholestérol total", { unite: "g/l", normale: "< 2,00 g/l", max: 2 }),
            p("HDL-cholestérol", { unite: "g/l", normale: "> 0,40 g/l", min: 0.4 }),
            p("LDL-cholestérol", { unite: "g/l", normale: "< 1,60 g/l", max: 1.6 }),
            p("Triglycérides", { unite: "g/l", normale: "< 1,50 g/l", max: 1.5 }),
        ],
    },
    { nom: "Cholestérol", motif: /CHOLESTEROL/, params: [p("Cholestérol total", { unite: "g/l", normale: "< 2,00 g/l", max: 2 })] },
    { nom: "Triglycérides", motif: /TRIGLYCERIDE/, params: [p("Triglycérides", { unite: "g/l", normale: "< 1,50 g/l", max: 1.5 })] },
    { nom: "ApoA1", motif: /APO A1|APOA1/, params: [p("Apolipoprotéine A1", { unite: "g/l", homme: "1,10-1,80 g/l", femme: "1,20-2,00 g/l", min: 1.1, max: 2 })] },
    { nom: "ApoB", motif: /APO B|APOB/, params: [p("Apolipoprotéine B", { unite: "g/l", normale: "0,60-1,30 g/l", min: 0.6, max: 1.3 })] },
    { nom: "Lp(a)", motif: /LP ?\(A\)/, params: [p("Lipoprotéine (a)", { unite: "mg/l", normale: "< 300 mg/l", max: 300 })] },
    { nom: "Phospholipides", motif: /^PHOSPHOLIPIDE/, params: [p("Phospholipides", { unite: "g/l", normale: "1,5-3,5 g/l", min: 1.5, max: 3.5 })] },
    { nom: "Fer sérique", motif: /^FER\b|\bFER$/, params: [p("Fer sérique", { unite: "µg/l", homme: "750-1750 µg/l", femme: "600-1400 µg/l", min: 600, max: 1750 })] },
    { nom: "Ferritine", motif: /FERRITINE|FERITINE/, params: [p("Ferritine", { unite: "ng/ml", homme: "30-300 ng/ml", femme: "15-150 ng/ml", min: 15, max: 300 })] },
    { nom: "Transferrine", motif: /TRANSFERRINE|TRANSFERINE/, params: [p("Transferrine", { unite: "g/l", normale: "2,0-3,6 g/l", min: 2, max: 3.6 })] },
    { nom: "Enzyme de conversion", motif: /ENZYME DE CONVERSION/, params: [p("ECA", { unite: "UI/l", normale: "8-52 UI/l", min: 8, max: 52 })] },
    { nom: "Ammoniémie", motif: /AMMONI/, params: [p("Ammoniémie", { unite: "µmol/l", normale: "15-45 µmol/l", min: 15, max: 45 })] },
    { nom: "Acide lactique", motif: /ACIDE LACTIQUE|LACTATE/, params: [p("Acide lactique", { unite: "mmol/l", normale: "0,5-2,2 mmol/l", min: 0.5, max: 2.2 })] },
    { nom: "Alcoolémie", motif: /ALCOOL/, params: [p("Alcoolémie", { unite: "g/l", normale: "< 0,50 g/l", max: 0.5 })] },
    { nom: "Céruloplasmine", motif: /CERUROPLASMINE|CERULOPLASMINE/, params: [p("Céruloplasmine", { unite: "g/l", normale: "0,20-0,45 g/l", min: 0.2, max: 0.45 })] },
    { nom: "G6PD", motif: /G6PD|GLUCOSE ?6 ?PDH|DOSAGE DE G6/, params: [p("G6PD", { unite: "UI/g Hb", normale: "4,6-13,5 UI/g Hb", min: 4.6, max: 13.5 })] },
    { nom: "Pyruvate kinase", motif: /PYRUVATE KINASE/, params: [p("Pyruvate kinase", { unite: "UI/g Hb", normale: "13-17 UI/g Hb", min: 13, max: 17 })] },
    { nom: "β2-microglobuline", motif: /MICROLOBULINE|MICROGLOBULINE/, params: [p("β2-microglobuline", { unite: "mg/l", normale: "< 3 mg/l", max: 3 })] },
    { nom: "Orosomucoïde", motif: /OROSOMUCOIDE/, params: [p("Orosomucoïde", { unite: "g/l", normale: "0,5-1,2 g/l", min: 0.5, max: 1.2 })] },
    { nom: "α1-antitrypsine", motif: /ANTITRYPSINE/, params: [p("α1-antitrypsine", { unite: "g/l", normale: "0,9-2,0 g/l", min: 0.9, max: 2 })] },
    {
        nom: "Profil protéique inflammatoire",
        motif: /PROTEIQUE INFLAMMATOIRE/,
        params: [
            p("CRP", { unite: "mg/l", normale: "< 6 mg/l", max: 6 }),
            p("Orosomucoïde", { unite: "g/l", normale: "0,5-1,2 g/l", min: 0.5, max: 1.2 }),
            p("Haptoglobine", { unite: "g/l", normale: "0,5-2,0 g/l", min: 0.5, max: 2 }),
        ],
    },
    {
        nom: "Électrophorèse des protéines",
        motif: /ELECTROPHORESE|ELECTROPHORESES|IEF GLOBULINE/,
        params: [
            p("Albumine", { unite: "%", normale: "55-65 %", min: 55, max: 65 }),
            p("α1-globulines", { unite: "%", normale: "2-5 %", min: 2, max: 5 }),
            p("α2-globulines", { unite: "%", normale: "8-13 %", min: 8, max: 13 }),
            p("β-globulines", { unite: "%", normale: "9-15 %", min: 9, max: 15 }),
            p("γ-globulines", { unite: "%", normale: "11-21 %", min: 11, max: 21 }),
        ],
    },

    // == 16) Dosage générique (repli : « DOSAGE DES LIPIDES », « DOSAGE
    //         AZOTE-FORMOL »…) ==================================================
    { nom: "Dosage générique", motif: /DOSAGE/, params: [p("Résultat")] },
];

/** Première règle dont le motif correspond à la désignation de l'acte. */
export function regleParametresPourActe(designationActe: string | undefined): RegleParametresActe | undefined {
    const cle = normalizeText(designationActe || "").toUpperCase();
    if (!cle) return undefined;
    return REGLES_PARAMETRES_ACTES.find((r) => r.motif.test(cle));
}

/** Champs MongoDB d'un paramètre de gabarit. */
export function champsParametreActe(d: ParametreActeDefaut) {
    return {
        Param_designation: d.designation,
        ParamAbrege: d.abrege,
        "UnitéParam": d.unite,
        ValeurNormale: d.normale,
        ValeurMinNormale: d.min,
        ValeurMaxNormale: d.max,
        PlageMinMaxHomme: d.homme,
        PlageMinMaxFemme: d.femme,
        PlageMinMaxEnfant: d.enfant,
        "PlageMinMaxNé": d.ne,
        TypeTexte: d.typeTexte ?? false,
        EstLibelle: d.estLibelle ?? false,
    };
}

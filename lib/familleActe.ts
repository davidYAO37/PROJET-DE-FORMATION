import { normalizeText } from "@/lib/searchText";

// Familles d'actes biologiques par défaut (référentiel Easy historique, import
// WinDev) et classement automatique des actes de lettre clé B.

export interface FamilleActeDefaut {
    description: string;
    // Anciennes désignations reconnues comme la même famille (fautes de frappe,
    // singulier/pluriel) : la famille existante est réutilisée et renommée.
    alias: string[];
}

export const FAMILLES_DEFAUT: FamilleActeDefaut[] = [
    { description: "HEMATOLOGIE", alias: ["HEMATHOLOGIE", "HEMATOLOGIE / HEMOSTASE", "HEMOSTASE"] },
    { description: "BIOCHIMIE SANGUINE", alias: ["BIOCHIME", "BIOCHIMIE", "BIOCHIMIE SANG"] },
    { description: "BIOCHIMIE URINAIRE", alias: ["BIOCHIMIE URINES", "URINES"] },
    { description: "HORMONES", alias: ["HORMONE", "HORMONOLOGIE", "ENDOCRINOLOGIE"] },
    { description: "IMMUNOLOGIE", alias: ["SEROLOGIE", "IMMUNOLOGIE / SEROLOGIE", "IMMUNO-SEROLOGIE"] },
    { description: "BACTERIOLOGIE", alias: ["MICROBIOLOGIE", "BACTERIO"] },
    { description: "PARASITOLOGIE", alias: ["PARASITOLOGIE / MYCOLOGIE", "PARASITO"] },
    { description: "ANATOMOPATHOLOGIE", alias: ["ANAPATH", "ANATOMIE PATHOLOGIQUE", "ANATOMO-PATHOLOGIE"] },
    { description: "CYTOGENETIQUE", alias: [] },
    { description: "BIOLOGIE MOLECULAIRE", alias: ["PCR"] },
    { description: "SPERMIOLOGIE", alias: ["SPERMOLOGIE"] },
    { description: "BIOCHIMIE DU SPERME", alias: [] },
];

// Règles ordonnées : la première dont le motif correspond à la désignation
// normalisée (majuscules, sans accents) gagne. Les familles « à exclusion »
// passent avant les analytes génériques : « ECBU » avant « URINES »,
// « SÉROLOGIE AMIBIENNE » avant « AMIBE », « β-HCG URINAIRE » avant « HCG »…
export interface RegleFamille {
    famille: string;
    motif: RegExp;
}

export const REGLES_FAMILLES: RegleFamille[] = [
    // --- Sperme ---
    { famille: "BIOCHIMIE DU SPERME", motif: /MARQUEURS? (EPIDIDYM|PROSTATO)|FRUCTOSE|CARNITINE|GLUCOSIDASE|ZINC SEMINAL/ },
    { famille: "SPERMIOLOGIE", motif: /SPERM|SEMINAL|POST.?COITAL|HU+H?NER|HOUHNER|MIGRATION.?SURVIE/ },

    // --- Immuno-hématologie, auto-immunité et sérologies explicites (avant
    //     biologie moléculaire, bactériologie et parasitologie) ---
    { famille: "HEMATOLOGIE", motif: /COO?MBS|COCOMBS|ANTICORPS IRREGULIERS|\bRAI\b|AGGLUTININES|GROUPE|RHESUS|PHENOTYP|COMPATIBILITE|COMPTABILITE PRETRANSFUSION/ },
    { famille: "IMMUNOLOGIE", motif: /^SEROLOG|^SERODIAGNOSTI|\bAC ANTI|^AC |ANTICORPS|ANTI-?(ADN|DNA)/ },
    { famille: "HORMONES", motif: /HORMONE/ },

    // --- Cytogénétique / biologie moléculaire ---
    { famille: "CYTOGENETIQUE", motif: /CARYOTYP|CYTOGENET|CHROMOSOM|\bFISH\b/ },
    { famille: "BIOLOGIE MOLECULAIRE", motif: /\bPCR\b|\(PCR\)|\bA[DR]N\b|CHARGE VIRALE|GENOTYP|MULTIPLEX|DIAGNOSTIC DIRECT|TYPAGE HLA|\bHLA\b|BIOLOGIE MOLECULAIRE|XPERT|GENE ?XPERT/ },

    // --- Anatomopathologie ---
    { famille: "ANATOMOPATHOLOGIE", motif: /ANAPATH|ANAPAHT|ANATOMO|HISTOPATHO|HISTOLOG|CYTOPATHO|CYTOLOGI|CERVICO|PIECE OPERATOIRE|BIOPSIE|PONCTION (EXPLORATRICE|EVACUATRICE|LOMBAIRE|BIOPSIE)|CHROMATINIEN|IMMUNO.?H[IY]STO|EXTEMPORANE|FROTTIS (CERVICO|VAGINAL|DE DEPISTAGE)|PAPANICOLAOU/ },

    // --- Prélèvements mycologiques (phanères, peau) ---
    { famille: "PARASITOLOGIE", motif: /^(DES |LA )?(CHEVEUX|ONGLES|POILS|PEAU)$|CANDIDOSE/ },

    // --- Bactériologie (avant urines et parasitologie) ---
    { famille: "BACTERIOLOGIE", motif: /\bECBU?\b|CYTOBACT|CULTURE|ANTIBIOGRAM|ANTIFON|ANTIFUNG|\bATB\b|HEMOCULT|\bBK\b|MYCOBACT|PREL[EI]?[VM]?EMENT (VAGINAL|URETRAL|URETAL|URETHRAL|ENDOCERVICAL|GORGE|NASAL)|PRELEVEMENT \(|PRELEMENT VAGINAL|\bPUS\b|\bPLUS \(RECHERCHE|GERMES?\b|SECRETIONS|EXPECTORATION|COMPTE D.?ADDIS|ANTIGENES? (BACTERIENS|SOLUBLES)|CHLAMYDIA TRACHOMATIS|RECHERCHE (DE |DES )?CHLAMYD|MYCOPLASM|GONOCOQ|STREPTOCOQUE|STAPHYLOCOQUE|TUBERCUL|ZIEHL|\bGRAM\b|LATEX|HELICOBACTER.*SELLES|CLOSTRIDIUM|TOXINE|^(GORGE|NEZ|PLAIE|SEROSITE)$|ŒIL|\bOEIL\b/ },

    // --- Parasitologie / mycologie (avant immunologie pour les selles) ---
    { famille: "PARASITOLOGIE", motif: /SELLES|COPROLOGIE|PARASITOLOG|PARASITES?\b|GOUTTE EPAISSE|\(GE\)|PLASMODIUM|\bQBC\b|TRYPANO|MICROFILAIRE|FILAIRE|SCOTC?H|MYCOLOG|CRYPTOCOQ|SNIP|\bKOP\b|TRANSIT DIGESTIF|LEISHMANI|OEUFS|KYSTE|AMIBE(?!NNE)|TRICHOMONAS|FROTTIS SANGUIN.*PALU|TDR PALU|PALUDISME \(TDR|BILHARZ.*URIN|RECHERCHE DE BIHARZ|FECALO|SANG DANS LES|MUCUS/ },

    // --- Immunologie / sérologie ---
    { famille: "IMMUNOLOGIE", motif: /SEROLOG|SERODIAGNOSTI|ANTICORPS|\bAC\b|\bAC |ANTI-|ANTI [A-Z]|WIDAL|\bTPHA\b|\bVDRL\b|\bRPR\b|ASLO|STREPTO|STAPHYLOLISINE|STAPHYLOLYSINE|\bIG ?[GAMED]\b|\bIGG|\bIGM|WESTERN BLOT|\bHIV|\bVIH|HTLV|HEPATITE|\bAG ?HBS|\bHBS|\bHBC|\bHBE|\bHCV|\bHAV|\bHVB|\bHVC|\bAG DELTA|TOXOPLASM|RUBEOL|CMV|CYTOMEGALO|HERPES|EPSTEIN|\bEBV\b|\bMNI\b|MINI TEST|BUNNEL|BRUCELL|WRIGHT|RHUMATO|WAALER|LATEX RF|FACTEUR RHUMATO|COMPLEMENT|\bC3C?\b|\bC4\b|ALLERG|IMMUNOFIX|IMMUNOELECTRO|IMMUNOFLUORESCENCE|CRYOGLOBUL|CHAINES LEGERES|CHLAMYD|SYPHILI|PALUDISME|DENGUE|CHIKUNG|FIEVRE|COVID|SARS|ANTIGENE P24|P24|ASK\b|DRNASE|DNASE|STREPTOKINASE|TEST D.?EMMEL|INTRADERMO|\bIDR\b|AMIBIASE|AMYBIASE|BILHARZIOSE|DISTOMATOSE|HYDATIDOSE|ECHINOCOC/ },

    // --- Hématologie / hémostase / immuno-hématologie ---
    { famille: "HEMATOLOGIE", motif: /NUMERATION|FORMULE SANGUINE|\bNFS\b|HEMOGRAMME|PLAQUETTE|RETICULOCYTE|SEDIMENTATION|\bVS\b|GROUPE|RHESUS|PHENOTYP|CO?COMBS|AGGLUTININES|ANTICORPS IRREGULIERS|\bRAI\b|COMPATIBILITE|COMPTABILITE PRETRANSFUSION|HEMATIES|FALCIFORMATION|DREPANOCYT|KLEIHAUER|HEINZ|HARGRAVES|MYELOGRAMME|MYOLOGRAMME|MYOLEGRAMME|ADENOGRAMME|FROTTIS SANGUIN|LYMPHOCYTES?|CD4|GLOBULES (BLANCS|ROUGES)|HEMOGLOBINE(?! GLYQ| GLYC)|ELECTROPHORESE DE L.?HEMOGLOBINE|TAUX DE PROTHROMBINE|PROTHROMBINE|\bTP\b|\bTQ\b|\bINR\b|CEPHALINE|\bTCA\b|\bTCK\b|FIBRINOGENE|FIBRINE|D.?DIMERE|\bPDF\b|THROMBINE|REPTILASE|HEPARINE|ANTITHROMBINE|FACTEURS? (DE COAGULATION|SOLUBLES|\(|V|VII|VIII|IX)|COFACTEURS|SAIGNEMENT|COAGULATION|HOWELL|PYRUVATE KINASE|\bG6(PDH?)?\b|GLUCOSE.?6.?P|HEMATOCRITE|\bHB\b(?! ?A1C)/ },

    // --- Biochimie urinaire (avant hormones : β-HCG / cortisol urinaires) ---
    { famille: "BIOCHIMIE URINAIRE", motif: /URIN|URINES|\b24 ?H|MICRO ?ALBUMIN|ALBUMINURIE|PROTEINURIE|GLYCOSURIE|CORPS CETONIQUES|ACETONE|BENCES? ?.?JONES|\bPH\b|RECHERCHE DES SUCRES|BANDELETTE|DENSITE|NITRITES|PIGMENTS|SELS BILIAIRES|UROBILINOGEN|ACIDE VANILMANDELIQUE|\bVMA\b|DROGUE|CANNABIS|TOXIQUES?|COCAINE|OPIACE|RESERVE ALCALINE|CO2 TOTAL/ },

    // --- Hormones / marqueurs ---
    { famille: "HORMONES", motif: /\bTSH|\bT3\b|\bT4\b|F\.?T3|F\.?T4|THYRO|TYROGLOBULINE|\bTBG\b|CALCITONINE|PARATHORMONE|\bPTH\b|PIH INTACT|\bFSH\b|\bLH\b|OESTR|ESTR|PROGESTERONE|17 ?OH|170H|TESTOSTERONE|PROLACTINE|CORTISOL|CORTISONE|CORT?ICOSTERONE|PREGNAN|ALDOSTERONE|RENINE|\bACTH\b|\bSTH\b|CROISSANCE|\bGH\b|IGF|INSULINE|PEPTIDE C|\bHCG|BETA.?HCG|GROSSESSE|TRISOMIE|\bAMH\b|ERYTHROPO|ERYTHROPROTEINE|\bADH\b|VASOPRESSINE|DHEA|DH A\b|ANDROST|\bSHBG\b|HORMONE|\bPSA\b|\bACE\b|ANTIGENE CARCINO|\bCA ?\d|\bCA ?(15|19|125|72)|ALPHA.?FOETO|\bAFP\b|MARQUEUR|PROBNP|\bBNP\b|TROPONINE|PROCALCITONINE|SEROTONINE/ },

    // --- Biochimie sanguine (repli des analytes sanguins, dosages de médicaments) ---
    { famille: "BIOCHIMIE SANGUINE", motif: /GLYC|GLICEMIE|GLUCOSE|HGPO|O.?SULLIVAN|FRUCTOSAMINE|HB ?A1C|GLYQUEE|GLYCOSYL|UREE|CREATIN|ACIDE URIQUE|URICEMIE|CHOLESTEROL|\bHDL|\bLDL|VLDL|TRIGLYCERID|LIPID|\bLP ?\(A\)|APOLIPO|\bAPO [AB]|BILIRUBINE|TRANSAMINASE|\bTGO|\bTGP|\bASAT|\bALAT|PHOSPHATASE|PHOSTASE|PHSOPHATASE|\bPAL\b|GAMMA|\bGGT|AMYLASE|L[IY]PASE|\bLDH|HBDH|\bCPK|\bCK|CREATINE KINASE|ALDOLASE|ENZYMES? (MUSCULAIRES|DE CONVERSION)|MYOGLOBINE|CHOLINE? ?ESTERASE|PROTIDOGRAMME|FERR?ITINE|TRANSFERR?INE|\bFER\b|SIDEREMIE|CAPACITE.*FIXATION|\bCRP|PROTEINE C REACTIVE|PROTEINES?( TOTALES)?$|PROFIL PROTEIQUE|HAPTOGLOBINE|OROSOMUCOIDE|ANTITRYPSINE|MICRO?L?GLOBULINE|MICROLOBULINE|CERU[LR]OPLASMINE|FIBROTEST|PROTIDES|PROTIDEMIE|ALBUMINE|IONOGRAMME|SODIUM|POTASSIUM|CHLORE|CHLORURE|CALCIUM|CALCEMIE|MAGNESI|PHOSPHORE|PHOSPHATE|BICARBONATE|\bGAZ\b|LACTATE|ACIDE LACTIQUE|AMMONI|OSMOLARITE|ELECTROPHORESE|ACIDE FOLIQUE|FOLATE|VITAMINE|\bB12\b|CUIVRE|ZINC|LITHIUM|DIGOXINE|THEOPH[YI]LL?INE|PHENOBARBITAL|PHEN[IY]TOINE|CARBAMAZEPINE|ACIDE VALPROIQUE|CICLOSPORINE|METHOTREXATE|CAFEINE|IN?ONIAZIDE|\bINH\b|ALCOOL|DOSAGE|AZOTE|RIVALTA|CHIMIE|LCR|LIQUIDE|PLEURAL|ASCITE|SYNOVIAL|BILAN (LIPIDIQUE|HEPATIQUE|RENAL|MARTIAL|PHOSPHO)|SUCRE/ },
];

// Désignation de famille normalisée (accents, casse, espaces, ponctuation).
export function normaliserFamille(designation: string): string {
    return normalizeText(designation)
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, " ")
        .trim();
}

// Clé de comparaison d'un acte : majuscules sans accents.
export function cleActe(designation: string | undefined): string {
    return normalizeText(designation || "").toUpperCase().replace(/\s+/g, " ");
}

// Famille par défaut d'une désignation d'acte (undefined si non classé).
export function famillePourActe(designation: string | undefined): string | undefined {
    const cle = cleActe(designation);
    if (!cle) return undefined;
    return REGLES_FAMILLES.find((r) => r.motif.test(cle))?.famille;
}

// Entrée du référentiel correspondant à une désignation existante (nom ou alias).
export function familleDefautPour(designation: string): FamilleActeDefaut | undefined {
    const n = normaliserFamille(designation);
    return FAMILLES_DEFAUT.find(
        (f) => normaliserFamille(f.description) === n || f.alias.some((a) => normaliserFamille(a) === n)
    );
}

export function estActeBiologie(lettreCle: string | undefined): boolean {
    return (lettreCle || "").trim().toUpperCase() === "B";
}

export interface PlanFamillesDefaut {
    aCreer: string[];
    aRenommer: { _id: string; avant: string; apres: string }[];
    affectations: { acteId: string; designation: string; familleCible: string; familleActuelle?: string; ordre: number; type: "ajout" | "deplacement" }[];
    nonClasses: string[];
    parFamille: { famille: string; ajoutes: number; deplaces: number; total: number }[];
    actesB: number;
}

// Calcule les familles à créer/renommer et les rattachements d'actes B sans
// rien écrire : les familles personnalisées ne sont jamais touchées, les actes
// déjà dans la bonne famille standard sont conservés (leur ordre maximal sert
// de base au séquencement des nouveaux).
export function planifierFamillesDefaut(
    familles: { _id: string; Description: string }[],
    actes: { _id: string; designationacte: string; lettreCle?: string; IDFAMILLE_ACTE_BIOLOGIE?: string | null; ORdonnacementAffichage?: number }[],
    options: { reclasser: boolean }
): PlanFamillesDefaut {
    const familleParId = new Map(familles.map((f) => [String(f._id), f]));
    const standardParDesc = new Map<string, { _id: string; Description: string }>();
    const aCreer: string[] = [];
    const aRenommer: { _id: string; avant: string; apres: string }[] = [];
    for (const def of FAMILLES_DEFAUT) {
        const existante = familles.find((f) => familleDefautPour(f.Description || "") === def);
        if (!existante) {
            aCreer.push(def.description);
            continue;
        }
        standardParDesc.set(def.description, { _id: String(existante._id), Description: existante.Description });
        if (existante.Description !== def.description) {
            aRenommer.push({ _id: String(existante._id), avant: existante.Description, apres: def.description });
        }
    }
    // id de famille reconnue (nom canonique ou alias) -> description canonique.
    const standardParId = new Map<string, string>();
    for (const f of familles) {
        const def = familleDefautPour(f.Description || "");
        if (def && !standardParId.has(String(f._id))) standardParId.set(String(f._id), def.description);
    }

    const plan: PlanFamillesDefaut = { aCreer, aRenommer, affectations: [], nonClasses: [], parFamille: [], actesB: 0 };
    // Description canonique -> ordre max / nombre d'actes B restant dans la famille.
    const ordreMaxRestant = new Map<string, number>();
    const restants = new Map<string, number>();
    const enAttente: { acte: (typeof actes)[number]; desc: string; type: "ajout" | "deplacement"; familleActuelle?: string }[] = [];

    for (const acte of actes) {
        if (!estActeBiologie(acte.lettreCle)) continue;
        plan.actesB++;
        const desc = famillePourActe(acte.designationacte);
        if (!desc) {
            plan.nonClasses.push(acte.designationacte || "");
            continue;
        }
        const cible = standardParDesc.get(desc);
        const actuelleId = acte.IDFAMILLE_ACTE_BIOLOGIE ? String(acte.IDFAMILLE_ACTE_BIOLOGIE) : "";
        const actuelle = actuelleId ? familleParId.get(actuelleId) : undefined;
        if (actuelle && cible && actuelleId === cible._id) {
            ordreMaxRestant.set(desc, Math.max(ordreMaxRestant.get(desc) || 0, acte.ORdonnacementAffichage || 0));
            restants.set(desc, (restants.get(desc) || 0) + 1);
            continue;
        }
        if (actuelle && standardParId.has(actuelleId)) {
            // Famille standard différente : déplacement seulement si reclasser.
            if (!options.reclasser) {
                const descReste = standardParId.get(actuelleId)!;
                ordreMaxRestant.set(descReste, Math.max(ordreMaxRestant.get(descReste) || 0, acte.ORdonnacementAffichage || 0));
                restants.set(descReste, (restants.get(descReste) || 0) + 1);
                continue;
            }
            enAttente.push({ acte, desc, type: "deplacement", familleActuelle: actuelle.Description });
            continue;
        }
        if (actuelle) continue; // famille personnalisée : ne jamais toucher.
        enAttente.push({ acte, desc, type: "ajout" });
    }

    const parFamille = new Map<string, { famille: string; ajoutes: number; deplaces: number; total: number }>();
    const parCible = new Map<string, typeof enAttente>();
    for (const e of enAttente) {
        const liste = parCible.get(e.desc) || [];
        liste.push(e);
        parCible.set(e.desc, liste);
    }
    for (const [desc, liste] of parCible) {
        liste.sort((a, b) => (a.acte.designationacte || "").localeCompare(b.acte.designationacte || "", "fr"));
        let ordre = Math.max(ordreMaxRestant.get(desc) || 0, 0);
        for (const e of liste) {
            ordre++;
            plan.affectations.push({
                acteId: String(e.acte._id),
                designation: e.acte.designationacte || "",
                familleCible: desc,
                familleActuelle: e.familleActuelle,
                ordre,
                type: e.type,
            });
            const entree = parFamille.get(desc) || { famille: desc, ajoutes: 0, deplaces: 0, total: 0 };
            if (e.type === "ajout") entree.ajoutes++; else entree.deplaces++;
            parFamille.set(desc, entree);
        }
    }
    for (const def of FAMILLES_DEFAUT) {
        const total = restants.get(def.description) || 0;
        const entree = parFamille.get(def.description);
        if (entree) entree.total = total + entree.ajoutes + entree.deplaces;
        else if (total > 0) parFamille.set(def.description, { famille: def.description, ajoutes: 0, deplaces: 0, total });
    }
    plan.parFamille = FAMILLES_DEFAUT.map((d) => parFamille.get(d.description)).filter(
        (e): e is NonNullable<typeof e> => !!e
    );
    return plan;
}

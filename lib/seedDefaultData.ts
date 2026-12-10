import { Connection } from "mongoose";
import { getTenantModel } from "./tenantModels";

export interface SeedResult {
  model: string;
  copied: number;
  error?: string;
}

// Données par défaut injectées si la collection est vide,
// équivalent WinDev : "SI HNbEnr(Table)=0 ALORS ... HAjoute(...)"

const now = new Date();
const heureActuelle = `${String(now.getHours()).padStart(2, "0")}:${String(
  now.getMinutes()
).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;

const DEFAULT_PARAMETRE_CRENDU = [
  {
    LettreCle: "Z",
    Date: now,
    HeureAjoute: heureActuelle,
    AjouterPar: "Admin",
  },
  {
    LettreCle: "KC",
    Date: now,
    HeureAjoute: heureActuelle,
    AjouterPar: "Admin",
  },
    {
    LettreCle: "K",
    Date: now,
    HeureAjoute: heureActuelle,
    AjouterPar: "Admin",
  },
];

const DEFAULT_PARAMETRE_NFS = [
  { PARAMETRE: "WBC", DESCRIPTION: "GLOBULES BLANCS (GB)" },
  { PARAMETRE: "RBC", DESCRIPTION: "GLOBULES ROUGES (GR)" },
  { PARAMETRE: "HGB", DESCRIPTION: "Hémoglobine (HB)" },
  { PARAMETRE: "HCT", DESCRIPTION: "Hématocrite" },
  { PARAMETRE: "MCV", DESCRIPTION: "VGM" },
  { PARAMETRE: "MCH", DESCRIPTION: "TCMH" },
  { PARAMETRE: "MCHC", DESCRIPTION: "CCMH" },
  { PARAMETRE: "PLT", DESCRIPTION: "PLAQUETTES" },
  { PARAMETRE: "NEU%", DESCRIPTION: "Polynucléaires neutrophiles" },
  { PARAMETRE: "NEU#", DESCRIPTION: "Polynucléaires neutrophiles" },
  { PARAMETRE: "LYM%", DESCRIPTION: "Lymphocytes" },
  { PARAMETRE: "LYM#", DESCRIPTION: "Lymphocytes" },
  { PARAMETRE: "MON%", DESCRIPTION: "Monocytes" },
  { PARAMETRE: "MON#", DESCRIPTION: "Monocytes" },
  { PARAMETRE: "EOS%", DESCRIPTION: "Polynucléaires éosinophiles" },
  { PARAMETRE: "EOS#", DESCRIPTION: "Polynucléaires éosinophiles" },
  { PARAMETRE: "BAS%", DESCRIPTION: "Polynucléaires Basophiles" },
  { PARAMETRE: "BAS#", DESCRIPTION: "Polynucléaires Basophiles" },
  { PARAMETRE: "ALY#", DESCRIPTION: "Lymphocytes atypiques (nombre)" },
  { PARAMETRE: "ALY%", DESCRIPTION: "Lymphocytes atypiques (%)" },
  { PARAMETRE: "LIC#", DESCRIPTION: "Grandes cellules immatures (nombre)" },
  { PARAMETRE: "LIC%", DESCRIPTION: "Grandes cellules immatures (%)" },
  { PARAMETRE: "RDW-CV", DESCRIPTION: "RDW-CV (distribution érythrocytaire)" },
  { PARAMETRE: "RDW-SD", DESCRIPTION: "RDW-SD" },
  { PARAMETRE: "MPV", DESCRIPTION: "VPM (volume plaquettaire moyen)" },
  { PARAMETRE: "PDW", DESCRIPTION: "IDP (distribution plaquettaire)" },
  { PARAMETRE: "PCT", DESCRIPTION: "Plaquettocrite" },
  { PARAMETRE: "P-LCR", DESCRIPTION: "Taux de grandes plaquettes" },
  { PARAMETRE: "P-LCC", DESCRIPTION: "Grandes plaquettes (nombre)" },
];

const DEFAULT_ASSURANCES = [
  {
    designationassurance: "NON ASSURE",
    codeassurance: "NON-ASSURE",
    telephone: "",
    email: "",
    NCC: "",
  },
];

const DEFAULT_OPERATIONS = [
  {
    Libeleo: "Paiement Honoraire",
    TYPEOP: "Sortie de caisse",
  },
];

const DEFAULT_TYPES_ACTE = [
  { Designation: "EXAMEN BIOLOGIQUE" },
  { Designation: "ACTE DE RADIOLOGIE" },
  { Designation: "HOSPITALISATION" },
  { Designation: "ACTE DE CHIRURGIE" },
  { Designation: "ACTE DE BIOPSIE" },
  { Designation: "ACCOUCHEMENT" },
  { Designation: "MATERNITE" },
  { Designation: "ACTES SPECIALISES" },
  { Designation: "AUXILIAIRES MEDICAUX" },
  { Designation: "HONORAIRES MEDICAUX" },
  { Designation: "PEDIATRIE /NEONAT" },
  { Designation: "TRAITEMENT PREVENTIF" },
  { Designation: "REANIMATION" },
  { Designation: "DENTISTERIE" },
  { Designation: "OPHTALMOLOGIE" },
  { Designation: "TRANSPORT MEDICALISE" },
  { Designation: "EXPLORATIONS FONCTIONNELLES" },
];

const DEFAULT_MODES_PAIEMENT = [
  { Modepaiement: "Espèce" },
  { Modepaiement: "Chèque" },
  { Modepaiement: "Carte de crédit" },
  { Modepaiement: "Caution" },
];

// Actes dentaires par défaut (module Cabinet dentaire).
// lettreCle "D" : comme les autres lettres de nomenclature, le prix se
// paramètre en masse via ModifieParLettreCle — ici prix 0 = à tarifer.
const DEFAULT_ACTES_DENTAIRES = [
  { designationacte: "Consultation dentaire" },
  { designationacte: "Détartrage complet (2 arcades)" },
  { designationacte: "Détartrage (1 arcade)" },
  { designationacte: "Polissage" },
  { designationacte: "Traitement de carie - composite 1 face" },
  { designationacte: "Traitement de carie - composite 2 faces" },
  { designationacte: "Traitement de carie - composite 3 faces" },
  { designationacte: "Amalgame" },
  { designationacte: "Extraction dentaire simple" },
  { designationacte: "Extraction chirurgicale" },
  { designationacte: "Extraction de dent de sagesse" },
  { designationacte: "Dévitalisation dent monoradiculée" },
  { designationacte: "Dévitalisation dent pluriradiculée" },
  { designationacte: "Couronne céramo-métallique" },
  { designationacte: "Couronne céramique" },
  { designationacte: "Inlay / Onlay" },
  { designationacte: "Bridge" },
  { designationacte: "Prothèse partielle" },
  { designationacte: "Prothèse complète (dentier)" },
  { designationacte: "Implant dentaire" },
  { designationacte: "Traitement gingival / parodontal" },
  { designationacte: "Radiographie rétro-alvéolaire" },
];

interface DefaultSeedConfig {
  modelName: string;
  docs: Record<string, unknown>[];
}

const DEFAULT_MODELS: DefaultSeedConfig[] = [
  { modelName: "ParametreCRendu", docs: DEFAULT_PARAMETRE_CRENDU },
  { modelName: "ParametreNfs", docs: DEFAULT_PARAMETRE_NFS },
  { modelName: "Assurance", docs: DEFAULT_ASSURANCES },
  { modelName: "Operation", docs: DEFAULT_OPERATIONS },
  { modelName: "TypeActe", docs: DEFAULT_TYPES_ACTE },
  { modelName: "ModeDePaiement", docs: DEFAULT_MODES_PAIEMENT },
];

/**
 * Injecte les données par défaut (style WinDev "ajoute si vide")
 * dans la connexion fournie (principale ou tenant).
 * Vérifie uniquement le compte sans mapping de champs : les noms de champs
 * utilisés sont ceux définis dans les modèles Mongoose.
 */
export async function seedDefaultDataForConnection(
  connection: Connection
): Promise<SeedResult[]> {
  const results: SeedResult[] = [];

  for (const { modelName, docs } of DEFAULT_MODELS) {
    try {
      const Model = getTenantModel(connection, modelName);
      const count = await Model.countDocuments();

      if (count === 0) {
        const insertedDocs = await Model.insertMany(docs, { ordered: false });
        results.push({ model: modelName, copied: insertedDocs.length });
      } else {
        results.push({ model: modelName, copied: 0 });
      }
    } catch (error) {
      console.error(`Erreur seed par défaut pour ${modelName}:`, error);
      results.push({
        model: modelName,
        copied: 0,
        error: error instanceof Error ? error.message : "Erreur inconnue",
      });
    }
  }

  results.push(await seedActesDentaires(connection));

  return results;
}

/**
 * Insère les actes dentaires types "ajoute si absent" (upsert par
 * designationacte, contrairement aux autres seeds « collection vide »).
 * Résout ou crée le TypeActe DENTISTERIE. N'écrase jamais un acte existant.
 */
export async function seedActesDentaires(
  connection: Connection
): Promise<SeedResult> {
  try {
    const TypeActe = getTenantModel<any>(connection, "TypeActe");
    const ActeClinique = getTenantModel<any>(connection, "ActeClinique");

    let typeDentisterie: any = await TypeActe.findOne({ Designation: "DENTISTERIE" }).lean();
    if (!typeDentisterie) {
      typeDentisterie = await TypeActe.create({ Designation: "DENTISTERIE" });
    }

    let inserted = 0;
    for (const acte of DEFAULT_ACTES_DENTAIRES) {
      const res = await ActeClinique.updateOne(
        { designationacte: acte.designationacte },
        {
          $setOnInsert: {
            ...acte,
            lettreCle: "D",
            coefficient: 1,
            prixClinique: 0,
            IDTYPE_ACTE: typeDentisterie._id,
            TYPEACTE: "DENTISTERIE",
          },
        },
        { upsert: true }
      );
      inserted += res.upsertedCount;
    }
    return { model: "ActeClinique (dentaire)", copied: inserted };
  } catch (error) {
    console.error("Erreur seed actes dentaires:", error);
    return {
      model: "ActeClinique (dentaire)",
      copied: 0,
      error: error instanceof Error ? error.message : "Erreur inconnue",
    };
  }
}

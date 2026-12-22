import { normalizeText } from "@/lib/searchText";

export interface PlageParametre {
  min?: number;
  max?: number;
}

/**
 * Paramètre biologique par défaut (issu du paramétrage NFS / hématologie).
 * - `code` : code automate, aussi utilisé comme ParamAbrege.
 * - `description` : libellé mappé dans la table ParametreNfs (import automate).
 * - `designationActe` : libellé affiché dans la fiche acte / la grille de
 *   saisie des résultats. Il diffère de `description` quand deux codes
 *   partagent la même description (ex. NEU% / NEU#) pour éviter les
 *   collisions : la saisie des résultats retrouve chaque paramètre par sa
 *   désignation.
 * - `normale` sert de repli pour toutes les catégories non précisées.
 */
export interface ParametreBiologieDefaut {
  code: string;
  description: string;
  designationActe: string;
  unite: string;
  normale: PlageParametre;
  homme?: PlageParametre;
  femme?: PlageParametre;
  enfant?: PlageParametre;
  nouveauNe?: PlageParametre;
}

const D = (
  code: string,
  description: string,
  unite: string,
  normale: PlageParametre,
  extra: Partial<Omit<ParametreBiologieDefaut, "code" | "description" | "unite" | "normale">> = {}
): ParametreBiologieDefaut => ({
  code,
  description,
  designationActe: description,
  unite,
  normale,
  ...extra,
});

export const PARAMETRES_BIOLOGIE_DEFAUT: ParametreBiologieDefaut[] = [
  D("WBC", "GLOBULES BLANCS (GB)", "10³/mm³", { min: 4, max: 10 }, {
    enfant: { min: 4.5, max: 13.5 }, nouveauNe: { min: 10, max: 25 },
  }),
  D("RBC", "GLOBULES ROUGES (GR)", "10⁶/mm³", { min: 4, max: 6 }, {
    homme: { min: 4.5, max: 6 }, femme: { min: 4, max: 5.4 },
    enfant: { min: 3.6, max: 5.1 }, nouveauNe: { min: 5, max: 6.2 },
  }),
  D("HGB", "Hémoglobine (HB)", "g/dl", { min: 12, max: 18 }, {
    homme: { min: 13, max: 18 }, femme: { min: 12, max: 16 },
    enfant: { min: 12, max: 16 }, nouveauNe: { min: 14, max: 20 },
  }),
  D("HCT", "Hématocrite", "%", { min: 37, max: 54 }, {
    homme: { min: 40, max: 54 }, femme: { min: 37, max: 47 },
    enfant: { min: 35, max: 40 }, nouveauNe: { min: 44, max: 64 },
  }),
  D("MCV", "VGM", "Fl", { min: 83, max: 95 }, {
    nouveauNe: { min: 100, max: 110 },
  }),
  D("MCH", "TCMH", "pg", { min: 27, max: 32 }),
  D("MCHC", "CCMH", "g/dl", { min: 32, max: 36 }),
  D("PLT", "PLAQUETTES", "10³/mm³", { min: 150, max: 400 }),
  D("NEU%", "Polynucléaires neutrophiles", "%", { min: 40, max: 70 }, {
    designationActe: "Polynucléaires neutrophiles (%)",
    enfant: { min: 30, max: 60 }, nouveauNe: { min: 30, max: 60 },
  }),
  D("NEU#", "Polynucléaires neutrophiles", "10³/mm³", { min: 2, max: 7 }, {
    designationActe: "Polynucléaires neutrophiles (valeur absolue)",
    enfant: { min: 1.5, max: 8 }, nouveauNe: { min: 5, max: 15 },
  }),
  D("LYM%", "Lymphocytes", "%", { min: 20, max: 40 }, {
    designationActe: "Lymphocytes (%)",
    enfant: { min: 45, max: 60 }, nouveauNe: { min: 20, max: 45 },
  }),
  D("LYM#", "Lymphocytes", "10³/mm³", { min: 1, max: 3.5 }, {
    designationActe: "Lymphocytes (valeur absolue)",
    enfant: { min: 1.5, max: 7 }, nouveauNe: { min: 3, max: 8 },
  }),
  D("MON%", "Monocytes", "%", { min: 2, max: 10 }, {
    designationActe: "Monocytes (%)", nouveauNe: { min: 3, max: 12 },
  }),
  D("MON#", "Monocytes", "10³/mm³", { min: 0.2, max: 1 }, {
    designationActe: "Monocytes (valeur absolue)",
  }),
  D("EOS%", "Polynucléaires éosinophiles", "%", { min: 1, max: 4 }, {
    designationActe: "Polynucléaires éosinophiles (%)",
  }),
  D("EOS#", "Polynucléaires éosinophiles", "10³/mm³", { min: 0.02, max: 0.5 }, {
    designationActe: "Polynucléaires éosinophiles (valeur absolue)",
  }),
  D("BAS%", "Polynucléaires Basophiles", "%", { min: 0, max: 1 }, {
    designationActe: "Polynucléaires basophiles (%)",
  }),
  D("BAS#", "Polynucléaires Basophiles", "10³/mm³", { min: 0, max: 0.1 }, {
    designationActe: "Polynucléaires basophiles (valeur absolue)",
  }),
  D("ALY#", "Lymphocytes atypiques (nombre)", "10³/mm³", { min: 0, max: 0.2 }, {
    designationActe: "Lymphocytes atypiques (valeur absolue)",
  }),
  D("ALY%", "Lymphocytes atypiques (%)", "%", { min: 0, max: 2 }, {
    designationActe: "Lymphocytes atypiques (%)",
  }),
  D("LIC#", "Grandes cellules immatures (nombre)", "10³/mm³", { min: 0, max: 0.2 }, {
    designationActe: "Grandes cellules immatures (valeur absolue)",
  }),
  D("LIC%", "Grandes cellules immatures (%)", "%", { min: 0, max: 2 }, {
    designationActe: "Grandes cellules immatures (%)",
  }),
  D("RDW-CV", "RDW-CV (distribution érythrocytaire)", "%", { min: 11.5, max: 14.5 }, {
    designationActe: "RDW-CV",
  }),
  D("RDW-SD", "RDW-SD", "fL", { min: 37, max: 54 }),
  D("MPV", "VPM (volume plaquettaire moyen)", "fL", { min: 7.5, max: 11.5 }, {
    designationActe: "VPM",
  }),
  D("PDW", "IDP (distribution plaquettaire)", "fL", { min: 9, max: 17 }, {
    designationActe: "IDP",
  }),
  D("PCT", "Plaquettocrite", "%", { min: 0.15, max: 0.5 }),
  D("P-LCR", "Taux de grandes plaquettes", "%", { min: 13, max: 43 }, {
    designationActe: "P-LCR",
  }),
  D("P-LCC", "Grandes plaquettes (nombre)", "10³/mm³", { min: 30, max: 90 }, {
    designationActe: "P-LCC",
  }),
];

export function plageTexte(plage: PlageParametre | undefined, unite: string): string {
  if (!plage || plage.min === undefined || plage.max === undefined) return "";
  return `${plage.min}-${plage.max} ${unite}`.trim();
}

const plage = (d: ParametreBiologieDefaut, p?: PlageParametre) => p ?? d.normale;

/**
 * Document complet à écrire dans ParamLabo / ActeParamLabo pour un paramètre
 * par défaut (unités et plages de référence incluses).
 */
export function champsParametreDefaut(d: ParametreBiologieDefaut) {
  const h = plage(d, d.homme);
  const f = plage(d, d.femme);
  const e = plage(d, d.enfant);
  const n = plage(d, d.nouveauNe);
  return {
    Param_designation: d.designationActe,
    ParamAbrege: d.code,
    "UnitéParam": d.unite,
    ValeurNormale: plageTexte(d.normale, d.unite),
    ValeurMinNormale: d.normale.min ?? 0,
    ValeurMaxNormale: d.normale.max ?? 0,
    PlageMinHomme: h.min,
    PlageMaxHomme: h.max,
    PlageMinMaxHomme: plageTexte(h, d.unite),
    PLageMinFemme: f.min,
    PlageMaxFemme: f.max,
    PlageMinMaxFemme: plageTexte(f, d.unite),
    PlageMinEnfant: e.min,
    PlageMaxEnfant: e.max,
    PlageMinMaxEnfant: plageTexte(e, d.unite),
    PlageRefMinNe: n.min,
    "PlageRefMaxNé": n.max,
    "PlageMinMaxNé": plageTexte(n, d.unite),
    TypeTexte: false,
  };
}

/**
 * Retire le formatage d'une désignation avant comparaison : balises HTML
 * (`<b>…</b>`), entités (`&eacute;`, `&nbsp;`) et contrôles RTF
 * (`{\rtf1 …}`, `\b`, `\par`). Certaines désignations importées depuis
 * WinDev ou saisies via l'éditeur RTF portent ce marquage ; la valeur
 * stockée n'est jamais modifiée, il ne sert qu'au rapprochement.
 */
const texteSansMarquage = (v: unknown) =>
  String(v ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&[a-zA-Z]+;?|&#\d+;?/g, " ")
    .replace(/\\'[0-9a-fA-F]{2}/g, " ")
    .replace(/\\[a-zA-Z]+-?\d*\s?|[{}\\]/g, " ");

/** Normalisation commune pour repérer un paramètre existant. */
export const cleParametre = (v: unknown) => normalizeText(texteSansMarquage(v));

/**
 * Clé de rapprochement souple d'une désignation : sans accents, sans
 * parenthèses ni ponctuation finale, et sans pluriel (« globules rouges » et
 * « Globules rouge » donnent la même clé). Évite de créer des doublons
 * sémantiques quand l'acte possède déjà le paramètre sous une écriture
 * légèrement différente.
 */
const cleDesignationSouple = (v: unknown) =>
  cleParametre(v)
    .replace(/\([^)]*\)/g, "")
    .replace(/[%#]/g, "")
    .replace(/[\s:;,.-]+$/, "")
    .split(/\s+/)
    .map((mot) => mot.replace(/s$/, ""))
    .join(" ");

/**
 * Variante (% vs valeur absolue) portée par une désignation : « NEU% » et
 * « NEU# » partagent la même base « polynucléaires neutrophiles », seul ce
 * marqueur les distingue.
 */
const varianteDesignation = (v: unknown): "" | "pct" | "abs" => {
  const t = cleParametre(v);
  if (t.includes("%")) return "pct";
  if (t.includes("#") || /valeur absolue|nombre/.test(t)) return "abs";
  return "";
};

const variantesCompatibles = (
  varianteLigne: string,
  ...variantesDefaut: string[]
) => varianteLigne === "" || variantesDefaut.includes(varianteLigne);

const codesDefaut = new Set(PARAMETRES_BIOLOGIE_DEFAUT.map((p) => cleParametre(p.code)));

/** Vrai si la ligne (paramètre existant ou entrée catalogue) correspond au
 * paramètre par défaut `def`, code/abréviation d'abord puis désignation. */
export function ligneCorrespondAuDefaut(
  def: ParametreBiologieDefaut,
  ligne: { ParamAbrege?: string; Param_designation?: string }
): boolean {
  const codeCle = cleParametre(def.code);
  const abrege = cleParametre(ligne.ParamAbrege);

  // L'abréviation désigne explicitement un autre code du référentiel :
  // la ligne appartient à cet autre code (ex. "Polynucléaires neutrophiles"
  // abrégé "NEU%" n'est pas la ligne NEU#).
  if (abrege && codesDefaut.has(abrege) && abrege !== codeCle) return false;

  if (abrege === codeCle || cleParametre(ligne.Param_designation) === codeCle) {
    return true;
  }

  const des = cleParametre(ligne.Param_designation);
  if (des === cleParametre(def.designationActe) || des === cleParametre(def.description)) {
    return true;
  }

  const variante = varianteDesignation(ligne.Param_designation);
  const varianteDef = varianteDesignation(def.designationActe);
  const varianteDesc = varianteDesignation(def.description);
  const desSouple = cleDesignationSouple(ligne.Param_designation);
  const soupleDesignation = cleDesignationSouple(def.designationActe);
  const soupleDescription = cleDesignationSouple(def.description);

  return (
    (desSouple === soupleDesignation && variantesCompatibles(variante, varianteDef, varianteDesc)) ||
    (desSouple === soupleDescription && variantesCompatibles(variante, varianteDesc, varianteDef))
  );
}

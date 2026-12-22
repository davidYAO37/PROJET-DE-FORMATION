#!/usr/bin/env node
/**
 * Configure les liens acte -> ParamBiochimie (écran acteBiochimie) :
 * pour chaque acte B, relie les analytes du catalogue parambiochimies
 * (menu de l'automate biochimie) selon sa désignation.
 *
 * Usage :
 *   node scripts/parametres-biochimie-actes.cjs [--db bd_esaymed] [--dry-run] [--acte <id>]
 */
require('dotenv').config();
const { MongoClient, ObjectId } = require('mongodb');

const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const idxDb = args.indexOf('--db');
const DBNAME = idxDb >= 0 ? args[idxDb + 1] : (process.env.MONGO_DB || 'bd_esaymed');
const idxActe = args.indexOf('--acte');
const ACTE_ID = idxActe >= 0 ? args[idxActe + 1] : null;

// Règles ordonnées : premier motif gagnant. codes = [] => acte sans analyte automate.
const REGLES = [
  // --- Exclusions : pas d'analyte correspondant dans l'automate ---
  { motif: /ANTIGENE CA|CA ?15 ?3|CA ?19 ?9|CA ?12.?5/, codes: [] },
  { motif: /SEROLOGIE|ANTICORPS|AC ANTI|AG HB|ANTI-H/, codes: [] },
  // Sérologies/immunologie infectieuse sans le mot « SEROLOGIE » (IgG/IgM spécifiques)
  { motif: /RUBEOL|TOXOPLAS|HERP|HERETIQ|HERÉTIQ|HAV|HBC|HBE|HBS|HCV|HIV|VIH|CMV|CYTOMEG|CHLAM|FIEVRE|DELTA|EBV|PARVO|VARICEL|OREILLON|ROUGEOLE|DENGUE|ZIKA|CHIKUNG|BRUC|WIDAL|TPHA|VDRL|HELICO|SCHISTO|AMIBE|HYDAT|LEISHMAN|FILAR|TENIA|DISTOM|BILHARZ|TRICHOMON|LEGIONEL|COQUELUCHE|BORDETEL|BORREL|LEPTOSP|RICKETT|COXIELL|BARTONELL|YERSINI|HISTOPLAS|CRYPTOCOC|ASPERGILL|PNEUMOCYST|LYME|MONONUCLE|BUNNELL/, codes: [] },
  { motif: /IGE SPECIFIQUE|IGE SPÉCIFIQUE|ALLERG|IMMUNOELECTROPHORESE|IMMUNOÉLECTROPHORÈSE/, codes: [] },
  { motif: /ELECTROPHORESE/, codes: [] },
  { motif: /BENCES JONES/, codes: [] },
  { motif: /ACETONE/, codes: [] },
  { motif: /VLDL/, codes: [] },
  { motif: /CRP QUALITATIF/, codes: [] },

  // --- Combinaisons (bilan / panel) avant les analytes seuls ---
  { motif: /FER.*TRANSAMINASE.*FERRI/, codes: ['Fe', 'AST', 'ALT', 'FER'] },
  { motif: /METABOLISME DU FER/, codes: ['Fe', 'TRF', 'UIBC', 'FER'] },
  { motif: /CAPACITE.*FIXATION.*(COEFFICIENT|\+)|CAPACITE.*FIXATION$|CTFS|UIBC/, codes: ['UIBC'] },
  { motif: /TRANSAMINASES|TGO.*TGP|TGP.*TGO|ASAT.*ALAT|ALAT.*ASAT/, codes: ['AST', 'ALT'] },
  { motif: /LDH.*HDBH|HDBH.*LDH/, codes: ['LDH', 'a-HBDH'] },
  { motif: /HBDH/, codes: ['a-HBDH'] },
  { motif: /AMYLASE.*LIPASE|LIPASE.*AMYLASE/, codes: ['a-AMY', 'LIP'] },
  { motif: /BILAN LIPIDIQUE|DOSAGE DES LIPIDES/, codes: ['TC', 'HDL-C', 'LDL-C', 'TG'] },
  { motif: /CHOLESTEROL TOTAL.*HDL.*LDL.*LP|CHOL.*HDL.*LDL.*LP\(A\)/, codes: ['TC', 'HDL-C', 'LDL-C', 'Lp(a)'] },
  { motif: /HDL.*LDL|LDL.*HDL/, codes: ['HDL-C', 'LDL-C'] },
  { motif: /BILIRUBINE.*(DIRECTE.*(ET|\+).*INDIRECTE|TOTALE.*DIRECTE|DIRECTE.*TOTALE)/, codes: ['T-Bil-V', 'T-Bil-D II', 'D-Bil-V', 'D-bil-D'] },
  { motif: /SUCRE.*ALBUMINE.*MICROALBUMINE/, codes: ['Glu-H', 'Glu-G', 'MALB'] },
  { motif: /CHIMIE \(GLUCOSE, CHLORURE, PROTEINE\)/, codes: ['Glu-H', 'Glu-G', 'TPUC'] },
  { motif: /RIVALTA/, codes: ['TPUC', 'TC'] },
  { motif: /CYCLE GLYC|HGPO|HYPERGLYC|O.SULLIVAN/, codes: ['Glu-H', 'Glu-G'] },
  { motif: /CPK.*ABDOLASES.*LDH|\(CPK/, codes: ['CK-MB', 'LDH'] },

  // --- Analytes seuls (les plus spécifiques d'abord) ---
  { motif: /GLYQUEE|GLYCOSYL|HBA1C|HB ?A1C/, codes: ['HbA1c-1'] },
  { motif: /G6PD|GLUCOSE\s+6\s+P/, codes: ['G6PD'] },
  { motif: /TRIGLYCERID/, codes: ['TG'] },
  { motif: /GLYC|GLUCOSE|SUCRE/, codes: ['Glu-H', 'Glu-G'] },
  { motif: /CREATINE KINASE|CPK|\bCK\b/, codes: ['CK-MB'] },
  { motif: /CREATININE|CRÉATININE/, codes: ['CREA-J', 'CREA-S'] },
  { motif: /CLAIRANCE DE L.UREE/, codes: ['UREA'] },
  { motif: /UREE|URÉE/, codes: ['UREA'] },
  { motif: /ACIDE URIQUE|URICEMIE/, codes: ['UA'] },
  { motif: /\bLDL\b/, codes: ['LDL-C'] },
  { motif: /\bHDL\b/, codes: ['HDL-C'] },
  { motif: /CHOLESTEROL|CHOL\b/, codes: ['TC'] },
  { motif: /LP\(A\)|LIPOPROTEINE A/, codes: ['Lp(a)'] },
  { motif: /BILIRUBINE TOTALE/, codes: ['T-Bil-V', 'T-Bil-D II'] },
  { motif: /BILIRUBINE INDIRECTE/, codes: ['T-Bil-V', 'T-Bil-D II', 'D-Bil-V', 'D-bil-D'] },
  { motif: /BILIRUBINE DIRECTE/, codes: ['D-Bil-V', 'D-bil-D'] },
  { motif: /\bBILIRUBINE\b/, codes: ['T-Bil-V', 'T-Bil-D II'] },
  { motif: /\bTGO\b|\bASAT\b/, codes: ['AST'] },
  { motif: /\bTGP\b|\bALAT\b/, codes: ['ALT'] },
  { motif: /PHOSPHATASE ALCALINE|\bPAL\b/, codes: ['ALP'] },
  { motif: /GAMMA ?GT|GGT|GAMMAGLUTAMYL/, codes: ['y-GT'] },
  { motif: /AMYLASE/, codes: ['a-AMY'] },
  { motif: /LIPASE/, codes: ['LIP'] },
  { motif: /\bLDH\b|LACTATE DESHYDROGENASE|LACTICO/, codes: ['LDH'] },
  { motif: /FERRITINE|FERRINTINE/, codes: ['FER'] },
  { motif: /TRANSFERRINE/, codes: ['TRF'] },
  { motif: /\bFER\b|SIDEREMIE|IRON/, codes: ['Fe'] },
  { motif: /CRP|PROTEINE C REACTIVE/, codes: ['CRP II', 'FR-CRP', 'HS-CRP'] },
  { motif: /ASLO|ANTISTREPTOLYSINE/, codes: ['ASO II'] },
  { motif: /FACTEUR RHUMATOIDE|WAALER/, codes: ['RF II'] },
  { motif: /COMPLEMENT.*C3|\bC3\b/, codes: ['C3'] },
  { motif: /COMPLEMENT.*C4|\bC4\b/, codes: ['C4'] },
  { motif: /\bIGA\b|IMMUNOGLOBULINE A/, codes: ['IgA'] },
  { motif: /\bIGG\b|IMMUNOGLOBULINE G/, codes: ['IgG'] },
  { motif: /\bIGM\b|IMMUNOGLOBULINE M/, codes: ['IgM'] },
  { motif: /\bIGE\b|IMMUNOGLOBULINE E/, codes: ['IgE'] },
  { motif: /CALCIUM|\bCA\b/, codes: ['Ca'] },
  { motif: /MAGNESIUM|\bMG\b/, codes: ['Mg'] },
  { motif: /PHOSPHORE|PHOSPHORUS|PHOSPHATEMIE/, codes: ['P II'] },
  { motif: /SUCRE.*ALBUMINE|ALBUMINE.*SUCRE/, codes: ['Glu-H', 'Glu-G', 'ALB'] },
  { motif: /MICRO.?ALBUMIN/, codes: ['MALB'] },
  { motif: /PROTEINURIE|PROTEINORACHIE|PROTEINE.*(URINE|LCR)/, codes: ['TPUC'] },
  { motif: /PROTEINES|PROTIDES|PROTEINE.*TOTALE/, codes: ['TP', 'TP II'] },
  { motif: /ALBUMIN/, codes: ['ALB'] },
  { motif: /MYOGLOBINE/, codes: ['MYO'] },
  { motif: /D.?DIMERE/, codes: ['D-Dimer'] },
  { motif: /FRUCTOSAMINE/, codes: ['FUN'] },
  { motif: /APO ?A1|APOLIPOPROTEINE A/, codes: ['ApoA1'] },
  { motif: /APO ?B|APOLIPOPROTEINE B/, codes: ['ApoB'] },
  { motif: /CYSTATINE/, codes: ['CysC II'] },
  { motif: /HOMOCYSTEINE/, codes: ['HCY'] },
  { motif: /ENZYME DE CONVERSION|\bECA\b|\bACE\b/, codes: ['ACE'] },
  { motif: /CHOLINESTERASE|CHOLINE ESTERASE/, codes: ['CHE'] },
  { motif: /MICROGLOBULINE/, codes: ['B2-MG II'] },
  { motif: /RETINOL|\bRBP\b/, codes: ['RBP'] },
  { motif: /BICARBONATE|CO2|RESERVE ALCALINE/, codes: ['CO2'] },
  { motif: /PREALBUMINE/, codes: ['PA'] },
  { motif: /ADENOSINE|\bADA\b/, codes: ['ADA'] },
  { motif: /ACIDES BILIAIRES/, codes: ['TBA'] },
  { motif: /HYDROXYBUTYRATE|CORPS CETONIQUE|CETONE/, codes: ['B-HB'] },
  { motif: /NUCLEOTIDASE|5.?NT/, codes: ["5’-NT"] },
];

const codesPourActe = d => {
  const cle = (d || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  const r = REGLES.find(r => r.motif.test(cle));
  return r ? r.codes : null;
};

(async () => {
  const c = new MongoClient(process.env.MONGO_URI);
  await c.connect();
  const db = c.db(DBNAME);
  const pb = await db.collection('parambiochimies').find({}).toArray();
  const parCode = new Map(pb.map(p => [String(p.CodeB), p]));
  const filtre = ACTE_ID ? { lettreCle: 'B', _id: new ObjectId(ACTE_ID) } : { lettreCle: 'B' };
  const actes = await db.collection('actecliniques').find(filtre).toArray();
  const liens = await db.collection('acteparambiochimies').find({}).toArray();

  let crees = 0, existants = 0, sansRegle = 0, sansAnalyte = 0, corriges = 0;
  const report = [];
  for (const a of actes) {
    const codes = codesPourActe(a.designationacte || '');
    const liensActe = liens.filter(l => String(l.IDACTEP) === String(a._id));

    // Corriger un lien existant dont le paramètre catalogue contredit param_designb
    for (const l of liensActe) {
      const bon = pb.find(p => String(p.LibelleB).toUpperCase() === String(l.param_designb || '').toUpperCase());
      if (bon && String(bon._id) !== String(l.IDPARAM_BIOCHIME)) {
        corriges++;
        if (!DRY) await db.collection('acteparambiochimies').updateOne({ _id: l._id }, { $set: { IDPARAM_BIOCHIME: bon._id } });
        console.log('  CORRIGE', a.designationacte, ':', l.param_designb, '->', bon.CodeB);
      }
    }

    if (codes === null) { sansRegle++; continue; }
    if (codes.length === 0) { sansAnalyte++; continue; }
    let ordre = liensActe.length;
    const ajouts = [];
    for (const code of codes) {
      const param = parCode.get(code);
      if (!param) { console.log('  ! code inconnu au catalogue :', code); continue; }
      if (liensActe.some(l => String(l.IDPARAM_BIOCHIME) === String(param._id))) { existants++; continue; }
      ajouts.push({
        IDACTEP: a._id, IDPARAM_BIOCHIME: param._id,
        param_designb: param.LibelleB, EstLibelle: !!param.EstLibelle,
        ORdonnancementAffichage: ++ordre, entrepriseId: a.entrepriseId,
        createdAt: new Date(), updatedAt: new Date()
      });
    }
    if (ajouts.length) {
      report.push(a.designationacte + ' => ' + ajouts.map(x => x.param_designb).join(', '));
      if (!DRY) await db.collection('acteparambiochimies').insertMany(ajouts, { ordered: false });
      crees += ajouts.length;
    }
  }
  console.log('\n=== ' + DBNAME + (DRY ? ' (DRY-RUN)' : '') + ' ===');
  console.log('liens créés : ' + crees + ' | déjà présents : ' + existants + ' | corrigés : ' + corriges);
  console.log('actes sans règle : ' + sansRegle + ' | actes sans analyte automate (exclusions) : ' + sansAnalyte);
  if (DRY) report.forEach(r => console.log('  +', r));
  await c.close();
})().catch(e => { console.error(e); process.exit(1); });

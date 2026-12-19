// Logique serveur partagée des dossiers d'accouchement (sage-femme).
// Ne jamais importer ce fichier depuis un composant client.

import { genererCodeDossierPatient } from "@/lib/codeDossier";
import { ETATS_NOUVEAU_NE, MAX_NOUVEAU_NES, SEXES_NOUVEAU_NE } from "@/lib/accouchement";

const sexePatient = (s: string) =>
  s === "M" ? "Masculin" : s === "F" ? "Féminin" : "Indéterminé";

type ResultatNouveauNes =
  | { ok: true; nouveauNesDoc: any[]; patientsCrees: any[] }
  | { ok: false; erreur: string };

// Valide les nouveau-nés saisis et crée le dossier patient de chaque
// enfant dont `creerPatient` est vrai (sauf mort-né). Le nom de la mère
// est conservé pour le lien familial ; écritures séquentielles sans
// transaction, même convention que stockService.
export async function preparerNouveauNes(params: {
  entrees: any;
  mere: any;
  dateAccouchement: Date;
  Patient: any;
  Compteur: any;
  tenantFilter: Record<string, any>;
  entrepriseId?: string;
}): Promise<ResultatNouveauNes> {
  const { entrees, mere, dateAccouchement, Patient, Compteur, tenantFilter, entrepriseId } = params;
  const nouveauxNes = Array.isArray(entrees) ? entrees.slice(0, MAX_NOUVEAU_NES) : [];
  const nouveauNesDoc: any[] = [];
  const patientsCrees: any[] = [];

  for (const nn of nouveauxNes) {
    if (!(SEXES_NOUVEAU_NE as readonly string[]).includes(nn.sexe)) {
      return { ok: false, erreur: "Sexe de nouveau-né invalide" };
    }
    if (!(ETATS_NOUVEAU_NE as readonly string[]).includes(nn.etat || "vivant")) {
      return { ok: false, erreur: "État de nouveau-né invalide" };
    }
    let patientId: any;
    if (nn.creerPatient && nn.etat !== "mort_ne") {
      const code = await genererCodeDossierPatient({
        Patient,
        Compteur,
        tenantFilter,
        tenantId: entrepriseId || "",
        nom: mere?.Nom,
        prenoms: "Nouveau-né",
      });
      const bebe = await Patient.create({
        Nom: mere?.Nom || "NOUVEAU-NE",
        Prenoms: `Nouveau-né(e) de ${mere?.Prenoms || mere?.Nom || "la patiente"}`,
        sexe: sexePatient(nn.sexe),
        Age_partient: 0,
        Date_naisse: dateAccouchement,
        Code_dossier: code,
        Contact: mere?.Contact || "",
        Souscripteur: `${mere?.Prenoms || ""} ${mere?.Nom || ""}`.trim(),
        entrepriseId,
      });
      patientId = bebe._id;
      patientsCrees.push(bebe);
    }
    nouveauNesDoc.push({
      Patient: patientId,
      sexe: nn.sexe,
      poids: nn.poids,
      taille: nn.taille,
      apgar1: nn.apgar1,
      apgar5: nn.apgar5,
      apgar10: nn.apgar10,
      etat: nn.etat || "vivant",
      allaitementPrecoce: nn.allaitementPrecoce,
      notes: nn.notes,
    });
  }

  return { ok: true, nouveauNesDoc, patientsCrees };
}

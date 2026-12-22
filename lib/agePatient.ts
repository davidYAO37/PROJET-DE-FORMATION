function lireDateNaissance(dateNaissance?: string | Date | null) {
  if (!dateNaissance) return null;
  const d = new Date(dateNaissance);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function dateDuJourISO(reference: Date = new Date()): string {
  const m = String(reference.getMonth() + 1).padStart(2, "0");
  const j = String(reference.getDate()).padStart(2, "0");
  return `${reference.getFullYear()}-${m}-${j}`;
}

export function ageEnAnnees(
  dateNaissance?: string | Date | null,
  reference: Date = new Date(),
): number | null {
  const naissance = lireDateNaissance(dateNaissance);
  if (!naissance) return null;
  let age = reference.getFullYear() - naissance.getUTCFullYear();
  const mois = reference.getMonth() - naissance.getUTCMonth();
  if (mois < 0 || (mois === 0 && reference.getDate() < naissance.getUTCDate())) age--;
  return age < 0 ? null : age;
}

export function erreurDateNaissance(
  dateNaissance?: string | Date | null,
  reference: Date = new Date(),
): string | null {
  if (!dateNaissance) return "Veuillez renseigner la date de naissance (ou l'âge).";
  const naissance = lireDateNaissance(dateNaissance);
  if (!naissance) return "La date de naissance est invalide.";
  const iso = naissance.toISOString().slice(0, 10);
  if (iso > dateDuJourISO(reference)) return "La date de naissance ne peut pas être dans le futur.";
  if (naissance.getUTCFullYear() < 1900) return "La date de naissance est invalide.";
  return null;
}

export function formaterAgePatient(
  dateNaissance?: string | Date | null,
  ageRepli?: number | string | null,
  reference: Date = new Date(),
): string {
  const naissance = dateNaissance ? new Date(dateNaissance) : null;

  if (!naissance || Number.isNaN(naissance.getTime()) || naissance > reference) {
    const repli = Number(ageRepli);
    return Number.isFinite(repli) && repli > 0 ? `${Math.floor(repli)} ans` : "Âge N/C";
  }

  // Les dates de naissance sont stockées à minuit UTC : on lit leurs composantes en UTC
  // pour éviter un décalage d'un jour selon le fuseau du navigateur.
  const an = naissance.getUTCFullYear();
  const mois = naissance.getUTCMonth();
  const jour = naissance.getUTCDate();

  let totalMois = (reference.getFullYear() - an) * 12 + (reference.getMonth() - mois);
  if (reference.getDate() < jour) totalMois -= 1;

  if (totalMois >= 24) return `${Math.floor(totalMois / 12)} ans`;
  if (totalMois >= 1) return `${totalMois} mois`;

  const debut = Date.UTC(an, mois, jour);
  const aujourdHui = Date.UTC(reference.getFullYear(), reference.getMonth(), reference.getDate());
  const jours = Math.max(0, Math.round((aujourdHui - debut) / 86400000));
  return jours === 0 ? "Né(e) aujourd'hui" : `${jours} jour${jours > 1 ? "s" : ""}`;
}

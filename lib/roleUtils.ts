export const COMBINED_ROLES: Record<string, string[]> = {
  "accueil-caisse": ["accueil", "caisse"],
  // La sage-femme hérite de tous les accès API du rôle "infirmier" partout où
  // celui-ci est autorisé (constantes, soins, patients hospitalisés...). La
  // relation est à sens unique : un utilisateur "infirmier" n'a pas accès aux
  // contrôles ciblant "sagefemme".
  "sagefemme": ["infirmier"],
};

export function expandAllowedRoles(allowedRoles?: string[]): string[] | undefined {
  if (!allowedRoles) return allowedRoles;
  const expanded = new Set(allowedRoles);

  for (const [combined, bases] of Object.entries(COMBINED_ROLES)) {
    if (bases.some((base) => allowedRoles.includes(base))) {
      expanded.add(combined);
    }
  }

  return Array.from(expanded);
}

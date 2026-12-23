"use client";

import { LICENCE_MODULES, LicenceModuleCode, ALL_MODULE_CODES } from "@/lib/licenceModules";
import { PERMISSION_ACTIONS, ROLE_SERVICES, ROLE_ACTIONS } from "@/lib/permissions";

interface PermissionsSelectorProps {
  services: string[];
  actions: string[];
  onChange: (next: { services: string[]; actions: string[] }) => void;
  /**
   * Modules proposables (licence du tenant). Par défaut : tous les modules.
   */
  availableModules?: LicenceModuleCode[];
  disabled?: boolean;
  /** Rôle sélectionné : permet le bouton de réinitialisation aux défauts. */
  role?: string;
  /** Vrai si une personnalisation est en cours (non affiché si fourni). */
  onResetToDefaults?: () => void;
}

/**
 * Valeurs par défaut à pré-cocher pour un rôle donné, filtrées sur les
 * modules disponibles.
 */
export function defaultPermissionsForRole(
  type: string,
  availableModules?: LicenceModuleCode[]
): { services: string[]; actions: string[] } {
  const allowed = new Set<string>(availableModules || ALL_MODULE_CODES);
  const services = (ROLE_SERVICES[type] || []).filter((s) => allowed.has(s));
  const actions = (ROLE_ACTIONS[type] || []).filter((a) => a !== "*");
  return { services, actions };
}

/** Icône affichée devant chaque service (module de licence). */
const MODULE_ICONES: Record<string, string> = {
  accueil: "bi-door-open",
  medecin: "bi-person-badge",
  personnel: "bi-people",
  parc_informatique: "bi-laptop",
  consommables: "bi-box-seam",
  dentaire: "bi-clipboard2-pulse",
  infirmier: "bi-capsule",
  sagefemme: "bi-person-hearts",
  laboratoire: "bi-eyedropper",
  biologiste: "bi-clipboard2-data",
  radio: "bi-radioactive",
  pharmacie: "bi-prescription2",
  caisse: "bi-cash-coin",
  facturation: "bi-receipt",
  comptabilite: "bi-calculator",
  hospitalisation: "bi-hospital",
  operation: "bi-gear",
  impressions: "bi-printer",
  portail_patient: "bi-globe",
  salle_attente: "bi-megaphone",
  fne: "bi-file-earmark-check",
};

function iconeModule(code: string): string {
  return MODULE_ICONES[code] || "bi-puzzle";
}

const MODULE_LABELS = new Map(LICENCE_MODULES.map((m) => [m.code, m.label]));

/**
 * Sélecteur de permissions personnalisées : services accessibles (chips) +
 * actions sensibles autorisées, regroupées par service. Les actions ne sont
 * affichées que si au moins un de leurs modules associés est disponible.
 */
export default function PermissionsSelector({
  services,
  actions,
  onChange,
  availableModules,
  disabled,
  role,
  onResetToDefaults,
}: PermissionsSelectorProps) {
  const available = new Set<string>(
    availableModules && availableModules.length > 0
      ? availableModules.filter((m) => ALL_MODULE_CODES.includes(m))
      : ALL_MODULE_CODES
  );
  // Si après filtrage il ne reste aucun module connu, on affiche tout le
  // catalogue plutôt qu'une section vide (cohérent avec le serveur).
  if (available.size === 0) ALL_MODULE_CODES.forEach((m) => available.add(m));

  const resetToRoleDefaults = () => {
    if (onResetToDefaults) {
      onResetToDefaults();
      return;
    }
    const defaults = defaultPermissionsForRole(role || "", availableModules);
    onChange({ services: defaults.services, actions: defaults.actions });
  };

  const visibleModules = LICENCE_MODULES.filter((m) => available.has(m.code));
  const visibleActions = PERMISSION_ACTIONS.filter(
    (a) => a.modules.length === 0 || a.modules.some((m) => available.has(m))
  );

  // Regroupement des actions par service : clé = ensemble de modules triés
  // (« medecin+accueil »), « divers » pour les actions transverses. L'ordre
  // des groupes suit l'ordre des modules dans LICENCE_MODULES, divers en fin.
  const ordreModule = new Map(ALL_MODULE_CODES.map((c, i) => [c, i]));
  const groupes = new Map<string, typeof visibleActions>();
  for (const a of visibleActions) {
    const modules = (a.modules as readonly string[]).filter((m) => available.has(m));
    const cle = modules.length > 0 ? [...modules].sort().join("+") : "__divers__";
    const liste = groupes.get(cle) || [];
    liste.push(a);
    groupes.set(cle, liste);
  }
  const groupesOrdonnes = Array.from(groupes.entries()).sort(([cleA], [cleB]) => {
    if (cleA === "__divers__") return 1;
    if (cleB === "__divers__") return -1;
    const rang = (cle: string) => Math.min(...cle.split("+").map((m) => ordreModule.get(m as LicenceModuleCode) ?? 999));
    return rang(cleA) - rang(cleB);
  });

  const toggle = (list: string[], value: string) =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  const basculerGroupe = (codesActions: string[], toutCocher: boolean) => {
    const next = toutCocher
      ? Array.from(new Set([...actions, ...codesActions]))
      : actions.filter((a) => !codesActions.includes(a));
    onChange({ services, actions: next });
  };

  return (
    <div className="border rounded-3 p-3 bg-light-subtle">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <span className="form-text mb-0">
          <i className="bi bi-shield-lock me-1"></i>
          Personnalisez les droits de cet utilisateur.
        </span>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary"
          disabled={disabled}
          onClick={resetToRoleDefaults}
          title="Revenir aux droits par défaut du rôle"
        >
          <i className="bi bi-arrow-counterclockwise me-1"></i>
          Droits du rôle
        </button>
      </div>

      {/* Services accessibles : chips activables */}
      <div className="mb-3">
        <div className="d-flex align-items-center justify-content-between mb-1">
          <label className="form-label fw-semibold mb-0">
            <i className="bi bi-grid-3x3-gap me-1"></i>
            Services accessibles
          </label>
          <span className="badge text-bg-primary rounded-pill">
            {services.length}/{visibleModules.length}
          </span>
        </div>
        <div className="form-text mb-2">
          Sections de l&apos;application que cet utilisateur pourra ouvrir.
        </div>
        <div className="d-flex flex-wrap gap-2">
          {visibleModules.map((m) => {
            const actif = services.includes(m.code);
            return (
              <button
                type="button"
                key={m.code}
                disabled={disabled}
                onClick={() => onChange({ services: toggle(services, m.code), actions })}
                className={`btn btn-sm d-inline-flex align-items-center gap-1 ${
                  actif ? "btn-primary" : "btn-outline-secondary"
                }`}
                title={m.label}
              >
                <i className={`bi ${iconeModule(m.code)}`}></i>
                {m.label}
                {actif && <i className="bi bi-check2 ms-1"></i>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Actions autorisées, regroupées par service */}
      <div>
        <div className="d-flex align-items-center justify-content-between mb-1">
          <label className="form-label fw-semibold mb-0">
            <i className="bi bi-key me-1"></i>
            Actions autorisées
          </label>
          <span className="badge text-bg-dark rounded-pill">
            {actions.length}/{visibleActions.length}
          </span>
        </div>
        <div className="form-text mb-2">
          Actions sensibles supplémentaires (paramétrage, annulations...), par service concerné.
        </div>

        <div className="d-flex flex-column gap-2">
          {groupesOrdonnes.map(([cle, actionsGroupe]) => {
            const codes = actionsGroupe.map((a) => a.code);
            const coches = codes.filter((c) => actions.includes(c)).length;
            const tousCoches = coches === codes.length;
            const divers = cle === "__divers__";
            const modulesGroupe = divers ? [] : cle.split("+");
            return (
              <div key={cle} className="border rounded-3 p-2 bg-white">
                <div className="d-flex flex-wrap align-items-center gap-2 mb-1 px-1">
                  {divers ? (
                    <span className="badge text-bg-secondary">
                      <i className="bi bi-shield-lock me-1"></i>Administration / Transverse
                    </span>
                  ) : (
                    modulesGroupe.map((m) => (
                      <span key={m} className="badge text-bg-light border">
                        <i className={`bi ${iconeModule(m)} me-1`}></i>
                        {MODULE_LABELS.get(m as LicenceModuleCode) || m}
                      </span>
                    ))
                  )}
                  <span className={`badge rounded-pill ms-auto ${coches > 0 ? "text-bg-dark" : "text-bg-light border text-muted"}`}>
                    {coches}/{codes.length}
                  </span>
                  <button
                    type="button"
                    className="btn btn-link btn-sm p-0 text-decoration-none"
                    disabled={disabled}
                    onClick={() => basculerGroupe(codes, !tousCoches)}
                  >
                    {tousCoches ? "Tout décocher" : "Tout cocher"}
                  </button>
                </div>
                <div className="row g-0">
                  {actionsGroupe.map((a) => (
                    <div className="col-md-6" key={a.code}>
                      <div className="form-check ms-1 my-1">
                        <input
                          className="form-check-input"
                          type="checkbox"
                          id={`act-${a.code}`}
                          checked={actions.includes(a.code)}
                          disabled={disabled}
                          onChange={() =>
                            onChange({ services, actions: toggle(actions, a.code) })
                          }
                        />
                        <label className="form-check-label small" htmlFor={`act-${a.code}`}>
                          {a.label}
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

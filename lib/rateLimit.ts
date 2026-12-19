/**
 * Limiteur de débit simple en mémoire (fenêtre glissante).
 *
 * Suffisant pour freiner le brute-force / le spam sur un déploiement mono
 * instance. Sur plusieurs instances (serverless), il faut un store partagé
 * (Redis…) — à brancher ici si le besoin apparaît.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
let dernierNettoyage = 0;

function nettoyer(maintenant: number) {
    if (maintenant - dernierNettoyage < 60_000) return;
    dernierNettoyage = maintenant;
    for (const [cle, b] of buckets) {
        if (b.resetAt <= maintenant) buckets.delete(cle);
    }
    // Garde-fou mémoire : en cas de flood de clés distinctes.
    if (buckets.size > 50_000) buckets.clear();
}

/**
 * Retourne true si l'appel est autorisé, false si la limite est atteinte.
 * `cle` doit être stable par couple (route, identifiant) — ex. `login:1.2.3.4`.
 */
export function autoriseDebit(cle: string, limite: number, fenetreMs: number): boolean {
    const maintenant = Date.now();
    nettoyer(maintenant);

    const b = buckets.get(cle);
    if (!b || b.resetAt <= maintenant) {
        buckets.set(cle, { count: 1, resetAt: maintenant + fenetreMs });
        return true;
    }
    if (b.count >= limite) return false;
    b.count += 1;
    return true;
}

/** Délai restant (secondes) avant réinitialisation de la fenêtre. */
export function delaiRestant(cle: string): number {
    const b = buckets.get(cle);
    if (!b) return 0;
    return Math.max(0, Math.ceil((b.resetAt - Date.now()) / 1000));
}

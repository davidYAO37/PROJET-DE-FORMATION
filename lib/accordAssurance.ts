/**
 * Répartit un montant accordé globalement par l'assurance au prorata des
 * montants éligibles de chaque ligne. L'accord est plafonné au total
 * éligible ; le reliquat d'arrondi est porté par la dernière ligne non nulle.
 *
 * @param montantAccorde montant total accordé par l'assurance (FCFA)
 * @param bases          montant de base de chaque ligne éligible (ex : prixTotal)
 * @returns la part d'assurance à affecter à chaque ligne (même ordre que `bases`)
 */
export function repartirAccordProrata(montantAccorde: number, bases: number[]): number[] {
    const basesArrondies = bases.map((b) => Math.max(0, Math.round(Number(b) || 0)));
    const total = basesArrondies.reduce((s, b) => s + b, 0);
    if (basesArrondies.length === 0 || total === 0) {
        return basesArrondies.map(() => 0);
    }
    const plafond = Math.min(Math.max(0, Math.round(Number(montantAccorde) || 0)), total);
    const derniereLigneNonNulle = basesArrondies.reduce((dernier, b, i) => (b > 0 ? i : dernier), -1);
    let reste = plafond;
    return basesArrondies.map((base, i) => {
        const part =
            i === derniereLigneNonNulle
                ? Math.min(reste, base)
                : Math.min(Math.round((plafond * base) / total), base);
        reste -= part;
        return part;
    });
}

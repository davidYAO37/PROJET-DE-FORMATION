// Déduplique une liste par _id stringifié.
//
// Des imports historiques ont créé des documents portant le même identifiant
// en ObjectId et en string : distincts pour MongoDB mais identiques une fois
// sérialisés en JSON. Sans déduplication, les listes React (key=`ext-${_id}`)
// affichent des entrées en double et déclenchent l'avertissement
// « Encountered two children with the same key ».
export function dedoublonnerParId<T extends { _id?: unknown }>(liste: T[]): T[] {
    const vus = new Set<string>();
    return liste.filter((item) => {
        if (item?._id === undefined || item?._id === null) return true;
        const cle = String(item._id);
        if (vus.has(cle)) return false;
        vus.add(cle);
        return true;
    });
}

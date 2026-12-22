import type { TenantContext } from "@/lib/withTenant";

const CLES_PROTO = new Set(["__proto__", "prototype", "constructor"]);
const CLES_RESERVEES = new Set([
    "_id",
    "__v",
    "createdAt",
    "updatedAt",
    "entrepriseId",
]);

function estObjetSimple(v: unknown): v is Record<string, unknown> {
    // Seuls les objets JSON « purs » sont parcourus : les instances de classe
    // (ObjectId, Buffer/Uint8Array, Map…) passent telles quelles — sinon leurs
    // champs internes (ex. ObjectId.buffer) seraient sérialisés en objet plat.
    if (
        typeof v !== "object" ||
        v === null ||
        Array.isArray(v) ||
        v instanceof Date
    ) {
        return false;
    }
    const proto = Object.getPrototypeOf(v);
    return proto === Object.prototype || proto === null;
}

/**
 * Nettoie un corps JSON avant une écriture Mongoose (create / update) :
 *
 * - supprime les clés commençant par "$" : elles deviendraient des opérateurs
 *   d'update Mongo ($set, $push, $where…) injectables via un body brut ;
 * - supprime les clés de pollution de prototype (__proto__, constructor,
 *   prototype) ;
 * - supprime _id, __v, createdAt, updatedAt et entrepriseId, qui ne doivent
 *   jamais être pilotés par le client.
 *
 * Le nettoyage est récursif pour les objets et les tableaux.
 */
export function corpsSecurise<T = any>(valeur: T): T {
    if (Array.isArray(valeur)) {
        return valeur.map((v) => corpsSecurise(v)) as T;
    }
    if (!estObjetSimple(valeur)) return valeur;

    const sortie: Record<string, unknown> = {};
    for (const [cle, v] of Object.entries(valeur)) {
        if (cle.startsWith("$") || CLES_PROTO.has(cle) || CLES_RESERVEES.has(cle)) {
            continue;
        }
        sortie[cle] = corpsSecurise(v);
    }
    return sortie as T;
}

/**
 * Pose le marqueur tenant côté serveur sur une création : sur une connexion
 * partagée (plusieurs entreprises dans la même base), entrepriseId vient du
 * contexte authentifié — jamais du client.
 */
export function avecTenant<T extends Record<string, any>>(
    data: T,
    context: TenantContext
): T {
    if (context.isSharedConnection && context.entrepriseId) {
        return { ...data, entrepriseId: context.entrepriseId };
    }
    const { entrepriseId: _ignore, ...rest } = data;
    return rest as T;
}

/** Raccourci : corps nettoyé + marqueur tenant serveur, prêt pour create(). */
export function corpsCreation<T = any>(body: T, context: TenantContext): T {
    return avecTenant(corpsSecurise(body) as Record<string, any>, context) as T;
}

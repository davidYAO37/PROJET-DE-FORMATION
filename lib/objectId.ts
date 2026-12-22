import mongoose from "mongoose";

function octetsDepuisBuffer(valeur: unknown): number[] | null {
  if (Array.isArray(valeur)) return valeur.map(Number);
  if (valeur instanceof Uint8Array) return Array.from(valeur);
  if (valeur && typeof valeur === "object" && !(valeur instanceof Date)) {
    const o = valeur as Record<string, unknown>;
    if (Array.isArray(o.data)) return o.data.map(Number);
    const octets = Object.values(o).map(Number);
    return octets.length > 0 ? octets : null;
  }
  return null;
}

/**
 * Convertit une valeur client en ObjectId Mongoose, ou undefined si impossible.
 *
 * Accepte : chaîne hexadécimale, instance ObjectId, forme BSON étendue
 * `{ $oid }` / `{ oid }`, forme désérialisée `{ buffer: { "0": n, ... } }`
 * (12 octets) ou tableau d'octets, et tout objet enveloppant un `_id`
 * (document peuplé renvoyé tel quel par le client).
 */
export function versObjectId(valeur: unknown): mongoose.Types.ObjectId | undefined {
  if (valeur instanceof mongoose.Types.ObjectId) return valeur;

  if (typeof valeur === "string") {
    const v = valeur.trim();
    if (!v || !mongoose.isValidObjectId(v)) return undefined;
    return new mongoose.Types.ObjectId(v);
  }

  if (!valeur || typeof valeur !== "object" || valeur instanceof Date || Array.isArray(valeur)) {
    return undefined;
  }

  const o = valeur as Record<string, unknown>;
  const hex = o.$oid ?? o.oid;
  if (typeof hex === "string") return versObjectId(hex);

  const octets = octetsDepuisBuffer(o.buffer);
  if (octets) {
    if (octets.length === 12 && octets.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
      try {
        return new mongoose.Types.ObjectId(new Uint8Array(octets));
      } catch {
        return undefined;
      }
    }
    return undefined;
  }

  if (o._id !== undefined) return versObjectId(o._id);
  return undefined;
}

/**
 * Remplace un champ ObjectId d'un body par sa forme normalisée, ou le supprime.
 * À appeler avant tout create/update Mongoose sur les champs de relation.
 */
export function normaliserChampObjectId(body: Record<string, unknown>, champ: string): void {
  if (body[champ] === undefined || body[champ] === null || body[champ] === "") {
    delete body[champ];
    return;
  }
  const id = versObjectId(body[champ]);
  if (id) body[champ] = id;
  else delete body[champ];
}

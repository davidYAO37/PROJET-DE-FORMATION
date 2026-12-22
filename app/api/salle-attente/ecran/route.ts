import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { db } from "@/db/mongoConnect";
import { Entreprise, IEntreprise } from "@/models/entreprise";
import { hasModuleAccess } from "@/lib/moduleAccess";
import { getTenantConnection } from "@/lib/tenantDb";
import { getModels, modeAnnonce } from "@/lib/salleAttenteService";
import { jourCourant, SERVICES_FILE, SERVICE_FILE_LABELS, parametresVoix } from "@/lib/salleAttente";
import { hashJetonSalleAttente } from "@/lib/salleAttenteAcces";

const reponse401 = () =>
  NextResponse.json({ error: "Jeton invalide." }, { status: 401, headers: { "Cache-Control": "no-store" } });

/**
 * Route publique de l'écran TV. Authentification par
 * `Authorization: Bearer <entrepriseId>.<secret>` (jeton généré dans le
 * paramétrage admin ; seul son hash sha256 est stocké côté tenant).
 */
export async function GET(req: NextRequest) {
  const authorization = req.headers.get("authorization") || "";
  const jeton = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  const sep = jeton.indexOf(".");
  if (!jeton || sep <= 0 || sep === jeton.length - 1) return reponse401();
  const entrepriseId = jeton.slice(0, sep);

  try {
    await db();
    const entreprise = await Entreprise.findById(entrepriseId).lean<IEntreprise | null>();
    // Inclusion explicite du module + licence non bloquée (même pour un jeton valide).
    if (!entreprise?.modules?.includes("salle_attente") || !hasModuleAccess(entreprise, "salle_attente")) {
      return reponse401();
    }

    const connection = await getTenantConnection(entrepriseId);
    const { Ticket, Reglages } = getModels(connection);
    const reglages = await Reglages.findOne({ entrepriseId }).lean<any>();
    const hash = Buffer.from(hashJetonSalleAttente(jeton), "utf8");
    const ecran = (reglages?.ecrans || []).find(
      (e: any) =>
        e.actif !== false &&
        e.jetonHash &&
        Buffer.from(e.jetonHash, "utf8").length === hash.length &&
        crypto.timingSafeEqual(Buffer.from(e.jetonHash, "utf8"), hash)
    );
    if (!ecran) return reponse401();

    const services: string[] = Array.isArray(ecran.services) && ecran.services.length ? ecran.services : [...SERVICES_FILE];
    const jour = jourCourant();

    const appels = await Ticket.find({
      entrepriseId,
      jour,
      serviceCourant: { $in: services },
      "dernierAppel.date": { $exists: true, $ne: null },
      statut: { $nin: ["termine", "annule"] },
    })
      .select("numero codePrestation nomComplet serviceCourant statut dernierAppel")
      .sort({ "dernierAppel.date": -1 })
      .limit(8)
      .lean<any[]>();

    const enAttente = await Ticket.aggregate([
      { $match: { entrepriseId, jour, serviceCourant: { $in: services }, statut: "en_attente" } },
      { $group: { _id: "$serviceCourant", total: { $sum: 1 } } },
    ]);

    // Mode « local » : l'annonce sonore est jouée sur le PC de l'agent, l'écran reste muet (affichage seul).
    const sonTv = modeAnnonce(reglages) !== "local";
    const corps = {
      ecran: { nom: ecran.nom, services },
      annonce: {
        voix: sonTv && reglages?.annonce?.voix !== false,
        repetitions: reglages?.annonce?.repetitions || 2,
        carillon: sonTv && reglages?.annonce?.carillon !== false,
        ...parametresVoix(reglages?.annonce),
      },
      appels: appels.map((t: any) => ({
        id: String(t._id),
        numero: t.numero,
        codePrestation: t.codePrestation || null,
        nomComplet: t.nomComplet,
        service: t.serviceCourant,
        serviceLibelle: SERVICE_FILE_LABELS[t.serviceCourant as keyof typeof SERVICE_FILE_LABELS] || t.serviceCourant,
        poste: t.dernierAppel?.poste,
        nb: t.dernierAppel?.nb || 1,
        date: t.dernierAppel?.date,
        statut: t.statut,
      })),
      enAttente: enAttente.reduce((acc: Record<string, number>, l: any) => ({ ...acc, [l._id]: l.total }), {}),
      heureServeur: new Date().toISOString(),
    };
    return NextResponse.json(corps, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Écran salle d'attente :", error);
    return reponse401();
  }
}

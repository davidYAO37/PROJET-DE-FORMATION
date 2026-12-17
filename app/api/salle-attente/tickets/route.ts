import { NextRequest, NextResponse } from "next/server";
import { accesSalleAttente, erreurSalleAttente } from "@/lib/salleAttenteAcces";
import { getModels, creerTicket, ErreurSalleAttente } from "@/lib/salleAttenteService";
import { estServiceFile, estReferenceTicket, jourCourant, STATUTS_TICKET } from "@/lib/salleAttente";

async function lireCorps(req: NextRequest): Promise<Record<string, any>> {
  const text = await req.text();
  if (text.length > 16000) throw new ErreurSalleAttente(413, "Requête trop volumineuse.");
  try {
    const body = JSON.parse(text);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw new ErreurSalleAttente(400, "Requête JSON invalide.");
  }
}

export async function GET(req: NextRequest) {
  const { acces, response } = await accesSalleAttente(req);
  if (!acces) return response;
  const service = req.nextUrl.searchParams.get("service") || "";
  if (!estServiceFile(service)) {
    return NextResponse.json({ error: "Service invalide." }, { status: 400 });
  }
  if (!acces.peutService(service)) {
    return NextResponse.json({ error: "Service non autorisé." }, { status: 403 });
  }
  const { Ticket } = getModels(acces.context.connection);
  const filtre: any = { entrepriseId: acces.context.entrepriseId, jour: jourCourant() };
  // Mode « références » : état d'appel de lignes métier affichées dans une
  // liste existante (borné à 200 références), tous services confondus.
  const referencesParam = req.nextUrl.searchParams.get("references");
  if (referencesParam !== null) {
    const references = referencesParam.split(",").map((r) => r.trim()).filter(Boolean).slice(0, 200);
    if (!references.length) return NextResponse.json({ data: [] });
    filtre.reference = { $in: references };
  } else {
    filtre.serviceCourant = service;
  }
  const statut = req.nextUrl.searchParams.get("statut");
  if (statut && (STATUTS_TICKET as readonly string[]).includes(statut)) filtre.statut = statut;
  const medecinId = req.nextUrl.searchParams.get("medecinId");
  // Tickets du médecin + tickets « médecin non précisé » (sinon invisibles).
  if (medecinId) filtre.$or = [{ medecinId }, { medecinId: { $exists: false } }, { medecinId: null }, { medecinId: "" }];
  const data = await Ticket.find(filtre)
    .select("-historique")
    .sort({ numero: 1 })
    .limit(500)
    .lean();
  return NextResponse.json({ data });
}

export async function POST(req: NextRequest) {
  const { acces, response } = await accesSalleAttente(req);
  if (!acces) return response;
  try {
    // La prise de ticket relève de l'accueil / caisse (ou admin).
    if (!acces.peutService("accueil") && !acces.peutService("caisse")) {
      return NextResponse.json({ error: "Création de ticket réservée à l'accueil et à la caisse." }, { status: 403 });
    }
    const body = await lireCorps(req);
    if (!estServiceFile(body.service)) throw new ErreurSalleAttente(400, "Service invalide.");
    if (typeof body.nomComplet !== "string" || !body.nomComplet.trim() || body.nomComplet.length > 120) {
      throw new ErreurSalleAttente(400, "Nom complet requis (120 caractères maximum).");
    }
    if (body.reference !== undefined && !estReferenceTicket(body.reference)) {
      throw new ErreurSalleAttente(400, "Référence invalide.");
    }
    const { ticket, existant } = await creerTicket(
      acces.context.connection,
      acces.context.entrepriseId!,
      {
        nomComplet: body.nomComplet,
        IdPatient: body.IdPatient,
        codeDossier: body.codeDossier,
        codePrestation: body.codePrestation,
        consultationId: body.consultationId,
        reference: body.reference,
        service: body.service,
        medecinId: body.medecinId,
        medecinNom: body.medecinNom,
      },
      String(acces.context.userObjectId)
    );
    return NextResponse.json({ data: ticket }, { status: existant ? 200 : 201 });
  } catch (error) {
    return erreurSalleAttente(error);
  }
}

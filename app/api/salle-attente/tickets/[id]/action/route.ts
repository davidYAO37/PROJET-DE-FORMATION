import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { accesSalleAttente, erreurSalleAttente } from "@/lib/salleAttenteAcces";
import { getModels, transitionTicket, lireReglages, annonceLocalePour, ErreurSalleAttente } from "@/lib/salleAttenteService";
import { estActionTicket, estServiceFile } from "@/lib/salleAttente";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, route: RouteContext) {
  const { id } = await route.params;
  const { acces, response } = await accesSalleAttente(req);
  if (!acces) return response;
  try {
    if (!mongoose.Types.ObjectId.isValid(id)) throw new ErreurSalleAttente(400, "Identifiant invalide.");
    const text = await req.text();
    if (text.length > 8000) throw new ErreurSalleAttente(413, "Requête trop volumineuse.");
    let body: any;
    try { body = JSON.parse(text); } catch { throw new ErreurSalleAttente(400, "Requête JSON invalide."); }
    if (!estActionTicket(body?.action)) throw new ErreurSalleAttente(400, "Action invalide.");

    const { Ticket } = getModels(acces.context.connection);
    const courant = await Ticket.findOne({ _id: id, entrepriseId: acces.context.entrepriseId }).select("serviceCourant").lean<any>();
    if (!courant) throw new ErreurSalleAttente(404, "Ticket introuvable.");

    const admin = acces.user.type === "admin" || acces.user.type === "adminsuper";
    if (body.action === "annuler") {
      if (!admin && !acces.peutService("accueil") && !acces.peutService("caisse")) {
        return NextResponse.json({ error: "Annulation réservée à l'accueil, à la caisse et à l'admin." }, { status: 403 });
      }
    } else if (!acces.peutService(courant.serviceCourant)) {
      return NextResponse.json({ error: "Service non autorisé." }, { status: 403 });
    }
    if (body.service !== undefined && !estServiceFile(body.service)) {
      throw new ErreurSalleAttente(400, "Service de destination invalide.");
    }

    const ticket = await transitionTicket(
      acces.context.connection,
      acces.context.entrepriseId!,
      id,
      {
        action: body.action,
        version: body.version,
        poste: typeof body.poste === "string" ? body.poste : undefined,
        service: body.service,
        medecinId: body.medecinId,
        medecinNom: body.medecinNom,
      },
      String(acces.context.userObjectId)
    );
    const annonceLocale = ["appeler", "rappeler"].includes(body.action)
      ? annonceLocalePour(await lireReglages(acces.context.connection, acces.context.entrepriseId!))
      : null;
    return NextResponse.json({ data: ticket, annonceLocale });
  } catch (error) {
    return erreurSalleAttente(error);
  }
}

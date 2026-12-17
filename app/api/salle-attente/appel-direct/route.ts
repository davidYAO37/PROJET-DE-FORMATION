import { NextRequest, NextResponse } from "next/server";
import { accesSalleAttente, erreurSalleAttente } from "@/lib/salleAttenteAcces";
import { appelDirect, lireReglages, annonceLocalePour, ErreurSalleAttente } from "@/lib/salleAttenteService";
import { estServiceFile, estReferenceTicket } from "@/lib/salleAttente";

/**
 * Appel direct depuis une liste métier existante (examen à réceptionner,
 * facture en attente, résultat à retirer...) : retrouve ou crée le ticket
 * de la ligne, l'oriente vers le service demandé puis l'appelle.
 */
export async function POST(req: NextRequest) {
  const { acces, response } = await accesSalleAttente(req);
  if (!acces) return response;
  try {
    const text = await req.text();
    if (text.length > 8000) throw new ErreurSalleAttente(413, "Requête trop volumineuse.");
    let body: any;
    try { body = JSON.parse(text); } catch { throw new ErreurSalleAttente(400, "Requête JSON invalide."); }
    if (!estServiceFile(body?.service)) throw new ErreurSalleAttente(400, "Service invalide.");
    if (!acces.peutService(body.service)) {
      return NextResponse.json({ error: "Service non autorisé." }, { status: 403 });
    }
    if (body.reference !== undefined && body.reference !== null && !estReferenceTicket(body.reference)) {
      throw new ErreurSalleAttente(400, "Référence invalide.");
    }
    if (typeof body.nomComplet !== "string" || !body.nomComplet.trim() || body.nomComplet.length > 120) {
      throw new ErreurSalleAttente(400, "Nom complet requis (120 caractères maximum).");
    }
    const ticket = await appelDirect(
      acces.context.connection,
      acces.context.entrepriseId!,
      {
        service: body.service,
        reference: body.reference || undefined,
        codePrestation: body.codePrestation,
        nomComplet: body.nomComplet,
        IdPatient: body.IdPatient,
        codeDossier: body.codeDossier,
        consultationId: body.consultationId,
        medecinId: body.medecinId,
        medecinNom: body.medecinNom,
        poste: typeof body.poste === "string" ? body.poste : undefined,
      },
      String(acces.context.userObjectId)
    );
    // Pas d'annonce si le patient est déjà pris en charge (aucun appel émis).
    const annonceLocale = ticket?.statut === "appele"
      ? annonceLocalePour(await lireReglages(acces.context.connection, acces.context.entrepriseId!))
      : null;
    return NextResponse.json({ data: ticket, annonceLocale });
  } catch (error) {
    return erreurSalleAttente(error);
  }
}

import { NextRequest, NextResponse } from "next/server";
import { accesSalleAttente, erreurSalleAttente } from "@/lib/salleAttenteAcces";
import { appliquerReglagesDefaut, reglagesPublics } from "@/lib/salleAttenteService";

/** Ajoute les postes et écrans par défaut manquants (admin, sans écrasement). */
export async function POST(req: NextRequest) {
  const { acces, response } = await accesSalleAttente(req);
  if (!acces) return response;
  if (acces.user.type !== "admin" && acces.user.type !== "adminsuper") {
    return NextResponse.json({ error: "Paramétrage réservé à l'administrateur." }, { status: 403 });
  }
  try {
    const { reglages, ajoutes } = await appliquerReglagesDefaut(acces.context.connection, acces.context.entrepriseId!);
    return NextResponse.json({ data: reglagesPublics(reglages), ajoutes });
  } catch (error) {
    return erreurSalleAttente(error);
  }
}

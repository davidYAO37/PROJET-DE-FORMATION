import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IAssurance } from "@/models/assurance";
import { corpsCreation } from "@/lib/securiteCorps";

const READ_ROLES = ["admin", "adminsuper", "accueil", "biologiste", "caisse", "comptable", "facturation", "infirmier", "medecin", "pharmacien", "radiologue", "technicienlabo"];
const WRITE_ROLES = ["admin"];
// Accès alternatif : utilisateurs ayant l'action "parametrage_assurances"
const WRITE_OPTIONS = { actions: ["parametrage_assurances"] };

export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req, READ_ROLES);
  if (!context) return response;
  const Assurance = getTenantModel<IAssurance>(context.connection, "Assurance");

  try {
    const assurances = await Assurance.find().lean();

    return NextResponse.json(assurances);
  } catch (error: any) {
    console.error("❌ ERREUR GET /assurances :", error);

    return NextResponse.json(
      { error: "Erreur serveur" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const { context, response } = await withTenant(req, WRITE_ROLES, WRITE_OPTIONS);
  if (!context) return response;
  const Assurance = getTenantModel<IAssurance>(context.connection, "Assurance");

  try {
    const body = await req.json();

    const assurance = await Assurance.create(corpsCreation(body, context));

    return NextResponse.json(assurance);
  } catch (e: any) {
    console.error("❌ ERREUR POST /assurances :", e);

    return NextResponse.json(
      { error: e.message },
      { status: 400 }
    );
  }
}
import { IMedecin } from "@/models/medecin";
import { NextRequest, NextResponse } from "next/server";
import { getTenantFilter, withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { corpsCreation } from "@/lib/securiteCorps";
import { estServicePraticien, servicePraticien } from "@/lib/medecin";
import { assurerComptePraticien } from "@/lib/praticienService";

const READ_ROLES = ["admin", "medecin", "accueil", "caisse", "comptable", "biologiste", "infirmier", "facturation", "radiologue", "technicienlabo"];
const WRITE_ROLES = ["admin"];
// Accès alternatif : utilisateurs ayant l'action "parametrage_medecins"
const WRITE_OPTIONS = { actions: ["parametrage_medecins"] };

export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req, READ_ROLES);
  if (!context) return response;
  const Medecin = getTenantModel<IMedecin>(context.connection, "Medecin");
  try {
    const { searchParams } = new URL(req.url);
    const service = searchParams.get("service");
    const query: any = { ...getTenantFilter(context) };
    if (service && estServicePraticien(service)) query.service = service;
    const medecins = await Medecin.find(query);
    return NextResponse.json(medecins);
  } catch (error) {
    console.error('Erreur API médecins:', error);
    return NextResponse.json({ error: "Erreur récupération médecins" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { context, response } = await withTenant(req, WRITE_ROLES, WRITE_OPTIONS);
  if (!context) return response;
  const Medecin = getTenantModel<IMedecin>(context.connection, "Medecin");
  try {
    const body = await req.json();
    const entrepriseId = context.entrepriseId;

    if (!entrepriseId) {
      return NextResponse.json({ error: "Une entreprise valide est requise pour créer un médecin." }, { status: 400 });
    }

    console.log("🏢 Création médecin avec entrepriseId:", entrepriseId);
    console.log("📧 Email utilisé comme mot de passe:", body.EmailMed);

    body.entrepriseId = entrepriseId;
    // Service de la fiche : medecin | infirmier | sagefemme (défaut medecin).
    body.service = servicePraticien(body.service);

    const newMedecin = await Medecin.create(corpsCreation(body, context));

    if (!body.userId && body.EmailMed) {
      try {
        const resultat = await assurerComptePraticien({
          medecinId: String(newMedecin._id),
          nom: newMedecin.nom,
          prenoms: newMedecin.prenoms,
          email: newMedecin.EmailMed,
          service: servicePraticien(newMedecin.service),
          specialite: newMedecin.specialite,
          entrepriseId,
        });
        if (resultat.userId) {
          await Medecin.findByIdAndUpdate(newMedecin._id, { userId: resultat.userId });
        }
        console.log(`✅ ${resultat.message} (${resultat.email || "sans email"})`);
      } catch (userError) {
        console.error("❌ Erreur lors de la création de l'utilisateur associé:", userError);
      }
    }

    const updatedMedecin = await Medecin.findById(newMedecin._id);
    return NextResponse.json(updatedMedecin, { status: 201 });
  } catch (error) {
    console.error("Erreur ajout médecin:", error);
    return NextResponse.json({ error: "Erreur ajout médecin" }, { status: 500 });
  }
}

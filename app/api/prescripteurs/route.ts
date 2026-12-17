import { NextRequest, NextResponse } from "next/server";
import { getTenantFilter, withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IPrescripteurExterne } from "@/models/PrescripteurExterne";

const READ_ROLES = ["admin", "medecin", "accueil", "caisse", "comptable", "biologiste", "infirmier", "facturation", "radiologue", "technicienlabo"];
const WRITE_ROLES = ["admin"];
// Accès alternatif : utilisateurs ayant l'action "parametrage_medecins"
const WRITE_OPTIONS = { actions: ["parametrage_medecins"] };

const nettoyer = (v: unknown) => (typeof v === "string" ? v.trim() : undefined);

export async function GET(request: NextRequest) {
    const { context, response } = await withTenant(request, READ_ROLES);
    if (!context) return response;
    const PrescripteurExterne = getTenantModel<IPrescripteurExterne>(context.connection, "PrescripteurExterne");
    const actifsSeuls = new URL(request.url).searchParams.get("actifs") === "true";
    const filtre: Record<string, unknown> = { ...getTenantFilter(context) };
    if (actifsSeuls) filtre.actif = true;
    return NextResponse.json(await PrescripteurExterne.find(filtre).sort({ nom: 1, prenoms: 1 }).lean());
}

export async function POST(request: NextRequest) {
    const { context, response } = await withTenant(request, WRITE_ROLES, WRITE_OPTIONS);
    if (!context) return response;
    const PrescripteurExterne = getTenantModel<IPrescripteurExterne>(context.connection, "PrescripteurExterne");
    const { nom, prenoms, specialite, telephone, actif } = await request.json();
    if (!nom?.trim()) {
        return NextResponse.json({ error: "Le nom du prescripteur est requis" }, { status: 400 });
    }
    return NextResponse.json(await PrescripteurExterne.create({
        nom: nom.trim(),
        prenoms: nettoyer(prenoms),
        specialite: nettoyer(specialite),
        telephone: nettoyer(telephone),
        actif: actif ?? true,
        entrepriseId: context.entrepriseId,
    }), { status: 201 });
}

export async function PUT(request: NextRequest) {
    const { context, response } = await withTenant(request, WRITE_ROLES, WRITE_OPTIONS);
    if (!context) return response;
    const PrescripteurExterne = getTenantModel<IPrescripteurExterne>(context.connection, "PrescripteurExterne");
    const { id, nom, prenoms, specialite, telephone, actif } = await request.json();
    if (!id || !nom?.trim()) {
        return NextResponse.json({ error: "Données invalides" }, { status: 400 });
    }
    const maj = await PrescripteurExterne.findOneAndUpdate(
        { _id: id, ...getTenantFilter(context) },
        {
            nom: nom.trim(),
            prenoms: nettoyer(prenoms),
            specialite: nettoyer(specialite),
            telephone: nettoyer(telephone),
            actif: Boolean(actif),
        },
        { new: true }
    );
    if (!maj) return NextResponse.json({ error: "Prescripteur introuvable" }, { status: 404 });
    return NextResponse.json(maj);
}

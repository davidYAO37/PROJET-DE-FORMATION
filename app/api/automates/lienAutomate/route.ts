import { NextRequest, NextResponse } from "next/server";
import { withTenant, getTenantFilter } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { ILienAutomate } from "@/models/lienAutomate";

const ROLES = ["admin", "adminsuper", "biologiste", "technicienlabo"];

export async function GET(req: NextRequest) {
    const { context, response } = await withTenant(req, ROLES);
    if (!context) return response;
    const LienAutomate = getTenantModel<ILienAutomate>(context.connection, "LienAutomate");
    try {
        const lien = await LienAutomate.findOne(getTenantFilter(context)).sort({ createdAt: -1 });
        return NextResponse.json({ success: true, data: lien || {} });
    } catch (error) {
        console.error("Erreur GET LienAutomate:", error);
        return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    const { context, response } = await withTenant(req, ROLES, { actions: ["parametrage_actes_biologie"] });
    if (!context) return response;
    const LienAutomate = getTenantModel<ILienAutomate>(context.connection, "LienAutomate");
    try {
        const body = await req.json();
        const { nLienNFS, LienHormone, LienVS, LienBiochimie, LienLabo } = body;

        const existing = await LienAutomate.findOne(getTenantFilter(context)).sort({ createdAt: -1 });
        if (existing) {
            existing.nLienNFS = nLienNFS;
            existing.LienHormone = LienHormone;
            existing.LienVS = LienVS;
            existing.LienBiochimie = LienBiochimie;
            existing.LienLabo = LienLabo;
            await existing.save();
            return NextResponse.json({ success: true, data: existing, message: "Liens mis à jour" });
        }

        const nouveau = await LienAutomate.create({ ...getTenantFilter(context), nLienNFS, LienHormone, LienVS, LienBiochimie, LienLabo });
        return NextResponse.json({ success: true, data: nouveau, message: "Liens créés" }, { status: 201 });
    } catch (error) {
        console.error("Erreur POST LienAutomate:", error);
        return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
    }
}

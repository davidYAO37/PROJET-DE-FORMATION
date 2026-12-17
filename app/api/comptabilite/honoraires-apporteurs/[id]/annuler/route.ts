import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IHonoraireApporteur } from "@/models/HonoraireApporteur";
import { ILigneHonoraireApporteur } from "@/models/LigneHonoraireApporteur";
import { ILignePrestation } from "@/models/lignePrestation";
import { IConsultation } from "@/models/consultation";
import { checkApporteurActif } from "@/lib/apporteurService";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { context, response } = await withTenant(request, ["admin", "adminsuper", "comptable", "facturation"], { actions: ["export_comptable"] });
    if (!context) return response;
    const apporteurActif = await checkApporteurActif(context.entrepriseId);
    if (!apporteurActif) return NextResponse.json({ success: false, message: "L'entreprise ne travaille pas avec des apporteurs" }, { status: 403 });
    const Honoraire = getTenantModel<IHonoraireApporteur>(context.connection, "HonoraireApporteur");
    const Ligne = getTenantModel<ILigneHonoraireApporteur>(context.connection, "LigneHonoraireApporteur");
    const LignePrestation = getTenantModel<ILignePrestation>(context.connection, "LignePrestation");
    const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");
    const id = (await params).id;
    const honoraire = await Honoraire.findOneAndUpdate(
        { _id: id, montantPaye: 0, annule: { $ne: true } },
        { annule: true },
        { new: true }
    );
    if (!honoraire) {
        const existant = await Honoraire.findById(id).lean();
        if (!existant) return NextResponse.json({ success: false, message: "Bordereau introuvable" }, { status: 404 });
        if (existant.annule) return NextResponse.json({ success: false, message: "Bordereau déjà annulé" }, { status: 400 });
        return NextResponse.json({ success: false, message: "Annulez d'abord les paiements" }, { status: 400 });
    }
    const lignesBordereau = await Ligne.find({ HonoraireApporteur: id }).select("LignePrestation Consultation").lean();
    const idsLignes = lignesBordereau.map((l: any) => l.LignePrestation).filter(Boolean);
    const idsConsultations = lignesBordereau.map((l: any) => l.Consultation).filter(Boolean);
    if (idsLignes.length) await LignePrestation.updateMany({ _id: { $in: idsLignes } }, { apporteurPaye: false });
    if (idsConsultations.length) await Consultation.updateMany({ _id: { $in: idsConsultations } }, { apporteurPaye: false });
    await Ligne.deleteMany({ HonoraireApporteur: id });
    return NextResponse.json({ success: true });
}

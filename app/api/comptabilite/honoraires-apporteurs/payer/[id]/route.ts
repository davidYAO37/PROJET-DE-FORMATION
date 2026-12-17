import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IHonoraireApporteur } from "@/models/HonoraireApporteur";
import { IPaiementApporteur } from "@/models/PaiementApporteur";
import { checkApporteurActif, synchroniserApporteurPaye } from "@/lib/apporteurService";

const ROLES = ["admin", "adminsuper", "comptable", "facturation"];

async function updatePayment(request: NextRequest, id: string, remove: boolean) {
    const { context, response } = await withTenant(request, ROLES, { actions: ["export_comptable"] });
    if (!context) return response;
    const apporteurActif = await checkApporteurActif(context.entrepriseId);
    if (!apporteurActif) return NextResponse.json({ success: false, message: "L'entreprise ne travaille pas avec des apporteurs" }, { status: 403 });
    const Honoraire = getTenantModel<IHonoraireApporteur>(context.connection, "HonoraireApporteur");
    const Paiement = getTenantModel<IPaiementApporteur>(context.connection, "PaiementApporteur");
    const body = await request.json().catch(() => ({}));
    const paiement = await Paiement.findById(id);
    if (!paiement?.HonoraireApporteur) return NextResponse.json({ success: false, message: "Paiement introuvable" }, { status: 404 });
    const honoraire = await Honoraire.findById(paiement.HonoraireApporteur);
    if (!honoraire) return NextResponse.json({ success: false, message: "Bordereau introuvable" }, { status: 404 });
    const ancienMontant = Math.round(Number(paiement.montant));
    const nouveauMontant = remove ? 0 : Math.round(Number(body.montant));
    if (!remove && (!Number.isFinite(nouveauMontant) || nouveauMontant <= 0)) return NextResponse.json({ success: false, message: "Montant invalide" }, { status: 400 });

    // Réserver le paiement de façon conditionnelle : échoue s'il a été modifié entre-temps
    const reserve = remove
        ? await Paiement.findOneAndDelete({ _id: id, montant: ancienMontant })
        : await Paiement.findOneAndUpdate(
            { _id: id, montant: ancienMontant },
            { montant: nouveauMontant, modePaiement: body.modePaiement, banque: body.banque, numeroCheque: body.numeroCheque, recuPar: body.recuPar, payePar: body.payePar },
            { new: true }
        );
    if (!reserve) return NextResponse.json({ success: false, message: "Paiement modifié entre-temps" }, { status: 409 });

    const delta = nouveauMontant - ancienMontant;
    const honoraireMaj = await Honoraire.findOneAndUpdate(
        { _id: honoraire._id, annule: { $ne: true }, ...(delta > 0 ? { resteAPayer: { $gte: delta } } : {}) },
        { $inc: { montantPaye: delta, resteAPayer: -delta } },
        { new: true }
    );
    if (!honoraireMaj) {
        // Restaurer le paiement réservé
        if (remove) await Paiement.create({ ...reserve.toObject(), montant: ancienMontant });
        else await Paiement.findOneAndUpdate({ _id: id, montant: nouveauMontant }, { montant: ancienMontant });
        const existe = await Honoraire.exists({ _id: honoraire._id, annule: { $ne: true } });
        return NextResponse.json({ success: false, message: existe ? "Le montant dépasse le reste à payer" : "Bordereau introuvable ou annulé" }, { status: existe ? 400 : 404 });
    }
    if (!remove) await Paiement.findByIdAndUpdate(id, { resteAPayer: honoraireMaj.resteAPayer });
    await synchroniserApporteurPaye(context.connection, honoraire._id);
    return NextResponse.json({ success: true });
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) { return updatePayment(request, (await params).id, false); }
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) { return updatePayment(request, (await params).id, true); }

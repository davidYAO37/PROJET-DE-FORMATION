import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { withTenant } from "@/lib/withTenant";
import { checkAccesFne, getFneModels, construirePayloadFne, calculerSoldeFacture } from "@/lib/fneService";

/**
 * GET - État FNE d'une facture (document associé, référence, token QR).
 * ?apercu=1 : construit aussi le payload qui serait envoyé à la DGI, sans
 * certifier (aperçu avant validation côté écran, badge d'impression).
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { context, response } = await withTenant(req);
  if (!context) return response;
  const denied = await checkAccesFne(context, "lecture");
  if (denied) return denied;

  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ success: false, error: "Identifiant invalide." }, { status: 400 });
    }
    const avecApercu = new URL(req.url).searchParams.get("apercu") === "1";
    const complet = new URL(req.url).searchParams.get("complet") === "1";

    const { FneDocument, Facturation, LigneFacture, filter } = getFneModels(context);
    const facture = await Facturation.findOne({ _id: id, ...filter }).lean();
    if (!facture) {
      return NextResponse.json({ success: false, error: "Facture introuvable." }, { status: 404 });
    }

    const doc = await FneDocument.findOne({ factureId: id, typeDocument: "vente", ...filter })
      .select("statut referenceFne tokenQr fneId certifieLe certifiePar erreur tentatives avoirs soldeStickers montant template")
      .lean();

    const solde = await calculerSoldeFacture(context, facture);

    let apercu = null;
    if (avecApercu) {
      apercu = await construirePayloadFne(context, facture).catch((e: any) => ({
        erreur: e?.message || "Impossible de construire le payload.",
      }));
    }

    // ?complet=1 : données nécessaires à l'impression de la facture certifiée.
    let lignes: unknown[] = [];
    let detailFacture: Record<string, unknown> | null = null;
    if (complet) {
      const { Numfacture, CodePrestation, PatientP, SOCIETE_PATIENT, SocieteP, Assurance,
        Montanttotal, TotalapayerPatient, PartAssuranceP, reduction, tauxreduction, MotifRemise,
        MontantRecu, Restapayer, TotalPaye, Modepaiement, DateFacturation, DatePres,
        Designationtypeacte, typefacture, NomMed, Taux, Numcarte, NumBon,
        FacturePar, SaisiPar, Heure_Facturation, StatutFacture } = facture as any;
      detailFacture = {
        Numfacture, CodePrestation, PatientP, SOCIETE_PATIENT, SocieteP, Assurance,
        Montanttotal, TotalapayerPatient, PartAssuranceP, reduction, tauxreduction, MotifRemise,
        MontantRecu, Restapayer, TotalPaye, Modepaiement, DateFacturation, DatePres,
        Designationtypeacte, typefacture, NomMed, Taux, Numcarte, NumBon,
        FacturePar, SaisiPar, Heure_Facturation, StatutFacture,
      };
      lignes = await LigneFacture.find({ IDFACTURATION: facture._id })
        .select("ACTEF Totalacte TotalHT Matricule")
        .lean();
    }

    return NextResponse.json({
      success: true,
      data: {
        factureId: id,
        numfacture: (facture as any).Numfacture || (facture as any).CodePrestation || "",
        annulee: (facture as any).factureannule === true,
        soldee: solde.soldee,
        resteAPayer: solde.reste,
        montantEncaisse: solde.encaisse,
        statut: doc?.statut || "a_certifier",
        referenceFne: doc?.referenceFne || null,
        tokenQr: doc?.tokenQr || null,
        certifieLe: doc?.certifieLe || null,
        certifiePar: doc?.certifiePar || null,
        erreur: doc?.erreur || null,
        avoirs: doc?.avoirs || [],
        apercu,
        facture: detailFacture,
        lignes,
      },
    });
  } catch (error) {
    console.error("Erreur GET facture FNE:", error);
    return NextResponse.json({ success: false, error: "Erreur serveur" }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { withSuivi } from "@/lib/suiviService";
import { getTenantFilter } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IEncaissementCaisse } from "@/models/EncaissementCaisse";
import { IRendezVous } from "@/models/RendezVous";
import { IExamenHospitalisation } from "@/models/examenHospit";
import { IConsultation } from "@/models/consultation";
import { FILTRE_HORS_EXAMEN_DIRECT } from "@/lib/examenDirect";
import { ISortieStock } from "@/models/SortieStock";

/**
 * GET - Tableau de bord temps réel (suivi d'activité).
 * Ne calcule les indicateurs que pour les services acceptés par
 * l'entreprise ET visibles par l'utilisateur. Les montants ne prennent
 * en compte que les encaissements non annulés.
 */
export async function GET(req: NextRequest) {
  const { context, response, acces } = await withSuivi(req);
  if (!context || !acces) {
    return (
      response ??
      NextResponse.json({ success: false, error: "Accès interdit" }, { status: 403 })
    );
  }

  try {
    const filter = getTenantFilter(context);
    const debut = new Date(); debut.setHours(0, 0, 0, 0);
    const fin = new Date(); fin.setHours(23, 59, 59, 999);
    const jour = { $gte: debut, $lte: fin };
    const visibles = acces.servicesVisibles;
    const data: Record<string, any> = {};

    const taches: Promise<void>[] = [];

    if (visibles.includes("caisse")) {
      const EncaissementCaisse = getTenantModel<IEncaissementCaisse>(context.connection, "EncaissementCaisse");
      const match = { ...filter, DateEncaissement: jour, StatutAnnulation: { $ne: "validee" } };
      taches.push((async () => {
        const il7 = new Date(debut.getTime() - 6 * 86400000);
        const [jourAgg, parMode, serie] = await Promise.all([
          EncaissementCaisse.aggregate([
            { $match: match },
            { $group: { _id: null, total: { $sum: "$Montantencaisse" }, nb: { $sum: 1 } } },
          ]),
          EncaissementCaisse.aggregate([
            { $match: match },
            { $group: { _id: "$Modepaiement", montant: { $sum: "$Montantencaisse" }, nb: { $sum: 1 } } },
            { $sort: { montant: -1 } },
          ]),
          EncaissementCaisse.aggregate([
            { $match: { ...filter, DateEncaissement: { $gte: il7 }, StatutAnnulation: { $ne: "validee" } } },
            { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$DateEncaissement" } }, total: { $sum: "$Montantencaisse" }, nb: { $sum: 1 } } },
            { $sort: { _id: 1 } },
          ]),
        ]);
        const map = new Map(serie.map((s: any) => [s._id, s]));
        const serie7j: { date: string; total: number; nb: number }[] = [];
        for (let i = 6; i >= 0; i--) {
          const cle = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
          const s: any = map.get(cle);
          serie7j.push({ date: cle, total: s?.total || 0, nb: s?.nb || 0 });
        }
        data.caisse = {
          totalJour: jourAgg[0]?.total || 0,
          nbJour: jourAgg[0]?.nb || 0,
          parMode: parMode.map((m: any) => ({ mode: m._id || "Autre", montant: m.montant, nb: m.nb })),
          serie7j,
        };
      })());
    }

    if (visibles.includes("accueil")) {
      const RendezVous = getTenantModel<IRendezVous>(context.connection, "RendezVous");
      taches.push((async () => {
        const [parStatut, total] = await Promise.all([
          RendezVous.aggregate([
            { $match: { ...filter, RENDEZVOUSLE: jour } },
            { $group: { _id: "$StatutRdv", nb: { $sum: 1 } } },
          ]),
          RendezVous.countDocuments({ ...filter, RENDEZVOUSLE: jour }),
        ]);
        data.accueil = {
          rdvJour: total,
          rdvParStatut: parStatut.map((s: any) => ({ statut: s._id || "—", nb: s.nb })),
        };
      })());
    }

    if (visibles.includes("laboratoire")) {
      const ExamenHospitalisation = getTenantModel<IExamenHospitalisation>(context.connection, "ExamenHospitalisation");
      taches.push((async () => {
        const parStatut = await ExamenHospitalisation.aggregate([
          { $match: { ...filter, Designationtypeacte: "EXAMEN BIOLOGIQUE" } },
          { $group: { _id: "$StatutLaboratoire", nb: { $sum: 1 } } },
        ]);
        const nb = (statut: number) => parStatut.find((s: any) => s._id === statut)?.nb || 0;
        data.laboratoire = {
          aReceptionner: nb(1),
          aSaisir: nb(2),
          envoyesAuBiologiste: nb(3),
        };
      })());
    }

    if (visibles.includes("medecin")) {
      const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");
      taches.push((async () => {
        const [total, parMedecin] = await Promise.all([
          Consultation.countDocuments({ ...filter, ...FILTRE_HORS_EXAMEN_DIRECT, Date_consulation: jour }),
          Consultation.aggregate([
            { $match: { ...filter, ...FILTRE_HORS_EXAMEN_DIRECT, Date_consulation: jour } },
            { $group: { _id: "$Medecin", nb: { $sum: 1 } } },
            { $sort: { nb: -1 } },
            { $limit: 10 },
          ]),
        ]);
        data.medecin = {
          consultationsJour: total,
          parMedecin: parMedecin.map((m: any) => ({ medecin: m._id || "—", nb: m.nb })),
        };
      })());
    }

    if (visibles.includes("pharmacie")) {
      const SortieStock = getTenantModel<ISortieStock>(context.connection, "SortieStock");
      taches.push((async () => {
        const agg = await SortieStock.aggregate([
          { $match: { ...filter, DateSortie: jour } },
          { $group: { _id: null, nb: { $sum: 1 }, quantite: { $sum: "$Quantite" }, montant: { $sum: "$Prix_TotalS" } } },
        ]);
        data.pharmacie = {
          sortiesJour: agg[0]?.nb || 0,
          quantiteJour: agg[0]?.quantite || 0,
          montantJour: agg[0]?.montant || 0,
        };
      })());
    }

    await Promise.all(taches);

    return NextResponse.json({
      success: true,
      data: {
        genereLe: new Date().toISOString(),
        servicesVisibles: visibles,
        ...data,
      },
    });
  } catch (error) {
    console.error("Erreur GET tableau de bord suivi:", error);
    return NextResponse.json({ success: false, error: "Erreur serveur" }, { status: 500 });
  }
}

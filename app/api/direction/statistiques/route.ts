import { NextRequest, NextResponse } from "next/server";
import { withTenant, getTenantFilter } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IEncaissementCaisse } from "@/models/EncaissementCaisse";
import { IConsultation } from "@/models/consultation";
import { IPatient } from "@/models/patient";
import { ILignePrestation } from "@/models/lignePrestation";
import { IRendezVous } from "@/models/RendezVous";
import { IStock } from "@/models/Stock";
import { IEntreeStock } from "@/models/EntreeStock";
import { IExamenHospitalisation } from "@/models/examenHospit";
import { ITypeActe } from "@/models/TypeActe";

const READ_ROLES = ["admin", "comptable"];

function toMonth(d: unknown): string | null {
  const date = d ? new Date(d as any) : null;
  return date && !isNaN(date.getTime())
    ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
    : null;
}

const MODE_PAIEMENT_COLORS = ["#0d6efd", "#20c997", "#fd7e14", "#6f42c1", "#dc3545", "#0dcaf0", "#ffc107", "#6c757d"];
const SERVICE_COLORS = ["#0d6efd", "#20c997", "#fd7e14", "#6f42c1", "#dc3545", "#0dcaf0", "#ffc107", "#e83e8c", "#198754", "#6c757d"];

export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req, READ_ROLES);
  if (!context) return response;

  const EncaissementCaisse = getTenantModel<IEncaissementCaisse>(context.connection, "EncaissementCaisse");
  const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");
  const Patient = getTenantModel<IPatient>(context.connection, "Patient");
  const LignePrestation = getTenantModel<ILignePrestation>(context.connection, "LignePrestation");
  const RendezVous = getTenantModel<IRendezVous>(context.connection, "RendezVous");
  const Stock = getTenantModel<IStock>(context.connection, "Stock");
  const EntreeStock = getTenantModel<IEntreeStock>(context.connection, "EntreeStock");
  const ExamenHospitalisation = getTenantModel<IExamenHospitalisation>(context.connection, "ExamenHospitalisation");
  const TypeActe = getTenantModel<ITypeActe>(context.connection, "TypeActe");

  try {
    const { searchParams } = new URL(req.url);
    const dateDebut = searchParams.get("dateDebut");
    const dateFin = searchParams.get("dateFin");

    const now = new Date();
    const debut = dateDebut ? new Date(dateDebut) : new Date(now.getFullYear(), 0, 1);
    const fin = dateFin ? new Date(`${dateFin}T23:59:59.999`) : now;
    const tenantFilter = getTenantFilter(context);

    const debutJour = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const finJour = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const dateLimitePeremption = new Date(now.getTime() + 30 * 24 * 3600 * 1000);

    const [
      encaissements,
      consultations,
      nouveauxPatients,
      totalPatients,
      lignesPeriode,
      rdvAujourdhui,
      ruptures,
      sousSeuil,
      lotsPerimes,
      lotsProchesPeremption,
      hospitalisationsEnCours,
      typesActe,
    ] = await Promise.all([
      EncaissementCaisse.find({
        ...tenantFilter,
        DateEncaissement: { $gte: debut, $lte: fin },
        $or: [{ AnnulationOrdonneLe: null }, { AnnulationOrdonneLe: { $exists: false } }],
      })
        .select("Montantencaisse Modepaiement DateEncaissement")
        .lean<any[]>(),
      Consultation.countDocuments({ ...tenantFilter, Date_consulation: { $gte: debut, $lte: fin } }),
      Patient.countDocuments({ ...tenantFilter, createdAt: { $gte: debut, $lte: fin } }),
      Patient.countDocuments({ ...tenantFilter }),
      LignePrestation.find({ ...tenantFilter, dateLignePrestation: { $gte: debut, $lte: fin } })
        .select("prestation lettreCle qte prixTotal actePayeCaisse datePaiementCaisse")
        .lean<any[]>(),
      RendezVous.countDocuments({ ...tenantFilter, RENDEZVOUSLE: { $gte: debutJour, $lte: finJour }, PatientR: { $nin: ["", null] } }),
      Stock.find({ ...tenantFilter, $or: [{ QteEnStock: { $lte: 0 } }, { QteEnStock: null }] })
        .select("Medicament Reference QteEnStock")
        .limit(10)
        .lean<any[]>(),
      Stock.find({
        ...tenantFilter,
        QteMinimum: { $gt: 0 },
        QteEnStock: { $gt: 0 },
        $expr: { $lte: ["$QteEnStock", "$QteMinimum"] },
      })
        .select("Medicament Reference QteEnStock QteMinimum")
        .limit(10)
        .lean<any[]>(),
      EntreeStock.countDocuments({ ...tenantFilter, DatePeremption: { $lt: now } }),
      EntreeStock.countDocuments({ ...tenantFilter, DatePeremption: { $gte: now, $lte: dateLimitePeremption } }),
      ExamenHospitalisation.countDocuments({
        ...tenantFilter,
        Entrele: { $lte: now },
        $or: [
          { statutHospitalisation: "en_cours" },
          { SortieLe: null },
          { SortieLe: { $exists: false } },
          { SortieLe: { $gte: now } },
        ],
      }),
      TypeActe.find({}).select("Designation LettresCles").lean<any[]>(),
    ]);

    // ---------- CA par service (via lettreCle -> TypeActe) ----------
    const lettreCleToService = new Map<string, string>();
    for (const t of typesActe) {
      for (const cle of t.LettresCles || []) {
        if (cle) lettreCleToService.set(String(cle).toUpperCase(), t.Designation || String(cle));
      }
    }

    let caEncaisse = 0;
    let montantNonEncaisse = 0;
    let actesNonPayes = 0;
    const modePaiementMap = new Map<string, number>();
    const serviceMap = new Map<string, number>();
    const prestationMap = new Map<string, { actes: number; montant: number }>();
    const parMoisMap = new Map<string, { encaisse: number; actes: number }>();
    const moisEntry = (m: string) => {
      const e = parMoisMap.get(m) || { encaisse: 0, actes: 0 };
      parMoisMap.set(m, e);
      return e;
    };

    for (const e of encaissements) {
      const montant = e.Montantencaisse || 0;
      caEncaisse += montant;
      const mode = (e.Modepaiement || "Autre").trim() || "Autre";
      modePaiementMap.set(mode, (modePaiementMap.get(mode) || 0) + montant);
      const m = toMonth(e.DateEncaissement);
      if (m) moisEntry(m).encaisse += montant;
    }

    for (const l of lignesPeriode) {
      const montant = l.prixTotal ?? (l.qte || 1) * (l.prix || 0);
      const cle = String(l.lettreCle || "").toUpperCase();
      const service = lettreCleToService.get(cle) || (cle ? `Lettre ${cle}` : "Autre");
      serviceMap.set(service, (serviceMap.get(service) || 0) + montant);
      const m = toMonth(l.dateLignePrestation);
      if (m) moisEntry(m).actes += l.qte || 1;
      const paye = l.actePayeCaisse === "Payé" || !!l.datePaiementCaisse;
      if (!paye) {
        actesNonPayes++;
        montantNonEncaisse += montant;
      }
      const nom = (l.prestation || "Acte").trim();
      const ep = prestationMap.get(nom) || { actes: 0, montant: 0 };
      ep.actes += l.qte || 1;
      ep.montant += montant;
      prestationMap.set(nom, ep);
    }

    const parMois = [...parMoisMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([mois, v]) => ({ mois, ...v }));

    return NextResponse.json({
      periode: { debut, fin },
      totals: {
        caEncaisse: Math.round(caEncaisse),
        nbEncaissements: encaissements.length,
        consultations,
        nouveauxPatients,
        totalPatients,
        rdvAujourdhui,
        hospitalisationsEnCours,
        actesNonPayes,
        montantNonEncaisse: Math.round(montantNonEncaisse),
      },
      alertesStock: {
        ruptures: ruptures.length,
        sousSeuil: sousSeuil.length,
        lotsPerimes,
        lotsProchesPeremption,
        details: [
          ...ruptures.map((s: any) => ({ nom: s.Medicament || s.Reference || "?", detail: "Rupture de stock" })),
          ...sousSeuil.map((s: any) => ({
            nom: s.Medicament || s.Reference || "?",
            detail: `${s.QteEnStock ?? 0} restant(s) (seuil ${s.QteMinimum})`,
          })),
        ],
      },
      parMois,
      parModePaiement: [...modePaiementMap.entries()]
        .map(([label, value], i) => ({ label, value: Math.round(value), color: MODE_PAIEMENT_COLORS[i % MODE_PAIEMENT_COLORS.length] }))
        .sort((a, b) => b.value - a.value),
      parService: [...serviceMap.entries()]
        .map(([label, value], i) => ({ label, value: Math.round(value), color: SERVICE_COLORS[i % SERVICE_COLORS.length] }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 10),
      topPrestations: [...prestationMap.entries()]
        .map(([nom, v]) => ({ nom, actes: v.actes, montant: Math.round(v.montant) }))
        .sort((a, b) => b.montant - a.montant)
        .slice(0, 10),
    });
  } catch (error) {
    console.error("Erreur statistiques direction:", error);
    return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
  }
}

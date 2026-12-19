import { NextRequest, NextResponse } from "next/server";
import type { PipelineStage } from "mongoose";
import { withTenant } from "@/lib/withTenant";
import { checkAccesFne, getFneModels } from "@/lib/fneService";
import { accentInsensitiveRegex } from "@/lib/searchText";

const STATUTS = ["a_certifier", "en_cours", "certifiee", "erreur", "avoir_emis"] as const;

/**
 * GET - File de certification : factures du tenant jointes à leur document FNE.
 * Une facture sans document FNE vaut statut "a_certifier".
 * Params : ?statut=a_certifier[,en_cours,...] (multi-valeurs), ?q=, ?limit=, ?skip=
 */
export async function GET(req: NextRequest) {
  const { context, response } = await withTenant(req);
  if (!context) return response;
  const denied = await checkAccesFne(context, "lecture");
  if (denied) return denied;

  try {
    const { Facturation, EncaissementCaisse, filter } = getFneModels(context);
    const url = new URL(req.url);
    const statutsDemandes = (url.searchParams.get("statut") || "")
      .split(",")
      .map((s) => s.trim())
      .filter((s): s is (typeof STATUTS)[number] => (STATUTS as readonly string[]).includes(s));
    const q = (url.searchParams.get("q") || "").trim();
    const du = url.searchParams.get("du") || "";
    const au = url.searchParams.get("au") || "";
    const assurance = (url.searchParams.get("assurance") || "").trim();
    const medecin = (url.searchParams.get("medecin") || "").trim();
    const limit = Math.min(Number(url.searchParams.get("limit")) || 50, 200);
    const skip = Math.max(Number(url.searchParams.get("skip")) || 0, 0);

    const requete: Record<string, unknown> = {
      ...filter,
      factureannule: { $ne: true },
      // Les délivrances pharmacie sont dispensées de FNE (LPF art. 145).
      Designationtypeacte: { $not: /^PHARMACIE$/i },
      IDPRESCRIPTION: null,
    };
    if (q) {
      const regex = accentInsensitiveRegex(q);
      requete.$or = [
        { Numfacture: regex },
        { PatientP: regex },
        { CodePrestation: regex },
        { SOCIETE_PATIENT: regex },
        { SocieteP: regex },
      ];
    }
    if (du || au) {
      const debut = du ? new Date(`${du}T00:00:00`) : new Date(0);
      const fin = au ? new Date(`${au}T23:59:59.999`) : new Date(8640000000000000);
      const plage = { $gte: debut, $lte: fin };
      // DateFacturation en priorité ; createdAt en repli pour les anciennes factures.
      requete.$and = [
        {
          $or: [
            { DateFacturation: plage },
            {
              $and: [
                { $or: [{ DateFacturation: { $exists: false } }, { DateFacturation: null }] },
                { createdAt: plage },
              ],
            },
          ],
        },
      ];
    }
    if (assurance) {
      requete.Assurance = accentInsensitiveRegex(assurance);
    }
    if (medecin) {
      requete.NomMed = accentInsensitiveRegex(medecin);
    }

    const pipeline: PipelineStage[] = [
      { $match: requete },
      {
        $lookup: {
          from: "fnedocuments",
          let: { fid: "$_id" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$factureId", "$$fid"] },
                    { $eq: ["$typeDocument", "vente"] },
                  ],
                },
              },
            },
            {
              $project: {
                statut: 1,
                referenceFne: 1,
                tokenQr: 1,
                soldeStickers: 1,
                certifieLe: 1,
                certifiePar: 1,
                erreur: 1,
                tentatives: 1,
                avoirs: 1,
              },
            },
          ],
          as: "fne",
        },
      },
      { $unwind: { path: "$fne", preserveNullAndEmptyArrays: true } },
      { $addFields: { statutFne: { $ifNull: ["$fne.statut", "a_certifier"] } } },
    ];
    if (statutsDemandes.length) {
      pipeline.push({ $match: { statutFne: { $in: statutsDemandes } } });
    }
    pipeline.push({ $sort: { DateFacturation: -1, createdAt: -1 } });

    const [facet] = await Facturation.aggregate([
      ...pipeline,
      {
        $facet: {
          lignes: [
            { $skip: skip },
            { $limit: limit },
            {
              $project: {
                Numfacture: 1,
                CodePrestation: 1,
                PatientP: 1,
                SOCIETE_PATIENT: 1,
                SocieteP: 1,
                Assurance: 1,
                Montanttotal: 1,
                TotalapayerPatient: 1,
                StatutFacture: 1,
                Restapayer: 1,
                StatutPaiement: 1,
                DateFacturation: 1,
                Modepaiement: 1,
                createdAt: 1,
                fne: 1,
                statutFne: 1,
              },
            },
          ],
          total: [{ $count: "n" }],
        },
      },
    ]);

    // Reste réel = Restapayer (reste initial, jamais décrémenté) - somme des
    // encaissements de caisse liés à la facture. Les encaissements annulés sont
    // supprimés de la collection, il n'y a rien à exclure.
    const lignesBrutes: any[] = facet?.lignes || [];
    const ids = lignesBrutes.map((f) => String(f._id));
    const encaisse = new Map<string, number>();
    if (ids.length) {
      const agregats = await EncaissementCaisse.aggregate([
        { $match: { IDFACTURATION: { $in: ids }, ...filter } },
        { $group: { _id: "$IDFACTURATION", total: { $sum: { $ifNull: ["$Montantencaisse", 0] } } } },
      ]);
      for (const a of agregats) encaisse.set(String(a._id), Number(a.total) || 0);
    }

    const lignes = lignesBrutes.map((f: any) => {
      const du = Number(f.Restapayer ?? f.TotalapayerPatient ?? f.Montanttotal ?? 0);
      const encaisseTotal = encaisse.get(String(f._id)) ?? 0;
      const reste = Math.max(0, du - encaisseTotal);
      return {
      factureId: String(f._id),
      numfacture: f.Numfacture || f.CodePrestation || "",
      patient: f.PatientP || "",
      societe: f.SOCIETE_PATIENT || f.SocieteP || f.Assurance || "",
      montant: Number(f.TotalapayerPatient ?? f.Montanttotal ?? 0),
      soldee: reste <= 0.5,
      resteAPayer: reste,
      montantEncaisse: encaisseTotal,
      statutPaiement: f.StatutPaiement || "",
      date: f.DateFacturation || f.createdAt,
      modePaiement: f.Modepaiement || "",
      statut: f.statutFne,
      fneDocumentId: f.fne?._id ? String(f.fne._id) : null,
      referenceFne: f.fne?.referenceFne || null,
      tokenQr: f.fne?.tokenQr || null,
      certifieLe: f.fne?.certifieLe || null,
      certifiePar: f.fne?.certifiePar || null,
      erreur: f.fne?.erreur || null,
      tentatives: f.fne?.tentatives || 0,
      nbAvoirs: (f.fne?.avoirs || []).length,
      };
    });

    return NextResponse.json({
      success: true,
      data: { lignes, total: facet?.total?.[0]?.n ?? 0 },
    });
  } catch (error) {
    console.error("Erreur GET factures FNE:", error);
    return NextResponse.json({ success: false, error: "Erreur serveur" }, { status: 500 });
  }
}

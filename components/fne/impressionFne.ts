// Impression d'une facture certifiée avec son sticker FNE (QR de vérification
// + référence officielle). Appelée depuis la liste des documents certifiés ;
// la donnée provient de GET /api/fne/facture/[id]?complet=1.

import QRCode from "qrcode";
import { apiFne } from "./api";

const fmt = (n?: number | null) =>
  `${Number(n || 0).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} FCFA`;

const enteteEntreprise = (entreprise: any): string => `
  <div class="header">
    ${entreprise?.LogoE ? `<img src="${entreprise.LogoE}" alt="logo" />` : ""}
    <div>
      <div style="font-size:15px;font-weight:bold;">${entreprise?.NomSociete || ""}</div>
      <div style="font-size:11px;color:#555;white-space:pre-line;">${entreprise?.EnteteSociete || ""}</div>
    </div>
  </div>`;

const piedEntreprise = (entreprise: any): string =>
  entreprise?.PiedPageSociete
    ? `<div style="margin-top:18px;font-size:10px;color:#666;text-align:center;white-space:pre-line;">${entreprise.PiedPageSociete}</div>`
    : "";

/**
 * Récupère la facture + son état FNE puis ouvre une fenêtre d'impression.
 * La facture imprimée porte le bloc « Facture normalisée électronique »
 * (QR + référence) lorsqu'elle est certifiée ; sinon la mention
 * « en attente de certification ».
 */
export async function imprimerFactureFne(
  factureId: string,
  entreprise: any
): Promise<{ ok: boolean; error?: string }> {
  try {
    const data = await apiFne(`/api/fne/facture/${factureId}?complet=1`);
    const { facture, lignes, statut, referenceFne, tokenQr, certifieLe, certifiePar, avoirs } =
      data.data || {};
    if (!facture) return { ok: false, error: "Facture introuvable." };

    const certifiee = statut === "certifiee" || statut === "avoir_emis";
    const dateFacture = facture.DateFacturation
      ? new Date(facture.DateFacturation).toLocaleDateString("fr-FR")
      : facture.DatePres
        ? new Date(facture.DatePres).toLocaleDateString("fr-FR")
        : "—";

    const qrDataUrl =
      certifiee && tokenQr
        ? await QRCode.toDataURL(tokenQr, { margin: 1, width: 160 }).catch(() => "")
        : "";

    const blocFne = certifiee
      ? `
      <div style="margin-top:14px; border:1px dashed #888; border-radius:6px; padding:8px 10px; display:flex; align-items:center; gap:12px;">
        ${qrDataUrl ? `<img src="${qrDataUrl}" style="width:72px;height:72px;" />` : ""}
        <div style="font-size:10px;color:#444;line-height:1.55;">
          <strong style="text-transform:uppercase;">Facture normalisée électronique</strong><br/>
          Référence FNE : <strong>${referenceFne || "—"}</strong><br/>
          Certifiée par la plateforme FNE — DGI${certifieLe ? ` le ${new Date(certifieLe).toLocaleDateString("fr-FR")}` : ""}${certifiePar ? ` par ${certifiePar}` : ""}.${tokenQr ? " Vérifiez via le QR code." : ""}
          ${statut === "avoir_emis" ? `<br/><span style="color:#b91c1c;font-weight:bold;">AVOIR ÉMIS${avoirs?.length ? ` — réf. ${avoirs[avoirs.length - 1].referenceFne || "—"}` : ""}</span>` : ""}
        </div>
      </div>`
      : `
      <div style="margin-top:14px; border:1px dashed #f59e0b; border-radius:6px; padding:6px 10px; font-size:10px; color:#92400e;">
        Facture en attente de certification FNE — ce document n'est pas encore normalisé.
      </div>`;

    const lignesHtml =
      (lignes || []).length > 0
        ? lignes
            .map(
              (l: any) => `<tr>
                <td>${l.ACTEF || "Prestation"}</td>
                <td class="text-right">${l.Matricule || "—"}</td>
                <td class="text-right">${fmt(l.Totalacte ?? l.TotalHT)}</td>
              </tr>`
            )
            .join("")
        : `<tr>
            <td>${facture.Designationtypeacte || facture.typefacture || "Prestations"}</td>
            <td class="text-right">—</td>
            <td class="text-right">${fmt(facture.TotalapayerPatient ?? facture.Montanttotal)}</td>
          </tr>`;

    const html = `<!DOCTYPE html>
      <html><head><meta charset="utf-8"><title>Facture ${facture.Numfacture || facture.CodePrestation}</title>
      <style>
        body { font-family: Arial, sans-serif; font-size: 12px; margin: 20px; color: #222; }
        .header { display: flex; align-items: center; margin-bottom: 10px; gap: 12px; }
        .header img { max-height: 80px; max-width: 80px; }
        h2 { text-align: center; font-size: 16px; text-transform: uppercase; margin: 10px 0 4px; }
        .ref { text-align: center; color: #555; font-size: 11px; margin-bottom: 12px; }
        .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 20px; border: 1px solid #ddd; padding: 10px; border-radius: 4px; margin-bottom: 12px; }
        .info-label { font-weight: bold; min-width: 120px; color: #555; display: inline-block; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        th { background: #1565c0; color: #fff; padding: 5px 8px; font-size: 11px; text-align: left; }
        td { padding: 5px 8px; border-bottom: 1px solid #eee; font-size: 11px; }
        .text-right { text-align: right; }
        .total-row { font-weight: bold; background: #f5f5f5; }
        .badge-payee { background: #388e3c; color: #fff; padding: 2px 8px; border-radius: 10px; font-size: 10px; }
        .badge-nonpayee { background: #c62828; color: #fff; padding: 2px 8px; border-radius: 10px; font-size: 10px; }
        @media print { body { margin: 10px; } }
      </style></head><body>
      ${enteteEntreprise(entreprise)}
      <h2>Facture Médicale</h2>
      <div class="ref">N° ${facture.Numfacture || "—"} &nbsp;|&nbsp; Code : ${facture.CodePrestation || "—"}</div>
      <div class="info-grid">
        <div><span class="info-label">Patient :</span>${facture.PatientP || "—"}</div>
        <div><span class="info-label">Date :</span>${dateFacture}</div>
        <div><span class="info-label">Société :</span>${facture.SOCIETE_PATIENT || facture.SocieteP || "—"}</div>
        <div><span class="info-label">Assurance :</span>${facture.Assurance || "NON ASSURÉ"}${facture.Taux ? ` (${facture.Taux}%)` : ""}</div>
        <div><span class="info-label">Médecin :</span>${facture.NomMed || "—"}</div>
        <div><span class="info-label">Mode paiement :</span>${facture.Modepaiement || "—"}</div>
      </div>
      <table>
        <thead><tr>
          <th>Désignation</th>
          <th class="text-right">Réf.</th>
          <th class="text-right">Montant</th>
        </tr></thead>
        <tbody>${lignesHtml}
          <tr class="total-row"><td>Total</td><td></td><td class="text-right">${fmt(facture.Montanttotal)}</td></tr>
          <tr><td>Part assurance</td><td></td><td class="text-right">${fmt(facture.PartAssuranceP)}</td></tr>
          <tr><td>Réduction${facture.tauxreduction ? ` (${facture.tauxreduction}%)` : ""}</td><td></td><td class="text-right">${fmt(facture.reduction)}</td></tr>
          <tr class="total-row"><td>Total payé</td><td></td><td class="text-right">${fmt(facture.TotalPaye)}</td></tr>
          <tr><td>Reste à payer</td><td></td><td class="text-right">${fmt(facture.Restapayer)}</td></tr>
        </tbody>
      </table>
      <div style="margin-top:14px; display:flex; justify-content:space-between; align-items:center; font-size:11px; color:#555;">
        <div>Statut : <span class="${facture.StatutFacture ? "badge-payee" : "badge-nonpayee"}">${facture.StatutFacture ? "PAYÉE" : "NON SOLDÉE"}</span></div>
        <div>Saisi par : ${facture.FacturePar || facture.SaisiPar || "—"}${facture.Heure_Facturation ? ` | ${facture.Heure_Facturation}` : ""}</div>
      </div>
      ${blocFne}
      ${piedEntreprise(entreprise)}
      </body></html>`;

    const win = window.open("", "_blank");
    if (!win) return { ok: false, error: "Fenêtre d'impression bloquée par le navigateur." };
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 400);
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.message || "Impression impossible." };
  }
}

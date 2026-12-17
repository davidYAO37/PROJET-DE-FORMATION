import PDFDocument from "pdfkit";
import { NextResponse } from "next/server";

export async function documentGestionPDF(titre: string, sections: { titre: string; lignes: string[] }[], fichier: string) {
  const doc = new PDFDocument({ size: "A4", margin: 48, bufferPages: true, info: { Title: titre, Author: "Easy Medical" } });
  const chunks: Buffer[] = [];
  const termine = new Promise<Buffer>((resolve, reject) => { doc.on("data", chunk => chunks.push(chunk)); doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject); });
  const texte = (s: string) => s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "");
  doc.fillColor("#183451").font("Helvetica-Bold").fontSize(22).text(texte(titre));
  doc.font("Helvetica").fontSize(9).fillColor("#64748b").text("Easy Medical · Gestion administrative · XOF").moveDown(2);
  for (const section of sections) {
    if (doc.y > 685) doc.addPage();
    doc.font("Helvetica-Bold").fontSize(12).fillColor("#183451").text(texte(section.titre)).moveDown(0.5);
    for (const ligne of section.lignes) {
      if (doc.y > 735) doc.addPage();
      doc.font("Helvetica").fontSize(10).fillColor("#25364b").text(texte(ligne), { lineGap: 4 }).moveDown(0.2);
    }
    doc.moveDown();
  }
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.fontSize(8).fillColor("#64748b").text(`Document confidentiel · ${i + 1} / ${range.count}`, 48, 785, { lineBreak: false });
  }
  doc.end();
  return reponseGestionPDF(new Uint8Array(await termine), fichier);
}
export function reponseGestionPDF(contenu: Uint8Array, fichier: string) {
  return new NextResponse(new Uint8Array(contenu), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${fichier.replace(/[^a-zA-Z0-9_.-]/g, "_")}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
export function sectionsBulletin(paie: any) {
  const c = paie.calcul;
  const montant = (n: number) => `${new Intl.NumberFormat("fr-FR").format(n)} XOF`;
  return [
    { titre: `${paie.numero} · ${paie.periode} · ${paie.statut}`, lignes: [`Employeur : ${paie.employeur.nom}`, `Adresse : ${paie.employeur.adresse || "—"} · NCC : ${paie.employeur.ncc || "—"}`, `Salarié : ${paie.salarie.designation} · Matricule ${paie.salarie.reference}`, `Poste : ${paie.salarie.poste || "—"} · Service : ${paie.salarie.service || "—"}`] },
    { titre: "Rémunération", lignes: [`Base mensuelle : ${montant(c.salaireBase)} · Jours : ${c.joursPayes}/${c.joursReference}`, `Salaire de base proratisé : ${montant(c.baseProratisee)}`, ...(paie.saisie.prorata ? [`Prorata : ${paie.saisie.automatiserJours ? paie.saisie.prorata.methode : paie.saisie.motifProrata} · Absence(s) : ${paie.saisie.prorata.heuresAbsence} h`] : []), ...c.lignes.map((l: any) => `${l.nature === "gain" ? "+" : "-"} ${l.libelle} : ${montant(l.montant)}`), `Brut : ${montant(c.brut)} · Imposable : ${montant(c.imposable)} · Cotisable : ${montant(c.cotisable)}`] },
    { titre: "Cotisations et impôt", lignes: [`Retraite salarié : ${montant(c.retraiteSalarie)}`, `CMU salarié : ${montant(c.cmuSalarie)}`, `ITS brut : ${montant(c.impotsBruts)} · RICF : ${montant(c.ricf)} · ITS net : ${montant(c.its)}`, `Charges patronales : ${montant(c.chargesPatronales)} (retraite ${montant(c.retraiteEmployeur)}, PF ${montant(c.familiales)}, maternité ${montant(c.maternite)}, AT/MP ${montant(c.accidentTravail)}, CMU ${montant(c.cmuEmployeur)}, autres ${montant(c.autresChargesEmployeur)})`] },
    { titre: `NET À PAYER : ${montant(c.net)}`, lignes: [`Coût employeur : ${montant(c.coutEmployeur)}`, "Les règlements effectifs figurent dans le journal de paiements distinct de ce bulletin."] },
    { titre: "Traçabilité", lignes: [`Barème : ${paie.bareme.reference} · du ${String(paie.bareme.debut).slice(0, 10)} au ${String(paie.bareme.fin).slice(0, 10)}`, `Validation : ${paie.valideLe ? new Date(paie.valideLe).toLocaleString("fr-CI", { timeZone: "Africa/Abidjan" }) : "BROUILLON NON VALIDÉ"}`, "La validation du bulletin ne constitue pas une preuve de paiement. Les paiements sont enregistrés séparément."] },
  ];
}

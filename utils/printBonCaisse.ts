/**
 * Impression des bons d'entrée/sortie de caisse (journal de caisse).
 * Partagé entre la trésorerie comptabilité et le service caisse.
 */

export interface BonCaisseDoc {
  _id?: string;
  typeC?: string;
  Operation?: string;
  MOtif?: string;
  MOntantC?: number;
  dAteC?: string;
  HeureC?: string;
  NomPrenoms?: string;
  Contact?: string;
  serviceC?: string;
  AjouterParC?: string;
  sessionCaisseId?: string;
}

const fmt = (n: number) => (n || 0).toLocaleString('fr-FR');

export function nombreEnLettres(n: number): string {
  const units = ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf',
    'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
  const tens = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];
  if (n === 0) return 'zéro';
  if (n < 0) return 'moins ' + nombreEnLettres(-n);
  let result = '';
  if (n >= 1000000) { result += nombreEnLettres(Math.floor(n / 1000000)) + ' million' + (Math.floor(n / 1000000) > 1 ? 's' : '') + ' '; n %= 1000000; }
  if (n >= 1000) { const mil = Math.floor(n / 1000); result += (mil === 1 ? '' : nombreEnLettres(mil) + ' ') + 'mille '; n %= 1000; }
  if (n >= 100) { const cent = Math.floor(n / 100); result += (cent === 1 ? '' : units[cent] + ' ') + 'cent' + (cent > 1 && n % 100 === 0 ? 's' : '') + ' '; n %= 100; }
  if (n >= 20) {
    const t = Math.floor(n / 10); const u = n % 10;
    if (t === 7 || t === 9) { result += tens[t] + (u === 1 && t === 7 ? '-et' : '') + '-' + units[10 + u] + ' '; }
    else { result += tens[t] + (u === 1 && t < 8 ? '-et-' : u > 0 ? '-' : '') + (u > 0 ? units[u] : '') + ' '; }
  } else if (n > 0) { result += units[n] + ' '; }
  return result.trim();
}

export function printBonCaisse(doc: BonCaisseDoc, entreprise: any) {
  const dateFormatee = doc.dAteC
    ? new Date(doc.dAteC).toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
    : '';
  const montant = doc.MOntantC || 0;
  const enLettres = nombreEnLettres(Math.round(montant));
  const isEntree = (doc.typeC || '').toLowerCase().includes('entrée');
  const titreBon = isEntree ? "BON D'ENTRÉE DE CAISSE" : 'BON DE SORTIE DE CAISSE';

  const now = new Date();
  const printedBy = localStorage.getItem('nom_utilisateur') || '';
  const printDateTime = now.toLocaleDateString('fr-FR') + ' ' + now.toLocaleTimeString('fr-FR');

  const logoHTML = entreprise?.LogoE
    ? `<img src="${entreprise.LogoE}" alt="Logo" style="max-height:80px;max-width:80px;">`
    : '';

  const bonHTML = (exemplaire: string) => `
    <div style="font-family:Arial,sans-serif;font-size:12px;max-width:700px;margin:0 auto;padding:8px 0;">
      <table style="width:100%;border:none;margin-bottom:4px;"><tr>
        <td style="border:none;padding:0;font-size:11px;">Imprimé par &nbsp;<strong>${printedBy}</strong>&nbsp; à &nbsp;${printDateTime}</td>
        <td style="border:none;padding:0;text-align:right;font-size:11px;font-weight:bold;">${exemplaire}</td>
      </tr></table>

      <table style="width:100%;border:none;margin-bottom:6px;"><tr>
        <td style="border:none;padding:0;width:90px;vertical-align:middle;">${logoHTML}</td>
        <td style="border:none;padding:0;text-align:center;vertical-align:middle;">
          <div style="font-size:17px;font-weight:bold;text-decoration:underline;">${titreBon}</div>
          <div style="font-size:12px;margin-top:4px;">Bon Saisie par:&nbsp;&nbsp;<strong>${doc.AjouterParC || ''}</strong></div>
        </td>
        <td style="border:none;padding:0;text-align:right;vertical-align:middle;white-space:nowrap;">
          <div style="font-size:12px;">Montant (FCFA)&nbsp;&nbsp;<strong>${fmt(montant)}</strong></div>
          <div style="font-size:12px;">Abidjan, le &nbsp;&nbsp;${dateFormatee}</div>
        </td>
      </tr></table>

      <table style="width:100%;border:1px solid #000;margin-bottom:8px;font-size:13px;"><tr>
        <td style="border:none;padding:4px 6px;font-size:12px;"><strong>Montant en lettres :</strong>&nbsp;&nbsp;${enLettres} francs CFA</td>
        <td style="border:none;padding:4px 6px;text-align:right;font-size:12px;"><strong>Date :</strong>&nbsp;&nbsp;${dateFormatee}</td>
      </tr></table>

      <div style="margin-bottom:6px;">
        <span style="font-size:12px;"><strong>Opération :</strong>&nbsp;&nbsp;<strong style="font-size:13px;">${doc.Operation || ''}</strong></span>
        <div style="border-bottom:1px dotted #000;margin-top:3px;"></div>
      </div>
      <div style="margin-bottom:6px;">
        <span style="font-size:12px;"><strong>Motif de l'opération :</strong>&nbsp;&nbsp;<strong style="font-size:12px;">${(doc.MOtif || '').toUpperCase()}</strong></span>
        <div style="border-bottom:1px dotted #000;margin-top:3px;"></div>
      </div>
      <div style="margin-bottom:6px;">
        <span style="font-size:12px;"><strong>Service :</strong>&nbsp;&nbsp;<strong style="font-size:13px;">${(doc.serviceC || '').toUpperCase()}</strong></span>
        <div style="border-bottom:1px dotted #000;margin-top:3px;"></div>
      </div>
      <div style="margin-bottom:8px;">
        <span style="font-size:12px;"><strong>Nom et Prénoms du bénéficiaire :</strong>&nbsp;&nbsp;<strong style="font-size:12px;">${(doc.NomPrenoms || '').toUpperCase()}</strong></span>
        <div style="border-bottom:1px dotted #000;margin-top:3px;"></div>
      </div>

      <table style="width:100%;border-collapse:collapse;margin-top:10px;">
        <thead><tr>
          <th style="border:1px solid #000;padding:8px 4px;text-align:center;background:#f5f5f5;font-size:12px;">Visa Directeur</th>
          <th style="border:1px solid #000;padding:8px 4px;text-align:center;background:#f5f5f5;font-size:12px;">Visa DAF</th>
          <th style="border:1px solid #000;padding:8px 4px;text-align:center;background:#f5f5f5;font-size:12px;">Visa comptable</th>
          <th style="border:1px solid #000;padding:8px 4px;text-align:center;background:#f5f5f5;font-size:12px;">Visa Bénéficiaire</th>
        </tr></thead>
        <tbody><tr>
          <td style="border:1px solid #000;height:50px;"></td>
          <td style="border:1px solid #000;height:50px;"></td>
          <td style="border:1px solid #000;height:50px;"></td>
          <td style="border:1px solid #000;height:50px;"></td>
        </tr></tbody>
      </table>
    </div>`;

  const cutLine = `
    <div style="text-align:center;margin:10px 0;border-top:1px dashed #000;padding-top:6px;font-size:14px;color:#555;">
      ✂ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
    </div>`;

  const contentHTML = `
    <div style="max-width:700px;margin:0 auto;">
      ${bonHTML('Exemplaire Comptabilité')}
      ${cutLine}
      ${bonHTML('Exemplaire Bénéficiaire')}
    </div>`;

  const printWindow = window.open('', '', 'width=800,height=900');
  if (!printWindow) return;
  printWindow.document.write(`<!DOCTYPE html><html><head><title>Bon de Caisse</title>
    <style>
      @media print { body { margin:0;padding:10mm; } @page { margin:8mm; size:A4; } }
      body { font-family:Arial,sans-serif;background:#fff;color:#000;padding:15px; }
      table { border-collapse:collapse; }
      * { -webkit-print-color-adjust:exact !important; print-color-adjust:exact !important; }
    </style>
  </head><body>${contentHTML}</body></html>`);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => {
    printWindow.print();
    printWindow.onafterprint = () => printWindow.close();
  }, 400);
}

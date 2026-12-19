'use client';

import { createPrintWindowA4, generatePrintHeader, generatePrintFooter } from '@/utils/printRecu';
import {
  THEME_PREPARATION_LABELS, METHODE_INTERRUPTION_LABELS,
  ThemePreparation, MethodeInterruption, termeSA,
} from '@/lib/grossesse';
import { MODE_ACCOUCHEMENT_LABELS, ETAT_NOUVEAU_NE_LABELS, ModeAccouchement, EtatNouveauNe } from '@/lib/accouchement';

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const fmtDate = (d?: string | Date) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—');
const fmtDt = (d?: string | Date) => (d ? new Date(d).toLocaleString('fr-FR') : '—');
const fmtMontant = (n?: number) => `${Math.round(Number(n) || 0).toLocaleString('fr-FR')} F`;
const nomPatiente = (g: any) => g?.PatientP || `${g?.PatientNom || ''} ${g?.PatientPrenoms || ''}`.trim() || '—';

interface EntrepriseInfo { LogoE?: string; EnteteSociete?: string; PiedPageSociete?: string; }

/* ── Ordonnance ambulatoire ─────────────────────────────── */

export function imprimerOrdonnance(
  ordonnance: any, lignes: any[], entreprise: EntrepriseInfo | null,
) {
  const lignesHtml = (lignes || []).map((l: any) => `
    <tr>
      <td style="text-align:left">${esc(l.nomMedicament || l.Designation || '')}</td>
      <td>${esc(l.QteP ?? l.quantite ?? '')}</td>
      <td style="text-align:left">${esc(l.posologie || '')}</td>
    </tr>`).join('');

  const content = `
    <h2 style="text-align:center;margin-bottom:15px">ORDONNANCE</h2>
    <div class="info" style="border:1px solid #333;padding:10px;margin-bottom:15px">
      <strong>Patiente :</strong> ${esc(ordonnance.PatientP || '')}
      &nbsp;&nbsp;<strong>Code :</strong> ${esc(ordonnance.CodePrestation || '')}
      &nbsp;&nbsp;<strong>Date :</strong> ${fmtDate(ordonnance.DatePres)}
    </div>
    ${ordonnance.Rclinique ? `<p><strong>Renseignements cliniques :</strong> ${esc(ordonnance.Rclinique)}</p>` : ''}
    <table>
      <thead><tr><th style="width:45%">Médicament</th><th>Qté</th><th style="width:40%">Posologie</th></tr></thead>
      <tbody>${lignesHtml || '<tr><td colspan="3">—</td></tr>'}</tbody>
    </table>
    <div style="margin-top:50px;display:flex;justify-content:flex-end">
      <div style="text-align:center;min-width:260px">
        <strong>Le(la) prescripteur</strong><br/>${esc(ordonnance.NomMed || ordonnance.SaisiPar || '')}<br/><br/><br/>
        <span style="border-top:1px solid #333;padding-top:4px">Signature et cachet</span>
      </div>
    </div>`;
  createPrintWindowA4(
    `Ordonnance ${ordonnance.CodePrestation || ''} — ${ordonnance.PatientP || ''}`,
    generatePrintHeader(entreprise), content, generatePrintFooter(entreprise)
  );
}

/* ── Carnet de grossesse / bulletin de CPN ─────────────── */

export function imprimerCarnetGrossesse(g: any, entreprise: EntrepriseInfo | null) {
  const visites = [...(g.visites || [])]
    .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .map((v: any) => `
      <tr>
        <td>${fmtDate(v.date)}</td><td>${v.termeSA ?? '—'}</td><td>${v.poids ? `${v.poids} kg` : '—'}</td>
        <td>${esc(v.tensionArterielle || '—')}</td><td>${v.hauteurUterine ? `${v.hauteurUterine} cm` : '—'}</td>
        <td>${v.rcf ? `${v.rcf} bpm` : '—'}</td><td>${v.oedemes ? 'Oui' : '—'}</td>
        <td>${esc(v.albuminurie || '—')}</td><td style="text-align:left">${esc(v.notes || '')}</td>
      </tr>`).join('');

  const prepas = [...(g.preparations || [])]
    .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .map((p: any) => `
      <tr>
        <td>${fmtDate(p.date)}</td>
        <td style="text-align:left">${esc(THEME_PREPARATION_LABELS[p.theme as ThemePreparation] || p.theme || '—')}</td>
        <td>${p.dureeMin ? `${p.dureeMin} min` : '—'}</td>
        <td style="text-align:left">${esc(p.notes || '')}</td>
      </tr>`).join('');

  const cloture = g.statut !== 'en_cours' ? `
    <div class="info" style="border:1px solid #333;padding:10px;margin-top:15px">
      <strong>Grossesse clôturée :</strong> ${g.statut === 'accouchee' ? 'accouchée' : 'interrompue'} le ${fmtDate(g.dateFin)}
      ${g.motifFin ? ` — ${esc(g.motifFin)}` : ''}
      ${g.statut === 'interrompue' && g.methodeInterruption
        ? ` — ${esc(METHODE_INTERRUPTION_LABELS[g.methodeInterruption as MethodeInterruption] || g.methodeInterruption)}${g.termeSAInterruption != null ? ` à ${g.termeSAInterruption} SA` : ''}` : ''}
    </div>` : '';

  const content = `
    <h2 style="text-align:center;margin-bottom:15px">CARNET DE GROSSESSE</h2>
    <div class="info" style="border:1px solid #333;padding:10px;margin-bottom:15px">
      <strong>Patiente :</strong> ${esc(nomPatiente(g))}
      &nbsp;&nbsp;<strong>Dossier :</strong> ${esc(g.Code_dossier || '—')}<br/>
      <strong>DDR :</strong> ${fmtDate(g.DDR)}
      &nbsp;&nbsp;<strong>DPA :</strong> ${fmtDate(g.DPA)}
      &nbsp;&nbsp;<strong>Terme :</strong> ${g.DDR ? `${termeSA(new Date(g.DDR))} SA` : '—'}
      &nbsp;&nbsp;<strong>G/P :</strong> ${g.Gestite ?? '—'} / ${g.Parite ?? '—'}<br/>
      <strong>Niveau de risque :</strong> ${esc(g.NiveauRisque || 'normal')}
      ${g.SageFemmeNom ? `&nbsp;&nbsp;<strong>Sage-femme :</strong> ${esc(g.SageFemmeNom)}` : ''}
      ${g.Antecedents ? `<br/><strong>Antécédents :</strong> ${esc(g.Antecedents)}` : ''}
    </div>
    <h3>Consultations prénatales</h3>
    <table>
      <thead><tr>
        <th>Date</th><th>SA</th><th>Poids</th><th>TA</th><th>HU</th><th>RCF</th><th>Œdèmes</th><th>Alb.</th><th>Observations</th>
      </tr></thead>
      <tbody>${visites || '<tr><td colspan="9">Aucune visite</td></tr>'}</tbody>
    </table>
    <h3>Préparation à la naissance</h3>
    <table>
      <thead><tr><th>Date</th><th>Thème</th><th>Durée</th><th>Notes</th></tr></thead>
      <tbody>${prepas || '<tr><td colspan="4">Aucune séance</td></tr>'}</tbody>
    </table>
    ${g.Notes ? `<p><strong>Notes :</strong> ${esc(g.Notes)}</p>` : ''}
    ${cloture}`;
  createPrintWindowA4(
    `Carnet de grossesse — ${nomPatiente(g)}`,
    generatePrintHeader(entreprise), content, generatePrintFooter(entreprise)
  );
}

/* ── Compte rendu d'accouchement ────────────────────────── */

export function imprimerCompteRenduAccouchement(acc: any, mere: any, entreprise: EntrepriseInfo | null) {
  const perinee = [
    acc.episiotomie ? 'Épisiotomie' : '',
    acc.dechirure && acc.dechirure !== 'aucune' ? `Déchirure ${acc.dechirure}` : '',
  ].filter(Boolean).join(' + ') || 'Intact';

  const nn = (acc.nouveauNes || []).map((n: any, i: number) => `
    <tr>
      <td>${i + 1}</td>
      <td>${esc(n.sexe || '—')}</td>
      <td>${n.poids ? `${n.poids} g` : '—'}</td>
      <td>${n.taille ? `${n.taille} cm` : '—'}</td>
      <td>${[n.apgar1, n.apgar5, n.apgar10].some((a: any) => a != null) ? `${n.apgar1 ?? '—'}/${n.apgar5 ?? '—'}/${n.apgar10 ?? '—'}` : '—'}</td>
      <td>${esc(ETAT_NOUVEAU_NE_LABELS[n.etat as EtatNouveauNe] || n.etat || '—')}</td>
      <td>${n.allaitementPrecoce ? 'Oui' : '—'}</td>
    </tr>`).join('');

  const travail = [...(acc.suiviTravail || [])]
    .sort((a: any, b: any) => new Date(a.heure).getTime() - new Date(b.heure).getTime())
    .map((s: any) => `
      <tr><td>${fmtDt(s.heure)}</td><td>${s.dilatation != null ? `${s.dilatation} cm` : '—'}</td><td>${s.rcf ? `${s.rcf} bpm` : '—'}</td><td style="text-align:left">${esc(s.notes || '')}</td></tr>`).join('');

  const content = `
    <h2 style="text-align:center;margin-bottom:15px">COMPTE RENDU D'ACCOUCHEMENT</h2>
    <div class="info" style="border:1px solid #333;padding:10px;margin-bottom:15px">
      <strong>Patiente :</strong> ${esc(nomPatiente(mere) || acc.PatientP || '')}
      ${mere?.Code_dossier ? `&nbsp;&nbsp;<strong>Dossier :</strong> ${esc(mere.Code_dossier)}` : ''}<br/>
      ${mere?.DDR ? `<strong>DDR :</strong> ${fmtDate(mere.DDR)} &nbsp;&nbsp;<strong>DPA :</strong> ${fmtDate(mere.DPA)}` : ''}
      ${mere?.Gestite ? `&nbsp;&nbsp;<strong>G/P :</strong> ${mere.Gestite} / ${mere.Parite ?? '—'}` : ''}
    </div>
    <table>
      <tbody>
        <tr><td style="text-align:left;font-weight:bold;width:240px">Date et heure</td><td style="text-align:left">${fmtDt(acc.dateAccouchement)}</td></tr>
        <tr><td style="text-align:left;font-weight:bold">Mode</td><td style="text-align:left">${esc(MODE_ACCOUCHEMENT_LABELS[acc.mode as ModeAccouchement] || acc.mode || '—')}</td></tr>
        <tr><td style="text-align:left;font-weight:bold">Lieu</td><td style="text-align:left">${esc(acc.lieu || '—')}</td></tr>
        <tr><td style="text-align:left;font-weight:bold">Début du travail</td><td style="text-align:left">${fmtDt(acc.dateDebutTravail)}${acc.dureeTravailMin ? ` (durée ${acc.dureeTravailMin} min)` : ''}</td></tr>
        <tr><td style="text-align:left;font-weight:bold">Réalisé par</td><td style="text-align:left">${esc(acc.realisePar || '—')}</td></tr>
        <tr><td style="text-align:left;font-weight:bold">Assisté par</td><td style="text-align:left">${esc(acc.assistePar || '—')}</td></tr>
        <tr><td style="text-align:left;font-weight:bold">Périnée</td><td style="text-align:left">${esc(perinee)}${acc.sutures ? ' — suturée' : ''}</td></tr>
        ${acc.complications ? `<tr><td style="text-align:left;font-weight:bold">Complications</td><td style="text-align:left">${esc(acc.complications)}</td></tr>` : ''}
      </tbody>
    </table>
    ${(acc.suiviTravail?.length || 0) > 0 ? `
      <h3>Suivi du travail</h3>
      <table>
        <thead><tr><th>Heure</th><th>Dilatation</th><th>RCF</th><th>Notes</th></tr></thead>
        <tbody>${travail}</tbody>
      </table>` : ''}
    <h3>Nouveau-né(s)</h3>
    <table>
      <thead><tr><th>#</th><th>Sexe</th><th>Poids</th><th>Taille</th><th>APGAR 1/5/10</th><th>État</th><th>Allaitement précoce</th></tr></thead>
      <tbody>${nn || '<tr><td colspan="7">—</td></tr>'}</tbody>
    </table>
    <div style="margin-top:50px;display:flex;justify-content:flex-end">
      <div style="text-align:center;min-width:260px">
        <strong>Le(la) responsable</strong><br/>${esc(acc.realisePar || '')}<br/><br/><br/>
        <span style="border-top:1px solid #333;padding-top:4px">Signature et cachet</span>
      </div>
    </div>`;
  createPrintWindowA4(
    `Compte rendu d'accouchement — ${nomPatiente(mere) || acc.PatientP || ''}`,
    generatePrintHeader(entreprise), content, generatePrintFooter(entreprise)
  );
}

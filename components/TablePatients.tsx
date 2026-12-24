'use client';

import React, { ReactNode } from 'react';
import { Table, Badge, Placeholder } from 'react-bootstrap';
import { FaMars, FaVenus, FaUserSlash } from 'react-icons/fa';
import { Patient } from '@/types/patient';

type ColonneSupplementaire = {
  /** Titre affiché dans l'en-tête */
  titre: string;
  /** Contenu de la cellule pour chaque patient */
  rendre: (patient: Patient) => ReactNode;
};

type Props = {
  patients: Patient[];
  /** Affiche des lignes squelettes pendant le chargement */
  loading?: boolean;
  /** Message affiché quand la liste est vide */
  messageVide?: string;
  /** Ids des dossiers en doublon : ligne surlignée en rouge + badge « Doublon » */
  doublonIds?: Set<string>;
  /** Classe CSS supplémentaire par ligne (ex. mise en évidence) */
  classeLigne?: (patient: Patient) => string;
  /** Colonnes de données supplémentaires avant la colonne Actions */
  colonnesSupplementaires?: ColonneSupplementaire[];
  /** Contenu de la colonne Actions (boutons de la ligne) */
  rendreActions: (patient: Patient) => ReactNode;
};

const initiales = (patient: Patient) =>
  `${(patient.Nom || '?').charAt(0)}${(patient.Prenoms || '').charAt(0)}`.toUpperCase();

const estDoublon = (patient: Patient, doublonIds?: Set<string>) =>
  Boolean(patient._id && doublonIds?.has(String(patient._id)));

const LigneSquelette = ({ colonnes }: { colonnes: number }) => (
  <tr>
    {Array.from({ length: colonnes }).map((_, i) => (
      <td key={i}>
        <Placeholder as="span" animation="glow">
          <Placeholder xs={i === 0 ? 8 : 6} />
        </Placeholder>
      </td>
    ))}
  </tr>
);

const SexeBadge = ({ sexe }: { sexe?: string }) => {
  if (!sexe) return <span className="text-muted">—</span>;
  const femme = sexe.toLowerCase().startsWith('f');
  return (
    <Badge
      pill
      bg={femme ? 'danger' : 'primary'}
      className="bg-opacity-75 fw-normal"
    >
      {femme ? <FaVenus className="me-1" /> : <FaMars className="me-1" />}
      {sexe}
    </Badge>
  );
};

/**
 * Table moderne partagée des listes de patients.
 * Carte blanche arrondie, avatar initiales, badges, lignes squelettes au chargement.
 * Les colonnes d'actions et les colonnes spécifiques à un service sont injectées
 * via `rendreActions` et `colonnesSupplementaires`.
 */
export default function TablePatients({
  patients,
  loading = false,
  messageVide = 'Aucun patient trouvé.',
  doublonIds,
  classeLigne,
  colonnesSupplementaires = [],
  rendreActions,
}: Props) {
  const nbColonnes = 5 + colonnesSupplementaires.length + 1;

  return (
    <div className="bg-white rounded-3 shadow-sm overflow-hidden">
      <Table hover className="mb-0 align-middle">
        <thead className="bg-light">
          <tr className="text-muted small text-uppercase">
            <th className="ps-3 py-3 border-0">Patient</th>
            <th className="py-3 border-0">Âge</th>
            <th className="py-3 border-0">Sexe</th>
            <th className="py-3 border-0">Contact</th>
            <th className="py-3 border-0">Code dossier</th>
            {colonnesSupplementaires.map((c) => (
              <th key={c.titre} className="py-3 border-0">{c.titre}</th>
            ))}
            <th className="py-3 border-0 pe-3">Actions</th>
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <>
              <LigneSquelette colonnes={nbColonnes} />
              <LigneSquelette colonnes={nbColonnes} />
              <LigneSquelette colonnes={nbColonnes} />
              <LigneSquelette colonnes={nbColonnes} />
              <LigneSquelette colonnes={nbColonnes} />
            </>
          ) : patients.length === 0 ? (
            <tr>
              <td colSpan={nbColonnes} className="text-center py-5">
                <FaUserSlash size={36} className="text-muted mb-2 d-block mx-auto" />
                <span className="text-muted">{messageVide}</span>
              </td>
            </tr>
          ) : (
            patients.map((patient) => {
              const doublon = estDoublon(patient, doublonIds);
              return (
                <tr
                  key={patient._id}
                  className={doublon ? 'table-danger fw-semibold' : classeLigne?.(patient)}
                  style={doublon ? { boxShadow: 'inset 4px 0 0 var(--bs-danger)' } : undefined}
                >
                  <td className="ps-3">
                    <div className="d-flex align-items-center gap-2">
                      <span
                        className="d-inline-flex align-items-center justify-content-center rounded-circle text-white fw-bold flex-shrink-0"
                        style={{
                          width: 36,
                          height: 36,
                          fontSize: '0.8rem',
                          background: 'linear-gradient(135deg, #0f766e 0%, #0f4c5c 100%)',
                        }}
                      >
                        {initiales(patient)}
                      </span>
                      <span>
                        <span className="fw-semibold d-block">{patient.Nom || '—'}</span>
                        <span className="text-muted small">{patient.Prenoms}</span>
                      </span>
                    </div>
                  </td>
                  <td>{patient.Age_partient ?? '—'}</td>
                  <td><SexeBadge sexe={patient.sexe} /></td>
                  <td>{patient.Contact || '—'}</td>
                  <td>
                    <code className="fw-semibold">{patient.Code_dossier || '—'}</code>
                    {doublon && (
                      <Badge
                        bg="danger"
                        className="ms-2"
                        title="Doublon probable : même nom, prénom, contact et date de naissance"
                      >
                        Doublon
                      </Badge>
                    )}
                  </td>
                  {colonnesSupplementaires.map((c) => (
                    <td key={c.titre}>{c.rendre(patient)}</td>
                  ))}
                  <td className="pe-3">{rendreActions(patient)}</td>
                </tr>
              );
            })
          )}
        </tbody>
      </Table>
    </div>
  );
}

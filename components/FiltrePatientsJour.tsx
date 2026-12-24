'use client';

import React from 'react';
import { ButtonGroup, Button, Badge } from 'react-bootstrap';
import { FaUsers, FaUserClock } from 'react-icons/fa';

type Props = {
  /** true = affiche uniquement les patients ayant une consultation aujourd'hui */
  duJour: boolean;
  onChange: (duJour: boolean) => void;
  /** Nombre de patients actuellement affichés (badge dans le bouton actif) */
  nombre?: number;
};

/**
 * Sélecteur partagé « Tous les patients » / « Patients du jour ».
 * Le mode « du jour » correspond au paramètre ?duJour=1 de GET /api/patients
 * (patients ayant reçu au moins une consultation dans la journée).
 */
export default function FiltrePatientsJour({ duJour, onChange, nombre }: Props) {
  return (
    <ButtonGroup size="sm">
      <Button
        variant={!duJour ? 'primary' : 'outline-primary'}
        onClick={() => onChange(false)}
        title="Tous les patients enregistrés"
      >
        <FaUsers className="me-1" />
        Tous
      </Button>
      <Button
        variant={duJour ? 'primary' : 'outline-primary'}
        onClick={() => onChange(true)}
        title="Patients ayant reçu au moins une consultation aujourd'hui"
      >
        <FaUserClock className="me-1" />
        Patients du jour
        {duJour && typeof nombre === 'number' && (
          <Badge bg="light" text="dark" pill className="ms-2">{nombre}</Badge>
        )}
      </Button>
    </ButtonGroup>
  );
}

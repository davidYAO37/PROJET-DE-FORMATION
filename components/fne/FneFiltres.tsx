"use client";

import { useEffect, useState } from "react";
import { apiFne } from "./api";

export interface ValeursFiltresFne {
  du: string;
  au: string;
  assurance: string;
  medecin: string;
}

export const FILTRES_INIT: ValeursFiltresFne = {
  du: "",
  au: "",
  assurance: "",
  medecin: "",
};

interface Props {
  valeur: ValeursFiltresFne;
  onChange: (v: ValeursFiltresFne) => void;
}

/** Barre de filtres FNE : période, assurance (liste complète) et médecin. */
export default function FneFiltres({ valeur, onChange }: Props) {
  const [assurances, setAssurances] = useState<{ id: string; nom: string }[]>([]);
  const [medecins, setMedecins] = useState<string[]>([]);

  useEffect(() => {
    apiFne("/api/fne/filtres")
      .then((d) => {
        setAssurances(d.data?.assurances || []);
        setMedecins(d.data?.medecins || []);
      })
      .catch(() => {});
  }, []);

  const set = (cle: keyof ValeursFiltresFne, v: string) =>
    onChange({ ...valeur, [cle]: v });

  const actif = valeur.du || valeur.au || valeur.assurance || valeur.medecin;

  return (
    <div
      className="d-flex flex-wrap align-items-end gap-2 px-3 py-2 border-bottom"
      style={{ background: "#f8fafc" }}
    >
      <div>
        <label className="form-label small text-muted mb-1">Du</label>
        <input
          type="date"
          className="form-control form-control-sm"
          value={valeur.du}
          onChange={(e) => set("du", e.target.value)}
        />
      </div>
      <div>
        <label className="form-label small text-muted mb-1">Au</label>
        <input
          type="date"
          className="form-control form-control-sm"
          value={valeur.au}
          onChange={(e) => set("au", e.target.value)}
        />
      </div>
      <div>
        <label className="form-label small text-muted mb-1">Assurance</label>
        <select
          className="form-select form-select-sm"
          value={valeur.assurance}
          onChange={(e) => set("assurance", e.target.value)}
          style={{ minWidth: 190 }}
        >
          <option value="">Toutes les assurances</option>
          {assurances.map((a) => (
            <option key={a.id} value={a.nom}>{a.nom}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="form-label small text-muted mb-1">Médecin</label>
        <select
          className="form-select form-select-sm"
          value={valeur.medecin}
          onChange={(e) => set("medecin", e.target.value)}
          style={{ minWidth: 160 }}
        >
          <option value="">Tous les médecins</option>
          {medecins.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
      </div>
      {actif ? (
        <button
          className="btn btn-sm btn-outline-secondary"
          title="Réinitialiser les filtres"
          onClick={() => onChange(FILTRES_INIT)}
        >
          <i className="bi bi-arrow-counterclockwise me-1"></i>Réinitialiser
        </button>
      ) : null}
    </div>
  );
}

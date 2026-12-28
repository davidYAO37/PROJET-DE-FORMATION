"use client";

import { Entreprise } from "@/types/entreprise";
import React, { useState } from "react";
import { buildDbNameFromNomSociete } from "@/lib/slugify";
import FicheEntrepriseModal, { FicheEntrepriseValeurs, VALEURS_FICHE_VIDE } from "./FicheEntrepriseModal";

interface AjouterEntrepriseProps {
  show: boolean;
  onHide: () => void;
  onAdd: (entreprise: Entreprise) => void;
}

export default function AjouterEntreprise({
  show,
  onHide,
  onAdd,
}: AjouterEntrepriseProps) {
  const [valeurs, setValeurs] = useState<FicheEntrepriseValeurs>(VALEURS_FICHE_VIDE);
  const [dbNameEdited, setDbNameEdited] = useState(false);
  const [loading, setLoading] = useState(false);

  const onChange = (patch: Partial<FicheEntrepriseValeurs>) =>
    setValeurs((v) => ({ ...v, ...patch }));

  const handleNomSocieteChange = (value: string) => {
    setValeurs((v) => ({
      ...v,
      NomSociete: value,
      dbName: dbNameEdited ? v.dbName : buildDbNameFromNomSociete(value),
    }));
  };

  const handleDbNameChange = (value: string) => {
    setDbNameEdited(true);
    onChange({ dbName: value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("NomSociete", valeurs.NomSociete);
      formData.append("EnteteSociete", valeurs.EnteteSociete);
      formData.append("PiedPageSociete", valeurs.PiedPageSociete);
      formData.append("LogoE", valeurs.LogoE);
      formData.append("NCC", valeurs.NCC);
      formData.append("dbName", valeurs.dbName);
      formData.append("maintenancePrice", String(valeurs.maintenancePrice ?? 0));
      formData.append("licencePrice", String(valeurs.licencePrice ?? 0));
      formData.append("maintenanceAccepted", String(valeurs.maintenanceAccepted));
      formData.append("travailleAvecApporteur", String(valeurs.travailleAvecApporteur));
      formData.append("appliquerTaxeHonoraireMedecin", String(valeurs.appliquerTaxeHonoraireMedecin));
      formData.append("appliquerTaxeHonoraireApporteur", String(valeurs.appliquerTaxeHonoraireApporteur));
      formData.append("portailPatient", String(valeurs.portailPatient));
      formData.append("gestionIntrants", String(valeurs.gestionIntrants));
      formData.append("suiviTempsReel", String(valeurs.suiviTempsReel));
      formData.append("caisseSessions", String(valeurs.caisseSessions));

      if (valeurs.logoFile) {
        formData.append("logoFile", valeurs.logoFile);
      }

      const response = await fetch("/api/entreprise", {
        method: "POST",
        body: formData,
      });

      if (response.ok) {
        const newEntreprise = await response.json();
        onAdd(newEntreprise);
        setValeurs(VALEURS_FICHE_VIDE);
        setDbNameEdited(false);
        onHide();
      }
    } catch (error) {
      console.error("Erreur ajout Entreprise", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <FicheEntrepriseModal
      show={show}
      onHide={onHide}
      mode="ajout"
      valeurs={valeurs}
      onChange={onChange}
      onSubmit={handleSubmit}
      loading={loading}
      onNomChange={handleNomSocieteChange}
      onDbNameChange={handleDbNameChange}
    />
  );
}

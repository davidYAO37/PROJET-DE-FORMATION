"use client";

import { Entreprise } from "@/types/entreprise";
import React, { useState, useEffect } from "react";
import FicheEntrepriseModal, { FicheEntrepriseValeurs, VALEURS_FICHE_VIDE } from "./FicheEntrepriseModal";

interface ModifierEntrepriseProps {
  show: boolean;
  onHide: () => void;
  entreprise: Entreprise | null;
  onSave: (updatedEntreprise: Entreprise) => void;
}

export default function ModifierEntreprise({
  show,
  onHide,
  entreprise,
  onSave,
}: ModifierEntrepriseProps) {
  const [valeurs, setValeurs] = useState<FicheEntrepriseValeurs>(VALEURS_FICHE_VIDE);
  const [loading, setLoading] = useState(false);

  const onChange = (patch: Partial<FicheEntrepriseValeurs>) =>
    setValeurs((v) => ({ ...v, ...patch }));

  useEffect(() => {
    if (entreprise) {
      let logoPreview = "";
      if (entreprise.LogoE) {
        if (entreprise.LogoE.startsWith("data:") || entreprise.LogoE.startsWith("/uploads/")) {
          logoPreview = entreprise.LogoE;
        } else {
          logoPreview = `/uploads/logos/${entreprise.LogoE}`;
        }
      }
      setValeurs({
        ...VALEURS_FICHE_VIDE,
        NomSociete: entreprise?.NomSociete!,
        NCC: entreprise?.NCC!,
        dbName: entreprise?.dbName ?? "",
        EnteteSociete: entreprise?.EnteteSociete!,
        PiedPageSociete: entreprise?.PiedPageSociete!,
        LogoE: entreprise?.LogoE!,
        logoPreview,
        maintenancePrice: entreprise?.maintenancePrice ?? 0,
        licencePrice: entreprise?.licencePrice ?? 0,
        maintenanceAccepted: !!entreprise?.maintenanceAccepted,
        travailleAvecApporteur: !!entreprise?.travailleAvecApporteur,
        appliquerTaxeHonoraireMedecin: entreprise?.appliquerTaxeHonoraireMedecin !== false,
        appliquerTaxeHonoraireApporteur: entreprise?.appliquerTaxeHonoraireApporteur === true,
        gestionIntrants: entreprise?.gestionIntrants === true,
        suiviTempsReel: entreprise?.suiviTempsReel === true,
        caisseSessions: entreprise?.caisseSessions === true,
        cleConnect: entreprise?.cleConnect ?? "",
      });
    }
  }, [entreprise]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entreprise) return;

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("NomSociete", valeurs.NomSociete);
      formData.append("EnteteSociete", valeurs.EnteteSociete);
      formData.append("PiedPageSociete", valeurs.PiedPageSociete);
      formData.append("LogoE", valeurs.LogoE);
      formData.append("NCC", valeurs.NCC);
      formData.append("maintenancePrice", String(valeurs.maintenancePrice ?? 0));
      formData.append("licencePrice", String(valeurs.licencePrice ?? 0));
      formData.append("maintenanceAccepted", String(valeurs.maintenanceAccepted));
      formData.append("travailleAvecApporteur", String(valeurs.travailleAvecApporteur));
      formData.append("appliquerTaxeHonoraireMedecin", String(valeurs.appliquerTaxeHonoraireMedecin));
      formData.append("appliquerTaxeHonoraireApporteur", String(valeurs.appliquerTaxeHonoraireApporteur));
      formData.append("cleConnect", valeurs.cleConnect);
      formData.append("gestionIntrants", String(valeurs.gestionIntrants));
      formData.append("suiviTempsReel", String(valeurs.suiviTempsReel));
      formData.append("caisseSessions", String(valeurs.caisseSessions));

      if (valeurs.logoFile) {
        formData.append("logoFile", valeurs.logoFile);
      }

      const response = await fetch(`/api/entreprise/${entreprise._id}`, {
        method: "PUT",
        body: formData,
      });

      if (response.ok) {
        const updated = await response.json();
        onSave(updated);
        onHide();
      }
    } catch (error) {
      console.error("Erreur modification entreprise", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <FicheEntrepriseModal
      show={show}
      onHide={onHide}
      mode="modification"
      valeurs={valeurs}
      onChange={onChange}
      onSubmit={handleSubmit}
      loading={loading}
      entrepriseId={entreprise?._id ? String(entreprise._id) : undefined}
    />
  );
}

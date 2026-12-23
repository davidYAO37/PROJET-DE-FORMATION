"use client";

import SalleAttenteGuard from "@/components/salleAttente/SalleAttenteGuard";
import FileAttenteService from "@/components/salleAttente/FileAttenteService";
import FileAttenteAccueil from "@/components/salleAttente/FileAttenteAccueil";
import FileAttenteMedecin from "@/components/salleAttente/FileAttenteMedecin";

export default function SalleAttentePage() {
  return (
    <SalleAttenteGuard>
      <FileAttenteMedecin />
      <hr className="my-4" />
      <FileAttenteAccueil serviceAppel="infirmier" />
      <hr className="my-4" />
      <FileAttenteService services={["infirmier"]} peutCreer={false} titre="Tickets de la file infirmerie" />
    </SalleAttenteGuard>
  );
}

"use client";

import SalleAttenteGuard from "@/components/salleAttente/SalleAttenteGuard";
import FileAttenteMedecin from "@/components/salleAttente/FileAttenteMedecin";
import FileAttenteService from "@/components/salleAttente/FileAttenteService";

export default function SalleAttentePage() {
  return (
    <SalleAttenteGuard>
      <FileAttenteMedecin />
      <hr className="my-4" />
      <FileAttenteService services={["medecin"]} peutCreer={false} titre="Tickets de la file médecin" />
    </SalleAttenteGuard>
  );
}

"use client";

import SalleAttenteGuard from "@/components/salleAttente/SalleAttenteGuard";
import FileAttenteService from "@/components/salleAttente/FileAttenteService";

export default function SalleAttentePage() {
  return (
    <SalleAttenteGuard>
      <FileAttenteService services={["accueil","caisse"]} peutCreer={true} />
    </SalleAttenteGuard>
  );
}

"use client";

import SalleAttenteGuard from "@/components/salleAttente/SalleAttenteGuard";
import FileAttenteService from "@/components/salleAttente/FileAttenteService";

export default function SalleAttentePage() {
  return (
    <SalleAttenteGuard>
      <FileAttenteService services={["radio"]} peutCreer={false} />
    </SalleAttenteGuard>
  );
}

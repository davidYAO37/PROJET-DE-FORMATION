"use client";

import SalleAttenteGuard from "@/components/salleAttente/SalleAttenteGuard";
import FileAttenteAccueil from "@/components/salleAttente/FileAttenteAccueil";
import FileAttenteService from "@/components/salleAttente/FileAttenteService";

export default function SalleAttentePage() {
  return (
    <SalleAttenteGuard>
      <FileAttenteAccueil />
      <hr className="my-4" />
      <FileAttenteService services={["accueil"]} peutCreer={true} titre="Tickets de la file accueil" />
    </SalleAttenteGuard>
  );
}

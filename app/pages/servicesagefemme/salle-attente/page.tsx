"use client";

import SalleAttenteGuard from "@/components/salleAttente/SalleAttenteGuard";
import FileAttenteService from "@/components/salleAttente/FileAttenteService";
import FileAttenteAccueil from "@/components/salleAttente/FileAttenteAccueil";

export default function SalleAttentePage() {
  return (
    <SalleAttenteGuard>
      <FileAttenteAccueil serviceAppel="sagefemme" />
      <hr className="my-4" />
      <FileAttenteService services={["sagefemme"]} peutCreer={false} titre="Tickets de la file maternité" />
    </SalleAttenteGuard>
  );
}

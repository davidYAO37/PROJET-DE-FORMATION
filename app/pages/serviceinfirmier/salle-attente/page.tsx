"use client";

import SalleAttenteGuard from "@/components/salleAttente/SalleAttenteGuard";
import FileAttenteService from "@/components/salleAttente/FileAttenteService";
import FileAttenteAccueil from "@/components/salleAttente/FileAttenteAccueil";

export default function SalleAttentePage() {
  return (
    <SalleAttenteGuard>
      <FileAttenteAccueil serviceAppel="infirmier" />
      <hr className="my-4" />
      <FileAttenteService services={["infirmier"]} peutCreer={false} titre="Tickets de la file infirmerie" />
    </SalleAttenteGuard>
  );
}

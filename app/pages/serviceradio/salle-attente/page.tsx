"use client";

import SalleAttenteGuard from "@/components/salleAttente/SalleAttenteGuard";
import FileAttenteService from "@/components/salleAttente/FileAttenteService";
import ListeAvalider from "../tradio/components/ListeAvalider";

export default function SalleAttentePage() {
  return (
    <SalleAttenteGuard>
      <ListeAvalider onLigneSelect={() => {}} />
      <hr className="my-4" />
      <FileAttenteService services={["radio"]} peutCreer={false} titre="Tickets de la file imagerie" />
    </SalleAttenteGuard>
  );
}

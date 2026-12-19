"use client";

import SalleAttenteGuard from "@/components/salleAttente/SalleAttenteGuard";
import FileAttenteService from "@/components/salleAttente/FileAttenteService";
import ListeResultatValides from "../../ResultatValides/page";

export default function SalleAttentePage() {
  return (
    <SalleAttenteGuard>
      <ListeResultatValides serviceAppel="biologiste" />
      <hr className="my-4" />
      <FileAttenteService services={["biologiste"]} peutCreer={false} titre="Tickets de la file biologiste" />
    </SalleAttenteGuard>
  );
}

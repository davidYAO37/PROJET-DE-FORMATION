"use client";

import SalleAttenteGuard from "@/components/salleAttente/SalleAttenteGuard";
import FileAttenteService from "@/components/salleAttente/FileAttenteService";
import PageListeApayer from "../listefactures/page";

export default function SalleAttentePage() {
  return (
    <SalleAttenteGuard>
      <PageListeApayer />
      <hr className="my-4" />
      <FileAttenteService services={["caisse"]} peutCreer={true} titre="Tickets de la file caisse" />
    </SalleAttenteGuard>
  );
}

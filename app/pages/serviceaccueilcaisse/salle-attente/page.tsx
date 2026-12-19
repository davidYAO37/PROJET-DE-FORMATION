"use client";

import SalleAttenteGuard from "@/components/salleAttente/SalleAttenteGuard";
import FileAttenteService from "@/components/salleAttente/FileAttenteService";
import FileAttenteAccueil from "@/components/salleAttente/FileAttenteAccueil";
import PageListeApayer from "../../servicecaisse/listefactures/page";

export default function SalleAttentePage() {
  return (
    <SalleAttenteGuard>
      <FileAttenteAccueil />
      <hr className="my-4" />
      <PageListeApayer />
      <hr className="my-4" />
      <FileAttenteService services={["accueil","caisse"]} peutCreer={true} titre="Tickets des files accueil / caisse" />
    </SalleAttenteGuard>
  );
}

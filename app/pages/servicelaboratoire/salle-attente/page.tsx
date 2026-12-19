"use client";

import SalleAttenteGuard from "@/components/salleAttente/SalleAttenteGuard";
import FileAttenteService from "@/components/salleAttente/FileAttenteService";
import DashboardLabo from "../tlaboratoire/page";

export default function SalleAttentePage() {
  return (
    <SalleAttenteGuard>
      <DashboardLabo />
      <hr className="my-4" />
      <FileAttenteService services={["laboratoire"]} peutCreer={false} titre="Tickets de la file laboratoire" />
    </SalleAttenteGuard>
  );
}

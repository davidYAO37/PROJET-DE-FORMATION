"use client";

import SalleAttenteGuard from "@/components/salleAttente/SalleAttenteGuard";
import FileAttenteService from "@/components/salleAttente/FileAttenteService";

export default function SalleAttenteAdminPage() {
  return (
    <SalleAttenteGuard>
      <FileAttenteService services={["accueil", "caisse", "medecin", "radio", "laboratoire", "biologiste", "infirmier"]} peutCreer />
    </SalleAttenteGuard>
  );
}

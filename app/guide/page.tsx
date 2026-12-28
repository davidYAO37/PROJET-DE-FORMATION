import type { Metadata } from "next";
import PublicGuideContent from "@/components/guide/PublicGuideContent";

export const metadata: Metadata = {
  title: "Guide de prise en main — Easy Medical",
  description:
    "Guide de prise en main d'Easy Medical, service par service : connexion, accueil, médecin, laboratoire, pharmacie, caisse, comptabilité, maternité et modules administratifs.",
};

export default function PublicGuidePage() {
  return <PublicGuideContent />;
}

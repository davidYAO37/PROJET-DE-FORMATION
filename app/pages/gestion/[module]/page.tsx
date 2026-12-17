import { notFound } from "next/navigation";
import { estGestionModule } from "@/lib/gestionCatalogue";
import GestionModulePage from "./GestionModulePage";

export default async function Page({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  if (!estGestionModule(module)) notFound();
  return <GestionModulePage module={module} />;
}

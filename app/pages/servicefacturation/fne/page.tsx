import GestionFne from "@/components/fne/GestionFne";
import FneModuleGuard from "@/components/fne/FneModuleGuard";

export default function Page() {
  return (
    <FneModuleGuard>
      <GestionFne />
    </FneModuleGuard>
  );
}

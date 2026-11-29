import GestionIntrant from "@/components/intrants/GestionIntrant";
import IntrantModuleGuard from "@/components/intrants/IntrantModuleGuard";

export default function Page() {
  return (
    <IntrantModuleGuard>
      <GestionIntrant />
    </IntrantModuleGuard>
  );
}

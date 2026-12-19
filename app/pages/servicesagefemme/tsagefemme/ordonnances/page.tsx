import LicenceModuleGuard from '@/components/licence/LicenceModuleGuard';
import PrescriptionAmbulatoire from '../components/PrescriptionAmbulatoire';

export default function OrdonnancesPage() {
  return (
    <LicenceModuleGuard module="sagefemme">
      <PrescriptionAmbulatoire />
    </LicenceModuleGuard>
  );
}

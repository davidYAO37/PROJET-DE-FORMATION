import LicenceModuleGuard from '@/components/licence/LicenceModuleGuard';
import CarnetGrossesse from '../components/CarnetGrossesse';

export default function GrossessesPage() {
  return (
    <LicenceModuleGuard module="sagefemme">
      <CarnetGrossesse />
    </LicenceModuleGuard>
  );
}

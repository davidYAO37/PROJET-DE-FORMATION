import ListePatientsInfirmier from '@/app/pages/serviceinfirmier/tinfirmier/components/ListePatientsInfirmier';
import LicenceModuleGuard from '@/components/licence/LicenceModuleGuard';

export default function PatientsSageFemmePage() {
  return (
    <LicenceModuleGuard module="sagefemme">
      <ListePatientsInfirmier />
    </LicenceModuleGuard>
  );
}

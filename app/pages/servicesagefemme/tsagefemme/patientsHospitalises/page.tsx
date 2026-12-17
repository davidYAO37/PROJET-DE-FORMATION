'use client';

import LicenceModuleGuard from '@/components/licence/LicenceModuleGuard';
import PagePatientsHospitalises from '@/app/pages/serviceinfirmier/tinfirmier/patientsHospitalises/page';

export default function PatientesHospitaliseesPage() {
  return (
    <LicenceModuleGuard module="sagefemme">
      <PagePatientsHospitalises />
    </LicenceModuleGuard>
  );
}

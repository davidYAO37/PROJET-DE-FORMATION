'use client';

import LicenceModuleGuard from '@/components/licence/LicenceModuleGuard';
import PagePrescriptions from '@/app/pages/serviceinfirmier/tinfirmier/prescriptions/page';

export default function PrescriptionsSageFemmePage() {
  return (
    <LicenceModuleGuard module="sagefemme">
      <PagePrescriptions />
    </LicenceModuleGuard>
  );
}

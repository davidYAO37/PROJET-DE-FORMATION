'use client';

import LicenceModuleGuard from '@/components/licence/LicenceModuleGuard';
import PagePlanningSoins from '@/app/pages/serviceinfirmier/tinfirmier/planning-soins/page';

export default function PlanningSoinsSageFemmePage() {
  return (
    <LicenceModuleGuard module="sagefemme">
      <PagePlanningSoins />
    </LicenceModuleGuard>
  );
}

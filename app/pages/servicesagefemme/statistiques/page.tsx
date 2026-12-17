'use client';

import LicenceModuleGuard from '@/components/licence/LicenceModuleGuard';
import StatistiquesInfirmier from '@/app/pages/serviceinfirmier/statistiques/page';

export default function StatistiquesSageFemmePage() {
  return (
    <LicenceModuleGuard module="sagefemme">
      <StatistiquesInfirmier />
    </LicenceModuleGuard>
  );
}

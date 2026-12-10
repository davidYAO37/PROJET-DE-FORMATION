import 'bootstrap/dist/css/bootstrap.min.css';
import Verifconnecion from '@/components/verifconnecion';
import RoleGuard from '@/components/RoleGuard';
import SidebarDentaire from '@/components/SidebarDentaire';

export const metadata = {
  title: 'Cabinet Dentaire',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Verifconnecion>
    <RoleGuard allowedRoles={['medecin', 'admin', 'accueil']}>
    <div className="d-flex flex-column flex-md-row min-vh-100">
      <aside className="bg-light border-end">
        <SidebarDentaire/>
      </aside>
      <div className="flex-grow-1 d-flex flex-column" style={{ minWidth: 0 }}>
        <main className="p-3 flex-grow-1" style={{ minWidth: 0 }}>
          {children}
        </main>
      </div>
    </div>
    </RoleGuard>
    </Verifconnecion>
  );
}

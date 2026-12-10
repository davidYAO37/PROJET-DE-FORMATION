
import type { Metadata } from 'next';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import './globals.css';
import Verifconnecion from '@/components/verifconnecion';

const appUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: 'EasyMedical — Logiciel de gestion médicale',
    template: '%s | EasyMedical',
  },
  description:
    "Gestion de clinique et de cabinet : dossiers patients, consultations, caisse, pharmacie, laboratoire, cabinet dentaire, facturation assurances.",
  keywords: [
    'logiciel médical',
    'gestion clinique',
    'dossier patient',
    'cabinet dentaire',
    'caisse médicale',
    'pharmacie',
    'laboratoire',
  ],
  openGraph: {
    title: 'EasyMedical — Logiciel de gestion médicale',
    description:
      "Gestion de clinique et de cabinet : dossiers patients, consultations, caisse, pharmacie, laboratoire, cabinet dentaire.",
    type: 'website',
    locale: 'fr_FR',
    url: appUrl,
    siteName: 'EasyMedical',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" data-scroll-behavior="smooth">
      <body>
        <Verifconnecion>
          <div className="d-flex flex-column flex-md-row min-vh-100" style={{ minHeight: '100vh' }}>
         
            <main className="flex-grow-1 p-3">
              {children}
            </main>
          </div>
        </Verifconnecion>
        <script src="/js/bootstrap.bundle.js"></script>
      </body>
    </html>
  );
}

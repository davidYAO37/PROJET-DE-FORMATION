'use client'
import { useRouter, usePathname } from 'next/navigation';
import React from 'react'

// Vérifications espacées avant d'afficher l'écran « indisponible ».
// Une erreur réseau ou un 5xx ne doit JAMAIS rediriger vers /connexion :
// la session (JWT 7 jours) reste valide, seul le serveur est momentanément
// injoignable (redémarrage, base coupée). Seul un 401 signifie une vraie
// session expirée.
const ESSAIS_AVANT_INDISPONIBLE = 3;
const DELAI_REESSAI_MS = 3000;

function Verifconnecion({ children }: { children: React.ReactNode }) {

    const [laoder, setElaoder] = React.useState(true);
    const [indisponible, setIndisponible] = React.useState(false);
    const router = useRouter();
    const pathname = usePathname();

    // Public pages that don't require authentication
    // (/guide = guide utilisateur public, accessible sans session)
    const publicPages = ['/', '/connexion', '/guide'];
    // Le portail patient possède sa propre authentification (cookie dédié),
    // indépendante de la session utilisateur EasyMedical.
    const isPortalPage = pathname.startsWith('/portail');
    // Écran TV de salle d'attente : authentification par jeton (hash), sans session.
    const isEcranAttente = pathname.startsWith('/ecran-attente');

    React.useEffect(() => {
        if (typeof window !== 'undefined') {
            // Allow public pages without authentication
            if (publicPages.includes(pathname) || isPortalPage || isEcranAttente) {
                setIndisponible(false);
                setElaoder(false);
                return;
            }

            let annule = false;
            let timer: ReturnType<typeof setTimeout> | undefined;

            // Vérifier le cookie JWT côté serveur via /api/me
            const checkAuth = async (essai: number) => {
                try {
                    const res = await fetch('/api/me', { credentials: 'include' });
                    if (annule) return;
                    if (res.status === 401) {
                        router.push('/connexion');
                        return;
                    }
                    if (!res.ok) throw new Error(`HTTP ${res.status}`);
                    setIndisponible(false);
                    setElaoder(false);
                } catch (error) {
                    if (annule) return;
                    // Erreur transitoire probable : on réessaie en boucle
                    // sans déconnecter l'utilisateur.
                    if (essai < ESSAIS_AVANT_INDISPONIBLE) {
                        timer = setTimeout(() => checkAuth(essai + 1), DELAI_REESSAI_MS);
                    } else {
                        setIndisponible(true);
                        setElaoder(false);
                        timer = setTimeout(() => checkAuth(0), DELAI_REESSAI_MS);
                    }
                }
            };

            checkAuth(0);
            return () => {
                annule = true;
                if (timer) clearTimeout(timer);
            };
        }
    }, [pathname, router]);

    if (laoder) {
        return <div>Chargement...</div>;
    } else if (indisponible) {
        return (
            <div className="d-flex flex-column align-items-center justify-content-center text-center p-5" style={{ minHeight: '60vh' }}>
                <strong>Serveur momentanément indisponible</strong>
                <div className="text-muted mt-2">
                    Nouvelle tentative automatique en cours… Votre session reste ouverte.
                </div>
            </div>
        );
    } else {
        return <>{children}</>;
    }

}

export default Verifconnecion

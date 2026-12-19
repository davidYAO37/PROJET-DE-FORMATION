'use client';

import {
  useCallback,
  useEffect,
  useState,
  type CSSProperties,
  type Dispatch,
  type MouseEvent,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { usePathname } from 'next/navigation';

const MOBILE_QUERY = '(max-width: 991.98px)';

function isMobileViewport() {
  return typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches;
}

export type SidebarDrawer = {
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
  toggle: () => void;
  close: () => void;
};

/**
 * État partagé du tiroir de navigation mobile.
 * - Échap referme le tiroir
 * - Le défilement du contenu est verrouillé pendant l'ouverture (mobile)
 * - Toute navigation referme automatiquement le tiroir (mobile)
 */
export function useSidebarDrawer(): SidebarDrawer {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (isMobileViewport()) setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;

    const media = window.matchMedia(MOBILE_QUERY);
    const applyScrollLock = () => {
      document.body.style.overflow = media.matches ? 'hidden' : '';
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    applyScrollLock();
    media.addEventListener('change', applyScrollLock);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = '';
      media.removeEventListener('change', applyScrollLock);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const toggle = useCallback(() => setOpen((v) => !v), []);
  const close = useCallback(() => setOpen(false), []);

  return { open, setOpen, toggle, close };
}

/** Bouton burger animé : les barres se transforment en croix à l'ouverture. */
export function SidebarBurger({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className={`sidebar-burger-medical d-lg-none${open ? ' is-open' : ''}`}
      aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
      aria-expanded={open}
      onClick={onToggle}
    >
      <span className="sidebar-burger-bar"></span>
      <span className="sidebar-burger-bar"></span>
      <span className="sidebar-burger-bar"></span>
    </button>
  );
}

/** Voile foncé derrière le tiroir ; un clic referme le menu. */
export function SidebarOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <div
      className={`sidebar-overlay-medical d-lg-none${open ? ' show' : ''}`}
      aria-hidden="true"
      onClick={onClose}
    />
  );
}

/**
 * Conteneur de la barre latérale.
 * Sur mobile, tout clic sur un lien du menu referme le tiroir.
 */
export function SidebarAside({
  open,
  onRequestClose,
  className = '',
  style,
  children,
}: {
  open: boolean;
  onRequestClose: () => void;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const handleClick = (event: MouseEvent<HTMLElement>) => {
    if (isMobileViewport() && (event.target as HTMLElement).closest('a')) {
      onRequestClose();
    }
  };

  return (
    <aside
      className={`sidebar-medical${open ? ' open' : ''}${className ? ` ${className}` : ''}`}
      style={style}
      onClick={handleClick}
    >
      {children}
    </aside>
  );
}

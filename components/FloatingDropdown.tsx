"use client";

import {
    CSSProperties,
    ReactNode,
    useCallback,
    useLayoutEffect,
    useRef,
    useState,
} from "react";
import { createPortal } from "react-dom";

type AnchorRef = { current: HTMLElement | null };
type ContainerRef = { current: HTMLDivElement | null };

interface FloatingDropdownProps {
    /** Élément d'ancrage (le champ de saisie) dont on suit la position. */
    anchorRef: AnchorRef;
    open: boolean;
    /** Ref posée sur le conteneur du dropdown — requise par la détection
     *  clic-extérieur déjà en place dans les composants parents. */
    innerRef?: ContainerRef;
    minWidth?: number;
    maxHeight?: number;
    zIndex?: number;
    className?: string;
    children: ReactNode;
}

const MARGE = 8;

/**
 * Dropdown flottant rendu dans un portail `document.body` :
 * - insensible aux `transform`/`overflow` des ancêtres (cartes .hover-lift,
 *   tableaux .table-responsive…) : fini le décollement et la « danse » au survol ;
 * - repositionné à chaque scroll (capture) et resize tant qu'il est ouvert ;
 * - bascule au-dessus du champ quand la place manque en dessous.
 */
export function FloatingDropdown({
    anchorRef,
    open,
    innerRef,
    minWidth = 0,
    maxHeight = 260,
    zIndex = 3000,
    className,
    children,
}: FloatingDropdownProps) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const [style, setStyle] = useState<CSSProperties>({ position: "fixed", visibility: "hidden" });

    const setRefs = useCallback(
        (el: HTMLDivElement | null) => {
            containerRef.current = el;
            if (innerRef) innerRef.current = el;
        },
        [innerRef]
    );

    const repositionner = useCallback(() => {
        const anchor = anchorRef.current;
        if (!anchor) return;
        const rect = anchor.getBoundingClientRect();
        const el = containerRef.current;
        const hauteur = Math.min(el ? el.offsetHeight || maxHeight : maxHeight, maxHeight);

        const espaceBas = window.innerHeight - rect.bottom - MARGE;
        const espaceHaut = rect.top - MARGE;
        const versLeHaut = espaceBas < hauteur && espaceHaut > espaceBas;

        const width = Math.max(rect.width, minWidth);
        const left = Math.min(
            Math.max(MARGE, rect.left),
            Math.max(MARGE, window.innerWidth - width - MARGE)
        );
        const top = versLeHaut
            ? Math.max(MARGE, rect.top - hauteur - 4)
            : Math.min(rect.bottom + 4, window.innerHeight - MARGE);

        const next: CSSProperties = { position: "fixed", top, left, width, maxHeight };
        setStyle((prev) =>
            prev.top === next.top && prev.left === next.left && prev.width === next.width ? prev : next
        );
    }, [anchorRef, minWidth, maxHeight]);

    // Position initiale + suivi scroll (capture : le scroll ne bouillonne pas) et resize
    useLayoutEffect(() => {
        if (!open) return;
        repositionner();
        window.addEventListener("resize", repositionner);
        document.addEventListener("scroll", repositionner, true);
        return () => {
            window.removeEventListener("resize", repositionner);
            document.removeEventListener("scroll", repositionner, true);
        };
    }, [open, repositionner]);

    // Repositionne quand le contenu change de hauteur (filtrage de la liste)
    useLayoutEffect(() => {
        if (open) repositionner();
    });

    if (!open || typeof document === "undefined") return null;

    return createPortal(
        <div
            ref={setRefs}
            className={className}
            style={{
                backgroundColor: "white",
                border: "1px solid #dee2e6",
                borderRadius: "0.375rem",
                boxShadow: "0 0.5rem 1rem rgba(0, 0, 0, 0.15)",
                zIndex,
                overflow: "auto",
                ...style,
            }}
        >
            {children}
        </div>,
        document.body
    );
}

export default FloatingDropdown;


"use client";

import React, { useEffect, useState, useRef, useMemo, useCallback, memo } from "react";
import { Table, Form, Button, InputGroup, Row, Col, Alert, Dropdown } from "react-bootstrap";
import { matchesSearch } from "@/lib/searchText";
import { acteAppartientAuType, FiltreTypeActe } from "@/lib/typeActe";
import { repartirAccordProrata } from "@/lib/accordAssurance";
import LitSelector, { LitSelection } from "@/components/LitSelector";

type AssuranceId = number; // 1: Non assuré, 2: Mutualiste, 3: Préférentiel

// Type du document ActeClinique (adapté depuis ton modèle mongoose)
export interface IActeClinique {
    _id: string;
    Designation?: string;
    LettreCle?: string;
    IDTYPE_ACTE?: string;
    CoefficientActe?: number;
    Prix?: number;
    PrixMutualiste?: number;
    PrixAssure?: number;
    MontantAuMed?: string | number; // "1" ou 1
    MontantAnesthesiste?: string | number; // "1" ou 1
    MontantAideOperatoire?: string | number; // "1" ou 1
    ActePourApporteur?: boolean;
    IDFAMILLE_ACTE_BIOLOGIE?: string;
    ORdonnacementAffichage?: number;
    // ... autres champs si besoin
}

// Type TarifAssurance (approximation basée sur tes procédures)
export interface ITarifAssurance {
    _id?: string;
    Designation: string;
    IDASSURANCE: number;
    PrixMutualiste?: number;
    PrixAssure?: number;
    CoefficientActe?: number;
    Prix?: number;
    acteId?: string; // rattachement par identifiant (plus fiable que la désignation)
    // ... autres champs si besoin
}

// Un tarif correspond à l'acte par son identifiant, sinon (anciens tarifs) par sa désignation
function correspondTarif(t: ITarifAssurance, acte: { _id: string; Designation?: string }) {
    return t.acteId ? t.acteId === acte._id : t.Designation === (acte.Designation || "");
}

export interface ILignePrestation {
    DATE: string;
    Acte: string; // affichage (Designation)
    Lettre_Cle: string;
    Coefficient: number;
    QteP: number;
    Coef_ASSUR: number;
    SURPLUS: number;
    Prixunitaire: number;
    TAXE: number;
    PrixTotal: number;
    PartAssurance: number;
    PartAssure: number;
    IDTYPE: string;
    Reliquat: number;
    TotalRelicatCoefAssur: number;
    Montant_MedExecutant: number;
    StatutMedecinActe: string;
    StatutApporteur: string;
    StatutMedecinAnesthesiste: string; // "NON" ou "OUI"
    StatutMedecinAideOperatoire: string; // "NON" ou "OUI"
    IDACTE: string; // _id de l'acte
    Exclusion: "Accepter" | "Refuser" | "Partielle";
    COEFFICIENT_ASSURANCE: number;
    TARIF_ASSURANCE: number;
    IDHOSPO: string | number;
    IDFAMILLE: string;
    Refuser: number;
    Accepter: number;
    IDLignePrestation: string;
    Statutprescription: number;
    CoefClinique: number;
    forfaitclinique: number;
    // Source du prix unitaire (pour enregistrer le prix saisi au bon endroit)
    SourcePrix?: "acte" | "tarif" | "tarifAbsent";
    SourceChamp?: "clinique" | "mutualiste" | "preferentiel";
    SourceTarifId?: string;
    PrixModifie?: boolean;
    ordonnancementAffichage?: number;
    Action?: string;
    // Affectation de lit quand l'acte correspond à une chambre
    litId?: string;
    chambreId?: string;
    litNumero?: string;
    chambreNumero?: string;
}

// utilise Assurance et le taux de assurance info

// Composant de sélection d'acte avec recherche
interface ActeSelectProps {
    actes: IActeClinique[];
    selectedId: string;
    onSelect: (acte: IActeClinique) => void;
    filtreType?: FiltreTypeActe | null; // filtre la liste proposée (nature d'acte choisie)
}

const ActeSelect = memo(function ActeSelect({ actes, selectedId, onSelect, filtreType }: ActeSelectProps) {
    const [searchTerm, setSearchTerm] = useState("");
    const [showDropdown, setShowDropdown] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const [dropdownPosition, setDropdownPosition] = useState({ top: 0, left: 0, width: 0 });

    const actesProposes = useMemo(() => {
        if (!filtreType) return actes;
        return actes.filter(a => acteAppartientAuType(a, filtreType));
    }, [actes, filtreType]);

    const filteredActes = useMemo(() => {
        if (!searchTerm) return actesProposes;
        return actesProposes.filter(a =>
            matchesSearch(searchTerm, a.Designation, a.LettreCle)
        );
    }, [searchTerm, actesProposes]);

    useEffect(() => {
        if (showDropdown && inputRef.current) {
            const rect = inputRef.current.getBoundingClientRect();
            setDropdownPosition({
                top: rect.bottom + 5,
                left: rect.left,
                width: rect.width
            });
        }
    }, [showDropdown]);

    const handleClickOutside = useCallback((event: MouseEvent) => {
        if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node) &&
            inputRef.current && !inputRef.current.contains(event.target as Node)) {
            setShowDropdown(false);
        }
    }, []);

    useEffect(() => {
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [handleClickOutside]);

    const handleSelect = useCallback((acte: IActeClinique) => {
        onSelect(acte);
        setSearchTerm("");
        setShowDropdown(false);
    }, [onSelect]);

    const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        setSearchTerm(e.target.value);
        setShowDropdown(true);
    }, []);

    const selectedActe = useMemo(() => actes.find(a => a._id === selectedId), [actes, selectedId]);

    return (
        <div style={{ position: 'relative' }}>
            <Form.Control
                ref={inputRef}
                type="text"
                size="sm"
                placeholder="Rechercher un acte..."
                value={searchTerm || (selectedActe?.Designation || "")}
                onChange={handleInputChange}
                onFocus={() => setShowDropdown(true)}
                style={{ fontSize: '13px' }}
            />
            {showDropdown && (
                <div
                    ref={dropdownRef}
                    style={{
                        position: 'fixed',
                        top: `${dropdownPosition.top}px`,
                        left: `${dropdownPosition.left}px`,
                        width: `${dropdownPosition.width}px`,
                        maxHeight: '200px',
                        overflow: 'auto',
                        backgroundColor: 'white',
                        border: '1px solid #dee2e6',
                        borderRadius: '0.375rem',
                        boxShadow: '0 0.5rem 1rem rgba(0, 0, 0, 0.15)',
                        zIndex: 1000
                    }}
                >
                    {filteredActes.length === 0 ? (
                        <div style={{ padding: '8px', color: '#6c757d', fontSize: '13px' }}>
                            Aucun acte trouvé
                        </div>
                    ) : (
                        filteredActes.map((acte) => (
                            <div
                                key={acte._id}
                                onClick={() => handleSelect(acte)}
                                style={{
                                    padding: '8px',
                                    cursor: 'pointer',
                                    fontSize: '13px',
                                    borderBottom: '1px solid #f8f9fa',
                                    backgroundColor: acte._id === selectedId ? '#e3f2fd' : 'white'
                                }}
                                onMouseEnter={(e) => {
                                    e.currentTarget.style.backgroundColor = '#f8f9fa';
                                }}
                                onMouseLeave={(e) => {
                                    e.currentTarget.style.backgroundColor = acte._id === selectedId ? '#e3f2fd' : 'white';
                                }}
                            >
                                <div>
                                    <strong>{acte.Designation}</strong>
                                </div>
                                {acte.LettreCle && (
                                    <div style={{ fontSize: '11px', color: '#6c757d' }}>
                                        🔑 {acte.LettreCle}
                                    </div>
                                )}
                                {acte.Prix && (
                                    <div style={{ fontSize: '11px', color: '#28a745' }}>
                                        💰 {acte.Prix} FCFA
                                    </div>
                                )}
                            </div>
                        ))
                    )}
                </div>
            )}
        </div>
    );
});

interface Props {
    assuranceId?: AssuranceId; // Sélection (1=Sans,2=Mutualiste,3=Préférentiel)
    saiTaux?: number; // Taux (%)
    assuranceDbId?: string; // ObjectId de l'assurance en base pour charger les tarifs
    societeAssuranceId?: string; // ObjectId de la société/assurance pour les tarifs négociés
    accepteSurplus?: boolean; // indique si la société accepte le surplus
    onTotalsChange?: (totaux: {
        montantTotal: number;
        partAssurance: number;
        partAssure: number;
        totalTaxe: number;
        totalSurplus: number;
        montantExecutant: number;
        montantARegler: number;
    }) => void;
    externalResetKey?: number; // modifie pour réinitialiser la table depuis l'extérieur
    presetLines?: ILignePrestation[]; // lignes à charger (optionnel)
    onLinesChange?: (lignes: ILignePrestation[]) => void;
    filtreTypeActe?: FiltreTypeActe | null; // type d'acte sélectionné (filtre le dropdown)
    /** Accord global de l'assurance à répartir au prorata (déclenché quand `seq` change). */
    accordAppliquer?: { montant: number; seq: number };
}

function generateLineId(): string {
    try {
        // @ts-ignore - crypto dispo côté client
        if (typeof crypto !== "undefined" && crypto.randomUUID) {
            // @ts-ignore
            return crypto.randomUUID();
        }
    } catch { }
    return `lp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

const emptyLigne = (): ILignePrestation => ({
    DATE: new Date().toISOString().split("T")[0],
    Acte: "",
    Lettre_Cle: "",
    Coefficient: 1,
    QteP: 1,
    Coef_ASSUR: 0,
    SURPLUS: 0,
    Prixunitaire: 0,
    TAXE: 0,
    PrixTotal: 0,
    PartAssurance: 0,
    PartAssure: 0,
    IDTYPE: "",
    Reliquat: 0,
    TotalRelicatCoefAssur: 0,
    Montant_MedExecutant: 0,
    StatutMedecinActe: "NON",
    StatutApporteur: "NON",
    StatutMedecinAnesthesiste: "NON", // "NON" par défaut
    StatutMedecinAideOperatoire: "NON", // "NON" par défaut
    IDACTE: "",
    Exclusion: "Accepter",
    COEFFICIENT_ASSURANCE: 0,
    TARIF_ASSURANCE: 0,
    IDHOSPO: 0,
    IDFAMILLE: "",
    Refuser: 0,
    Accepter: 0,
    IDLignePrestation: generateLineId(),
    Statutprescription: 2,
    CoefClinique: 1,
    forfaitclinique: 0,
    ordonnancementAffichage: 0,
    Action: ""
});

export default function TablePrestations({ assuranceId = 1, saiTaux = 0, assuranceDbId, societeAssuranceId, accepteSurplus = true, onTotalsChange, externalResetKey, presetLines, onLinesChange, filtreTypeActe, accordAppliquer }: Props) {
    const [actes, setActes] = useState<IActeClinique[]>([]);
    const [tarifsAssurance, setTarifsAssurance] = useState<ITarifAssurance[]>([]);
    const [tarifsSocieteAssurance, setTarifsSocieteAssurance] = useState<ITarifAssurance[]>([]);
    const [lignes, setLignes] = useState<ILignePrestation[]>([emptyLigne()]);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [totaux, setTotaux] = useState({
        montantTotal: 0,
        partAssurance: 0,
        partAssure: 0,
        totalTaxe: 0,
        totalSurplus: 0,
        montantExecutant: 0,
        montantARegler: 0
    });

    // Accord global de l'assurance : réparti au prorata du prix total des
    // lignes couvertes (hors « Refuser » et lignes déjà facturées).
    const accordSeqRef = useRef(0);
    useEffect(() => {
        if (!accordAppliquer || accordAppliquer.seq === accordSeqRef.current) return;
        accordSeqRef.current = accordAppliquer.seq;
        setLignes(prev => {
            const eligibles = prev.filter(l => l.Exclusion !== "Refuser" && (l.Statutprescription ?? 2) < 3);
            const parts = repartirAccordProrata(accordAppliquer.montant, eligibles.map(l => l.PrixTotal));
            const partsParId = new Map(eligibles.map((l, i) => [l.IDLignePrestation, parts[i]]));
            return prev.map(l => {
                const part = partsParId.get(l.IDLignePrestation);
                if (part === undefined) return l;
                return {
                    ...l,
                    Exclusion: "Partielle" as const,
                    PartAssurance: part,
                    PartAssure: Math.max(0, l.PrixTotal - (l.Reliquat || 0) - (l.TotalRelicatCoefAssur || 0) - part),
                };
            });
        });
    }, [accordAppliquer]);

    useEffect(() => {
        // Charger actes cliniques depuis /api/actesclinique (paginé)
        fetch("/api/actesclinique?limit=10000")
            .then((r) => r.json())
            .then((payload) => {
                const list = Array.isArray(payload?.data) ? payload.data : [];
                // map backend -> modèle interne
                const mapped: IActeClinique[] = list.map((a: any) => ({
                    _id: a._id,
                    Designation: a.designationacte,
                    LettreCle: a.lettreCle,
                    IDTYPE_ACTE: a.IDTYPE_ACTE,
                    CoefficientActe: a.coefficient,
                    Prix: a.prixClinique,
                    PrixMutualiste: a.prixMutuel,
                    PrixAssure: a.prixPreferentiel,
                    MontantAuMed: a.MontantAuMed,
                    MontantAnesthesiste: a.MontantAnesthesiste,
                    MontantAideOperatoire: a.MontantAideOperatoire,
                    ActePourApporteur: a.ActePourApporteur === true || a.ActePourApporteur === 1 || a.ActePourApporteur === "1" || a.ActePourApporteur === "OUI",
                    IDFAMILLE_ACTE_BIOLOGIE: a.IDFAMILLE_ACTE_BIOLOGIE,
                    ORdonnacementAffichage: a.ORdonnacementAffichage,
                }));
                setActes(mapped);
            })
            .catch(() => setActes([]));
    }, []);

    useEffect(() => {
        // Charger tarifs de l'assurance sélectionnée si disponible
        if (!assuranceDbId) {
            setTarifsAssurance([]);
            return;
        }
        fetch(`/api/tarifs/${assuranceDbId}`)
            .then((r) => {
                if (!r.ok) throw new Error("no tarifs for assurance");
                return r.json();
            })
            .then((list) => {
                // map backend -> modèle interne des tarifs utilisés localement
                const mapped: ITarifAssurance[] = (Array.isArray(list) ? list : []).map((t: any) => ({
                    _id: String(t._id),
                    Designation: t.acte,
                    acteId: t.acteId ? String(t.acteId) : undefined,
                    IDASSURANCE: 0, // non utilisé car déjà filtré par assurance
                    PrixMutualiste: t.prixmutuel,
                    PrixAssure: t.prixpreferenciel,
                    CoefficientActe: t.coefficient,
                    Prix: undefined,
                }));
                setTarifsAssurance(mapped);
            })
            .catch(() => setTarifsAssurance([]));
    }, [assuranceDbId]);

    useEffect(() => {
        // Charger les tarifs de la société/assurance si un identifiant est fourni
        if (!societeAssuranceId || societeAssuranceId.trim() === "") {
            setTarifsSocieteAssurance([]);
            return;
        }
        fetch(`/api/tarifs-societe-assurance?societeAssuranceId=${societeAssuranceId}`)
            .then((r) => {
                if (!r.ok) throw new Error("no tarifs for societe assurance");
                return r.json();
            })
            .then((list) => {
                const mapped: ITarifAssurance[] = (Array.isArray(list) ? list : []).map((t: any) => ({
                    _id: String(t._id),
                    Designation: t.acte,
                    acteId: t.acteId ? String(t.acteId) : undefined,
                    IDASSURANCE: 0,
                    PrixMutualiste: t.prixmutuel,
                    PrixAssure: t.prixpreferenciel,
                    CoefficientActe: t.coefficient,
                    Prix: undefined,
                }));
                setTarifsSocieteAssurance(mapped);
            })
            .catch(() => setTarifsSocieteAssurance([]));
    }, [societeAssuranceId]);

    useEffect(() => {
        // recalculer totaux à chaque modification de lignes
        facturePharmacie();
        if (onLinesChange) onLinesChange(lignes);
    }, [lignes]);

    // Réinitialisation/chargement externe des lignes
    useEffect(() => {
        if (externalResetKey === undefined) return;
        if (Array.isArray(presetLines) && presetLines.length > 0) {
            setLignes(presetLines);
        } else {
            // Toujours garder au moins une ligne vide pour permettre l'ajout
            setLignes([emptyLigne()]);
        }
        // Effacer message d'erreur éventuel
        setErrorMsg(null);
    }, [externalResetKey]);

    // ---------- Helpers pour rechercher objets -------------
    const findActeById = useCallback((id: string) => actes.find((a) => a._id === id), [actes]);

    // ---------- Prix unitaire saisi ----------
    // Tarif applicable à l'acte : celui de la société d'abord, sinon celui de l'assurance
    function trouverTarifActe(acte: IActeClinique): ITarifAssurance | undefined {
        const societe = societeAssuranceId ? tarifsSocieteAssurance.find((t) => correspondTarif(t, acte)) : undefined;
        return societe || tarifsAssurance.find((t) => correspondTarif(t, acte));
    }

    // Déduit d'où vient le prix unitaire affiché, selon la sélection et la logique de facturation
    function determinerSource(ligne: ILignePrestation, acte: IActeClinique) {
        ligne.SourceTarifId = undefined;
        if (assuranceId === 1 || ligne.Exclusion === "Refuser") {
            ligne.SourcePrix = "acte";
            ligne.SourceChamp = "clinique";
            return;
        }
        const champ = assuranceId === 2 ? "mutualiste" : "preferentiel";
        ligne.SourceChamp = champ;
        const tarif = trouverTarifActe(acte);
        if (!tarif) {
            ligne.SourcePrix = "tarifAbsent";
            return;
        }
        const prixTarif = Number((champ === "mutualiste" ? tarif.PrixMutualiste : tarif.PrixAssure) ?? 0);
        const prixDeLActe = Number((champ === "mutualiste" ? acte.PrixMutualiste : acte.PrixAssure) ?? 0);
        // Avec surplus, si la clinique est plus chère que le tarif, c'est le prix de l'acte qui est facturé
        if (accepteSurplus !== false && prixDeLActe !== prixTarif && Number(ligne.Prixunitaire) === prixDeLActe) {
            ligne.SourcePrix = "acte";
            return;
        }
        ligne.SourcePrix = "tarif";
        ligne.SourceTarifId = tarif._id;
    }

    const [acteARecalculer, setActeARecalculer] = useState<string | null>(null);

    // Pendant la saisie : seule la ligne change (pas de recalcul, pour ne pas écraser la frappe)
    const onPrixChange = useCallback((lineId: string, valeur: string) => {
        setErrorMsg(null);
        const prix = Math.round(Number(String(valeur).replace(/\D/g, "")) || 0);
        setLignes((prev) =>
            prev.map((l) => {
                if (l.IDLignePrestation !== lineId) return l;
                if (!l.IDACTE) return { ...l, Prixunitaire: prix, Accepter: prix, PrixTotal: prix * (l.Coefficient || 1) * (l.QteP || 1) };
                return { ...l, Prixunitaire: prix, PrixModifie: true };
            })
        );
    }, []);

    // En quittant le champ : le prix devient celui de la source (acte, tarif assurance ou société),
    // il est enregistré en base, puis les lignes de cet acte sont recalculées
    const onPrixBlur = useCallback(async (lineId: string) => {
        const ligne = lignes.find((l) => l.IDLignePrestation === lineId);
        if (!ligne?.PrixModifie) return;
        const acte = findActeById(ligne.IDACTE);
        if (!acte) return;
        const prix = Math.round(Number(ligne.Prixunitaire) || 0);
        if (prix <= 0) {
            // Prix vide ou nul : on revient au prix calculé
            setActeARecalculer(acte._id);
            return;
        }
        const champ = ligne.SourceChamp || "clinique";
        const cleTarif = champ === "mutualiste" ? "PrixMutualiste" : "PrixAssure";
        const idProvisoire = `nouveau-${acte._id}`;
        let corps: Record<string, any>;

        if (ligne.SourcePrix === "tarif" && ligne.SourceTarifId) {
            const appliquer = (liste: ITarifAssurance[]) =>
                liste.map((t) => (t._id === ligne.SourceTarifId ? { ...t, [cleTarif]: prix } : t));
            setTarifsSocieteAssurance(appliquer);
            setTarifsAssurance(appliquer);
            corps = { cible: "tarif", tarifId: ligne.SourceTarifId, champ, prix };
        } else if (ligne.SourcePrix === "tarifAbsent") {
            // Tarif provisoire en mémoire, créé en base ci-dessous
            const provisoire: ITarifAssurance = {
                _id: idProvisoire,
                Designation: acte.Designation || "",
                acteId: acte._id,
                IDASSURANCE: 0,
                CoefficientActe: acte.CoefficientActe,
                PrixMutualiste: champ === "mutualiste" ? prix : (acte.PrixMutualiste ?? 0),
                PrixAssure: champ === "preferentiel" ? prix : (acte.PrixAssure ?? 0),
            };
            const ajouter = (liste: ITarifAssurance[]) => [...liste.filter((t) => t._id !== idProvisoire), provisoire];
            if (societeAssuranceId) setTarifsSocieteAssurance(ajouter);
            else setTarifsAssurance(ajouter);
            corps = { cible: "tarif", acteId: acte._id, assuranceId: assuranceDbId, societeAssuranceId: societeAssuranceId || undefined, champ, prix };
        } else {
            const cleActe = champ === "clinique" ? "Prix" : champ === "mutualiste" ? "PrixMutualiste" : "PrixAssure";
            setActes((prev) => prev.map((a) => (a._id === acte._id ? { ...a, [cleActe]: prix } : a)));
            corps = { cible: "acte", acteId: acte._id, champ, prix };
        }
        setActeARecalculer(acte._id);

        try {
            const res = await fetch("/api/actesclinique/prix", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(corps),
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) throw new Error(data?.error || "Erreur");
            // Tarif créé : on remplace l'identifiant provisoire par le vrai
            if (data?.cree && data?.tarif?._id) {
                const vraiId = String(data.tarif._id);
                const remplacer = (liste: ITarifAssurance[]) => liste.map((t) => (t._id === idProvisoire ? { ...t, _id: vraiId } : t));
                setTarifsSocieteAssurance(remplacer);
                setTarifsAssurance(remplacer);
                setActeARecalculer(acte._id);
            }
        } catch (e: any) {
            setErrorMsg(`Le prix de « ${acte.Designation} » n'a pas pu être enregistré (${e?.message || "erreur"}). Il reste appliqué à cette ligne.`);
        }
    }, [lignes, findActeById, societeAssuranceId, assuranceDbId]);

    // Recalcul des lignes de l'acte dont le prix vient de changer (avec les prix à jour)
    useEffect(() => {
        if (!acteARecalculer) return;
        setLignes((prev) =>
            prev.map((l) => {
                if (l.IDACTE !== acteARecalculer || (l.Statutprescription ?? 2) >= 3) return l;
                const acte = findActeById(l.IDACTE);
                if (!acte) return l;
                const copy = { ...l, PrixModifie: false, Refuser: acte.Prix || 0 };
                if (assuranceId === 1) {
                    tarifActeClinique(copy, acte, 1);
                } else {
                    tarifActeAssurance(copy, acte, assuranceId);
                }
                prixActe(copy, acte);
                determinerSource(copy, acte);
                return copy;
            })
        );
        setActeARecalculer(null);
    }, [acteARecalculer, actes, tarifsAssurance, tarifsSocieteAssurance]);

    // ---------- Traduction des procédures WLangage ----------
    function tarifActeClinique(ligne: ILignePrestation, acte: IActeClinique, selAssure: number) {
        // SI ACTE.CoefficientActe=0 ALORS => coefficient = 1 sinon acte.CoefficientActe
        ligne.Coefficient = acte.CoefficientActe && acte.CoefficientActe !== 0 ? acte.CoefficientActe : 1;

        // Mode sans surplus : utiliser le tarif négocié (assurance/société) comme montant clinique affiché
        if (accepteSurplus === false && assuranceId !== 1) {
            const designation = acte.Designation || "";
            const societeMatches = societeAssuranceId ? tarifsSocieteAssurance.filter((t) => correspondTarif(t, acte)) : [];
            const assuranceMatches = tarifsAssurance.filter((t) => correspondTarif(t, acte));
            const tarifMatchedList = societeMatches.length > 0 ? societeMatches : assuranceMatches;
            
            if (tarifMatchedList.length > 0) {
                const tarif = tarifMatchedList[0];
                const prixNegocie = selAssure === 2 ? (tarif.PrixMutualiste ?? 0) : (tarif.PrixAssure ?? 0);
                ligne.Accepter = prixNegocie;
                ligne.SURPLUS = 0;
                ligne.Reliquat = 0;
                ligne.TotalRelicatCoefAssur = 0;
                ligne.Coef_ASSUR = 0;
                ligne.TARIF_ASSURANCE = prixNegocie;
                ligne.COEFFICIENT_ASSURANCE = 0;
                ligne.PrixTotal = ligne.Accepter * ligne.Coefficient * ligne.QteP;
                return;
            }
        }

        switch (selAssure) {
            case 1: // NON ASSURE
                ligne.Accepter = acte.Prix || 0;
                ligne.SURPLUS = 0;
                break;
            case 2: // Tarif Mutualiste
                ligne.Accepter = acte.PrixMutualiste || acte.Prix || 0;
                ligne.SURPLUS = 0;
                break;
            case 3: // Tarif Preferentiel
                ligne.Accepter = acte.PrixAssure || acte.Prix || 0;
                ligne.SURPLUS = 0;
                break;
            default:
                ligne.Accepter = acte.Prix || 0;
                ligne.SURPLUS = 0;
        }
    }

    function tarifActeAssurance(ligne: ILignePrestation, acte: IActeClinique, selAssure: number) {
        // Tarif effectif : société d'abord si fourni et tarif existant pour cet acte, sinon assurance
        const designation = acte.Designation || "";
        const societeMatches = societeAssuranceId ? tarifsSocieteAssurance.filter((t) => correspondTarif(t, acte)) : [];
        const assuranceMatches = tarifsAssurance.filter((t) => correspondTarif(t, acte));
        const tarifMatchedList = societeMatches.length > 0 ? societeMatches : assuranceMatches;
        if (tarifMatchedList.length === 0) {
            // équivalent Erreur(...) et suppression tableau => on déclenche une erreur visible
            setErrorMsg(
                `Tarif absent pour « ${acte.Designation} » chez cette assurance : saisissez le prix unitaire pour créer le tarif.`
            );
            // Facturation provisoire au prix de l'acte (le tableau n'est plus vidé)
            tarifActeClinique(ligne, acte, selAssure);
            return;
        }
        // sinon on parcourt les tarifs correspondants (tous pour cette assurance)
        for (const tarif of tarifMatchedList) {
            if (tarif.CoefficientActe === 1 && acte.CoefficientActe !== 1) {
                montantForfaitAssurance(ligne, acte, tarif, selAssure);
            } else if (tarif.CoefficientActe !== 1 && acte.CoefficientActe === 1) {
                montantForfaitClinique(ligne, acte, tarif, selAssure);
            } else {
                montantSansForfait(ligne, acte, tarif, selAssure);
            }
        }
    }

    function montantForfaitAssurance(
        ligne: ILignePrestation,
        acte: IActeClinique,
        tarif: ITarifAssurance,
        selAssure: number
    ) {
        // CAS OU COEF ASSURANCE EST UN FORFAIT  ON PREND LE COEFFICIENT DE L'ASSURANCE
        ligne.Coefficient = acte.CoefficientActe || 1;
        ligne.Coef_ASSUR = 0;
        ligne.CoefClinique = ligne.Coefficient;

        // selon SEL_Assure(selAssure)
        if (selAssure === 1) {
            tarifActeClinique(ligne, acte, selAssure);
            return;
        }

        // Mode sans surplus : on applique le tarif négocié tel quel
        if (accepteSurplus === false) {
            const prixNegocie = selAssure === 2 ? (tarif.PrixMutualiste ?? 0) : (tarif.PrixAssure ?? 0);
            ligne.Prixunitaire = prixNegocie;
            ligne.Accepter = prixNegocie;
            ligne.SURPLUS = 0;
            ligne.Reliquat = 0;
            ligne.TotalRelicatCoefAssur = 0;
            ligne.Coef_ASSUR = 0;
            ligne.TARIF_ASSURANCE = 0;
            ligne.COEFFICIENT_ASSURANCE = 0;
            ligne.PrixTotal = ligne.Prixunitaire * ligne.Coefficient * ligne.QteP;
            return;
        }

        // Case 2 (Mutualiste)
        if (selAssure === 2) {
            const tPrix = tarif.PrixMutualiste ?? 0;
            const aPrix = acte.PrixMutualiste ?? 0;
            const aCoef = acte.CoefficientActe ?? 1;
            if (tPrix < aPrix * aCoef) {
                ligne.Prixunitaire = aPrix;
                ligne.Accepter = aPrix;
                ligne.SURPLUS = aPrix * aCoef - tPrix;
                ligne.TotalRelicatCoefAssur = ligne.Coef_ASSUR * aPrix * ligne.QteP;
                ligne.Reliquat = ligne.SURPLUS * ligne.QteP;
                ligne.COEFFICIENT_ASSURANCE = tarif.CoefficientActe || 0;
                ligne.TARIF_ASSURANCE = tPrix;
            } else if (tPrix === aPrix * aCoef) {
                ligne.Prixunitaire = aPrix;
                ligne.Accepter = aPrix;
                ligne.SURPLUS = 0;
                ligne.PrixTotal = ligne.Prixunitaire * ligne.Coefficient * ligne.QteP;
                ligne.COEFFICIENT_ASSURANCE = tarif.CoefficientActe || 0;
                ligne.TARIF_ASSURANCE = tPrix;
            } else {
                // tPrix > aPrix * coef
                ligne.CoefClinique = tarif.CoefficientActe || ligne.CoefClinique;
                ligne.Accepter = tarif.PrixMutualiste || tPrix;
                ligne.SURPLUS = 0;
                ligne.Prixunitaire = tarif.PrixMutualiste || tPrix;
                ligne.PrixTotal = ligne.Prixunitaire * ligne.Coefficient * ligne.QteP;
                ligne.COEFFICIENT_ASSURANCE = tarif.CoefficientActe || 0;
                ligne.TARIF_ASSURANCE = tPrix;
            }
            return;
        }

        // Case 3 (Assuré)
        if (selAssure === 3) {
            const tPrix = tarif.PrixAssure ?? 0;
            const aPrix = acte.PrixAssure ?? 0;
            const aCoef = acte.CoefficientActe ?? 1;
            if (tPrix < aPrix * aCoef) {
                ligne.Prixunitaire = aPrix;
                ligne.Accepter = aPrix;
                ligne.SURPLUS = aPrix * aCoef - tPrix;
                ligne.TotalRelicatCoefAssur = ligne.Coef_ASSUR * aPrix * ligne.QteP;
                ligne.Reliquat = ligne.SURPLUS * ligne.QteP;
                ligne.COEFFICIENT_ASSURANCE = tarif.CoefficientActe || 0;
                ligne.TARIF_ASSURANCE = tPrix;
            } else if (tPrix === aPrix * aCoef) {
                ligne.Prixunitaire = aPrix;
                ligne.Accepter = aPrix;
                ligne.SURPLUS = 0;
                ligne.PrixTotal = ligne.Prixunitaire * ligne.Coefficient * ligne.QteP;
                ligne.COEFFICIENT_ASSURANCE = tarif.CoefficientActe || 0;
                ligne.TARIF_ASSURANCE = tPrix;
            } else {
                // tPrix > aPrix * coef
                ligne.CoefClinique = tarif.CoefficientActe || ligne.CoefClinique;
                ligne.Accepter = tarif.PrixAssure || tPrix;
                ligne.SURPLUS = 0;
                ligne.Prixunitaire = tarif.PrixAssure || tPrix;
                ligne.PrixTotal = ligne.Prixunitaire * ligne.Coefficient * ligne.QteP;
                ligne.COEFFICIENT_ASSURANCE = tarif.CoefficientActe || 0;
                ligne.TARIF_ASSURANCE = tPrix;
            }
            return;
        }
    }

    function montantForfaitClinique(
        ligne: ILignePrestation,
        acte: IActeClinique,
        tarif: ITarifAssurance,
        selAssure: number
    ) {
        // CAS OU COEF ASSURANCE EST UN FORFAIT  ON PREND LE COEFFICIENT DE L'ASSURANCE
        ligne.Coefficient = acte.CoefficientActe || 1;
        ligne.Coef_ASSUR = 0;
        ligne.CoefClinique = ligne.Coefficient;
        ligne.forfaitclinique = 0;

        if (selAssure === 1) {
            tarifActeClinique(ligne, acte, selAssure);
            return;
        }

        // Mode sans surplus : on applique le tarif négocié tel quel
        if (accepteSurplus === false) {
            const prixNegocie = selAssure === 2 ? (tarif.PrixMutualiste ?? 0) : (tarif.PrixAssure ?? 0);
            ligne.Prixunitaire = prixNegocie;
            ligne.Accepter = prixNegocie;
            ligne.SURPLUS = 0;
            ligne.Reliquat = 0;
            ligne.TotalRelicatCoefAssur = 0;
            ligne.Coef_ASSUR = 0;
            ligne.forfaitclinique = 0;
            ligne.TARIF_ASSURANCE = 0;
            ligne.COEFFICIENT_ASSURANCE = 0;
            ligne.PrixTotal = ligne.Prixunitaire * ligne.Coefficient * ligne.QteP;
            return;
        }

        // Case 2 (Mutualiste)
        if (selAssure === 2) {
            const tPrix = tarif.PrixMutualiste ?? 0;
            const aPrix = acte.PrixMutualiste ?? 0;
            const tCoef = tarif.CoefficientActe ?? 1;
            if (tPrix * tCoef < aPrix) {
                ligne.forfaitclinique = 1;
                ligne.Prixunitaire = aPrix;
                ligne.Accepter = aPrix;
                ligne.SURPLUS = aPrix - tPrix * tCoef;
                ligne.TotalRelicatCoefAssur = 0;
                ligne.Reliquat = ligne.SURPLUS * ligne.QteP;
                ligne.COEFFICIENT_ASSURANCE = tarif.CoefficientActe || 0;
                ligne.TARIF_ASSURANCE = tPrix;
            } else if (tPrix * tCoef === aPrix) {
                ligne.Prixunitaire = aPrix;
                ligne.Accepter = aPrix;
                ligne.SURPLUS = 0;
                ligne.PrixTotal = ligne.Prixunitaire * ligne.Coefficient * ligne.QteP;
                ligne.COEFFICIENT_ASSURANCE = tarif.CoefficientActe || 0;
                ligne.TARIF_ASSURANCE = tPrix;
            } else {
                ligne.CoefClinique = tarif.CoefficientActe || ligne.CoefClinique;
                ligne.Accepter = tarif.PrixMutualiste || tPrix;
                ligne.SURPLUS = 0;
                ligne.Prixunitaire = tarif.PrixMutualiste || tPrix;
                ligne.PrixTotal = ligne.Prixunitaire * ligne.Coefficient * ligne.QteP;
                ligne.COEFFICIENT_ASSURANCE = tarif.CoefficientActe || 0;
                ligne.TARIF_ASSURANCE = tPrix;
            }
            return;
        }

        // Case 3 (Assuré)
        if (selAssure === 3) {
            const tPrix = tarif.PrixAssure ?? 0;
            const aPrix = acte.PrixAssure ?? 0;
            const tCoef = tarif.CoefficientActe ?? 1;
            if (tPrix * tCoef < aPrix) {
                ligne.forfaitclinique = 1;
                ligne.Prixunitaire = aPrix;
                ligne.Accepter = aPrix;
                ligne.SURPLUS = aPrix - tPrix * tCoef;
                ligne.TotalRelicatCoefAssur = 0;
                ligne.Reliquat = ligne.SURPLUS * ligne.QteP;
                ligne.COEFFICIENT_ASSURANCE = tarif.CoefficientActe || 0;
                ligne.TARIF_ASSURANCE = tPrix;
            } else if (tPrix * tCoef === aPrix) {
                ligne.Prixunitaire = aPrix;
                ligne.Accepter = aPrix;
                ligne.SURPLUS = 0;
                ligne.PrixTotal = ligne.Prixunitaire * ligne.Coefficient * ligne.QteP;
                ligne.COEFFICIENT_ASSURANCE = tarif.CoefficientActe || 0;
                ligne.TARIF_ASSURANCE = tPrix;
            } else {
                ligne.CoefClinique = tarif.CoefficientActe || ligne.CoefClinique;
                ligne.Accepter = tarif.PrixAssure || tPrix;
                ligne.SURPLUS = 0;
                ligne.Prixunitaire = tarif.PrixAssure || tPrix;
                ligne.PrixTotal = ligne.Prixunitaire * ligne.Coefficient * ligne.QteP;
                ligne.COEFFICIENT_ASSURANCE = tarif.CoefficientActe || 0;
                ligne.TARIF_ASSURANCE = tPrix;
            }
            return;
        }
    }

    function montantSansForfait(
        ligne: ILignePrestation,
        acte: IActeClinique,
        tarif: ITarifAssurance,
        selAssure: number
    ) {
        // CAS OU COEF ASSURANCE < COEF CLINIQUE
        const tCoef = tarif.CoefficientActe ?? 0;
        const aCoef = acte.CoefficientActe ?? 0;
        if (tCoef < aCoef) {
            ligne.Coef_ASSUR = aCoef - tCoef;
        } else if (tCoef === aCoef) {
            ligne.Coef_ASSUR = 0;
        } else {
            // tCoef > aCoef
            ligne.Coefficient = tCoef;
            ligne.Coef_ASSUR = 0;
        }

        ligne.CoefClinique = ligne.Coefficient;

        // selon selAssure
        if (selAssure === 1) {
            tarifActeClinique(ligne, acte, selAssure);
            return;
        }

        // Mode sans surplus : on applique le tarif négocié tel quel
        if (accepteSurplus === false) {
            const prixNegocie = selAssure === 2 ? (tarif.PrixMutualiste ?? 0) : (tarif.PrixAssure ?? 0);
            ligne.Prixunitaire = prixNegocie;
            ligne.Accepter = prixNegocie;
            ligne.SURPLUS = 0;
            ligne.Reliquat = 0;
            ligne.TotalRelicatCoefAssur = 0;
            ligne.Coef_ASSUR = 0;
            ligne.TARIF_ASSURANCE = 0;
            ligne.COEFFICIENT_ASSURANCE = 0;
            ligne.PrixTotal = ligne.Prixunitaire * ligne.Coefficient * ligne.QteP;
            return;
        }

        if (selAssure === 2) {
            const tPrix = tarif.PrixMutualiste ?? 0;
            const aPrix = acte.PrixMutualiste ?? 0;
            if (tPrix < aPrix) {
                ligne.Prixunitaire = aPrix;
                ligne.Accepter = aPrix;
                ligne.SURPLUS = aPrix - tPrix;
                ligne.TotalRelicatCoefAssur = ligne.Coef_ASSUR * aPrix * ligne.QteP;
                ligne.Reliquat = ligne.SURPLUS * (tarif.CoefficientActe ?? 0) * ligne.QteP;
                ligne.COEFFICIENT_ASSURANCE = tarif.CoefficientActe || 0;
                ligne.TARIF_ASSURANCE = tPrix;
            } else if (tPrix === aPrix) {
                ligne.Prixunitaire = aPrix;
                ligne.Accepter = aPrix;
                ligne.SURPLUS = 0;
                ligne.PrixTotal = ligne.Prixunitaire * ligne.Coefficient * ligne.QteP;
                ligne.COEFFICIENT_ASSURANCE = tarif.CoefficientActe || 0;
                ligne.TARIF_ASSURANCE = tPrix;
            } else {
                ligne.Accepter = tarif.PrixMutualiste || tPrix;
                ligne.SURPLUS = 0;
                ligne.Prixunitaire = tarif.PrixMutualiste || tPrix;
                ligne.PrixTotal = ligne.Prixunitaire * ligne.Coefficient * ligne.QteP;
                ligne.COEFFICIENT_ASSURANCE = tarif.CoefficientActe || 0;
                ligne.TARIF_ASSURANCE = tPrix;
            }
            return;
        }

        // selAssure === 3
        if (selAssure === 3) {
            const tPrix = tarif.PrixAssure ?? 0;
            const aPrix = acte.PrixAssure ?? 0;
            if (tPrix < aPrix) {
                ligne.Prixunitaire = aPrix;
                ligne.Accepter = aPrix;
                ligne.SURPLUS = aPrix - tPrix;
                ligne.TotalRelicatCoefAssur = ligne.Coef_ASSUR * aPrix * ligne.QteP;
                ligne.Reliquat = ligne.SURPLUS * (tarif.CoefficientActe ?? 0) * ligne.QteP;
                ligne.COEFFICIENT_ASSURANCE = tarif.CoefficientActe || 0;
                ligne.TARIF_ASSURANCE = tPrix;
            } else if (tPrix === aPrix) {
                ligne.Prixunitaire = aPrix;
                ligne.Accepter = aPrix;
                ligne.SURPLUS = 0;
                ligne.PrixTotal = ligne.Prixunitaire * ligne.Coefficient * ligne.QteP;
                ligne.COEFFICIENT_ASSURANCE = tarif.CoefficientActe || 0;
                ligne.TARIF_ASSURANCE = tPrix;
            } else {
                ligne.SURPLUS = 0;
                ligne.Prixunitaire = tarif.PrixAssure || tPrix;
                ligne.Accepter = tarif.PrixAssure || tPrix;
                ligne.PrixTotal = ligne.Prixunitaire * ligne.Coefficient * ligne.QteP;
                ligne.COEFFICIENT_ASSURANCE = tarif.CoefficientActe || 0;
                ligne.TARIF_ASSURANCE = tPrix;
            }
            return;
        }
    }

    function prixActe(ligne: ILignePrestation, acte?: IActeClinique) {
        // TABLE_PRESTATION.Prixunitaire = TABLE_PRESTATION.Accepter
        ligne.Prixunitaire = ligne.Accepter || ligne.Prixunitaire || 0;
        // initial PrixTotal
        ligne.PrixTotal = ligne.Prixunitaire * ligne.Coefficient * ligne.QteP; // + taxe si besoin

        if (assuranceId !== 1) {
            // Avec assurance — « Partielle » suit la tarification « Accepter »
            // mais conserve la part d'assurance saisie manuellement.
            if (ligne.Exclusion === "Accepter" || ligne.Exclusion === "Partielle") {
                const partAccordeeManuelle = ligne.Exclusion === "Partielle"
                    ? Math.round(Number(ligne.PartAssurance) || 0)
                    : null;
                //On actualise le coefficient acte
                ligne.Coefficient = ligne.CoefClinique || ligne.Coefficient;
                ligne.PrixTotal = ligne.Coefficient * ligne.Prixunitaire * ligne.QteP;

                if (accepteSurplus === false) {
                    // Mode sans surplus : base patient = tarif négocié, pas de surplus/reliquat
                    ligne.PartAssurance = (saiTaux * ligne.PrixTotal) / 100;
                    ligne.PartAssure = ligne.PrixTotal - ligne.PartAssurance;
                    ligne.Reliquat = 0;
                    ligne.Coef_ASSUR = 0;
                    ligne.SURPLUS = 0;
                    ligne.TotalRelicatCoefAssur = 0;
                } else if (ligne.TARIF_ASSURANCE === 0) {
                    // TARIF_ASSURANCE non paramétré
                    ligne.PartAssurance = (saiTaux * ligne.Prixunitaire * ligne.Coefficient * ligne.QteP) / 100;
                    ligne.PartAssure = ligne.PrixTotal - ligne.PartAssurance;
                    ligne.Reliquat = 0;
                    ligne.Coef_ASSUR = 0;
                    ligne.SURPLUS = 0;
                    ligne.TotalRelicatCoefAssur = 0;
                } else {
                    ligne.PartAssurance =
                        (saiTaux * ligne.TARIF_ASSURANCE * ligne.COEFFICIENT_ASSURANCE * ligne.QteP) / 100;
                    ligne.PartAssure =
                        ligne.TARIF_ASSURANCE * ligne.COEFFICIENT_ASSURANCE * ligne.QteP - ligne.PartAssurance;
                    ligne.Reliquat = ligne.SURPLUS * ligne.COEFFICIENT_ASSURANCE * ligne.QteP;
                    ligne.TotalRelicatCoefAssur =
                        ligne.Coef_ASSUR * ligne.Prixunitaire * ligne.QteP;
                }
                if (partAccordeeManuelle !== null) {
                    // Prise en charge partielle : part accordée saisie, le reliquat
                    // de surplus reste dû par le patient comme pour « Accepter ».
                    ligne.PartAssurance = Math.min(Math.max(0, partAccordeeManuelle), Math.max(0, ligne.PrixTotal));
                    ligne.PartAssure = Math.max(
                        0,
                        ligne.PrixTotal - (ligne.Reliquat || 0) - (ligne.TotalRelicatCoefAssur || 0) - ligne.PartAssurance
                    );
                }
            } else {
                // Exclusion = Refuser
                ligne.Coefficient = acte?.CoefficientActe ?? ligne.Coefficient;
                ligne.PartAssurance = 0;
                ligne.TotalRelicatCoefAssur = 0;
                ligne.Reliquat = 0;
                ligne.Prixunitaire = ligne.Refuser || ligne.Prixunitaire;
                ligne.PrixTotal = ligne.Coefficient * ligne.Prixunitaire * ligne.QteP;
                ligne.PartAssure = ligne.PrixTotal;
            }
        } else {
            // Sans assurance
            ligne.PartAssurance = 0;
            ligne.TotalRelicatCoefAssur = 0;
            ligne.COEFFICIENT_ASSURANCE = 0;
            ligne.TARIF_ASSURANCE = 0;
            ligne.Reliquat = 0;
            ligne.Coef_ASSUR = 0;
            ligne.SURPLUS = 0;
            ligne.PartAssure = ligne.PrixTotal;
        }

        // On cherche le cas ou le montant est pour le médecin
        if (acte && (acte.MontantAuMed === 1 || acte.MontantAuMed === "1")) {
            ligne.StatutMedecinActe = "OUI";
            ligne.Montant_MedExecutant = ligne.PrixTotal;
        } else {
            ligne.StatutMedecinActe = "NON";
            ligne.Montant_MedExecutant = 0;
        }
        ligne.StatutApporteur = acte?.ActePourApporteur ? "OUI" : "NON";
    }

    function facturePharmacie() {
        // calcule les totaux
        const s = {
            montantTotal: 0,
            partAssurance: 0,
            partAssure: 0,
            totalTaxe: 0,
            totalSurplus: 0,
            montantExecutant: 0,
            montantARegler: 0
        };

        for (const l of lignes) {
            s.montantTotal += Number(l.PrixTotal || 0);
            s.partAssurance += Number(l.PartAssurance || 0);
            s.partAssure += Number(l.PartAssure || 0);
            s.totalTaxe += Number(l.TAXE || 0);
            s.totalSurplus += Number((l.Reliquat || 0) + (l.TotalRelicatCoefAssur || 0));
            s.montantExecutant += Number(l.Montant_MedExecutant || 0);
        }

        s.montantARegler = s.totalSurplus + s.partAssure;
        // SAI_Reste_à_payer = SAI_Montant_a_régler
        setTotaux(s);
        if (onTotalsChange) onTotalsChange(s);
    }

    // ---------- Actions utilisateur ----------
    function addLigne() {
        setLignes((prev) => [...prev, emptyLigne()]);
    }

    async function removeLigne(id: string) {
        // SI OuiNon(0,"voulez-vous retirer cet acte ?")=Vrai ALORS
        const confirmation = window.confirm("Voulez-vous retirer cet acte ?");
        if (!confirmation) {
            return;
        }



        // Retirer_Ligne_Prestation()
        // Trouver la ligne dans l'état local
        const ligne = lignes.find(l => l.IDLignePrestation === id);
        if (!ligne) {
            return;
        }

        // Vérifier si c'est un ObjectId MongoDB valide (24 caractères hexadécimaux)
        const isValidObjectId = id && id.length === 24 && /^[0-9a-fA-F]{24}$/.test(id);

        // HLitRecherche(LIGNE_PRESTATION,IDLIGNE_PRESTATION,TABLE_PRESTATION.COL_IDLignePrestation)
        // SI HTrouve(LIGNE_PRESTATION)=Vrai ALORS
        if (isValidObjectId) {
            try {
                // Vérifier si la ligne existe en base de données
                const checkRes = await fetch(`/api/ligneprestation?id=${encodeURIComponent(id)}`);

                if (checkRes.ok) {
                    const data = await checkRes.json();
                    const ligneDB = data.data;

                    // SI LIGNE_PRESTATION.statutPrescriptionMedecin=3 ALORS
                    if (ligneDB && ligneDB.statutPrescriptionMedecin === 3) {
                        alert("Acte déjà facturé");
                        return;
                    }

                    // SINON HSupprime(LIGNE_PRESTATION)
                    const deleteRes = await fetch(`/api/ligneprestation?id=${encodeURIComponent(id)}`, {
                        method: 'DELETE'
                    });

                    if (!deleteRes.ok) {
                        const error = await deleteRes.json();
                        alert(`Erreur lors de la suppression: ${error.message || 'Erreur inconnue'}`);
                        return;
                    }

                    // TableSupprime(TABLE_PRESTATION)
                    setLignes((prev) => prev.filter((p) => p.IDLignePrestation !== id));
                    alert("Acte retiré avec succès");
                } else {
                    // Ligne non trouvée en base, supprimer uniquement de la table locale
                    setLignes((prev) => prev.filter((p) => p.IDLignePrestation !== id));
                    alert("Acte retiré avec succès");
                }
            } catch (error) {
                console.error("Erreur lors de la suppression:", error);
                alert("Erreur lors de la suppression de l'acte");
                return;
            }
        } else {
            // SINON (pas d'ID valide en base)
            // HSupprime(LIGNE_PRESTATION) - pas nécessaire car pas en base
            // TableSupprime(TABLE_PRESTATION)
            setLignes((prev) => prev.filter((p) => p.IDLignePrestation !== id));
            alert("Acte retiré avec succès");
        }

        // Facture_Pharmacie() - Recalculer les totaux après suppression
        // Le useEffect se chargera du recalcul automatiquement
    }

    const onChangeField = useCallback((lineId: string, field: keyof ILignePrestation, value: any) => {
        setErrorMsg(null);
        setLignes((prev) =>
            prev.map((l) => {
                if (l.IDLignePrestation !== lineId) return l;
                return { ...l, [field]: value };
            })
        );
    }, []);

    // Quand on sélectionne un acte
    const onSelectActe = useCallback(async (lineId: string, acteId: string) => {
        setErrorMsg(null);
        const acte = findActeById(acteId);
        if (!acte) return;

        setLignes((prev) =>
            prev.map((l) => {
                if (l.IDLignePrestation !== lineId) return l;
                const copy = { ...l };

                copy.Acte = acte.Designation || "";
                copy.Lettre_Cle = acte.LettreCle || "";
                copy.DATE = new Date().toISOString().split("T")[0];
                copy.IDACTE = acte._id;
                copy.IDTYPE = acte.IDTYPE_ACTE || "";
                copy.IDFAMILLE = acte.IDFAMILLE_ACTE_BIOLOGIE || "";
                copy.Exclusion = "Accepter";
                copy.Coefficient = acte.CoefficientActe && acte.CoefficientActe !== 0 ? acte.CoefficientActe : 1;
                if (!copy.QteP || copy.QteP === 0) copy.QteP = 1;
                copy.Statutprescription = 2;
                copy.Refuser = acte.Prix || 0;
                copy.ordonnancementAffichage = acte.ORdonnacementAffichage || 0;
                copy.litId = undefined;
                copy.chambreId = undefined;
                copy.litNumero = undefined;
                copy.chambreNumero = undefined;

                if (assuranceId === 1) {
                    tarifActeClinique(copy, acte, 1);
                } else {
                    tarifActeAssurance(copy, acte, assuranceId);
                }

                if (acte.MontantAuMed === 1 || acte.MontantAuMed === "1") {
                    copy.StatutMedecinActe = "OUI";
                } else {
                    copy.StatutMedecinActe = "NON";
                    copy.Montant_MedExecutant = 0;
                }
                copy.StatutApporteur = acte.ActePourApporteur ? "OUI" : "NON";

                // Logique pour MontantAnesthesiste
                if (acte.MontantAnesthesiste === 1 || acte.MontantAnesthesiste === "1") {
                    copy.StatutMedecinAnesthesiste = "OUI"; // "OUI" pour anesthésiste
                } else {
                    copy.StatutMedecinAnesthesiste = "NON"; // "NON" pour anesthésiste
                }

                // Logique pour MontantAideOperatoire
                if (acte.MontantAideOperatoire === 1 || acte.MontantAideOperatoire === "1") {
                    copy.StatutMedecinAideOperatoire = "OUI"; // "OUI" pour aide opératoire
                } else {
                    copy.StatutMedecinAideOperatoire = "NON"; // "NON" pour aide opératoire
                }

                prixActe(copy, acte);
                determinerSource(copy, acte);

                if (acte.MontantAuMed === 1 || acte.MontantAuMed === "1") {
                    copy.Montant_MedExecutant = copy.PrixTotal;
                }

                return copy;
            })
        );

    }, [assuranceId, findActeById, accepteSurplus, societeAssuranceId, tarifsSocieteAssurance, tarifsAssurance]);

    const onLitChange = useCallback((lineId: string, sel: LitSelection | null) => {
        setLignes((prev) =>
            prev.map((l) =>
                l.IDLignePrestation === lineId
                    ? {
                        ...l,
                        litId: sel?.litId,
                        chambreId: sel?.chambreId,
                        litNumero: sel?.litNumero,
                        chambreNumero: sel?.chambreNumero,
                    }
                    : l
            )
        );
    }, []);

    // Quand un champ clé change et nécessité recalcul
    const onFieldChangeAndRecalc = useCallback((lineId: string, field: keyof ILignePrestation, value: any) => {
        setErrorMsg(null);
        setLignes((prev) =>
            prev.map((l) => {
                if (l.IDLignePrestation !== lineId) return l;
                const copy = { ...l, [field]: value };
                const acte = findActeById(copy.IDACTE);
                if (acte) {
                    if (assuranceId === 1) {
                        tarifActeClinique(copy, acte, 1);
                    } else {
                        tarifActeAssurance(copy, acte, assuranceId);
                    }
                    prixActe(copy, acte);
                    determinerSource(copy, acte);
                } else {
                    copy.PrixTotal = (copy.Prixunitaire || 0) * (copy.Coefficient || 1) * (copy.QteP || 1);
                }
                return copy;
            })
        );
    }, [assuranceId, findActeById, accepteSurplus, societeAssuranceId, tarifsSocieteAssurance, tarifsAssurance]);

    // ---------- UI ----------
    return (
        <div>
            <Row className="mb-2">

                <Col className="text-end">
                    <Button variant="primary" size="sm" onClick={addLigne}>
                        + Ajouter Ligne
                    </Button>
                </Col>
            </Row>

            {errorMsg && <Alert variant="danger">{errorMsg}</Alert>}

            <div className="table-responsive" style={{ maxHeight: "60vh", overflow: "auto" }}>
                <Table bordered hover size="sm" className="mb-0">
                    <thead className="table-light" style={{ position: "sticky", top: 0, zIndex: 2 }}>
                        <tr>
                            {/* Colonnes visibles */}
                            <th style={{ width: '120px' }}>Date</th>
                            <th style={{ minWidth: '220px' }}>Acte</th>
                            <th style={{ width: '80px' }}>Coef</th>
                            <th style={{ width: '70px' }}>Qté</th>
                            <th style={{ width: '120px' }}>Prix unitaire</th>
                            <th style={{ width: '120px' }}>Prix Total</th>
                            <th style={{ width: '120px' }}>Exclusion</th>
                            <th style={{ width: '110px' }}>Part assur.</th>
                            <th style={{ width: '60px', textAlign: 'center' }}>🗑️</th>
                        </tr>
                    </thead>
                    <tbody>
                        {lignes.map((l) => {
                            // Vérifier si la ligne est modifiable (statutPrescriptionMedecin < 3)
                            const isEditable = (l.Statutprescription ?? 2) < 3;
                            const rowStyle = !isEditable ? { backgroundColor: '#f8f9fa', opacity: 0.7 } : {};

                            return (
                                <tr key={l.IDLignePrestation} style={rowStyle}>
                                    {/* Date */}
                                    <td style={{ padding: '4px' }}>
                                        <Form.Control
                                            size="sm"
                                            type="date"
                                            value={l.DATE}
                                            onChange={(e) => onChangeField(l.IDLignePrestation, "DATE", e.target.value)}
                                            style={{ fontSize: '13px' }}
                                            disabled={!isEditable}
                                            title={!isEditable ? "Acte déjà facturé - modification impossible" : ""}
                                        />
                                    </td>

                                    {/* Acte */}
                                    <td style={{ minWidth: 220, padding: '4px', whiteSpace: 'normal', wordWrap: 'break-word' }}>
                                        {isEditable ? (
                                            <>
                                                <ActeSelect
                                                    actes={actes}
                                                    selectedId={l.IDACTE || ""}
                                                    onSelect={(acte: IActeClinique) => onSelectActe(l.IDLignePrestation, acte._id)}
                                                    filtreType={filtreTypeActe}
                                                />
                                                <LitSelector
                                                    acteId={l.IDACTE || undefined}
                                                    litId={l.litId}
                                                    includeLitId={l.litId}
                                                    onChange={(sel: LitSelection | null) => onLitChange(l.IDLignePrestation, sel)}
                                                />
                                            </>
                                        ) : (
                                            <div style={{ fontSize: '13px', padding: '6px', color: '#6c757d' }} title="Acte déjà facturé - modification impossible">
                                                {l.Acte}
                                            </div>
                                        )}
                                    </td>

                                    {/* Coefficient */}
                                    <td style={{ padding: '4px' }}>
                                        <Form.Control
                                            size="sm"
                                            type="number"
                                            step="1"
                                            value={l.Coefficient}
                                            onChange={(e) =>
                                                onFieldChangeAndRecalc(l.IDLignePrestation, "Coefficient", parseInt(e.target.value) || 0)
                                            }
                                            style={{ fontSize: '13px', textAlign: 'center' }}
                                            disabled={!isEditable}
                                            title={!isEditable ? "Acte déjà facturé - modification impossible" : ""}
                                        />
                                    </td>

                                    {/* QtéP */}
                                    <td style={{ padding: '4px' }}>
                                        <Form.Control
                                            size="sm"
                                            type="number"
                                            step="1"
                                            value={l.QteP}
                                            onChange={(e) =>
                                                onFieldChangeAndRecalc(l.IDLignePrestation, "QteP", parseInt(e.target.value) || 0)
                                            }
                                            style={{ fontSize: '13px', textAlign: 'center' }}
                                            disabled={!isEditable}
                                            title={!isEditable ? "Acte déjà facturé - modification impossible" : ""}
                                        />
                                    </td>

                                    {/* Prixunitaire */}
                                    <td style={{ padding: '4px' }}>
                                        <InputGroup size="sm">
                                            <Form.Control
                                                type="number"
                                                step="1"
                                                value={l.Prixunitaire}
                                                onChange={(e) => onPrixChange(l.IDLignePrestation, e.target.value)}
                                                onBlur={() => onPrixBlur(l.IDLignePrestation)}
                                                style={{ fontSize: '13px', textAlign: 'right' }}
                                                disabled={!isEditable}
                                                title={!isEditable ? "Acte déjà facturé - modification impossible" : ""}
                                            />
                                        </InputGroup>
                                    </td>

                                    {/* PrixTotal */}
                                    <td style={{ textAlign: 'right', fontWeight: 'bold', padding: '8px', fontSize: '13px' }}>
                                        {Math.round(Number(l.PrixTotal || 0)).toLocaleString('fr-FR')}
                                    </td>

                                    {/* Exclusion */}
                                    <td style={{ padding: '4px' }}>
                                        <Form.Select
                                            size="sm"
                                            value={l.Exclusion}
                                            onChange={(e) =>
                                                onFieldChangeAndRecalc(
                                                    l.IDLignePrestation,
                                                    "Exclusion",
                                                    e.target.value === "Refuser" ? "Refuser" : e.target.value === "Partielle" ? "Partielle" : "Accepter"
                                                )
                                            }
                                            style={{ fontSize: '13px' }}
                                            disabled={!isEditable}
                                            title={!isEditable ? "Acte déjà facturé - modification impossible" : "Accepter = prise en charge au taux · Partielle = montant accordé saisi · Refuser = exclu"}
                                        >
                                            <option value="Accepter">✓Accepter</option>
                                            <option value="Partielle">◐Partielle</option>
                                            <option value="Refuser">✗Refuser</option>
                                        </Form.Select>
                                    </td>

                                    {/* Part assurance accordée (saisie manuelle si « Partielle ») */}
                                    <td style={{ padding: '4px' }}>
                                        <Form.Control
                                            size="sm"
                                            type="number"
                                            min={0}
                                            step={1}
                                            value={Math.round(Number(l.PartAssurance) || 0)}
                                            onChange={(e) =>
                                                onFieldChangeAndRecalc(l.IDLignePrestation, "PartAssurance", Math.round(Number(e.target.value) || 0))
                                            }
                                            style={{ fontSize: '13px', textAlign: 'right' }}
                                            disabled={!isEditable || l.Exclusion !== "Partielle"}
                                            title={l.Exclusion === "Partielle" ? "Montant accordé par l'assurance pour cet acte" : "Passer l'exclusion sur « Partielle » pour saisir un montant accordé"}
                                        />
                                    </td>

                                    {/* Action */}
                                    <td style={{ textAlign: 'center', padding: '4px' }}>
                                        <Button
                                            variant="outline-danger"
                                            size="sm"
                                            onClick={() => removeLigne(l.IDLignePrestation)}
                                            style={{ padding: '4px 8px', border: 'none' }}
                                            title={!isEditable ? "Acte déjà facturé - suppression impossible" : "Supprimer cette ligne"}
                                            disabled={!isEditable}
                                        >
                                            🗑️
                                        </Button>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </Table>
            </div>

            {/*  <div className="mt-3">
                <Row>
                    <Col>
                        <strong>Montant total:</strong> {totaux.montantTotal.toFixed(2)}
                    </Col>
                    <Col>
                        <strong>Part assurance:</strong> {totaux.partAssurance.toFixed(2)}
                    </Col>
                    <Col>
                        <strong>Part assuré:</strong> {totaux.partAssure.toFixed(2)}
                    </Col>
                    <Col>
                        <strong>Montant exécutant:</strong> {totaux.montantExecutant.toFixed(2)}
                    </Col>
                    <Col className="text-end">
                        <Button
                            size="sm"
                            variant="success"
                            onClick={() => {
                                // action sauvegarde ou print — ici on renvoit l'état console
                                console.log("Lignes:", lignes);
                                console.log("Totaux:", totaux);
                                alert("Données prêtes (voir console).");
                            }}
                        >
                            Enregistrer / Vérifier (console)
                        </Button>
                    </Col>
                </Row>
            </div> */}
        </div>
    );
}

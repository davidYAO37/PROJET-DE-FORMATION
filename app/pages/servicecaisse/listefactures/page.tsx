"use client";
import { error } from "console";
import React, { useEffect, useMemo, useState } from "react";
import { Card, Row, Col, Table, Spinner, Button, Form, Nav, Tab, Badge, Modal, InputGroup, Alert } from "react-bootstrap";

// Import des components de modales
import FicheConsultationUpdateCaisse from "../components/factureAttenteConsult/FicheConsultationUpdateCaisse";
import RecuConsultationPrint from "@/app/pages/MesImpressions/recusacte/RecuConsultationPrint";
import ExamenHospitalisationModalCaisse from "../components/FactureExamHospit/ExamenHospitModalCaisse";
import PharmacieCaisseModal from "../components/PharmacieCaisse/PharmacieCaisseModal";
import { FaRegWindowClose, FaSyncAlt, FaCashRegister, FaSearch, FaTimes, FaInbox, FaStethoscope, FaFileInvoiceDollar, FaPills } from "react-icons/fa";
import BoutonAppel, { SelecteurPoste, posteCourant } from "@/components/salleAttente/BoutonAppel";
import { useEtatsAppel, usePostesAppel } from "@/components/salleAttente/useEtatsAppel";

/**
 * PageListeApayer.tsx
 *
 * - Affiche 2 vues :
 *    A) Vue fusionnée (tout dans un tableau)
 *    B) Vue en onglets (Consultations | Prestations | Prescriptions)
 *
 * - Utilise 3 fetch séparés:
 *    /api/consultations/en-attente
 *    /api/prestations/en-attente
 *    /api/prescriptions/en-attente
 *
 * - Chaque endpoint doit retourner un tableau d'objets minimal:
 *    {
 *      id,
 *      code,
 *      patient,
 *      designation,
 *      montant,       // number
 *      medecin,
 *      assure,
 *      typeSpecific...
 *    }
 *
 * - Stubs: actions (facturer, voir) sont implémentés comme callbacks à compléter.
 */

/* -------------------- Types locales -------------------- */
type RowItemBase = {
    id: string;
    code: string;
    codeOrigine?: string;
    codeDossier?: string;
    patient: string;
    designation: string;
    montant: number;
    medecin?: string;
    assure?: string;
    type: "CONSULTATION" | "PRESTATION" | "PRESCRIPTION";
    raw?: any;
    // Ajoutez ces champs optionnels
    dateEntree?: string | Date;
    dateSortie?: string | Date;
    nombreDeJours?: number;
    Rclinique?: string;
};

/* -------------------- Composant -------------------- */
const PageListeApayer = () => {
    const [consultations, setConsultations] = useState<RowItemBase[]>([]);
    const [prestations, setPrestations] = useState<RowItemBase[]>([]);
    const [prescriptions, setPrescriptions] = useState<RowItemBase[]>([]);

    const [loadingConsult, setLoadingConsult] = useState(false);
    const [loadingPrest, setLoadingPrest] = useState(false);
    const [loadingPresc, setLoadingPresc] = useState(false);

    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [derniereMaj, setDerniereMaj] = useState<Date | null>(null);
    const [search, setSearch] = useState<string>("");
    const [filterType, setFilterType] = useState<string>("");
    const [filterDossier, setFilterDossier] = useState<string>("");
    const [filterAssure, setFilterAssure] = useState<string>("");
    const [dateDebut, setDateDebut] = useState<string>("");
    const [dateFin, setDateFin] = useState<string>("");

    // État pour la gestion des modales
    const [showModal, setShowModal] = useState(false);
    // Reçu affiché après fermeture automatique de la fiche de facturation
    const [recuConsultation, setRecuConsultation] = useState<any | null>(null);
    const [selectedItem, setSelectedItem] = useState<RowItemBase | null>(null);
    const [selectedRow, setSelectedRow] = useState<any>(null);

    const hospitalisationId =
        selectedRow?.IDHOSPITALISATION ||
        selectedRow?.IdHospitalisation ||
        selectedRow?.idHospitalisation ||
        selectedRow?.id ||
        selectedRow?._id ||
        null;

    // Fonction pour gérer l'ouverture de la modale appropriée

    const handleOpenModal = (r: RowItemBase, row: any) => {
        console.log("Selected Row Data:", {
            ...row,
            dateEntree: row.dateEntree,
            dateSortie: row.dateSortie,
            Rclinique: row.Rclinique || row.Rclinique
        });
        setSelectedItem(r);
        setSelectedRow(row);
        setShowModal(true);
    };
    const handleMarkAsNotBilled = async (row: any) => {
        console.log('handleMarkAsNotBilled appelé avec:', row);

        // Récupérer l'ID MongoDB (vérifier d'abord row.id puis row._id)
        const examenId = row.id || row._id;
        console.log('ID extrait:', { id: row.id, _id: row._id, examenId });

        if (!examenId) {
            console.error('ID non trouvé dans row:', row);
            alert("Erreur : Impossible d'identifier l'acte.");
            return;
        }

        const isConfirmed = window.confirm(
            'Voulez-vous retirer cet acte de la liste de paiement ?'
        );
        if (!isConfirmed) return;

        try {
            let endpoint = '';
            let typeActe = '';
            let method = 'PUT';

            console.log("Type de l'acte:", row.type);
            console.log("ID Mongo:", examenId);

            // Déterminer l'endpoint en fonction du type d'acte
            switch (row.type) {
                case 'CONSULTATION':
                    endpoint = `/api/consnonFacture/${examenId}`;
                    typeActe = 'la consultation';
                    break;

                case 'PRESTATION':
                    endpoint = `/api/examenhospitalisationFacture/${examenId}`;
                    typeActe = "l'examen";
                    break;

                case 'PRESCRIPTION':
                    endpoint = `/api/prescription/${examenId}`;
                    typeActe = 'la prescription';
                    break;

                default:
                    throw new Error(`Type d'acte non pris en charge : ${row.type}`);
            }

            console.log('Endpoint:', endpoint);

            // Préparer les données à envoyer
            let requestBody: any = { statutPrescriptionMedecin: 1 };
            
            // Pour les prescriptions, inclure l'ID du patient depuis les données brutes
            if (row.type === 'PRESCRIPTION') {
                console.log('Données brutes pour prescription:', row.raw);
                
                // Essayer différentes sources pour l'ID du patient
                let patientId = null;
                if (row.raw) {
                    patientId = row.raw.IdPatient || row.raw.IDPARTIENT;
                }
                
                // Si toujours pas trouvé, essayer depuis d'autres champs possibles
                if (!patientId && row.raw) {
                    // Certains APIs pourraient avoir l'ID dans d'autres formats
                    patientId = row.raw.patientId || row.raw.idPatient;
                }
                
                if (patientId) {
                    requestBody.IdPatient = patientId;
                    console.log('RequestBody avec ID patient:', requestBody);
                } else {
                    console.warn('⚠️ ID du patient non trouvé pour la prescription:', row);
                }
            }

            // Effectuer la requête
            const response = await fetch(endpoint, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(requestBody)
            });

            // Gérer la réponse en différenciant JSON et HTML (page d'erreur)
            let data: any = null;
            const contentType = response.headers.get('content-type') || '';
            if (contentType.includes('application/json')) {
                try {
                    data = await response.json();
                } catch (err) {
                    console.error('Erreur parsing JSON:', err);
                    const text = await response.text();
                    console.error('Réponse serveur (text):', text);
                    throw new Error('Réponse serveur invalide (JSON attendu)');
                }
            } else {
                // Si ce n'est pas du JSON, lire le texte (probablement une page d'erreur HTML)
                const text = await response.text();
                console.error('Réponse non-JSON du serveur:', text);
                throw new Error('Réponse serveur invalide (HTML reçu). Voir la console serveur pour plus de détails.');
            }

            // Vérifier la réponse
            if (!response.ok) {
                let errorMessage = `Échec de la mise à jour de ${typeActe}`;

                if (data && data.error === 'INVALID_ID') {
                    errorMessage = "ID d'acte invalide";
                } else if (data && data.error === 'NOT_FOUND') {
                    errorMessage = `${typeActe} introuvable`;
                } else if (data && data.error === 'DATABASE_CONNECTION_ERROR') {
                    errorMessage = 'Erreur de connexion à la base de données';
                } else if (data && data.message) {
                    errorMessage = data.message;
                }

                throw new Error(errorMessage);
            }

            if (!data || !data.success) {
                throw new Error((data && data.message) || `Échec de la mise à jour de ${typeActe}`);
            }

            // Mise à jour réussie
            alert(`${typeActe.charAt(0).toUpperCase() + typeActe.slice(1)} retirée de la liste de paiement avec succès`);

            // Rafraîchir les données
            await refetchData();

        } catch (error) {
            console.error('Erreur lors de la mise à jour:', error);

            // Afficher un message d'erreur approprié
            if (error instanceof Error) {
                if (error.message.includes('fetch failed')) {
                    alert('Erreur de connexion au serveur. Veuillez vérifier votre connexion internet.');
                } else {
                    alert(`Erreur : ${error.message}`);
                }
            } else {
                alert('Une erreur inattendue est survenue');
            }
        }
    };

    // Fonction pour fermer la modale et rafraîchir la liste
    const handleCloseModal = () => {
        setShowModal(false);
        setSelectedItem(null);
        // Rafraîchir les données après fermeture de la modale
        refetchData();
    };

    // Fonction pour rafraîchir toutes les données
    const refetchData = async () => {
        try {
            setError(null);
            setDerniereMaj(new Date());

            // Recharger Consultations
            const consultRes = await fetch("/api/consultationFacture/consultAttentePaiement");
            const consultData = await consultRes.json();
            const consultItems: RowItemBase[] = Array.isArray(consultData)
                ? consultData.map((d: any) => ({
                    id: d.id ?? d._id,
                    code: d.code ?? d.CodePrestation ?? "",
                    codeDossier: d.codeDossier ?? d.Code_dossier ?? "",
                    patient: d.patient ?? d.PatientP ?? d.nom ?? "Inconnu",
                    designation: d.designation ?? d.designationC ?? "Consultation",
                    montant: Number((d.montant ?? 0)),
                    medecin: d.medecin ?? d.Medecin ?? "",
                    assure: d.assure ?? d.Assure ?? "",
                    type: "CONSULTATION",
                    dateEntree: d.Date_consulation ?? null,
                    raw: d,
                }))
                : [];
            setConsultations(consultItems);

            // Recharger Prestations
            const prestRes = await fetch("/api/consultationFacture/prestationAttentePaiement");
            const prestData = await prestRes.json();
            const prestItems: RowItemBase[] = Array.isArray(prestData)
                ? prestData.map((d: any) => ({
                    id: d.id ?? d._id,
                    code: d.code ?? d.CodePrestation ?? "",
                    codeOrigine: d.codeOrigine ?? "",
                    codeDossier: d.codeDossier ?? d.Code_dossier ?? "",
                    patient: d.patient ?? d.PatientP ?? "Inconnu",
                    designation: d.designation ?? d.Designationtypeacte ?? "Prestation",
                    montant: Number(d.montant ?? 0),
                    medecin: d.medecin ?? d.NomMed ?? "",
                    assure: d.assure ?? d.Assure ?? "",
                    type: "PRESTATION",
                    // Ajoutez ces champs
                    dateEntree: d.Entrele ?? null,
                    dateSortie: d.SortieLe ?? null,
                    nombreDeJours: d.nombreDeJours ?? 1,
                    Rclinique: d.Rclinique ?? "",
                    raw: d,
                }))
                : [];
            setPrestations(prestItems);

            // Recharger Prescriptions
            const prescRes = await fetch("/api/consultationFacture/prescriptionAttentePaiement");
            const prescData = await prescRes.json();
            const prescItems: RowItemBase[] = Array.isArray(prescData)
                ? prescData.map((d: any) => ({
                    id: d.id ?? d._id,
                    code: d.code ?? d.CodePrestation ?? "",
                    codeDossier: d.codeDossier ?? d.Code_dossier ?? "",
                    patient: d.patient ?? d.PatientP ?? "Inconnu",
                    designation: d.designation ?? d.Designation ?? "PHARMACIE",
                    montant: Number(d.montant ?? 0),
                    medecin: d.medecin ?? d.NomMed ?? "",
                    assure: d.assure ?? d.Assurance ?? "",
                    type: "PRESCRIPTION",
                    // Ajout des champs pour cohérence avec les prestations
                    dateEntree: d.DatePrescription ?? null,
                    dateSortie: undefined,
                    nombreDeJours: 1,
                    Rclinique: d.Rclinique ?? "",
                    raw: d,
                }))
                : [];
            setPrescriptions(prescItems);
        } catch (e: any) {
            console.error("Erreur lors du rafraîchissement des données", e);
            setError("Erreur lors du rafraîchissement des données");
        }
    };

    // Bouton « Actualiser » : recharge les 3 listes et horodate la mise à jour
    const handleRefresh = async () => {
        setRefreshing(true);
        try {
            await refetchData();
        } finally {
            setRefreshing(false);
        }
    };

    // UI state
    const [showMerged, setShowMerged] = useState<boolean>(true); // default show merged (A). User can switch B via tabs below.

    /* --------- Fetch helper (3 fetches) --------- */
    useEffect(() => {
        let mounted = true;
        setError(null);
        setDerniereMaj(new Date());

        // Consultations
        (async () => {
            try {
                setLoadingConsult(true);
                const res = await fetch("/api/consultationFacture/consultAttentePaiement");
                const data = await res.json();
                if (!mounted) return;
                // normalize items to RowItemBase
                const items: RowItemBase[] = Array.isArray(data)
                    ? data.map((d: any) => ({
                        id: d.id ?? d._id,
                        code: d.code ?? d.CodePrestation ?? "",
                        codeDossier: d.codeDossier ?? d.Code_dossier ?? "",
                        patient: d.patient ?? d.PatientP ?? d.nom ?? "Inconnu",
                        designation: d.designation ?? d.designationC ?? "Consultation",
                        montant: Number((d.montant ?? 0)),
                        medecin: d.medecin ?? d.Medecin ?? "",
                        assure: d.assure ?? d.Assure ?? "",
                        type: "CONSULTATION",
                        dateEntree: d.Date_consulation ?? null,
                        raw: d,
                    }))
                    : [];
                setConsultations(items);
            } catch (e: any) {
                console.error("Err consult fetch", e);
                setError("Erreur chargement consultations");
            } finally {
                setLoadingConsult(false);
            }
        })();

        // Prestations (ExamensHospitalisation)
        (async () => {
            try {
                setLoadingPrest(true);
                const res = await fetch("/api/consultationFacture/prestationAttentePaiement");
                const data = await res.json();
                if (!mounted) return;
                const items: RowItemBase[] = Array.isArray(data)
                    ? data.map((d: any) => ({
                        id: d.id ?? d._id,
                        code: d.code ?? d.CodePrestation ?? "",
                        codeOrigine: d.codeOrigine ?? "",
                        codeDossier: d.codeDossier ?? d.Code_dossier ?? "",
                        patient: d.patient ?? d.PatientP ?? "Inconnu",
                        designation: d.designation ?? d.Designationtypeacte ?? "Prestation",
                        montant: Number(d.montant ?? 0),
                        medecin: d.medecin ?? d.NomMed ?? "",
                        assure: d.assure ?? d.Assure ?? "",
                        type: "PRESTATION",
                        dateEntree: d.Entrele ?? null,
                        dateSortie: d.SortieLe ?? null,
                        nombreDeJours: d.nombreDeJours ?? 1,
                        Rclinique: d.Rclinique ?? "",
                        raw: d,
                    }))
                    : [];
                setPrestations(items);
            } catch (e: any) {
                console.error("Err prestations fetch", e);
                setError("Erreur chargement prestations");
            } finally {
                setLoadingPrest(false);
            }
        })();

        // Prescriptions (Pharmacie)
        (async () => {
            try {
                setLoadingPresc(true);
                const res = await fetch("/api/consultationFacture/prescriptionAttentePaiement");
                const data = await res.json();
                if (!mounted) return;
                const items: RowItemBase[] = Array.isArray(data)
                    ? data.map((d: any) => ({
                        id: d.id ?? d._id,
                        code: d.code ?? d.CodePrestation ?? "",
                        codeDossier: d.codeDossier ?? d.Code_dossier ?? "",
                        patient: d.patient ?? d.PatientP ?? "Inconnu",
                        designation: d.designation ?? d.Designation ?? "PHARMACIE",
                        montant: Number(d.montant ?? 0),
                        medecin: d.medecin ?? d.NomMed ?? "",
                        assure: d.assure ?? d.Assurance ?? "",
                        type: "PRESCRIPTION",
                        // Ajout des champs pour cohérence
                        dateEntree: d.DatePrescription ?? null,
                        dateSortie: undefined,
                        nombreDeJours: 1,
                        Rclinique: d.Rclinique ?? "",
                        raw: d,
                    }))
                    : [];
                console.log('Prescriptions chargées:', items.length, 'éléments');
                setPrescriptions(items);
            } catch (e: any) {
                console.error("Err prescriptions fetch", e);
                setError("Erreur chargement prescriptions");
            } finally {
                setLoadingPresc(false);
            }
        })();

        return () => {
            mounted = false;
        };
    }, []);

    /* --------- Derived merged list and counters --------- */
    const merged = useMemo(() => {
        return [...consultations, ...prestations, ...prescriptions];
    }, [consultations, prestations, prescriptions]);

    // Références d'appel salle d'attente : consultation partagée avec le
    // ticket médecin, prestation/prescription propres à la caisse.
    const referenceDe = (r: RowItemBase) =>
        r.type === "CONSULTATION" ? `consultation:${r.id}` : r.type === "PRESTATION" ? `prestation:${r.id}` : `prescription:${r.id}`;
    const referencesAppel = useMemo(() => merged.map(referenceDe).filter((r) => !r.endsWith("undefined") && !r.endsWith("null")), [merged]);
    const { moduleActif: appelActif, etats: etatsAppel, rafraichir: rafraichirAppels } = useEtatsAppel("caisse", referencesAppel);
    const postesAppel = usePostesAppel(appelActif);

    const countConsult = consultations.length;
    const countPrest = prestations.length;
    const countPresc = prescriptions.length;
    const totalCount = merged.length;

    /* --------- Filtres --------- */
    const parseDateFR = (s: any): Date | null => {
        if (!s) return null;
        if (s instanceof Date) return s;
        const str = String(s);
        const m = str.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
        if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
        const d = new Date(str);
        return Number.isFinite(d.getTime()) ? d : null;
    };

    const applyFiltres = (rows: RowItemBase[]) => {
        const q = search.trim().toLowerCase();
        const qDossier = filterDossier.trim().toLowerCase();
        const dDebut = dateDebut ? new Date(`${dateDebut}T00:00:00`) : null;
        const dFin = dateFin ? new Date(`${dateFin}T23:59:59.999`) : null;

        return rows.filter((r) => {
            if (filterType && r.type !== filterType) return false;
            const estAssure = !!r.assure && r.assure !== "Non assuré";
            if (filterAssure === "ASSURE" && !estAssure) return false;
            if (filterAssure === "NON_ASSURE" && estAssure) return false;
            if (qDossier && !(r.codeDossier ?? "").toString().toLowerCase().includes(qDossier)) return false;
            if (dDebut || dFin) {
                const d = parseDateFR(r.raw?.date ?? r.dateEntree);
                if (!d) return false;
                if (dDebut && d < dDebut) return false;
                if (dFin && d > dFin) return false;
            }
            if (!q) return true;
            return [r.code, r.codeOrigine, r.codeDossier, r.patient, r.designation, r.medecin, r.assure]
                .map((v) => (v ?? "").toString().toLowerCase())
                .some((s) => s.includes(q));
        });
    };

    const resetFiltres = () => {
        setSearch("");
        setFilterType("");
        setFilterDossier("");
        setFilterAssure("");
        setDateDebut("");
        setDateFin("");
    };

    const filtresActifs = !!(search.trim() || filterType || filterDossier || filterAssure || dateDebut || dateFin);

    const filteredMerged = useMemo(
        () => applyFiltres(merged),
        [merged, search, filterType, filterDossier, filterAssure, dateDebut, dateFin]
    );

    const filteredConsult = useMemo(
        () => applyFiltres(consultations),
        [consultations, search, filterType, filterDossier, filterAssure, dateDebut, dateFin]
    );

    const filteredPrest = useMemo(
        () => applyFiltres(prestations),
        [prestations, search, filterType, filterDossier, filterAssure, dateDebut, dateFin]
    );

    const filteredPresc = useMemo(
        () => applyFiltres(prescriptions),
        [prescriptions, search, filterType, filterDossier, filterAssure, dateDebut, dateFin]
    );

    /* --------- Render table helper --------- */
    const typeConfig: Record<RowItemBase["type"], { bg: string; icon: React.ReactNode }> = {
        CONSULTATION: { bg: "info", icon: <FaStethoscope /> },
        PRESTATION: { bg: "primary", icon: <FaFileInvoiceDollar /> },
        PRESCRIPTION: { bg: "secondary", icon: <FaPills /> },
    };

    const renderTable = (rows: RowItemBase[]) => {
        return (
            <div className="table-responsive" style={{ maxHeight: "70vh", overflowY: "auto" }}>
            <Table hover className="mb-0" style={{ fontSize: "0.9rem" }}>
                <thead className="text-center align-middle">
                    <tr>
                        <th className="sticky-top bg-light text-secondary text-uppercase small fw-semibold">Type</th>
                        <th className="sticky-top bg-light text-secondary text-uppercase small fw-semibold">N° Prestation</th>
                        <th className="sticky-top bg-light text-secondary text-uppercase small fw-semibold">Dossier</th>
                        <th className="sticky-top bg-light text-secondary text-uppercase small fw-semibold">Patient</th>
                        <th className="sticky-top bg-light text-secondary text-uppercase small fw-semibold">Désignation</th>
                        <th className="sticky-top bg-light text-secondary text-uppercase small fw-semibold">Date de saisie</th>
                        <th className="sticky-top bg-light text-secondary text-uppercase small fw-semibold text-end">Montant (FCFA)</th>
                        <th className="sticky-top bg-light text-secondary text-uppercase small fw-semibold">Médecin</th>
                        <th className="sticky-top bg-light text-secondary text-uppercase small fw-semibold">Assuré</th>
                        <th className="sticky-top bg-light text-secondary text-uppercase small fw-semibold">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.length === 0 ? (
                        <tr>
                            <td colSpan={10} className="text-center py-5">
                                <FaInbox className="text-muted d-block mx-auto mb-2" style={{ fontSize: "2rem" }} />
                                <div className="text-muted fw-semibold">Aucune prestation en attente de paiement</div>
                                {filtresActifs && (
                                    <Button variant="link" size="sm" onClick={resetFiltres}>
                                        Réinitialiser les filtres
                                    </Button>
                                )}
                            </td>
                        </tr>
                    ) : (
                        rows.map((r) => {
                            // Formater la date de saisie (date formaté par l'API pour tous les types)
                            const dateSaisie = r.raw?.date
                                ? r.raw.date // Déjà formaté par l'API (toLocaleDateString)
                                : "Date inconnue";

                            return (
                            <tr key={`${r.type}-${r.id}`} className="align-middle text-center">
                                <td>
                                    <Badge bg={typeConfig[r.type].bg} className="rounded-pill">
                                        <span className="d-inline-flex align-items-center gap-1">{typeConfig[r.type].icon}{r.type}</span>
                                    </Badge>
                                </td>
                                <td className="fw-semibold" title={r.codeOrigine ? `Code séjour : ${r.code}` : undefined}>{r.codeOrigine || r.code}</td>
                                <td>{r.codeDossier || "-"}</td>
                                <td className="text-start fw-semibold">{r.patient}</td>
                                <td className="text-start">{r.designation}</td>
                                <td>{dateSaisie}</td>
                                <td className="text-end fw-bold text-nowrap">{Number.isFinite(r.montant) ? r.montant.toLocaleString() : "0"}</td>
                                <td>{r.medecin ?? "-"}</td>
                                <td>{r.assure ?? "-"}</td>
                                <td>
                                    <div className="d-flex gap-1 justify-content-center flex-wrap">
                                        <Button
                                            variant="outline-warning"
                                            size="sm"
                                            onClick={() => handleOpenModal(r, r.raw)}                                         >
                                            Facturer
                                        </Button>
                                        <Button
                                            variant="outline-danger"
                                            size="sm"
                                            title="Ne pas Facturer"
                                            onClick={(e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                console.log('Bouton cliqué, données de la ligne:', {
                                                    id: r.id,
                                                    type: r.type,
                                                    patient: r.patient,
                                                    montant: r.montant
                                                });
                                                handleMarkAsNotBilled(r);
                                            }}
                                            className="ms-1"
                                        >
                                            <FaRegWindowClose />
                                        </Button>
                                        {appelActif && r.id && (
                                            <BoutonAppel
                                                service="caisse"
                                                reference={referenceDe(r)}
                                                nomComplet={r.patient}
                                                codeDossier={r.codeDossier}
                                                codePrestation={r.codeOrigine || r.code}
                                                medecinNom={r.medecin}
                                                poste={posteCourant("caisse", postesAppel)}
                                                etat={etatsAppel[referenceDe(r)]}
                                                onAppele={rafraichirAppels}
                                            />
                                        )}

                                    </div>
                                </td>
                            </tr>
                            );
                        })
                    )}
                </tbody>
            </Table>
            </div>
        );
    };

    /* --------- Indicateur de chargement lors de l'exécution d'une récupération --------- */
    const anyLoading = loadingConsult || loadingPrest || loadingPresc;

    return (
        <div className="p-3" style={{ backgroundColor: "#f4f6f9", minHeight: "100vh" }}>
            <style>{`.spin-refresh{animation:spin-refresh 0.9s linear infinite}@keyframes spin-refresh{to{transform:rotate(360deg)}}`}</style>

            {/* ---------- En-tête ---------- */}
            <Card className="border-0 shadow-sm mb-3 overflow-hidden">
                <div className="d-flex flex-wrap align-items-center gap-3 px-4 py-3 text-white" style={{ background: "linear-gradient(135deg, #0f766e 0%, #0f4c5c 100%)" }}>
                    <span className="d-inline-flex align-items-center justify-content-center rounded-circle bg-white flex-shrink-0" style={{ width: 48, height: 48, color: "#0f766e" }}>
                        <FaCashRegister style={{ fontSize: "1.4rem" }} />
                    </span>
                    <div className="flex-grow-1">
                        <h5 className="mb-0 fw-bold">Liste des Prestations à Payer</h5>
                        <small className="opacity-75">Encaissement des consultations, prestations et prescriptions</small>
                    </div>
                    <div className="d-flex align-items-center gap-2 flex-wrap">
                        {appelActif && <SelecteurPoste service="caisse" postes={postesAppel} />}
                        <Button
                            variant="light"
                            size="sm"
                            className="d-inline-flex align-items-center gap-2 fw-semibold"
                            onClick={handleRefresh}
                            disabled={anyLoading || refreshing}
                            title="Recharger la liste des prestations à payer"
                        >
                            <FaSyncAlt className={anyLoading || refreshing ? "spin-refresh" : ""} />
                            {anyLoading || refreshing ? "Actualisation…" : "Actualiser"}
                        </Button>
                    </div>
                </div>
                <div className="d-flex flex-wrap align-items-center gap-2 px-4 py-2 bg-white">
                    <Badge bg="dark" className="rounded-pill px-3 py-2">Total : {totalCount}</Badge>
                    <Badge bg="info" className="rounded-pill px-3 py-2">Consultations : {countConsult}</Badge>
                    <Badge bg="primary" className="rounded-pill px-3 py-2">Prestations : {countPrest}</Badge>
                    <Badge bg="secondary" className="rounded-pill px-3 py-2">Pharmacie : {countPresc}</Badge>
                    {derniereMaj && (
                        <span className="ms-auto small text-muted">
                            Dernière mise à jour : {derniereMaj.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                        </span>
                    )}
                </div>
            </Card>

            {/* ---------- Filtres ---------- */}
            <Card className="border-0 shadow-sm mb-3">
                <Card.Body className="p-3">
                    <Row className="g-2 align-items-center">
                        <Col xs={12} md={6} xl={3}>
                            <InputGroup size="sm">
                                <InputGroup.Text className="bg-white"><FaSearch className="text-muted" /></InputGroup.Text>
                                <Form.Control
                                    placeholder="Rechercher : N° prestation / patient / médecin ..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                            </InputGroup>
                        </Col>
                        <Col xs={6} md={3} xl={2}>
                            <Form.Select size="sm" value={filterType} onChange={(e) => setFilterType(e.target.value)}>
                                <option value="">Tous les types</option>
                                <option value="CONSULTATION">Consultations</option>
                                <option value="PRESTATION">Prestations</option>
                                <option value="PRESCRIPTION">Prescriptions</option>
                            </Form.Select>
                        </Col>
                        <Col xs={6} md={3} xl={2}>
                            <Form.Control
                                size="sm"
                                placeholder="Code dossier"
                                value={filterDossier}
                                onChange={(e) => setFilterDossier(e.target.value)}
                            />
                        </Col>
                        <Col xs={6} md={4} xl={2}>
                            <Form.Select size="sm" value={filterAssure} onChange={(e) => setFilterAssure(e.target.value)}>
                                <option value="">Assuré : tous</option>
                                <option value="ASSURE">Assurés</option>
                                <option value="NON_ASSURE">Non assurés</option>
                            </Form.Select>
                        </Col>
                        <Col xs={12} md={8} xl={3}>
                            <InputGroup size="sm">
                                <InputGroup.Text>Du</InputGroup.Text>
                                <Form.Control
                                    type="date"
                                    value={dateDebut}
                                    onChange={(e) => setDateDebut(e.target.value)}
                                    title="Date de saisie : du"
                                />
                                <InputGroup.Text>au</InputGroup.Text>
                                <Form.Control
                                    type="date"
                                    value={dateFin}
                                    onChange={(e) => setDateFin(e.target.value)}
                                    title="Date de saisie : au"
                                />
                            </InputGroup>
                        </Col>
                        {filtresActifs && (
                            <Col xs={12} className="d-flex align-items-center gap-2 mt-1">
                                <Badge bg="light" text="dark" className="border">
                                    {filteredMerged.length} résultat{filteredMerged.length > 1 ? "s" : ""}
                                </Badge>
                                <Button variant="outline-secondary" size="sm" onClick={resetFiltres} className="d-inline-flex align-items-center gap-1">
                                    <FaTimes /> Réinitialiser les filtres
                                </Button>
                            </Col>
                        )}
                    </Row>
                </Card.Body>
            </Card>

            {error && <Alert variant="danger" className="border-0 shadow-sm">{error}</Alert>}

            {/* ---------- Tableau fusionné ---------- */}
            <Card className="border-0 shadow-sm overflow-hidden">
                {anyLoading ? (
                    <div className="text-center py-5">
                        <Spinner animation="border" variant="success" />
                        <div className="text-muted mt-2">Chargement des prestations…</div>
                    </div>
                ) : (
                    <>
                        {!showMerged && (
                            <Alert variant="warning" className="mb-0 rounded-0 d-flex align-items-center gap-2">
                                <span>
                                    L'affichage fusionné est désactivé — Consultations={countConsult}, Prestations={countPrest}, Prescriptions={countPresc}
                                </span>
                                <Button size="sm" variant="warning" className="ms-auto" onClick={() => setShowMerged(true)}>
                                    Activer l'affichage fusionné
                                </Button>
                            </Alert>
                        )}
                        {renderTable(filteredMerged)}
                    </>
                )}
            </Card>

            {/* Modal pour les consultations */}
            {selectedItem?.type === "CONSULTATION" && (
                <Modal
 show={showModal}
 onHide={handleCloseModal}
 size="xl" backdrop="static" keyboard={false}>
                    <Modal.Body className="p-0">
                        <FicheConsultationUpdateCaisse
                            patient={selectedItem.raw?.patient || null}
                            onClose={handleCloseModal}
                            consultationId={selectedItem.id}
                            onFactureValidee={(recu) => setRecuConsultation(recu)}
                        />
                    </Modal.Body>
                </Modal>
            )}

            {/* Reçu affiché après validation de la fiche de facturation */}
            <Modal
                show={!!recuConsultation}
                onHide={() => setRecuConsultation(null)}
                size="lg"
                centered
                backdrop="static"
                keyboard={false}
            >
                <Modal.Header closeButton>
                    <Modal.Title>Reçu de consultation</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    {recuConsultation && (
                        <RecuConsultationPrint consultation={recuConsultation} />
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" onClick={() => setRecuConsultation(null)}>
                        Fermer
                    </Button>
                </Modal.Footer>
            </Modal>

            {/* Modal pour les prestations — toujours montée : le reçu interne
                doit survivre à la fermeture de la fiche après validation */}
            <ExamenHospitalisationModalCaisse
                show={showModal && selectedItem?.type === "PRESTATION"}
                onHide={handleCloseModal}
                CodePrestation={selectedRow?.CodePrestation || selectedRow?.code || ""}
                Designationtypeacte={selectedRow?.Designationtypeacte || selectedRow?.designation || ""}
                PatientP={selectedRow?.PatientP || selectedRow?.patient || ""}
                examenHospitId={selectedRow?._id || selectedRow?.id || ""}
                dateEntree={selectedRow?.dateEntree || selectedRow?.Entrele || null}
                dateSortie={selectedRow?.dateSortie || selectedRow?.SortieLe || null}
                nombreDeJours={selectedRow?.nombreDeJours || 1}
                Rclinique={selectedRow?.Rclinique || selectedRow?.Rclinique || ""}
            />

            {/* Modal pour les prescriptions — monté inconditionnellement comme
                ExamenHospitalisationModalCaisse : le modal de reçu affiché après
                paiement doit survivre à la fermeture automatique de la fiche
                (ValidationPaiement appelle onHide 2 s après le succès). */}
            <PharmacieCaisseModal
                show={showModal && selectedItem?.type === "PRESCRIPTION"}
                onHide={handleCloseModal}
                codePrestation={selectedRow?.CodePrestation || selectedRow?.code || ""}
            />
        </div>
    );
};

export default PageListeApayer;

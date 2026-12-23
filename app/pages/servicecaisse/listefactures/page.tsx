"use client";
import { error } from "console";
import React, { useEffect, useMemo, useState } from "react";
import { Card, Row, Col, Table, Spinner, Button, Form, Nav, Tab, Badge, Modal, InputGroup } from "react-bootstrap";

// Import des components de modales
import FicheConsultationUpdateCaisse from "../components/factureAttenteConsult/FicheConsultationUpdateCaisse";
import RecuConsultationPrint from "@/app/pages/MesImpressions/recusacte/RecuConsultationPrint";
import ExamenHospitalisationModalCaisse from "../components/FactureExamHospit/ExamenHospitModalCaisse";
import PharmacieCaisseModal from "../components/PharmacieCaisse/PharmacieCaisseModal";
import { FaRegWindowClose } from "react-icons/fa";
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

    // UI state
    const [showMerged, setShowMerged] = useState<boolean>(true); // default show merged (A). User can switch B via tabs below.

    /* --------- Fetch helper (3 fetches) --------- */
    useEffect(() => {
        let mounted = true;
        setError(null);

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
    const renderTable = (rows: RowItemBase[]) => {
        return (
            <div className="table-responsive" style={{ maxHeight: "70vh", overflowY: "auto" }}>
            <Table bordered hover>
                <thead className="table-light text-center align-middle">
                    <tr>
                        <th className="sticky-top">Type</th>
                        <th className="sticky-top">N° Prestation</th>
                        <th className="sticky-top">Dossier</th>
                        <th className="sticky-top">Patient</th>
                        <th className="sticky-top">Désignation</th>
                        <th className="sticky-top">Date de saisie</th>
                        <th className="sticky-top text-end">Montant (FCFA)</th>
                        <th className="sticky-top">Médecin</th>
                        <th className="sticky-top">Assuré</th>
                        <th className="sticky-top">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.length === 0 ? (
                        <tr>
                            <td colSpan={10} className="text-center py-4">
                                Aucun enregistrement.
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
                                    <Badge bg={r.type === "CONSULTATION" ? "info" : r.type === "PRESTATION" ? "primary" : "secondary"}>
                                        {r.type}
                                    </Badge>
                                </td>
                                <td title={r.codeOrigine ? `Code séjour : ${r.code}` : undefined}>{r.codeOrigine || r.code}</td>
                                <td>{r.codeDossier || "-"}</td>
                                <td className="text-start">{r.patient}</td>
                                <td className="text-start">{r.designation}</td>
                                <td>{dateSaisie}</td>
                                <td className="text-end fw-bold">{Number.isFinite(r.montant) ? r.montant.toLocaleString() : "0"}</td>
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
        <Card className="p-3">
            <Row className="mb-3 align-items-center">
                <Col md={6}>
                    <h5>Liste des Prestations à Payer</h5>
                </Col>
                <Col md={6} className="d-flex justify-content-end align-items-center gap-2">
                    {appelActif && <SelecteurPoste service="caisse" postes={postesAppel} />}
                    <div className="text-end me-2">
                        <div>Total : <strong>{totalCount}</strong></div>
                        <div className="small text-muted">Cons: {countConsult} • Prest: {countPrest} • Pharm: {countPresc}</div>
                    </div>
                </Col>
            </Row>

            <Row className="mb-2 g-2">
                <Col xs={12} md={6} xl={3}>
                    <Form.Control
                        size="sm"
                        placeholder="Rechercher : N° prestation / patient / médecin ..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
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
            </Row>
            {filtresActifs && (
                <Row className="mb-3">
                    <Col className="d-flex align-items-center gap-2">
                        <span className="small text-muted">
                            {filteredMerged.length} résultat{filteredMerged.length > 1 ? "s" : ""}
                        </span>
                        <Button variant="outline-secondary" size="sm" onClick={resetFiltres}>
                            Réinitialiser les filtres
                        </Button>
                    </Col>
                </Row>
            )}

            {anyLoading && (
                <div className="text-center py-3">
                    <Spinner animation="border" /> Chargement...
                </div>
            )}

            {/* ----------Tableau fusionné ---------- */}
            {showMerged && !anyLoading && (
                <Card className="p-2 mb-3">
                    {renderTable(filteredMerged)}
                </Card>
            )}

            {/* Afficher toujours les données si showMerged est false */}
            {!showMerged && !anyLoading && (
                <Card className="p-2 mb-3">
                    <div className="alert alert-warning">
                        L'affichage fusionné est désactivé.
                        <br/>
                        Consultations={countConsult}, Prestations={countPrest}, Prescriptions={countPresc}
                        <br/>
                        <Button onClick={() => setShowMerged(true)}>Activer l'affichage fusionné</Button>
                    </div>
                    {renderTable(filteredMerged)}
                </Card>
            )}


            {error && <div className="text-danger mt-2">{error}</div>}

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

            {/* Modal pour les prescriptions */}
            {selectedItem?.type === "PRESCRIPTION" && (
                <PharmacieCaisseModal
                    show={showModal && selectedItem?.type === "PRESCRIPTION"}
                    onHide={handleCloseModal}
                    codePrestation={selectedRow?.CodePrestation || selectedRow?.code || ""}
                />
            )}
        </Card >
    );
};

export default PageListeApayer;

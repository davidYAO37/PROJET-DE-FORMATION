"use client";
import { useState, useEffect } from "react";
import { Button, Card, Alert, Spinner, Row, Col, Form } from "react-bootstrap";
import type { Patient } from "@/types/patient";
import type { Assurance } from "@/types/assurance";
import type { Medecin } from "@/types/medecin";
import type { ConsultationType } from "@/types/consultation";
import InfosPatientUpdate from "./InfosPatientUpdate";
import BlocAssuranceUpdate from "./BlocAssuranceUpdate";
import ResumeMontantsUpdate from "./ResumeMontantsUpdate";
import SearchableSelect from "@/components/SearchableSelect";
import BlocActesSupplementaires, { ActeSupplementaireInput } from "../ConsultationAdd/BlocActesSupplementaires";

// Lignes du bloc « actes supplémentaires » → format stocké en consultation
// (montants intégralement à la charge du patient, comme à la création).
const lignesVersActesSupp = (lignes: ActeSupplementaireInput[]) =>
    lignes.map((a) => {
        const qte = Math.max(1, Math.round(Number(a.qte) || 1));
        const prixUnit = Math.round(Number(a.prixClinique) || 0);
        return {
            idActe: String(a.idActe || ""),
            designation: String(a.designation || ""),
            qte,
            prixClinique: prixUnit,
            montantAssurance: 0,
            partAssurance: 0,
            partAssure: prixUnit * qte,
            surplus: 0,
        };
    }).filter((a) => a.idActe && a.designation);

// Actes supplémentaires enregistrés → format attendu par le bloc.
const actesSuppInitiauxDe = (consultation: any): ActeSupplementaireInput[] =>
    (Array.isArray(consultation?.actesSupplementaires) ? consultation.actesSupplementaires : []).map((a: any) => ({
        idActe: String(a.idActe || ""),
        designation: String(a.designation || ""),
        qte: Math.max(1, Math.round(Number(a.qte) || 1)),
        prixClinique: Math.round(Number(a.prixClinique) || 0),
        montantAssurance: Math.round(Number(a.montantAssurance) || 0),
    }));

type FicheConsultationUpdateProps = {
    patient: Patient | null;
    onClose?: () => void;
    consultationId?: string;
};

export default function FicheConsultationUpdate({ patient, onClose, consultationId }: FicheConsultationUpdateProps) {
    const [loading, setLoading] = useState(false);
    const [loadingConsultation, setLoadingConsultation] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [saved, setSaved] = useState(false);
    const [consultationLoaded, setConsultationLoaded] = useState(false);
    const [currentConsultation, setCurrentConsultation] = useState<ConsultationType | null>(null);

    const [assure, setAssure] = useState("non");
    const [actes, setActes] = useState<any[]>([]);
    const [selectedActe, setSelectedActe] = useState("");
    const [assurances, setAssurances] = useState<Assurance[]>([]);
    const [selectedAssurance, setSelectedAssurance] = useState<string>("");
    const [matricule, setMatricule] = useState("");
    const [taux, setTaux] = useState<number | string>("");
    const [medecinPrescripteur, setMedecinPrescripteur] = useState<Medecin[]>([]);
    const [selectedMedecin, setSelectedMedecin] = useState<string>("");
    const [medecinExterne, setMedecinExterne] = useState<string>("");

    const [montantClinique, setMontantClinique] = useState<number>(0);
    const [montantAssurance, setMontantAssurance] = useState<number>(0);

    const [souscripteur, setSouscripteur] = useState("");
    const [societePatient, setSocietePatient] = useState("");

    const [surplus, setSurplus] = useState<number>(0);
    const [partAssurance, setPartAssurance] = useState<number>(0);
    const [Partassure, setPartassure] = useState<number>(0);
    const [totalPatient, setTotalPatient] = useState<number>(0);
    const [accepteSurplus, setAccepteSurplus] = useState<boolean>(true);
    const [idSocieteAssurance, setIdSocieteAssurance] = useState<string>("");

    const [numBon, setNumBon] = useState("");
    const [recuPar, setRecuPar] = useState("");
    const [CodePrestation, setCodePrestation] = useState("");
    const [acteWarning, setActeWarning] = useState<string | null>(null);
    const [actesSupplementaires, setActesSupplementaires] = useState<any[]>([]);

    useEffect(() => {
        const nom = localStorage.getItem("nom_utilisateur");
        if (nom) setRecuPar(nom);

        fetch("/api/actes?consultationviste=true")
            .then((res) => res.json())
            .then((data) => setActes(Array.isArray(data) ? data : []));

        fetch("/api/assurances")
            .then((res) => res.json())
            .then((data) => setAssurances(Array.isArray(data) ? data : []));

        fetch("/api/medecins")
            .then((res) => res.json())
            .then((data) => setMedecinPrescripteur(Array.isArray(data) ? data : []));
    }, []);

    // Charger la consultation si consultationId est fourni
    useEffect(() => {
        if (consultationId) {
            loadConsultationById(consultationId);
        }
    }, [consultationId]);

    // Charger les données de la consultation dans les champs quand elle est chargée
    useEffect(() => {
        if (currentConsultation && consultationLoaded) {
            console.log("Chargement des données de consultation:", currentConsultation);

            // Remplir automatiquement tous les champs avec les données de la consultation
            setCodePrestation(currentConsultation.CodePrestation || "");

            // Déterminer le type d'assuré depuis la consultation
            if (currentConsultation.Assure === "NON ASSURE") {
                setAssure("non");
            } else if (currentConsultation.Assure === "TARIF MUTUALISTE") {
                setAssure("mutualiste");
            } else {
                setAssure("preferentiel");
            }

            // Remplir les champs d'acte - Convertir ObjectId en string
            const idActe = currentConsultation.IDACTE ? String(currentConsultation.IDACTE) : "";
            const idMedecin = currentConsultation.IDMEDECIN ? String(currentConsultation.IDMEDECIN) : "";

            setSelectedActe(idActe);
            if (currentConsultation.MedecinExterne) {
                setSelectedMedecin("__EXTERNE__");
                setMedecinExterne(currentConsultation.Medecin || "");
            } else {
                setSelectedMedecin(idMedecin);
                setMedecinExterne("");
            }
            // Actes supplémentaires : leurs montants sont inclus dans PrixClinique/Prix_Assurance
            const actesSupp = Array.isArray((currentConsultation as any).actesSupplementaires)
                ? (currentConsultation as any).actesSupplementaires
                : [];
            setActesSupplementaires(actesSupp);
            const addClinique = actesSupp.reduce((s: number, a: any) => s + (Number(a.prixClinique) || 0) * (Number(a.qte) || 1), 0);
            const addCouvert = actesSupp.reduce((s: number, a: any) => s + (Number(a.montantAssurance) || 0) * (Number(a.qte) || 1), 0);

            setMontantClinique(Math.round((currentConsultation.PrixClinique || 0) - addClinique));
            setMontantAssurance(Math.round((currentConsultation.Prix_Assurance || 0) - addCouvert));

            // Remplir les champs d'assurance - Convertir ObjectId en string
            const idAssurance = currentConsultation.IDASSURANCE ? String(currentConsultation.IDASSURANCE) : "";
            setSelectedAssurance(idAssurance);
            setMatricule(currentConsultation.numero_carte || "");
            setTaux(currentConsultation.tauxAssurance || "");
            setNumBon(currentConsultation.NumBon || "");
            setSouscripteur(currentConsultation.Souscripteur || "");
            setSocietePatient(currentConsultation.SOCIETE_PATIENT || "");
            setAccepteSurplus((currentConsultation as any).accepteSurplus ?? true);
            setIdSocieteAssurance(currentConsultation.IDSOCIETEASSURANCE || "");

            console.log("Données chargées - Acte:", idActe, "Médecin:", idMedecin, "Assurance:", idAssurance);
        }
    }, [currentConsultation, consultationLoaded]);

    // Effet pour vider ou afficher les champs selon le type d'assuré
    useEffect(() => {
        if (assure === "non") {
            setSelectedAssurance("");
            setMatricule("");
            setTaux("");
            setNumBon("");
            setSouscripteur("");
            setSocietePatient("");
        } else {
            // Si une consultation est chargée, garder ses valeurs
            // Sinon, pré-remplir avec les données du patient
            if (!consultationLoaded && patient) {
                setSelectedAssurance(patient.IDASSURANCE || "");
                setMatricule(patient.Matricule || "");
                setTaux(patient.Taux ?? "");
                setSouscripteur(patient.Souscripteur || "");
                setSocietePatient(patient.SOCIETE_PATIENT || "");
            }
        }
    }, [assure, patient, consultationLoaded]);

    // Résoudre la politique de surplus selon la société ou l'assurance
    useEffect(() => {
        let cancelled = false;
        const resolveSurplus = async () => {
            if (assure === "non" || !selectedAssurance) {
                if (!cancelled) {
                    setAccepteSurplus(true);
                    setIdSocieteAssurance("");
                }
                return;
            }

            const consultationSocieteId = currentConsultation?.IDSOCIETEASSURANCE
                ? String(currentConsultation.IDSOCIETEASSURANCE)
                : "";
            const patientSocieteId = patient?.IDSOCIETEASSURANCE
                ? String(patient.IDSOCIETEASSURANCE)
                : "";
            const societeId = consultationSocieteId || patientSocieteId;

            if (societeId) {
                if (!cancelled) setIdSocieteAssurance(societeId);
                try {
                    const res = await fetch(`/api/societeassurance?societeId=${encodeURIComponent(societeId)}`);
                    if (res.ok) {
                        const societe = await res.json();
                        if (societe?.accepteSurplus !== null && societe?.accepteSurplus !== undefined) {
                            if (!cancelled) setAccepteSurplus(Boolean(societe.accepteSurplus));
                            return;
                        }
                    }
                } catch {
                }
            } else if (!cancelled) {
                setIdSocieteAssurance("");
            }

            const assurance = assurances.find(a => a._id === selectedAssurance);
            if (!cancelled) setAccepteSurplus(assurance?.accepteSurplus ?? true);
        };
        resolveSurplus();
        return () => {
            cancelled = true;
        };
    }, [assure, selectedAssurance, patient?.IDSOCIETEASSURANCE, currentConsultation?.IDSOCIETEASSURANCE, assurances]);

    useEffect(() => {
        let cancelled = false;
        const recalculateTarifs = async () => {
            if (!selectedActe) return;
            const acte = actes.find((a) => a._id === selectedActe);
            if (!acte) return;

            const prixActe = assure === "mutualiste"
                ? Math.round(acte.prixMutuel ?? acte.prixClinique ?? 0)
                : assure === "preferentiel"
                    ? Math.round(acte.prixPreferentiel ?? acte.prixClinique ?? 0)
                    : Math.round(acte.prixClinique ?? 0);

            let montantTarif = prixActe;
            if ((assure === "mutualiste" || assure === "preferentiel") && selectedAssurance) {
                const urls = [
                    ...(idSocieteAssurance
                        ? [`/api/tarifs-societe-assurance?societeAssuranceId=${encodeURIComponent(idSocieteAssurance)}`]
                        : []),
                    `/api/tarifs/${selectedAssurance}`,
                ];

                for (const url of urls) {
                    try {
                        const res = await fetch(url);
                        if (!res.ok) continue;
                        const tarifs = await res.json();
                        if (!Array.isArray(tarifs)) continue;
                        const tarif = tarifs.find((item: any) => item.acte === acte.designationacte);
                        if (!tarif) continue;
                        montantTarif = assure === "mutualiste"
                            ? Math.round(tarif.prixmutuel ?? prixActe)
                            : Math.round(tarif.prixpreferenciel ?? prixActe);
                        break;
                    } catch {
                    }
                }
            }

            if (cancelled) return;
            setMontantAssurance(montantTarif);
            setMontantClinique(accepteSurplus ? prixActe : montantTarif);
        };

        recalculateTarifs();
        return () => {
            cancelled = true;
        };
    }, [selectedActe, assure, actes, selectedAssurance, idSocieteAssurance, accepteSurplus]);

    useEffect(() => {
        const tauxNum = Number(taux) || 0;
        let montantAssur = montantAssurance;
        // Si le montant assurance/société n'est pas paramétré, on prend celui de la clinique
        if (!montantAssur || montantAssur === 0) montantAssur = montantClinique;

        // Si le surplus n'est pas accepté, le montant clinique affiché/sauvegardé correspond au tarif assurance/société.
        // Sinon, on laisse le montant clinique tel que saisi manuellement ou calculé lors du changement d'acte.
        let effectiveMontantClinique = montantClinique;
        if (!accepteSurplus) {
            effectiveMontantClinique = montantAssur;
            if (montantClinique !== montantAssur) setMontantClinique(montantAssur);
        }

        const montantCouvert = montantAssur;

        // Calcul de la part de l'assurance (arrondi à l'entier)
        const partAssur = Math.round((montantCouvert * tauxNum) / 100);
        const partPat = montantCouvert - partAssur;

        // Calcul du surplus uniquement si accepté
        let surplusCalc = 0;
        if (accepteSurplus && effectiveMontantClinique > montantAssur) {
            surplusCalc = effectiveMontantClinique - montantAssur;
        }

        // Contribution des actes supplémentaires (montants déjà calculés à la création)
        const addPartAssur = actesSupplementaires.reduce((s, a: any) => s + (Number(a.partAssurance) || 0), 0);
        const addPartAssure = actesSupplementaires.reduce((s, a: any) => s + (Number(a.partAssure) || 0), 0);
        const addSurplus = actesSupplementaires.reduce((s, a: any) => s + (Number(a.surplus) || 0), 0);

        setSurplus(surplusCalc + addSurplus);
        setPartAssurance(partAssur + addPartAssur);
        setPartassure(partPat + addPartAssure);
        setTotalPatient(partPat + surplusCalc + addPartAssure + addSurplus);
    }, [montantClinique, montantAssurance, taux, accepteSurplus, actesSupplementaires]);

    // Validation de la sélection de l'acte (même logique que BlocActe dans ConsultationAdd)
    const handleActeSelect = async (acteId: string) => {
        setActeWarning(null);

        if (!acteId) {
            setSelectedActe('');
            return;
        }

        const acte = actes.find((a) => a._id === acteId);
        if (!acte) {
            setSelectedActe(acteId);
            return;
        }

        // Acte non facturable : pas de restriction
        if (acte.ActeNonFacturable) {
            setSelectedActe(acteId);
            return;
        }

        // Acte facturable : vérifier la dernière consultation du même acte pour ce patient
        if (!patient?._id) {
            setSelectedActe(acteId);
            return;
        }

        try {
            const res = await fetch(`/api/consultation?patientId=${patient._id}`);
            if (!res.ok) {
                setSelectedActe(acteId);
                return;
            }

            const consultations = await res.json();
            if (!Array.isArray(consultations)) {
                setSelectedActe(acteId);
                return;
            }

            const sameActeConsultations = consultations.filter((c: any) =>
                c._id !== currentConsultation?._id &&
                (c.IDACTE === acteId || c.designationC === acte.designationacte)
            );

            if (sameActeConsultations.length === 0) {
                setSelectedActe(acteId);
                return;
            }

            // Trier par date décroissante
            sameActeConsultations.sort((a: any, b: any) =>
                new Date(b.Date_consulation).getTime() - new Date(a.Date_consulation).getTime()
            );

            const lastConsultation = sameActeConsultations[0];
            const lastDate = new Date(lastConsultation.Date_consulation);
            const today = new Date();
            const diffTime = today.getTime() - lastDate.getTime();
            const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

            if (diffDays <= 15) {
                const dateStr = lastDate.toLocaleDateString();
                setActeWarning(
                    `Ce patient a déjà bénéficié de la prestation "${acte.designationacte}" le ${dateStr} (il y a ${diffDays} jour${diffDays > 1 ? 's' : ''}). Veuillez choisir une prestation non facturable.`
                );
                setSelectedActe('');
                return;
            }

            setSelectedActe(acteId);
        } catch (error) {
            console.error('Erreur lors de la vérification des consultations:', error);
            setSelectedActe(acteId);
        }
    };

    // Fonction pour charger une consultation par son CodePrestation
    const loadConsultationByCode = async () => {
        if (!CodePrestation.trim()) {
            setError("Veuillez entrer un code prestation");
            return;
        }

        setLoadingConsultation(true);
        setError("");
        setSuccess("");

        try {
            const res = await fetch(`/api/consultation/code?CodePrestation=${encodeURIComponent(CodePrestation.trim())}`);
            const data = await res.json();

            if (!res.ok) throw new Error(data.error || "Consultation introuvable");

            if (data.length === 0) {
                throw new Error("Aucune consultation trouvée avec ce code");
            }

            const consultation = data[0];
            setCurrentConsultation(consultation);
            setConsultationLoaded(true);
            setSuccess(`✅ Consultation ${CodePrestation} chargée avec succès`);
        } catch (e: any) {
            setError(e.message || "Erreur lors du chargement de la consultation");
            setConsultationLoaded(false);
            setCurrentConsultation(null);
        } finally {
            setLoadingConsultation(false);
        }
    };

    // Fonction pour charger une consultation par son ID
    const loadConsultationById = async (id: string) => {
        setLoadingConsultation(true);
        setError("");

        try {
            const res = await fetch(`/api/consultation/${id}`);
            const consultation = await res.json();

            if (!res.ok) throw new Error("Consultation introuvable");

            setCurrentConsultation(consultation);
            setConsultationLoaded(true);
        } catch (e: any) {
            setError(e.message || "Erreur lors du chargement");
            setConsultationLoaded(false);
            setCurrentConsultation(null);
        } finally {
            setLoadingConsultation(false);
        }
    };

    const handleSave = async () => {
        if (!currentConsultation?._id) {
            setError("Aucune consultation chargée. Veuillez d'abord charger une consultation.");
            return;
        }

        setError("");
        setSuccess("");
        setLoading(true);

        try {
            if (!recuPar) throw new Error("Utilisateur non reconnu.");

            const selectedActeDesignation =
                actes.find((a) => a._id === selectedActe)?.designationacte || "";

            const res = await fetch(`/api/consultation/${currentConsultation._id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    selectedActe,
                    selectedMedecin,
                    medecinExterne,
                    assure,
                    taux,
                    matricule,
                    selectedAssurance,
                    montantClinique,
                    montantAssurance,
                    accepteSurplus,
                    idSocieteAssurance,
                    NumBon: numBon,
                    selectedActeDesignation,
                    Souscripteur: souscripteur,
                    SOCIETE_PATIENT: societePatient,
                    Recupar: recuPar,
                    IdPatient: currentConsultation.IdPatient,
                    Code_dossier: currentConsultation.Code_dossier,
                    CodePrestation: currentConsultation.CodePrestation,
                    actesSupplementaires,
                }),
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Erreur lors de la modification");

            setSuccess(`✅ Consultation ${CodePrestation} modifiée avec succès`);
            setSaved(true);
            onClose?.(); // fermeture automatique du modal
        } catch (e: any) {
            setError(e.message || "Erreur inconnue");
        } finally {
            setLoading(false);
        }
    };

    return (
        <Card className="p-3 shadow-lg">
            <h3
                className="text-center text-white p-2 mb-3"
                style={{ background: "#FF6B35" }}
            >
                MODIFICATION FICHE CONSULTATION-VISITE
            </h3>

            {loadingConsultation && (
                <Alert variant="info" className="d-flex align-items-center gap-2">
                    <Spinner animation="border" size="sm" />
                    Chargement de la consultation...
                </Alert>
            )}

            <InfosPatientUpdate assure={assure} setAssure={setAssure} />

            {/* Affichage du Code Prestation si consultation chargée */}
            {consultationLoaded && CodePrestation && (
                <Card className="mb-3 p-3 bg-info bg-opacity-10 border-info">
                    <Row>
                        <Col md={6}>
                            <Form.Label className="fw-bold">N° Prestation</Form.Label>
                            <Form.Control
                                type="text"
                                value={CodePrestation}
                                readOnly
                                className="bg-white fw-bold"
                            />
                        </Col>
                    </Row>
                </Card>
            )}

            <Card className="p-3 mb-3 border-primary">
                <h6 className="text-primary mb-3">
                    <i className="bi bi-clipboard-pulse me-2"></i>
                    Détails de la Prestation
                </h6>
                <Row>
                    <Col md={5}>
                        <Form.Label className="fw-semibold">Choisir la prestation</Form.Label>
                        <SearchableSelect
                            options={actes.map((a) => ({ value: String(a._id), label: a.designationacte }))}
                            value={selectedActe}
                            onChange={(id) => { void handleActeSelect(id); }}
                            placeholder={actes.length === 0 ? "Chargement des actes..." : "-- Rechercher une prestation --"}
                            clearLabel="-- Aucune --"
                            size="lg"
                        />
                        {acteWarning && (
                            <Alert variant="warning" className="mt-2 py-2 mb-0">
                                <small>{acteWarning}</small>
                            </Alert>
                        )}
                    </Col>
                    <Col md={2}>
                        <Form.Label className="fw-semibold">Montant Clinique</Form.Label>
                        <Form.Control
                            type="number"
                            value={montantClinique}
                            onChange={(e) => {
                                const newValue = Math.round(Number(e.target.value));
                                console.log("Montant clinique modifié manuellement:", newValue);
                                setMontantClinique(newValue);
                            }}
                            size="lg"
                            className="text-end fw-bold border-success"
                        />
                    </Col>
                    <Col md={2}>
                        <Form.Label className="fw-semibold">Montant Assurance</Form.Label>
                        <Form.Control
                            type="number"
                            value={montantAssurance}
                            onChange={(e) => {
                                const newValue = Math.round(Number(e.target.value));
                                console.log("Montant assurance modifié manuellement:", newValue);
                                setMontantAssurance(newValue);
                            }}
                            size="lg"
                            className="text-end fw-bold border-info"
                        />
                    </Col>
                    <Col md={3}>
                        <Form.Label className="fw-semibold">Médecin Prescripteur</Form.Label>
                        <Form.Select
                            value={selectedMedecin}
                            onChange={e => {
                                console.log("Médecin sélectionné:", e.target.value);
                                setSelectedMedecin(e.target.value);
                            }}
                            size="lg"
                        >
                            <option value="">-- Sélectionner --</option>
                            {medecinPrescripteur.map(m => (
                                <option key={m._id} value={m._id}>
                                    {m.nom} {m.prenoms}
                                </option>
                            ))}
                            <option value="__EXTERNE__">— Médecin externe (saisie libre) —</option>
                        </Form.Select>
                        {selectedMedecin === "__EXTERNE__" && (
                            <Form.Control
                                className="mt-2"
                                placeholder="Nom du médecin prescripteur externe (ex : Dr Koffi)"
                                value={medecinExterne}
                                onChange={e => setMedecinExterne(e.target.value)}
                                size="lg"
                            />
                        )}
                    </Col>
                </Row>
            </Card>

            {consultationLoaded && (
                <BlocActesSupplementaires
                    key={String(currentConsultation?._id || "")}
                    actePrincipalId={selectedActe}
                    initialLignes={actesSuppInitiauxDe(currentConsultation)}
                    onChange={(lignes) => setActesSupplementaires(lignesVersActesSupp(lignes))}
                />
            )}

            <BlocAssuranceUpdate
                assure={assure}
                assurances={assurances}
                selectedAssurance={selectedAssurance}
                setSelectedAssurance={setSelectedAssurance}
                matricule={matricule}
                setMatricule={setMatricule}
                taux={taux}
                setTaux={setTaux}
                numBon={numBon}
                setNumBon={setNumBon}
                souscripteur={souscripteur}
                setSouscripteur={setSouscripteur}
                societePatient={societePatient}
                setSocietePatient={setSocietePatient}
            />

            <ResumeMontantsUpdate
                surplus={surplus}
                partAssurance={partAssurance}
                Partassure={Partassure}
                totalPatient={totalPatient}
            />

            {error && <div className="text-danger mb-2">{error}</div>}
            {success && <div className="text-success mb-2">{success}</div>}

            <div className="d-flex gap-2">
                <Button
                    variant="warning"
                    size="lg"
                    className="w-100 fw-bold"
                    disabled={loading || saved || !consultationLoaded}
                    onClick={handleSave}
                >
                    {loading ? "Modification en cours..." : "💾 Enregistrer les modifications"}
                </Button>

                {onClose && (
                    <Button
                        variant="secondary"
                        size="lg"
                        className="fw-bold"
                        onClick={onClose}
                    >
                        Fermer
                    </Button>
                )}
            </div>
        </Card>
    );
}
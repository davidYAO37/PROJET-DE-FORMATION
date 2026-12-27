"use client";
import { useState, useEffect } from "react";
import { Button, Card, Form, Row, Col } from "react-bootstrap";
import { useEntreprise } from "@/hooks/useEntreprise";
import { Patient } from "@/types/patient";
import { Assurance } from "@/types/assurance";
import { Medecin } from "@/types/medecin";
import InfosPatient from "./InfosPatient";
import BlocActe from "./BlocActe";
import BlocActesSupplementaires, { ActeSupplementaireInput } from "./BlocActesSupplementaires";
import BlocAssurance from "./BlocAssurance";
import ResumeMontants from "./ResumeMontants";

type FicheConsultationProps = {
    patient: Patient | null;
    onClose?: (codePrestation?: string) => void; // callback pour fermer le modal
    motifNouveauPassage?: string; // forçage « Nouveau N° » malgré un passage ouvert
};

export default function FicheConsultation({ patient, onClose, motifNouveauPassage }: FicheConsultationProps) {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [saved, setSaved] = useState(false); // ✅ nouvel état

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

    const [actesSupplementaires, setActesSupplementaires] = useState<ActeSupplementaireInput[]>([]);

    const [surplus, setSurplus] = useState<number>(0);
    const [partAssurance, setPartAssurance] = useState<number>(0);
    const [Partassure, setPartassure] = useState<number>(0);
    const [totalPatient, setTotalPatient] = useState<number>(0);
    const [accepteSurplus, setAccepteSurplus] = useState<boolean>(true);
    const [idSocieteAssurance, setIdSocieteAssurance] = useState<string>("");

    const [numBon, setNumBon] = useState("");
    const [recuPar, setRecuPar] = useState("");

    // Apporteur : affiché quand l'acte choisi est marqué « pour apporteur »
    const { entreprise } = useEntreprise();
    const apporteurActif = !!entreprise?.travailleAvecApporteur;
    const [apporteurs, setApporteurs] = useState<Array<{ _id: string; nom: string; taux: number; actif?: boolean }>>([]);
    const [selectedApporteur, setSelectedApporteur] = useState<string>("");
    const actePourApporteur = (() => {
        const acte = actes.find((a) => a._id === selectedActe);
        const flag = acte?.ActePourApporteur;
        return flag === true || flag === 1 || flag === "1" || flag === "OUI";
    })();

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

        fetch("/api/apporteurs")
            .then((res) => res.json())
            .then((data) => setApporteurs(Array.isArray(data) ? data : []))
            .catch(() => {});
    }, []);

    useEffect(() => {
        if (!actePourApporteur) setSelectedApporteur("");
    }, [actePourApporteur]);


    useEffect(() => {
        if (!patient) return;
        if (patient.TarifPatient === "Non Assuré") setAssure("non");
        else if (patient.TarifPatient === "Mutualiste") setAssure("mutualiste");
        else setAssure("preferentiel");

        setSelectedAssurance(patient.assurance || "");
        setMatricule(patient.Matricule || "");
        setTaux(patient.Taux ?? "");
        setSouscripteur(patient.Souscripteur || "");
        setSocietePatient(patient.SOCIETE_PATIENT || "");
    }, [patient]);

    // Effet pour vider ou afficher les champs selon le type d'assuré
    useEffect(() => {
        if (assure === "non") {
            setSelectedAssurance("");
            setMatricule("");
            setTaux("");
            setNumBon("");
            // Si vous avez souscripteur et sociétépatient, ajoutez ici :
            setSouscripteur("");
            setSocietePatient("");
        } else {
            // On peut pré-remplir si patient existe
            if (patient) {
                setSelectedAssurance(patient.IDASSURANCE || "");
                setMatricule(patient.Matricule || "");
                setTaux(patient.Taux ?? "");
                setSouscripteur(patient.Souscripteur || "");
                setSocietePatient(patient.SOCIETE_PATIENT || "");
            }
        }
    }, [assure, patient]);

    // Résoudre la politique de surplus selon la société ou l'assurance
    useEffect(() => {
        const resolveSurplus = async () => {
            if (assure === "non" || !selectedAssurance) {
                setAccepteSurplus(true);
                setIdSocieteAssurance("");
                return;
            }
            const societeId = patient?.IDSOCIETEASSURANCE;
            if (societeId) {
                setIdSocieteAssurance(societeId.toString?.() || "");
                const res = await fetch(`/api/societeassurance?societeId=${societeId}`);
                const societe = await res.json();
                if (societe && societe.accepteSurplus !== null && societe.accepteSurplus !== undefined) {
                    setAccepteSurplus(societe.accepteSurplus);
                    return;
                }
            } else {
                setIdSocieteAssurance("");
            }
            const assurance = assurances.find(a => a._id === selectedAssurance);
            setAccepteSurplus(assurance?.accepteSurplus ?? true);
        };
        resolveSurplus();
    }, [assure, selectedAssurance, patient, assurances]);

    useEffect(() => {
        if (!selectedActe) return;
        const acte = actes.find((a) => a._id === selectedActe);
        if (!acte) return;

        // Montant clinique selon le type patient
        let montant = 0;
        if (assure === "mutualiste") montant = Math.round(acte.prixMutuel ?? acte.prixClinique ?? 0);
        else if (assure === "preferentiel") montant = Math.round(acte.prixPreferentiel ?? acte.prixClinique ?? 0);
        else montant = Math.round(acte.prixClinique ?? 0);
        setMontantClinique(montant);

        // Si patient mutualiste ou préférentiel, on cherche le tarif société ou assurance
        if ((assure === "mutualiste" || assure === "preferentiel") && selectedAssurance) {
            const tarifUrl = idSocieteAssurance
                ? `/api/tarifs-societe-assurance?societeAssuranceId=${idSocieteAssurance}`
                : `/api/tarifs/${selectedAssurance}`;

            fetch(tarifUrl)
                .then(res => res.json())
                .then((tarifs) => {
                    if (!Array.isArray(tarifs)) { setMontantAssurance(0); return; }
                    const tarif = tarifs.find((t: any) => t.acte === acte.designationacte);
                    if (tarif) {
                        if (assure === "mutualiste") setMontantAssurance(Math.round(tarif.prixmutuel ?? acte.prixMutuel ?? acte.prixClinique ?? 0));
                        else if (assure === "preferentiel") setMontantAssurance(Math.round(tarif.prixpreferenciel ?? acte.prixPreferentiel ?? acte.prixClinique ?? 0));
                    } else {
                        if (assure === "mutualiste") setMontantAssurance(Math.round(acte.prixMutuel ?? acte.prixClinique ?? 0));
                        else if (assure === "preferentiel") setMontantAssurance(Math.round(acte.prixPreferentiel ?? acte.prixClinique ?? 0));
                    }
                })
                .catch(() => {
                    if (assure === "mutualiste") setMontantAssurance(Math.round(acte.prixMutuel ?? acte.prixClinique ?? 0));
                    else if (assure === "preferentiel") setMontantAssurance(Math.round(acte.prixPreferentiel ?? acte.prixClinique ?? 0));
                });
        } else {
            setMontantAssurance(Math.round(acte.prixClinique ?? 0));
        }
    }, [selectedActe, assure, actes, selectedAssurance]);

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

        // Contribution des actes supplémentaires : montants intégralement
        // à la charge du patient (pas de part assurance, pas de surplus)
        const addPartAssure = actesSupplementaires.reduce(
            (s, a) => s + (Number(a.prixClinique) || 0) * (Number(a.qte) || 1),
            0
        );

        setSurplus(surplusCalc);
        setPartAssurance(partAssur);
        setPartassure(partPat + addPartAssure);
        setTotalPatient(partPat + surplusCalc + addPartAssure);
    }, [montantClinique, montantAssurance, taux, accepteSurplus, actesSupplementaires]);

    const handleSave = async () => {
        setError("");
        setSuccess("");
        setLoading(true);
        try {
            if (!recuPar) throw new Error("Utilisateur non reconnu.");
            if (!patient?.Code_dossier) throw new Error("Patient invalide (code dossier manquant).");
            if (apporteurActif && actePourApporteur && !selectedApporteur) {
                throw new Error("Merci de choisir l'apporteur");
            }

            const selectedActeDesignation =
                actes.find((a) => a._id === selectedActe)?.designationacte || "";

            const res = await fetch("/api/consultation", {
                method: "POST",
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
                    Code_dossier: patient.Code_dossier,
                    NumBon: numBon,
                    Recupar: recuPar,
                    IdPatient: patient._id || "",
                    selectedActeDesignation,
                    actesSupplementaires,
                    apporteurId: apporteurActif && actePourApporteur ? selectedApporteur : "",
                    ...(motifNouveauPassage
                        ? { forcerNouveauPassage: true, motifNouveauPassage }
                        : {}),

                }),
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Erreur enregistrement");

            const CodePrestation = data.consultation?.CodePrestation;
            setSuccess(
                CodePrestation
                    ? `Consultation enregistrée avec succès ✅\nCode Prestation : ${CodePrestation}`
                    : "Consultation enregistrée avec succès ✅"
            );
            setSaved(true); // ✅ consultation validée
            onClose?.(CodePrestation); // fermeture automatique du modal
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
                style={{ background: "#00AEEF" }}
            >
                NOUVELLE FICHE CONSULTATION-VISITE
            </h3>

            {motifNouveauPassage && (
                <div className="alert alert-warning py-2 mb-3">
                    <small><strong>Nouveau N° forcé :</strong> {motifNouveauPassage}</small>
                </div>
            )}

            <InfosPatient assure={assure} setAssure={setAssure} />

            <BlocActe
                actes={actes}
                selectedActe={selectedActe}
                setSelectedActe={setSelectedActe}
                montantClinique={montantClinique}
                setMontantClinique={setMontantClinique}
                montantAssurance={montantAssurance}
                setMontantAssurance={setMontantAssurance}
                medecinPrescripteur={medecinPrescripteur}
                selectedMedecin={selectedMedecin}
                setSelectedMedecin={setSelectedMedecin}
                medecinExterne={medecinExterne}
                setMedecinExterne={setMedecinExterne}
                assure={assure}
                patient={patient}
            />

            {apporteurActif && actePourApporteur && (
                <Row className="mb-3">
                    <Col md={6}>
                        <Form.Label className="fw-semibold">Apporteur</Form.Label>
                        <Form.Select
                            value={selectedApporteur}
                            onChange={(e) => setSelectedApporteur(e.target.value)}
                            size="lg"
                            className="border-warning"
                            required
                        >
                            <option value="">-- Sélectionner un apporteur --</option>
                            {apporteurs
                                .filter((a) => a.actif !== false || String(a._id) === selectedApporteur)
                                .map((a) => (
                                    <option key={a._id} value={a._id}>
                                        {a.nom} ({a.taux}%){a.actif === false ? " — inactif" : ""}
                                    </option>
                                ))}
                        </Form.Select>
                    </Col>
                </Row>
            )}

            <BlocActesSupplementaires
                actePrincipalId={selectedActe}
                onChange={setActesSupplementaires}
            />

            <BlocAssurance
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

            <ResumeMontants
                surplus={surplus}
                partAssurance={partAssurance}
                Partassure={Partassure}
                totalPatient={totalPatient}
            />

            {error && <div className="text-danger mb-2">{error}</div>}
            {success && <div className="text-success mb-2">{success}</div>}

            <div className="d-flex gap-2">
                <Button
                    variant="primary"
                    size="lg"
                    className="w-100 fw-bold"
                    disabled={loading || saved} // ✅ désactiver si déjà sauvegardé
                    onClick={handleSave}
                >
                    {loading ? "Enregistrement..." : "Va à la caisse"}
                </Button>
            </div>
        </Card>
    );
}

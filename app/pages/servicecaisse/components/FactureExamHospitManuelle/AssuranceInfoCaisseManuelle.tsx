"use client";

import { Card, Form, Button } from "react-bootstrap";
import { useEffect, useState, useRef } from "react";
import { ExamenHospitalisationForm } from "@/types/examenHospitalisation";
import { Assurance } from "@/types/assurance";
import SocietePatientModal from "@/components/SocietePatientModal";
import { dedoublonnerParId } from "@/lib/dedoublonner";

type Props = {
    formData: ExamenHospitalisationForm;
    setFormData: React.Dispatch<React.SetStateAction<ExamenHospitalisationForm>>;
    currentLignes?: any[];
    onRecalculateLines?: () => void;
};

export default function AssuranceInfoCaisseManuelle({ formData, setFormData, currentLignes = [], onRecalculateLines }: Props) {
    const [medecins, setMedecins] = useState<{ nom: string; prenoms: string; _id: string }[]>([]);
    const [prescripteurExterne, setPrescripteurExterne] = useState(false);
    const [prescripteursExt, setPrescripteursExt] = useState<{ _id: string; nom: string; prenoms?: string; specialite?: string }[]>([]);
    const [assurances, setAssurances] = useState<Assurance[]>([]);
    const previousAssureStatus = useRef(formData.Assure);
    const previousAssuranceId = useRef(formData.assurance.assuranceId);

    // Modal société patient
    const [showSocieteModal, setShowSocieteModal] = useState(false);

    // Callback pour sélection société
    const handleSelectSociete = (societe: { _id: string; societe: string }) => {
        setFormData((prev) => ({
            ...prev,
            assurance: {
                ...prev.assurance,
                societeId: societe._id,
                societe: societe.societe,
            },
        }));
    };

    // Charger médecins
    useEffect(() => {
        fetch("/api/medecins")
            .then((res) => res.json())
            .then((data) => setMedecins(Array.isArray(data) ? data : []));
        fetch("/api/prescripteurs?actifs=true")
            .then((res) => res.json())
            .then((data) => setPrescripteursExt(Array.isArray(data) ? dedoublonnerParId(data) : []));
    }, []);

    // Normalise le prescripteur rechargé : les anciennes données peuvent stocker
    // l'ObjectId du médecin ou un objet {nom, prenoms} au lieu de "nom prenoms".
    useEffect(() => {
        if (medecins.length === 0) return;
        const raw: any = formData.medecinPrescripteur;
        if (!raw) return;
        let v =
            typeof raw === "string"
                ? raw
                : [raw?.nom, raw?.prenoms].filter(Boolean).join(" ").trim();
        if (/^[0-9a-fA-F]{24}$/.test(v)) {
            const m = medecins.find((x) => x._id === v);
            if (m) v = `${m.nom} ${m.prenoms}`;
        }
        if (v !== raw) {
            setFormData((prev) => ({ ...prev, medecinPrescripteur: v }));
        }
        // Si le prescripteur chargé n'est pas un médecin interne : externe du
        // registre (par id ou nom) sinon saisie libre.
        if (v && !medecins.some((m) => `${m.nom} ${m.prenoms}` === v)) {
            const ext = prescripteursExt.find((p) =>
                String(p._id) === String(formData.medecinPrescripteurId || "") ||
                `${p.nom} ${p.prenoms || ""}`.trim() === v
            );
            if (ext) {
                setPrescripteurExterne(false);
                setFormData((prev) => ({ ...prev, medecinPrescripteur: `${ext.nom} ${ext.prenoms || ""}`.trim(), medecinPrescripteurId: String(ext._id), medecinPrescripteurExterne: true }));
            } else {
                setPrescripteurExterne(true);
            }
        }
    }, [medecins, prescripteursExt, formData.medecinPrescripteur, formData.medecinPrescripteurId, setFormData]);

    // Charger assurances
    useEffect(() => {
        fetch("/api/assurances")
            .then((res) => res.json())
            .then((data) => {
                console.log("🔍 Assurances chargées:", data);
                console.log("🔍 formData.assurance au chargement:", formData.assurance);
                setAssurances(Array.isArray(data) ? data : []);
            });
    }, []);

    // Résoudre la règle de surplus de la société sélectionnée, ou à défaut de l'assurance.
    useEffect(() => {
        const assuranceId = formData.assurance.assuranceId;
        const societeId = formData.assurance.societeId;
        let cancelled = false;

        const updateAccepteSurplus = (accepteSurplus: boolean) => {
            if (cancelled) return;
            setFormData((prev) => {
                if (prev.assurance.accepteSurplus === accepteSurplus) return prev;
                return {
                    ...prev,
                    assurance: { ...prev.assurance, accepteSurplus },
                };
            });
        };

        const resolveAccepteSurplus = async () => {
            if (!assuranceId) {
                updateAccepteSurplus(false);
                return;
            }

            if (societeId) {
                try {
                    const response = await fetch(`/api/societeassurance?societeId=${encodeURIComponent(societeId)}`);
                    if (response.ok) {
                        const societe = await response.json();
                        if (societe?.accepteSurplus !== null && societe?.accepteSurplus !== undefined) {
                            updateAccepteSurplus(Boolean(societe.accepteSurplus));
                            return;
                        }
                    }
                } catch {
                    // Revenir à la règle de l'assurance si la société ne peut pas être chargée.
                }
            }

            const assurance = assurances.find((item) => item._id === assuranceId);
            updateAccepteSurplus(assurance?.accepteSurplus ?? true);
        };

        resolveAccepteSurplus();
        return () => {
            cancelled = true;
        };
    }, [formData.assurance.assuranceId, formData.assurance.societeId, assurances, setFormData]);

    // Fonction pour vérifier les paiements existants
    const checkPaidLines = (): boolean => {
        if (currentLignes && currentLignes.length > 0) {
            const paidLinesCount = currentLignes.filter(ligne => ligne.Statutprescription === 3).length;

            if (paidLinesCount > 0) {
                alert("Veuillez faire annuler les anciens paiements avant cette opération");
                return true; // Il y a des paiements
            }
        }
        return false; // Pas de paiements
    };

    // Fonction pour gérer le changement de statut d'assurance
    const handleAssureStatusChange = (newStatus: string) => {
        // Vérifier s'il y a des lignes avec Statutprescription = 3 (payées)
        if (checkPaidLines()) {
            return;
        }

        // Traiter selon le nouveau statut
        switch (newStatus) {
            case "NON ASSURE":
                setFormData(prev => ({
                    ...prev,
                    Assure: "NON ASSURE",
                    assurance: {
                        ...prev.assurance,
                        taux: 0,
                        assuranceId: "",
                        designationassurance: "",
                        type: "",
                        matricule: "",
                        numeroBon: "",
                        societe: "",
                        societeId: "",
                        numero: "",
                        adherent: "",
                        accepteSurplus: false,
                    },
                    partAssurance: 0,
                    Partassure: 0,
                    reliquat: 0,
                    totalRelicatCoefAssur: 0,
                    montantMedExecutant: 0,
                    medecinPrescripteur: "",
                }));
                // Mettre à jour la référence
                previousAssureStatus.current = "NON ASSURE";
                previousAssuranceId.current = "";
                // Recalculer les lignes
                if (onRecalculateLines) {
                    setTimeout(() => onRecalculateLines(), 100);
                }
                break;

            case "TARIF MUTUALISTE":
            case "TARIF ASSURE":
                // Vérifier que le taux et l'assurance sont renseignés
                if ((formData.assurance.taux === 0 || !formData.assurance.assuranceId) &&
                    previousAssureStatus.current === "NON ASSURE") {
                    alert("Merci de saisir le taux ou sélectionner l'assurance pour terminer cette modification");
                    // On permet quand même le changement pour qu'ils puissent remplir les champs
                }

                setFormData(prev => ({
                    ...prev,
                    Assure: newStatus,
                }));
                // Mettre à jour la référence
                previousAssureStatus.current = newStatus;
                // Recalculer les lignes si les infos sont complètes
                if (onRecalculateLines && formData.assurance.taux > 0 && formData.assurance.assuranceId) {
                    setTimeout(() => onRecalculateLines(), 100);
                }
                break;
        }
    };


    return (
        <>
            <Card className="mb-1 shadow-sm">
                <Card.Header className="bg-light">Assuré ?</Card.Header>
                <Card.Body>
                    {/* Type Patient (valeur brute du modèle Consultation) */}
                    <Form.Group className="mb-3">
                        <Form.Label>Type Patient</Form.Label>
                        <Form.Select
                            name="Assure"
                            value={formData.Assure}
                            onChange={(e) => handleAssureStatusChange(e.target.value)}
                        >
                            <option value="NON ASSURE">NON ASSURE</option>
                            <option value="TARIF MUTUALISTE">TARIF MUTUALISTE</option>
                            <option value="TARIF ASSURE">TARIF ASSURE</option>
                        </Form.Select>
                    </Form.Group>
                    {/* Médecin Prescripteur */}
                    <Form.Group className="mt-1">
                        <Form.Label>Médecin prescripteur</Form.Label>
                        <Form.Select
                            value={prescripteurExterne ? "__EXTERNE__" : formData.medecinPrescripteurExterne && formData.medecinPrescripteurId ? `ext:${formData.medecinPrescripteurId}` : formData.medecinPrescripteur}
                            onChange={(e) => {
                                const val = e.target.value;
                                if (val === "__EXTERNE__") {
                                    setPrescripteurExterne(true);
                                    setFormData({ ...formData, medecinPrescripteur: "", medecinPrescripteurId: "", medecinPrescripteurExterne: true });
                                } else if (val.startsWith("ext:")) {
                                    const p = prescripteursExt.find((x) => String(x._id) === val.slice(4));
                                    setPrescripteurExterne(false);
                                    setFormData({ ...formData, medecinPrescripteur: p ? `${p.nom} ${p.prenoms || ""}`.trim() : "", medecinPrescripteurId: p ? String(p._id) : "", medecinPrescripteurExterne: true });
                                } else {
                                    const m = medecins.find((x) => `${x.nom} ${x.prenoms}` === val);
                                    setPrescripteurExterne(false);
                                    setFormData({ ...formData, medecinPrescripteur: val, medecinPrescripteurId: m ? String(m._id) : "", medecinPrescripteurExterne: false });
                                }
                            }}
                        >
                            <option value="">-- Sélectionner un médecin --</option>
                            {medecins.map((m) => (
                                <option key={m._id} value={`${m.nom} ${m.prenoms}`}>
                                    {m.nom} {m.prenoms}
                                </option>
                            ))}
                            {prescripteursExt.map((p) => (
                                <option key={`ext-${p._id}`} value={`ext:${p._id}`}>
                                    {p.nom} {p.prenoms} — externe{p.specialite ? ` (${p.specialite})` : ""}
                                </option>
                            ))}
                            <option value="__EXTERNE__">— Médecin externe (saisie libre) —</option>
                        </Form.Select>
                        {prescripteurExterne && (
                            <Form.Control
                                className="mt-2"
                                placeholder="Nom du médecin prescripteur externe (ex : Dr Koffi)"
                                value={formData.medecinPrescripteur}
                                onChange={(e) =>
                                    setFormData({ ...formData, medecinPrescripteur: e.target.value })
                                }
                            />
                        )}
                    </Form.Group>
                    {/* Sélection Assurance */}
                    <Form.Group className="mb-1">
                        <Form.Label>Assurance</Form.Label>
                        <Form.Select
                            value={formData.assurance.assuranceId || ""}
                            onChange={(e) => {
                                const newAssuranceId = e.target.value;

                                // Vérifier les paiements existants avant de changer
                                if (checkPaidLines()) {
                                    return;
                                }

                                // Trouver le nom de l'assurance sélectionnée
                                const selectedAssurance = assurances.find(a => a._id === newAssuranceId);
                                const designationassurance = selectedAssurance?.designationassurance || "";
                                
                                console.log("🔍 Changement assurance:", {
                                    newAssuranceId,
                                    selectedAssurance,
                                    designationassurance,
                                    assurancesCount: assurances.length
                                });

                                // Vérifier si on passe à MUTUALISTE/ASSURE sans taux
                                /*   if ((formData.Assure === "TARIF MUTUALISTE" || formData.Assure === "TARIF ASSURE") && 
                                      formData.assurance.taux === 0 && newAssuranceId) {
                                      alert("Merci de saisir le taux ou sélectionner l'assurance pour terminer cette modification");
                                      return;
                                  } */

                                setFormData((prev) => ({
                                    ...prev,
                                    assurance: {
                                        ...prev.assurance,
                                        assuranceId: newAssuranceId,
                                        designationassurance,
                                        societeId: "",
                                        societe: "",
                                    },
                                }));
                                previousAssuranceId.current = newAssuranceId;

                                // Ouvrir le modal si une assurance est sélectionnée
                                if (newAssuranceId) {
                                    setShowSocieteModal(true);
                                }

                                // Recalculer les lignes si l'assurance change
                                if (onRecalculateLines && newAssuranceId) {
                                    setTimeout(() => onRecalculateLines(), 100);
                                }
                            }}
                            disabled={formData.Assure === "NON ASSURE"}
                        >
                            <option value="">-- Sélectionner --</option>
                            {assurances.map((a) => (
                                <option key={a._id} value={a._id}>
                                    {a.designationassurance}
                                </option>
                            ))}
                        </Form.Select>
                    </Form.Group>

                    {/* Taux & N° Bon */}
                    <Form.Group className="mb-1">
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <div className="col-4 p-0 me-1">
                                <Form.Label>Taux (%)</Form.Label>
                                <Form.Control
                                    type="number"
                                    value={formData.assurance.taux}
                                    onChange={(e) => {
                                        const newTaux = parseFloat(e.target.value) || 0;

                                        // Vérifier les paiements existants avant de changer
                                        if (checkPaidLines()) {
                                            return;
                                        }

                                        // Vérifier si on passe à MUTUALISTE/ASSURE sans assurance
                                        if ((formData.Assure === "TARIF MUTUALISTE" || formData.Assure === "TARIF ASSURE") &&
                                            !formData.assurance.assuranceId && newTaux > 0) {
                                            alert("Merci de saisir le taux ou sélectionner l'assurance pour terminer cette modification");
                                            return;
                                        }

                                        setFormData({
                                            ...formData,
                                            assurance: {
                                                ...formData.assurance,
                                                taux: newTaux,
                                            },
                                        });
                                        // Recalculer les lignes si le taux change
                                        if (onRecalculateLines && newTaux > 0) {
                                            setTimeout(() => onRecalculateLines(), 100);
                                        }
                                    }}
                                    disabled={formData.Assure === "NON ASSURE"}
                                />
                            </div>
                            <div className="col-8 p-0 me-1">
                                <Form.Label>N° Bon</Form.Label>
                                <Form.Control
                                    value={formData.assurance.numeroBon}
                                    onChange={(e) =>
                                        setFormData({
                                            ...formData,
                                            assurance: { ...formData.assurance, numeroBon: e.target.value },
                                        })
                                    }
                                    disabled={formData.Assure === "NON ASSURE"}
                                />
                            </div>
                        </div>
                    </Form.Group>

                    {/* Matricule */}
                    <Form.Group className="mb-1">
                        <Form.Label>Matricule</Form.Label>
                        <Form.Control
                            value={formData.assurance.matricule}
                            onChange={(e) =>
                                setFormData({
                                    ...formData,
                                    assurance: { ...formData.assurance, matricule: e.target.value },
                                })
                            }
                            disabled={formData.Assure === "NON ASSURE"}
                        />
                    </Form.Group>

                    {/* Société Patient */}
                    <Form.Group className="mb-1">
                        <Form.Label>Société Patient</Form.Label>
                        <div style={{ display: 'flex', gap: 8 }}>
                            <Form.Control
                                value={formData.assurance.societe}
                                readOnly
                                placeholder="Sélectionner une société"
                                onClick={() => formData.assurance.assuranceId && setShowSocieteModal(true)}
                                style={{
                                    cursor: formData.assurance.assuranceId ? 'pointer' : 'not-allowed',
                                    background: '#f8f9fa'
                                }}
                                disabled={formData.Assure === "NON ASSURE"}
                            />
                            <Button
                                variant="outline-primary"
                                onClick={() => formData.assurance.assuranceId && setShowSocieteModal(true)}
                                disabled={!formData.assurance.assuranceId || formData.Assure === "NON ASSURE"}
                                title="Choisir une société"
                            >
                                +
                            </Button>
                        </div>
                        {formData.assurance.assuranceId && (
                            <Form.Text className={formData.assurance.accepteSurplus ? "text-success" : "text-danger"}>
                                {formData.assurance.accepteSurplus
                                    ? "La société accepte le surplus."
                                    : "La société n’accepte pas le surplus."}
                            </Form.Text>
                        )}
                    </Form.Group>

                    {/* Adhérent */}
                    <Form.Group>
                        <Form.Label>Souscripteur/Adhérent principal</Form.Label>
                        <Form.Control
                            value={formData.assurance.adherent}
                            onChange={(e) =>
                                setFormData({
                                    ...formData,
                                    assurance: { ...formData.assurance, adherent: e.target.value },
                                })
                            }
                            disabled={formData.Assure === "NON ASSURE"}
                        />
                    </Form.Group>
                </Card.Body>
            </Card>

            {/* Modal Société Patient */}
            <SocietePatientModal
                show={showSocieteModal}
                onHide={() => setShowSocieteModal(false)}
                onSelect={handleSelectSociete}
                assuranceId={formData.assurance.assuranceId || ""}
            />
        </>
    );
}

"use client";

import { useState, useEffect, useRef } from "react";
import { Container, Row, Col, Form } from "react-bootstrap";
import { defaultFormData, ExamenHospitalisationForm } from "@/types/examenHospitalisation";
import { Patient } from "@/types/patient";
import PatientInfoCaisse from "./PatientInfoCaisseManuelle";
import AssuranceInfoCaisse from "./AssuranceInfoCaisseManuelle";
import TablePrestationsCaisse from "./ActesTableCaisseManuelle";
import CliniqueInfoCaisse from "./CliniqueInfoCaisseManuelle";
import ActionsButtonsCaisse from "./ActionsButtonsCaisseManuelle";
import PaiementInfoCaisse from "./PaiementInfoCaisseManuelle";
import SearchableSelect from "@/components/SearchableSelect";
import FicheChargement from "@/components/FicheChargement";
import { useEntreprise } from "@/hooks/useEntreprise";
import { isCautionMode } from "@/hooks/useProvisionPatient";


// Définition des paramètres de l'URL
interface PageProps {
    params: {
        id: string;
        CodePrestation?: string;
        Designationtypeacte?: string;
        PatientP?: string;
        Code_dossier?: string;
        examenHospitId?: string;
        dateEntree?: string;
        dateSortie?: string;
        nombreDeJours?: number;
        Rclinique?: string;

        [key: string]: string | string[] | number | undefined;
    };
    searchParams: { [key: string]: string | string[] | undefined };
}

// Type pour les props du composant
type HospitalisationPageCaisseProps = {
    params: PageProps['params'];
    searchParams: PageProps['searchParams'];
    onSuccess?: (factureId?: string) => void;
    examenDirect?: boolean;
    patientDirect?: Patient | null;
    onCodePrestationGenere?: (code: string) => void;
    // Saisie sans paiement (accueil) : le bloc de caisse est masqué, l'examen
    // est enregistré via /api/examenhospitalisation et mis en attente de paiement.
    sansPaiement?: boolean;
};

export default function HospitalisationPageCaisse({
    params,
    searchParams,
    onSuccess,
    examenDirect = false,
    patientDirect = null,
    onCodePrestationGenere,
    sansPaiement = false
}: HospitalisationPageCaisseProps) {

    const { entreprise } = useEntreprise();
    const apporteurActif = !!entreprise?.travailleAvecApporteur;

    const {
        id,
        CodePrestation = "",
        Designationtypeacte = "",
        PatientP = "",
        Code_dossier = "",
        examenHospitId: propExamenHospitId = "",
        dateEntree = "",
        dateSortie = "",
        nombreDeJours = 0,
        Rclinique = ""
    } = params || {};

    const [formData, setFormData] = useState<ExamenHospitalisationForm>(() => {
        const base: ExamenHospitalisationForm = {
            ...defaultFormData,
            CodePrestation: CodePrestation || "",
            typeacte: Designationtypeacte || "",
            Code_dossier: String(Code_dossier) || ""
        };
        // Examen direct sans CodePrestation : la fiche est pré-remplie depuis
        // le patient choisi ; le passage « VISITE D'EXAMEN » sera créé par le
        // serveur à l'enregistrement et le N° Prestation généré renvoyé.
        if (examenDirect && patientDirect && !CodePrestation) {
            const assureDirect =
                patientDirect.TarifPatient === "Non Assuré" ? "NON ASSURE"
                    : patientDirect.TarifPatient === "Mutualiste" ? "TARIF MUTUALISTE"
                        : "TARIF ASSURE";
            base.patientId = String(patientDirect._id || "");
            base.PatientP = `${patientDirect.Nom || ""} ${patientDirect.Prenoms || ""}`.trim();
            base.Code_dossier = patientDirect.Code_dossier || "";
            base.Assure = assureDirect;
            base.societePatient = patientDirect.SOCIETE_PATIENT || "";
            base.assurance = {
                ...base.assurance,
                assuranceId: patientDirect.IDASSURANCE || patientDirect.assurance || "",
                type: assureDirect,
                taux: Number(patientDirect.Taux) || 0,
                matricule: patientDirect.Matricule || "",
                societe: patientDirect.SOCIETE_PATIENT || "",
                societeId: patientDirect.IDSOCIETEASSURANCE ? String(patientDirect.IDSOCIETEASSURANCE) : "",
                numero: patientDirect.IDSOCIETEASSURANCE ? String(patientDirect.IDSOCIETEASSURANCE) : "",
                adherent: patientDirect.Souscripteur || "",
            };
        }
        return base;
    });

    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [typesActe, setTypesActe] = useState<{ _id: string; Designation: string; LettresCles?: string[]; ActesInclus?: string[]; ActesExclus?: string[] }[]>([]);
    const [totaux, setTotaux] = useState({
        montantTotal: 0,
        partAssurance: 0,
        partAssure: 0,
        totalTaxe: 0,
        totalSurplus: 0,
        montantExecutant: 0,
        montantARegler: 0,
    });
    const [resetKey, setResetKey] = useState(0);
    const [codePrestation, setCodePrestation] = useState("");
    const [presetLines, setPresetLines] = useState<any[] | undefined>(undefined);
    const [currentLignes, setCurrentLignes] = useState<any[]>([]);
    const [triggerRecalculation, setTriggerRecalculation] = useState(0);
    const [modeModification, setModeModification] = useState(false);
    const [examenHospitId, setExamenHospitId] = useState<string | undefined>(propExamenHospitId || undefined);
    const [modePaiement, setModePaiement] = useState<string>("");
    const [montantEncaisse, setMontantEncaisse] = useState<number>(0);
    const [recuPar, setRecuPar] = useState("");
    const [initialPatientP, setInitialPatientP] = useState(PatientP || "");
    const [initialHydrated, setInitialHydrated] = useState(false);
    // Skeleton pendant le chargement initial : compte les chargements en cours
    // (lignes de la prestation + hydratation de l'examen existant), le skeleton
    // se ferme quand tous sont terminés.
    const chargementsRestants = useRef(0);
    const [chargementInitial, setChargementInitial] = useState(Boolean(CodePrestation));
    const debutChargement = () => { chargementsRestants.current += 1; };
    const finChargement = () => {
        chargementsRestants.current -= 1;
        if (chargementsRestants.current <= 0) {
            chargementsRestants.current = 0;
            setChargementInitial(false);
        }
    };

    useEffect(() => {
        const nom = localStorage.getItem("nom_utilisateur");
        if (nom) setRecuPar(nom);

        // Charger les données de la prestation si un code est fourni
        setExamenHospitId(propExamenHospitId || undefined);
        setCodePrestation(CodePrestation || "");
        setModePaiement("");
        setMontantEncaisse(0);
        if (CodePrestation) {
            debutChargement();
            loadLignesFromPrestation(CodePrestation, propExamenHospitId).finally(finChargement);
        } else {
            setPresetLines(undefined);
            setModeModification(false);
            setChargementInitial(false);
        }
        setInitialHydrated(false);
    }, [CodePrestation, propExamenHospitId]);
    /*useEffect(() => {
        setExamenHospitId(propExamenHospitId || undefined);
        setCodePrestation(CodePrestation || "");

        // ❌ NE PAS toucher aux dates ici
        if (CodePrestation) {
            loadLignesFromPrestation(CodePrestation, propExamenHospitId);
        } else {
            setPresetLines(undefined);
            setModeModification(false);
        }
    }, [CodePrestation, propExamenHospitId]);*/

    //initialisation — ne PAS recharger les lignes ici : l'effet ci-dessus le
    // fait déjà au changement de code/examen, et hydrateFromExistingExamen
    // recharge lui-même les lignes quand il crée ou retrouve un examen.
    // Doubler l'appel provoquait deux cascades de requêtes identiques à l'ouverture.
    useEffect(() => {
        const today = new Date().toISOString().split('T')[0];

        setFormData(prev => ({
            ...prev,
            dateEntree: dateEntree ? new Date(dateEntree).toISOString().split('T')[0] : today,
            dateSortie: dateSortie ? new Date(dateSortie).toISOString().split('T')[0] : today,
            nombreDeJours: Number(nombreDeJours) > 0 ? Number(nombreDeJours) : 1,
            Rclinique: Rclinique || prev.Rclinique || ''
        }));
    }, [dateEntree, dateSortie, nombreDeJours, Rclinique]);

    useEffect(() => {
        const reduction = formData.reduction || 0;
        const montantRegle = Math.max(0, (totaux.montantARegler || 0) - reduction);
        let encaisse = Math.max(0, montantEncaisse);

        // Le surplus saisi est permis pour calculer la monnaie à rendre ;
        // seule la caution est plafonnée (on ne prélève pas plus que le dû).
        if (isCautionMode(modePaiement) && encaisse > montantRegle && montantEncaisse !== montantRegle) {
            setMontantEncaisse(montantRegle);
            encaisse = montantRegle;
        }

        const reste = Math.max(0, montantRegle - encaisse);

        setFormData((prev) => {
            if (prev.resteAPayer === reste && prev.TotalapayerPatient === montantRegle) {
                return prev;
            }
            return {
                ...prev,
                resteAPayer: reste,
                TotalapayerPatient: montantRegle,
            };
        });
    }, [totaux.montantARegler, formData.reduction, montantEncaisse, modePaiement]);

    async function loadLignesFromPrestation(code: string, idHospitalisation?: string) {
        if (!code) {
            setPresetLines(undefined);
            setModeModification(false);
            return;
        }
        try {
            // Construire l'URL avec les paramètres et statut prescription < 3
            let url = `/api/ligneprestationFacture?codePrestation=${encodeURIComponent(code)}`;
            if (idHospitalisation) {
                url += `&idHospitalisation=${encodeURIComponent(idHospitalisation)}`;
            }

            const res = await fetch(url);
            if (!res.ok) throw new Error("load lignes failed");
            const payload = await res.json();
            const rawLines = Array.isArray(payload?.data) ? payload.data : [];

            // Si des lignes existent, on est en mode modification
            setModeModification(rawLines.length > 0);

            // Restaurer l'apporteur des lignes existantes en modification
            const apporteurExistant = rawLines.find((l: any) => l.acteApporteur === "OUI" && l.idApporteur)?.idApporteur;
            if (apporteurExistant) {
                setFormData(prev => prev.apporteurId ? prev : { ...prev, apporteurId: String(apporteurExistant?._id ?? apporteurExistant) });
            }
            // Récupérer le lit déjà attribué au séjour pour restaurer la sélection
            let sejourLit: { litId?: string; chambreId?: string } = {};
            if (idHospitalisation) {
                try {
                    const resSejour = await fetch(`/api/hospitalisations/${idHospitalisation}`);
                    if (resSejour.ok) {
                        const s = await resSejour.json();
                        sejourLit = {
                            litId: s.litId ? String(s.litId?._id ?? s.litId) : undefined,
                            chambreId: s.IDCHAMBRE ? String(s.IDCHAMBRE?._id ?? s.IDCHAMBRE) : undefined,
                        };
                    }
                } catch { }
            }

            // Mapper les données de l'API vers le format attendu par ActesTable
            // (le lit du séjour est injecté plus bas dans chaque ligne)
            const mappedLines = rawLines.map((l: any) => ({
                litId: sejourLit.litId,
                chambreId: sejourLit.chambreId,
                DATE: l.dateLignePrestation ? new Date(l.dateLignePrestation).toISOString().split("T")[0] : new Date().toISOString().split("T")[0],
                Acte: l.prestation || "",
                Lettre_Cle: l.lettreCle || "",
                Coefficient: Number(l.coefficientActe ?? 1),
                QteP: Number(l.qte ?? 1),
                Coef_ASSUR: Number(l.reliquatCoefAssurance ?? 0),
                SURPLUS: Number(l.totalSurplus ?? 0),
                Prixunitaire: Number(l.prix ?? 0),
                TAXE: Number(l.taxe ?? 0),
                PrixTotal: Number(l.prixTotal ?? 0),
                PartAssurance: Number(l.partAssurance ?? 0),
                PartAssure: Number(l.partAssure ?? 0),
                IDTYPE: String(l.idTypeActe || ""),
                Reliquat: Number(l.reliquatPatient ?? 0),
                TotalRelicatCoefAssur: Number(l.totalCoefficient ?? 0),
                Montant_MedExecutant: Number(l.montantMedecinExecutant ?? 0),
                StatutMedecinActe: l.acteMedecin === "OUI" ? "OUI" : "NON",
                StatutApporteur: l.acteApporteur === "OUI" ? "OUI" : "NON",
                StatutMedecinAnesthesiste: l.StatutMedecinAnesthesiste ?? "NON",
                StatutMedecinAideOperatoire: l.StatutMedecinAideOperatoire ?? "NON",
                IDAnesthesiste: l.IDAnesthesiste || "",
                IDmedecinAideOperatoire: l.IDmedecinAideOperatoire || "",
                numMedecinExecutant: l.numMedecinExecutant || "",
                medecinExecutant: l.medecinExecutant || "",
                MedecinAffiche: l.MedecinAffiche || "",
                IDACTE: String(l.idActe || ""),
                Exclusion: l.exclusionActe === "Refuser" ? "Refuser" : l.exclusionActe === "Partielle" ? "Partielle" : "Accepter",
                COEFFICIENT_ASSURANCE: Number(l.coefficientAssur ?? 0),
                TARIF_ASSURANCE: Number(l.tarifAssurance ?? 0),
                IDHOSPO: String(l.idHospitalisation || ""),
                IDFAMILLE: String(l.idFamilleActeBiologie || ""),
                Refuser: Number(l.prixRefuse ?? 0),
                Accepter: Number(l.prixAccepte ?? 0),
                IDLignePrestation: String(l._id || ""),
                Statutprescription: Number(l.statutPrescriptionMedecin ?? 2),
                CoefClinique: Number(l.coefficientClinique ?? l.coefficientActe ?? 1),
                forfaitclinique: 0,
                ordonnancementAffichage: Number(l.ordonnancementAffichage ?? 0),
                AFacturer: (l.actePayeCaisse === 'Payé' || l.statutPrescriptionMedecin === 3) ? 'Payé' : 'Non Payé',
                datePaiementCaisse: l.datePaiementCaisse ? new Date(l.datePaiementCaisse).toISOString().split('T')[0] : '',
                heurePaiement: l.heurePaiement || '',
                payePar: l.payePar || '',
                Action: "",
            }));

            // S'assurer que les statuts sont correctement initialisés avant d'envoyer
            const cleanedLines = mappedLines.map((line: any) => ({
                ...line,
                StatutMedecinAnesthesiste: line.StatutMedecinAnesthesiste ?? "NON",
                StatutMedecinAideOperatoire: line.StatutMedecinAideOperatoire ?? "NON",
            }));

            setPresetLines(cleanedLines);
            // Déclenche la réinit dans ActesTable et rechargement des lignes
            setResetKey((k) => k + 1);
        } catch (_) {
            setPresetLines(undefined);
            setModeModification(false);
            setResetKey((k) => k + 1);
            setModePaiement("");
            setMontantEncaisse(0);
            setTotaux({
                montantTotal: 0,
                partAssurance: 0,
                partAssure: 0,
                totalTaxe: 0,
                totalSurplus: 0,
                montantExecutant: 0,
                montantARegler: 0,
            });
            setFormData((prev) => ({
                ...prev,
                factureTotal: 0,
                partAssurance: 0,
                partPatient: 0,
                surplus: 0,
                resteAPayer: 0,
                TotalapayerPatient: 0,
            }));
        }
    }

    // Charger les types actes
    useEffect(() => {
        fetch("/api/typeacte")
            .then((res) => res.json())
            .then((data) => {
                if (Array.isArray(data)) setTypesActe(data);
            })
            .catch(() => setTypesActe([]));
    }, []);


    // Gestion des dates
    const handleDateChange = (field: "dateEntree" | "dateSortie", value: string) => {
        setFormData((prev) => {
            let nombreDeJours = prev.nombreDeJours || 1;
            let dateEntree = prev.dateEntree || '';
            let dateSortie = prev.dateSortie || '';
            let error = null;

            if (field === "dateEntree") {
                dateEntree = value;
                const dEntree = new Date(value);

                if (dateSortie) {
                    const dSortie = new Date(dateSortie);
                    if (!isNaN(dEntree.getTime()) && !isNaN(dSortie.getTime())) {
                        if (dSortie < dEntree) {
                            // Correction automatique : la sortie suit la nouvelle entrée (séjour d'1 jour)
                            dateSortie = value;
                            nombreDeJours = 1;
                        } else {
                            const diffTime = Math.abs(dSortie.getTime() - dEntree.getTime());
                            nombreDeJours = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
                        }
                    }
                }
            }

            if (field === "dateSortie") {
                dateSortie = value;
                const dSortie = new Date(value);

                if (dateEntree) {
                    const dEntree = new Date(dateEntree);
                    if (!isNaN(dEntree.getTime()) && !isNaN(dSortie.getTime())) {
                        if (dSortie < dEntree) {
                            error = "❌ La date de sortie ne peut pas être avant la date d'entrée.";
                            dateSortie = '';
                            nombreDeJours = 0;
                        } else {
                            const diffTime = Math.abs(dSortie.getTime() - dEntree.getTime());
                            nombreDeJours = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
                        }
                    }
                }
            }

            setErrorMessage(error);

            return {
                ...prev,
                dateEntree,
                dateSortie,
                nombreDeJours,
            };
        });
    };

    const handleNombreJoursChange = (value: number) => {
        const jours = Math.max(1, Math.floor(value || 1));

        setFormData((prev) => {
            if (!prev.dateEntree) {
                return { ...prev, nombreDeJours: jours };
            }

            const dEntree = new Date(prev.dateEntree);
            if (isNaN(dEntree.getTime())) {
                return { ...prev, nombreDeJours: jours };
            }

            const dSortie = new Date(dEntree);
            dSortie.setDate(dEntree.getDate() + jours - 1);

            return {
                ...prev,
                nombreDeJours: jours,
                dateSortie: dSortie.toISOString().split('T')[0],
            };
        });
    };

    const resetCreationState = (typeActeValue: string) => {
        const today = new Date().toISOString().split('T')[0];
        setModeModification(false);
        setExamenHospitId(undefined);
        setPresetLines([]);
        setCurrentLignes([]);
        setResetKey((k) => k + 1);
        setModePaiement("");
        setMontantEncaisse(0);
        setInitialHydrated(false);
        setTotaux({
            montantTotal: 0,
            partAssurance: 0,
            partAssure: 0,
            totalTaxe: 0,
            totalSurplus: 0,
            montantExecutant: 0,
            montantARegler: 0,
        });

        setFormData((prev) => ({
            ...prev,
            typeacte: typeActeValue,
            Designationtypeacte: typeActeValue,
            dateEntree: today,
            dateSortie: today,
            nombreDeJours: 1,
            factureTotal: 0,
            partAssurance: 0,
            Partassure: 0,
            surplus: 0,
            resteAPayer: 0,
            TotalapayerPatient: 0,
            Rclinique: "",
            // Réinitialiser l'assurance par défaut en mode création — sauf en
            // examen direct où l'assurance pré-remplie/hydratée doit survivre
            // au choix d'une nouvelle nature d'acte sur le même passage
            ...(examenDirect ? {} : {
                Assure: defaultFormData.Assure,
                assurance: defaultFormData.assurance,
            }),
        }));
    };

    const hydrateFromExistingExamen = async (typeActeValue: string) => {
        if (!codePrestation) {
            resetCreationState(typeActeValue);
            return;
        }

        const res = await fetch(`/api/${sansPaiement ? "examenhospitalisation" : "examenhospitalisationFacture"}?CodePrestation=${encodeURIComponent(codePrestation)}&typeActe=${encodeURIComponent(typeActeValue)}`);

        if (!res.ok) {
            resetCreationState(typeActeValue);
            return;
        }

        const data = await res.json();
        if (!data || !data._id) {
            resetCreationState(typeActeValue);
            return;
        }

        // On est en mode MODIFICATION : on prend toujours les valeurs de la base
        // et si elles sont absentes, on revient sur des valeurs neutres fixes (pas sur l'ancien examen)
        const today = new Date().toISOString().split('T')[0];
        const entre = data.Entrele
            ? new Date(data.Entrele).toISOString().split('T')[0]
            : today;
        const sortie = data.SortieLe
            ? new Date(data.SortieLe).toISOString().split('T')[0]
            : entre;

        setModeModification(true);
        setExamenHospitId(data._id);

        setFormData((prev) => ({
            ...prev,
            typeacte: typeActeValue,
            Designationtypeacte: typeActeValue,
            patientId: data.IdPatient || prev.patientId,
            PatientP: data.PatientP || prev.PatientP,
            CodePrestation: codePrestation || prev.CodePrestation,
            // En mode modification, l'assurance vient STRICTEMENT de l'examen existant
            Assure: data.Assure || "",
            assurance: {
                assuranceId: data.IDASSURANCE ? String(data.IDASSURANCE) : "",
                designationassurance: data.Assurance || "",
                type: data.Assure || "",
                taux: Number(data.Taux) || 0,
                matricule: data.Numcarte || "",
                numeroBon: data.NumBon || "",
                societe: data.SocieteP || data.SOCIETE_PATIENT || "",
                societeId: data.societeAssuranceId ? String(data.societeAssuranceId) : "",
                numero: "",
                adherent: data.Souscripteur || "",
                accepteSurplus: data.accepteSurplus ?? false,
            },
            medecinId: data.NummedecinExécutant || data.medecinId || prev.medecinId,
            medecinPrescripteur: data.NomMed || data.Medecin || data.medecinPrescripteur || prev.medecinPrescripteur,
            medecinPrescripteurId: data.idPrescripteurExterne ? String(data.idPrescripteurExterne) : prev.medecinPrescripteurId,
            medecinPrescripteurExterne: data.prescripteurExterne === true ? true : prev.medecinPrescripteurExterne,
            // en mode modif on reflète strictement la base; si vide, on laisse vide
            Rclinique: data.Rclinique ?? "",
            societePatient: data.SOCIETE_PATIENT ?? prev.societePatient,
            dateEntree: entre,
            dateSortie: sortie,
            nombreDeJours: Number(data.nombreDeJours) > 0 ? Number(data.nombreDeJours) : 1,
            factureTotal: data.Montanttotal ?? prev.factureTotal,
            partAssurance: data.PartAssuranceP ?? prev.partAssurance,
            Partassure: data.Partassure ?? prev.Partassure,
            resteAPayer: data.Restapayer ?? prev.resteAPayer,
            surplus: data.TotalSurplus ?? prev.surplus,
            TotalapayerPatient: data.TotalapayerPatient ?? data.Restapayer ?? prev.TotalapayerPatient,
            Modepaiement: data.Modepaiement ?? prev.Modepaiement,
        }));

        setModePaiement(data.Modepaiement || "");
        setMontantEncaisse(data.MontantRecu ?? data.TotalapayerPatient ?? 0);

        const resLignes = await fetch(`/api/ligneprestationFacture?codePrestation=${encodeURIComponent(codePrestation)}&idHospitalisation=${encodeURIComponent(data._id)}`);
        if (resLignes.ok) {
            const payload = await resLignes.json();
            const rawLines = Array.isArray(payload?.data) ? payload.data : [];

            // Restaurer l'apporteur des lignes existantes en modification
            const apporteurExistant = rawLines.find((l: any) => l.acteApporteur === "OUI" && l.idApporteur)?.idApporteur;
            if (apporteurExistant) {
                setFormData(prev => prev.apporteurId ? prev : { ...prev, apporteurId: String(apporteurExistant?._id ?? apporteurExistant) });
            }

            const mappedLines = rawLines.map((l: any) => ({
                DATE: l.dateLignePrestation ? new Date(l.dateLignePrestation).toISOString().split("T")[0] : new Date().toISOString().split("T")[0],
                Acte: l.prestation || "",
                Lettre_Cle: l.lettreCle || "",
                Coefficient: Number(l.coefficientActe ?? 1),
                QteP: Number(l.qte ?? 1),
                Coef_ASSUR: Number(l.reliquatCoefAssurance ?? 0),
                SURPLUS: Number(l.totalSurplus ?? 0),
                Prixunitaire: Number(l.prix ?? 0),
                TAXE: Number(l.taxe ?? 0),
                PrixTotal: Number(l.prixTotal ?? 0),
                PartAssurance: Number(l.partAssurance ?? 0),
                PartAssure: Number(l.partAssure ?? 0),
                IDTYPE: String(l.idTypeActe || ""),
                Reliquat: Number(l.reliquatPatient ?? 0),
                TotalRelicatCoefAssur: Number(l.totalCoefficient ?? 0),
                Montant_MedExecutant: Number(l.montantMedecinExecutant ?? 0),
                StatutMedecinActe: l.acteMedecin === "OUI" ? "OUI" : "NON",
                StatutApporteur: l.acteApporteur === "OUI" ? "OUI" : "NON",
                StatutMedecinAnesthesiste: l.StatutMedecinAnesthesiste ?? "NON",
                StatutMedecinAideOperatoire: l.StatutMedecinAideOperatoire ?? "NON",
                IDAnesthesiste: l.IDAnesthesiste || "",
                IDmedecinAideOperatoire: l.IDmedecinAideOperatoire || "",
                numMedecinExecutant: l.numMedecinExecutant || "",
                medecinExecutant: l.medecinExecutant || "",
                MedecinAffiche: l.MedecinAffiche || "",
                IDACTE: String(l.idActe || ""),
                Exclusion: l.exclusionActe === "Refuser" ? "Refuser" : l.exclusionActe === "Partielle" ? "Partielle" : "Accepter",
                COEFFICIENT_ASSURANCE: Number(l.coefficientAssur ?? 0),
                TARIF_ASSURANCE: Number(l.tarifAssurance ?? 0),
                IDHOSPO: String(l.idHospitalisation || ""),
                IDFAMILLE: String(l.idFamilleActeBiologie || ""),
                Refuser: Number(l.prixRefuse ?? 0),
                Accepter: Number(l.prixAccepte ?? 0),
                IDLignePrestation: String(l._id || ""),
                Statutprescription: Number(l.statutPrescriptionMedecin ?? 2),
                CoefClinique: Number(l.coefficientClinique ?? l.coefficientActe ?? 1),
                forfaitclinique: 0,
                ordonnancementAffichage: Number(l.ordonnancementAffichage ?? 0),
                AFacturer: (l.actePayeCaisse === 'Payé' || l.statutPrescriptionMedecin === 3) ? 'Payé' : 'Non Payé',
                datePaiementCaisse: l.datePaiementCaisse ? new Date(l.datePaiementCaisse).toISOString().split('T')[0] : '',
                heurePaiement: l.heurePaiement || '',
                payePar: l.payePar || '',
                Action: "",
                // Lit déjà attribué au séjour (pour restaurer la sélection)
                litId: data.litId ? String(data.litId) : undefined,
                chambreId: data.IDCHAMBRE ? String(data.IDCHAMBRE) : undefined,
            }));

            // S'assurer que les statuts sont correctement initialisés avant d'envoyer
            const cleanedLines = mappedLines.map((line: any) => ({
                ...line,
                StatutMedecinAnesthesiste: line.StatutMedecinAnesthesiste ?? "NON",
                StatutMedecinAideOperatoire: line.StatutMedecinAideOperatoire ?? "NON",
            }));

            setPresetLines(cleanedLines);
            setResetKey((k) => k + 1);
        } else {
            resetCreationState(typeActeValue);
        }
    };

    const handleNatureActeChange = async (value: string) => {
        if (!value) {
            setFormData((prev) => ({ ...prev, typeacte: "" }));
            return;
        }

        // Appliquer les conditions à chaque sélection : on force les valeurs par défaut
        const today = new Date().toISOString().split('T')[0];
        setFormData((prev) => ({
            ...prev,
            typeacte: value,
            Designationtypeacte: value,
            dateEntree: today,
            dateSortie: today,
            nombreDeJours: 1,
            Rclinique: "",
        }));

        try {
            await hydrateFromExistingExamen(value);
        } catch (error) {
            resetCreationState(value);
        }
    };

    // Hydrater automatiquement quand on arrive depuis "facturer" avec un type d'acte déjà fourni
    useEffect(() => {
        const typeActeValue = formData.typeacte || Designationtypeacte;
        if (!initialHydrated && codePrestation && typeActeValue) {
            debutChargement();
            hydrateFromExistingExamen(typeActeValue).finally(() => {
                setInitialHydrated(true);
                finChargement();
            });
        }
    }, [initialHydrated, codePrestation, Designationtypeacte, formData.typeacte]);


    return (
        <Container fluid className="p-3 position-relative">
            {/* Skeleton shimmer pendant le chargement initial de la fiche
                (lignes + examen existant) — les composants restent montés dessous */}
            {chargementInitial && <FicheChargement />}
            <h3 className={`text-center mb-3 ${modeModification ? 'text-warning' : 'text-primary'}`}>
                {modeModification ? 'FICHE DE MODIFICATION' : 'FICHE DE SAISIE'} {formData.typeacte ? `---> ${formData.typeacte}` : ''}
            </h3>

            <Row>
                <Col md={3}>
                    <PatientInfoCaisse
                        formData={formData}
                        setFormData={setFormData}
                        initialCodeDossier={String(Code_dossier)}
                        examenDirect={examenDirect}
                        //initialPatientP={initialPatientP}
                        onCodePrestationChange={(code) => {
                            setCodePrestation(code);

                            // 1. Initialiser les dates à aujourd'hui
                            const today = new Date().toISOString().split('T')[0];
                            setFormData((prev) => ({
                                ...prev,
                                dateEntree: today,
                                dateSortie: today,
                                nombreDeJours: 1,
                                TotalapayerPatient: 0,
                            }));

                            // Réinitialiser le mode modification
                            setModeModification(false);
                            setExamenHospitId(undefined);
                            setPresetLines([]);
                            setResetKey((k) => k + 1);
                            setModePaiement("");
                            setMontantEncaisse(0);
                        }}

                    />

                    <AssuranceInfoCaisse
                        formData={formData}
                        setFormData={setFormData}
                        currentLignes={currentLignes}
                        onRecalculateLines={() => {
                            // Déclencher le recalcul en changeant la clé
                            setTriggerRecalculation(prev => prev + 1);
                        }}
                    />
                </Col>

                <Col md={9}>
                    <Form>
                        <Row className="mb-1">
                            <Col xs={12} md={6} lg={4} className="mb-2">
                                <Form.Label>Nature Acte</Form.Label>
                                <SearchableSelect
                                    options={typesActe.map((type) => ({ value: type.Designation, label: type.Designation }))}
                                    value={formData.typeacte || formData.Designationtypeacte}
                                    onChange={(value) => { void handleNatureActeChange(value); }}
                                    placeholder="--- Rechercher une nature d'acte ---"
                                    clearLabel="--- Sélectionner ---"
                                />
                            </Col>
                            <Col xs={12} sm={6} md={4} lg={3} className="mb-2">
                                <Form.Label>Entrée le</Form.Label>
                                <Form.Control
                                    type="date"
                                    value={formData.dateEntree}
                                    onChange={(e) => handleDateChange("dateEntree", e.target.value)}
                                />
                            </Col>
                            <Col xs={12} sm={6} md={4} lg={3} className="mb-2">
                                <Form.Label>Sortie le</Form.Label>
                                <Form.Control
                                    type="date"
                                    value={formData.dateSortie}
                                    onChange={(e) => handleDateChange("dateSortie", e.target.value)}
                                />
                            </Col>
                            <Col xs={12} sm={6} md={4} lg={2} className="mb-2">
                                <Form.Label>NB (Jrs)</Form.Label>
                                <Form.Control
                                    type="number"
                                    value={formData.nombreDeJours}
                                    onChange={(e) => handleNombreJoursChange(parseInt(e.target.value))}
                                />
                            </Col>
                        </Row>

                        {errorMessage && <div className="alert alert-danger mt-2">{errorMessage}</div>}
                    </Form>
                    <Row>
                        <TablePrestationsCaisse
                            key={`actes-${resetKey}-${triggerRecalculation}`}
                            assuranceId={formData.Assure === "NON ASSURE" ? 1 : formData.Assure === "TARIF MUTUALISTE" ? 2 : 3}
                            saiTaux={formData.assurance.taux || 0}
                            assuranceDbId={formData.assurance.assuranceId || undefined}
                            societeAssuranceId={formData.assurance.societeId || undefined}
                            accepteSurplus={formData.assurance.accepteSurplus ?? true}
                            externalResetKey={resetKey}
                            presetLines={presetLines}
                            onTotalsChange={(s) => {
                                setTotaux(s);
                                setFormData((prev) => {
                                    return {
                                        ...prev,
                                        factureTotal: s.montantTotal,
                                        partAssurance: s.partAssurance,
                                        Partassure: s.partAssure,
                                        surplus: s.totalSurplus,
                                    };
                                });
                            }}
                            onLinesChange={(lignes) => {
                                setCurrentLignes(lignes);
                            }}
                            filtreTypeActe={typesActe.find((t) => t.Designation === (formData.typeacte || formData.Designationtypeacte)) || null}
                            masquerColonnePaye={sansPaiement}
                        />
                    </Row>
                    <Row>
                        <Col>
                            <CliniqueInfoCaisse
                                formData={formData}
                                setFormData={setFormData}
                                hasActesMedecin={currentLignes.some(ligne => ligne.StatutMedecinActe === "OUI")}
                                hasActesApporteur={currentLignes.some(ligne => ligne.StatutApporteur === "OUI")}
                                apporteurActif={apporteurActif}
                            />
                        </Col>
                    </Row>
                    {/* Saisie accueil : pas d'encaissement, le paiement se fera à la caisse */}
                    {!sansPaiement && (
                    <Row className="mt-2">
                        <Col>
                            <PaiementInfoCaisse
                                formData={formData}
                                setFormData={setFormData}
                                modePaiement={modePaiement}
                                setModePaiement={setModePaiement}
                                montantEncaisse={montantEncaisse}
                                setMontantEncaisse={setMontantEncaisse}
                            />
                        </Col>
                    </Row>
                    )}

                    <ActionsButtonsCaisse
                        disabled={!!errorMessage || chargementInitial}
                        formData={formData}
                        lignes={currentLignes}
                        modeModification={modeModification}
                        examenHospitId={examenHospitId}
                        onSubmit={async () => {
                            // validations principales
                            if (!codePrestation && !examenDirect) {
                                alert("Code prestation manquant. Veuillez vérifier la consultation.");
                                return;
                            }
                            const assureLabel = (formData.Assure || "").toUpperCase();
                            const assuranceSelected =
                                Boolean(formData.assurance.assuranceId) ||
                                (formData.assurance.taux ?? 0) > 0;
                            if (assureLabel === "NON ASSURE" && assuranceSelected) {
                                alert("Veuillez vérifier le type et l'assurance du patient");
                                return;
                            }

                            const societeValue = (formData.assurance.societe || formData.societePatient || "").trim();
                            if (assureLabel !== "NON ASSURE" && societeValue === "") {
                                alert("Merci d'ajouter la société du patient avant cette action ");
                                return;
                            }

                            if (!formData.typeacte) {
                                alert("Associer la nature de l'acte SVP");
                                return;
                            }
                            const modePaiementValue = modePaiement.trim();
                            // Tiers payant intégral : rien à encaisser, le mode de paiement n'est pas requis
                            const tiersPayantIntegral = (formData.TotalapayerPatient || 0) <= 0;
                            if (!sansPaiement && !modePaiementValue && !tiersPayantIntegral) {
                                alert("Veuillez sélectionner le mode paiement SVP");
                                return;
                            }
                            if (!formData.dateEntree || !formData.dateSortie) {
                                alert("Veuillez saisir la date d'entrée et de sortie SVP");
                                return;
                            }
                            // Prescripteur non requis si un apporteur fait office de prescripteur externe
                            const apporteurDispensePrescripteur =
                                !!(formData.apporteurId || "").toString().trim() &&
                                currentLignes.some(l => l.StatutApporteur === "OUI");
                            if (!(formData.medecinPrescripteur || "").toString().trim() && !apporteurDispensePrescripteur) {
                                alert("Merci de préciser le médecin prescripteur");
                                return;
                            }

                            // Vérifier qu'il y a des lignes
                            if (!currentLignes || currentLignes.length === 0) {
                                alert("Veuillez ajouter au moins une ligne de prestation");
                                return;
                            }

                            // Filtrer les lignes vides (celles qui n'ont pas d'acte sélectionné)
                            const lignesValides = currentLignes.filter(l => {
                                // Une ligne est valide si elle a un IDACTE (acte sélectionné)
                                return l.IDACTE && l.IDACTE.trim() !== "";
                            });

                            if (lignesValides.length === 0) {
                                alert("Aucune ligne de prestation valide. Veuillez sélectionner des actes dans le tableau");
                                return;
                            }

                            const lignesAvecMedecin = lignesValides.filter(
                                (l) => (l.StatutMedecinActe || "").toUpperCase() === "OUI"
                            );
                            if (lignesAvecMedecin.length > 0 && !(formData.medecinId || "").toString().trim()) {
                                alert("Merci de choisir le médecin exécutant");
                                return;
                            }

                            const lignesAvecApporteur = apporteurActif
                                ? lignesValides.filter((l) => (l.StatutApporteur || "").toUpperCase() === "OUI")
                                : [];
                            if (lignesAvecApporteur.length > 0 && !(formData.apporteurId || "").trim()) {
                                alert("Merci de choisir l'apporteur");
                                return;
                            }

                            // Saisie accueil : les lignes restent « Non Payé », la caisse règlera
                            const lignesPayees = lignesValides.filter((l) => l.AFacturer === "Payé");
                            if (!sansPaiement && lignesPayees.length === 0) {
                                alert("Merci de régler une facture avant cette action ");
                                return;
                            }

                            if (formData.reduction !== 0 && !(formData.MotifRemise || "").trim()) {
                                alert("Veuillez saisir le motif de la remise SVP");
                                return;
                            }

                            // Construire le header pour ExamenHospitalisation

                            const medecinExecutantId = lignesAvecMedecin.length > 0 ? (formData.medecinId || "").toString().trim() : "";

                            const header = {
                                _id: examenHospitId || undefined,
                                ...(examenDirect && { typePassage: "EXAMEN_DIRECT" }),
                                // En examen direct, un code vide demande au serveur de
                                // créer le passage « VISITE D'EXAMEN » dans la même requête
                                CodePrestation: examenDirect ? (codePrestation || "") : (codePrestation || formData.patientId), // fallback si besoin
                                apporteurPassageId: formData.apporteurPassageId || "",
                                Rclinique: formData.Rclinique,
                                IDASSURANCE: formData.assurance.assuranceId || undefined,
                                Assurance: formData.assurance?.designationassurance || "",
                                Souscripteur: formData.assurance.adherent || "",
                                Taux: formData.assurance.taux || 0,
                                IdPatient: formData.patientId,
                                Numcarte: formData.assurance.matricule || "",
                                NumBon: formData.assurance.numeroBon || "",
                                IDTYPE_ACTE: formData.typeacte || "",
                                Entrele: formData.dateEntree || undefined,
                                SortieLe: formData.dateSortie || undefined,
                                nombreDeJours: formData.nombreDeJours || 0,
                                Designationtypeacte: formData.typeacte || "",
                                Modepaiement: sansPaiement ? undefined : (modePaiementValue || "Prise en charge"),
                                Assure: formData.Assure,
                                societeAssuranceId: formData.assurance.societeId || undefined,
                                accepteSurplus: formData.assurance.accepteSurplus ?? true,
                                Payeoupas: sansPaiement ? false : (formData.resteAPayer || 0) <= 0,
                                Restapayer: formData.resteAPayer || 0,
                                TotaleTaxe: totaux.totalTaxe || 0,
                                Montanttotal: formData.factureTotal || 0,
                                Partassure: formData.Partassure || 0,
                                PartAssuranceP: formData.partAssurance || 0,
                                TotalapayerPatient: formData.TotalapayerPatient || 0,
                                TotalReliquatPatient: formData.surplus || 0,
                                SOCIETE_PATIENT: societeValue || "",
                                medecinId: medecinExecutantId || "",
                                apporteurId: apporteurActif && lignesAvecApporteur.length > 0 ? formData.apporteurId : "",
                                medecinPrescripteur: (formData.medecinPrescripteur || formData.apporteurNom || "").toString().trim(),
                                medecinPrescripteurId: formData.medecinPrescripteurId || "",
                                medecinPrescripteurExterne: formData.medecinPrescripteurExterne || false,
                                // Saisie accueil : rien n'est encaissé, l'examen attend le paiement caisse
                                MontantRecu: sansPaiement ? 0 : (Number.isFinite(montantEncaisse) ? montantEncaisse : 0),
                                reduction: formData.reduction || 0,
                                MotifRemise: formData.MotifRemise || "",
                                statutPrescriptionMedecin: sansPaiement ? 2 : 3,
                                StatutPaiement: sansPaiement ? "Pas facturé" : ((formData.resteAPayer || 0) <= 0 ? "Facture Payée" : "En cours de Paiement"),
                            };

                            // Utiliser les lignes actuelles du composant ActesTable
                            const resp = await fetch(sansPaiement ? '/api/examenhospitalisation' : '/api/examenhospitalisationFacture', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ header, lignes: lignesValides, Recupar: recuPar }),
                            });
                            const out = await resp.json();

                            if (!resp.ok) {
                                // Afficher les détails des erreurs si disponibles
                                if (out.details && Array.isArray(out.details)) {
                                    const errorMsg = `${out.message}\n\nDétails:\n${out.details.map((d: any) =>
                                        `- Ligne ${d.ligne}: ${d.message}`
                                    ).join('\n')}\n\nSuccès: ${out.successCount}/${out.totalCount}`;
                                    alert(errorMsg);
                                } else {
                                    alert(out?.message || out?.error || 'Échec de l\'enregistrement');
                                }
                                return;
                            }
                            alert(out?.message || 'Facture enregistrée avec succès');

                            // Examen direct : le passage créé au vol renvoie son
                            // N° Prestation, remonté au modal pour l'enchaînement
                            if (out?.codePrestation) {
                                setCodePrestation(out.codePrestation);
                                onCodePrestationGenere?.(out.codePrestation);
                            }

                            // Appeler le callback onSuccess avec l'ID de la facture pour afficher le reçu
                            onSuccess?.(out?.factureId);

                            // Rafraîchir l'état depuis la base (mise à jour ou création)
                            if (out?.id) {
                                setExamenHospitId(out.id);
                                setInitialHydrated(false);
                                await hydrateFromExistingExamen(formData.typeacte || Designationtypeacte || "");
                            }
                        }}

                    />
                </Col>
            </Row>
        </Container>
    );
}

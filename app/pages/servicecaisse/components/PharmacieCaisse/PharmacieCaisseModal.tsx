"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { Modal, Button, Form, Alert, Spinner, Row, Col, Card } from 'react-bootstrap';
import InfoPatient from "./InfoPatient";
import TableMedicaments, { ILigneMedicament } from "./TableMedicaments";
import FicheChargement from "@/components/FicheChargement";
import { fetchMedicamentsByIds } from "@/components/MedicamentSearchSelect";
import ModePaiement from "./ModePaiement";
import ValidationPaiement from "./ValidationPaiement";
import { PrescriptionForm } from "@/types/Prescription";
import RecuPharmaciePrint from "@/app/pages/MesImpressions/recusacte/RecuPharmaciePrint";

// Types pour la validation
type ValidationResult = {
  isValid: boolean;
  message: string;
  type: 'error' | 'warning' | 'info';
};

// Interfaces
interface Patient {
  _id?: string;
  Nom?: string;
  Prenoms?: string;
  Sexe?: string;
  Age_partient?: string;
  Date_naisse?: string;
  Situationgeo?: string;
}

interface Consultation {
  _id?: string;
  CodePrestation?: string;
  Code_dossier?: string;
  StatutC?: boolean;
  StatutPrescriptionMedecin?: number;
  ticket_moderateur?: number;
  Temperature?: string;
  Tension?: string;
  TailleCons?: string;
  Pouls?: string;
  Poids?: string;
  DatePres?: string;
  IDMEDECIN?: string;
  tauxAssurance?: number;
  assurance?: string;
  IDASSURANCE?: string;
  NumBon?: string; // Ajout du champ NumBon
  SOCIETE_PATIENT?: string; // Ajout du champ SOCIETE_PATIENT
  IDSOCIETEASSURANCE?: string; // Ajout du champ IDSOCIETEASSURANCE
  Medecin?: string; // Nom du médecin
  IdPatient?: string; // Identifiant Mongo du patient
  patientId?: string; // alias renvoyé par API
}
interface Prescription {
  _id?: string;
  BanqueC?: string;
  NumChèque?: string;
  Modepaiement?: string;
  Partassuré?: number;
  MotifRemise?: string; // Ajout du champ MotifRemise
  Remise?: number; // Ajout du champ Remise
}

interface TotauxPharmacie {
  montantTotal: number;
  partAssurance: number;
  partAssure: number;
  montantRecu: number;
  resteAPayer: number;
  remise: number;
}

type Props = {
  show: boolean;
  onHide: () => void;
  codePrestation?: string;
  onPaiementSuccess?: () => void;
};

export default function PharmacieCaisseModal({
  show,
  onHide,
  codePrestation: initialCodePrestation,
  onPaiementSuccess,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  // Lignes de prescription écartées pour stock insuffisant (bouton « Intégrer au paiement »)
  const [lignesEcartees, setLignesEcartees] = useState<ILigneMedicament[]>([]);
  // Mode de gestion pharmacie du tenant : "simple" = vente libre sans
  // contrôle ni écriture de stock (paramétré dans /dashboard/parametres/pharmacie).
  const [modeSimple, setModeSimple] = useState(false);

  // États pour les données patient/consultation
  const [patient, setPatient] = useState<Patient>({});
  const [consultation, setConsultation] = useState<Consultation>({});
  const [prescription, setPrescription] = useState<Prescription>({});
  const [codePrestation, setCodePrestation] = useState(
    initialCodePrestation || "",
  );

  // États pour les médicaments et totaux
  const [lignesMedicaments, setLignesMedicaments] = useState<ILigneMedicament[]>([]);
  const [presetLines, setPresetLines] = useState<ILigneMedicament[] | undefined>(undefined);
  const [resetKey, setResetKey] = useState(0); // Clé pour réinitialiser TableMedicaments
  const [chargementFiche, setChargementFiche] = useState(false); // Skeleton pendant le chargement initial
  const [totaux, setTotaux] = useState<TotauxPharmacie>({
    montantTotal: 0,
    partAssurance: 0,
    partAssure: 0,
    montantRecu: 0,
    resteAPayer: 0,
    remise: 0,
  });
  // Accord global de l'assurance à répartir (incrémenté à chaque application)
  const [accordApplique, setAccordApplique] = useState<{ montant: number; seq: number } | undefined>(undefined);
  const [consultationTrouvee, setConsultationTrouvee] = useState(false); // État pour savoir si une consultation est trouvée

  // États pour le paiement
  const [modePaiement, setModePaiement] = useState("");
  const [montantEncaisse, setMontantEncaisse] = useState(0);

  // États pour la modal du reçu
  const [showRecuModal, setShowRecuModal] = useState(false);
  const [recuFacturation, setRecuFacturation] = useState<any>(null);
  const [recuLignes, setRecuLignes] = useState<any[]>([]);

  // Simulation utilisateur (à remplacer par l'utilisateur réel)
  const currentUser = localStorage.getItem("nom_utilisateur");

  const isObjectId = (value?: string) => typeof value === "string" && /^[a-f\\d]{24}$/i.test(value);

  const afficherRecuPharmacie = async (facturationId: string) => {
    try {
      // Utiliser la nouvelle API recu-pharmacie pour récupérer toutes les données
      const response = await fetch(`/api/recu-pharmacie/${facturationId}`);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Erreur lors du chargement du reçu pharmacie');
      }

      const data = await response.json();

      setRecuFacturation(data.facturation);
      setRecuLignes(data.lignes);
      setShowRecuModal(true);
    } catch (error) {
      console.error('Erreur lors du chargement du reçu:', error);
    }
  };

  // État pour le formulaire de paiement (remise + motif notamment)
  const [formData, setFormData] = useState<PrescriptionForm>({
    Montanttotal: 0,
    PartAssurance: 0,
    PartAssure: 0,
    Remise: 0,
    MotifRemise: "",
    Restapayer: 0,
  });

  // Fonction de validation selon la logique WLangage
  const validerPaiement = useCallback((): ValidationResult => {
    // 0. Vérifier que IdPatient existe
    if (!consultation.IdPatient && !consultation.patientId && !patient._id) {
      return {
        isValid: false,
        message: "Identifiant patient manquant. Veuillez recharger la consultation.",
        type: 'error'
      };
    }

    // 1. Vérifier qu'au moins une ligne est payée
    // Équivalent: nMoncompte = 0, POUR TOUTE LIGNE, SI COL_FActuré="Payé" ALORS nMoncompte++
    const lignesPayees = lignesMedicaments.filter(ligne => ligne.paye);

    if (lignesPayees.length === 0) {
      return {
        isValid: false,
        message: "Merci de régler une facture avant cette action",
        type: 'warning'
      };
    }

    // 2. Vérifier la remise et le motif
    // Équivalent: SI SAI_REMISE <> 0 ET SAI_Motif_remise="" ALORS
    if (totaux.remise > 0 && !(formData.MotifRemise || "").trim()) {
      return {
        isValid: false,
        message: "Veuillez saisir le motif de la remise",
        type: 'error'
      };
    }

    // 3. Vérifier le mode de paiement
    // Équivalent: SI COMBO_ModedePaiement="" ALORS
    if (!modePaiement || modePaiement.trim() === "") {
      return {
        isValid: false,
        message: "Veuillez ajouter le mode de paiement",
        type: 'error'
      };
    }

    /* // 4. Vérifications supplémentaires (basées sur la logique métier)
    // Vérifier que le montant encaissé est suffisant
    if (montantEncaisse < totaux.resteAPayer) {
      return {
        isValid: false,
        message: `Montant encaissé insuffisant. Il manque ${totaux.resteAPayer - montantEncaisse} FCFA`,
        type: 'error'
      };
    } */

    // 5. Vérifier qu'il y a des médicaments dans les lignes payées
    // En mode « simple », une ligne libre (sans médicament catalogue) est valide.
    const lignesPayeesAvecMedicaments = lignesPayees.filter(ligne =>
      modeSimple ? ligne.designation : ligne.medicamentId
    );
    if (lignesPayeesAvecMedicaments.length === 0) {
      return {
        isValid: false,
        message: "Aucun médicament valide dans les lignes payées",
        type: 'error'
      };
    }

    // Si toutes les validations passent
    return {
      isValid: true,
      message: `Validation réussie: ${lignesPayees.length} ligne(s) payée(s) pour un total de ${totaux.partAssure + totaux.partAssurance} FCFA`,
      type: 'info'
    };
  }, [lignesMedicaments, totaux, formData.MotifRemise, modePaiement, montantEncaisse, consultation, patient, modeSimple]);

  // Initialiser le code prestation si fourni
  useEffect(() => {
    if (show && initialCodePrestation) {
      setCodePrestation(initialCodePrestation);
    }
  }, [show, initialCodePrestation]);

  // Fermeture : purger le code et les lignes. Le chemin de validation appelle
  // onHide directement et court-circuite handleHide — sans ce reset, le code
  // périmé survivrait et InfoPatient remonterait avec l'ancien code à la
  // prochaine ouverture (double chargement ancien/nouveau en concurrence).
  useEffect(() => {
    if (show) return;
    setCodePrestation("");
    setPresetLines(undefined);
    setLignesMedicaments([]);
    setLignesEcartees([]);
  }, [show]);

  // Charger le mode de gestion pharmacie du tenant à l'ouverture
  useEffect(() => {
    if (!show) return;
    // Skeleton pendant le chargement initial quand la fiche s'ouvre avec un code
    setChargementFiche(Boolean(initialCodePrestation));
    // Stock frais à chaque ouverture (le cache est partagé pendant l'ouverture)
    stockMapRef.current = null;
    fetch("/api/pharmacie/parametres", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setModeSimple(d?.data?.pharmacieMode === "simple"))
      .catch(() => setModeSimple(false));
  }, [show]);

  // Mettre à jour le formulaire de paiement quand les totaux changent
  useEffect(() => {
    setFormData((prev) => ({
      ...prev,
      Montanttotal: Math.round(totaux.montantTotal || 0),
      PartAssurance: Math.round(totaux.partAssurance || 0),
      PartAssure: Math.round(totaux.partAssure || 0),
      Remise: Math.round(totaux.remise || 0),
      Restapayer: Math.round(totaux.resteAPayer || 0),
    }));
  }, [totaux]);

  // Stock du tenant chargé une seule fois par ouverture (Map IDMEDICAMENT → QteEnStock),
  // partagé entre le filtrage des lignes et le contrôle pré-paiement.
  const stockMapRef = useRef<Promise<Map<string, number>> | null>(null);
  const chargerStockMap = (): Promise<Map<string, number>> => {
    if (!stockMapRef.current) {
      stockMapRef.current = fetch("/api/stock")
        .then(async (r) => {
          const data = r.ok ? await r.json() : [];
          const map = new Map<string, number>();
          for (const s of Array.isArray(data) ? data : []) {
            if (s?.IDMEDICAMENT) map.set(String(s.IDMEDICAMENT), Number(s.QteEnStock) || 0);
          }
          return map;
        })
        .catch(() => new Map<string, number>());
    }
    return stockMapRef.current;
  };

  // Garde les lignes de prescription payables : statut < 3 et (mode « stock »
  // uniquement) médicament lié au catalogue + stock suffisant. En mode « simple »,
  // toutes les lignes non délivrées sont payables, y compris les saisies libres.
  // Les lignes déjà payées sont toujours gardées (leur quantité est déjà sortie du stock).
  const filtrerPrescriptionsEligibles = async (patientPrescriptions: any[]) => {
    const ruptures: string[] = [];
    // Lignes écartées uniquement pour stock insuffisant : elles peuvent être intégrées au paiement
    const ecartees: any[] = [];
    // Un seul appel /api/stock pour toutes les lignes (au lieu d'un appel par médicament)
    const stocks = modeSimple ? null : await chargerStockMap();
    const eligibles = (await Promise.all(
      patientPrescriptions.map(async (pp: any) => {
        if (pp.StatutPrescriptionMedecin >= 3) return null;
        const medicamentId = pp.medicament?.toString() || pp.IDMEDICAMENT || "";
        if (!modeSimple && !medicamentId) return null;
        if (pp.actePayeCaisse === "Payé") return pp;
        if (stocks) {
          const quantiteRequise = Number(pp.QteP) || 1;
          const dispo = stocks.get(medicamentId) || 0;
          if (dispo < quantiteRequise) {
            ruptures.push(`${pp.nomMedicament || "médicament"} (demandé ${quantiteRequise}, disponible ${dispo})`);
            ecartees.push(pp);
            return null;
          }
        }
        return pp;
      })
    )).filter(Boolean);
    return { eligibles, ruptures, ecartees, ignores: patientPrescriptions.length - eligibles.length };
  };

  const messageNonEligibles = (ruptures: string[], ignores: number) => {
    if (ruptures.length) return `Stock insuffisant, non ajouté au paiement : ${ruptures.join(" ; ")}`;
    return ignores > 0 ? `${ignores} médicament(s) non éligible(s) pour le paiement (déjà délivré ou sans médicament lié)` : null;
  };

  // Ligne écartée pour stock insuffisant, prête à être intégrée au paiement (stock négatif autorisé)
  const convertirLigneEcartee = (pp: any): ILigneMedicament => ({
    id: pp._id || Math.random().toString(36).substr(2, 9),
    medicamentId: pp.medicament?.toString() || pp.IDMEDICAMENT || "",
    designation: pp.nomMedicament || "",
    quantite: Number(pp.QteP) || 1,
    prixUnitaire: Math.round(Number(pp.prixUnitaire) || 0),
    total: Math.round(Number(pp.prixTotal) || 0),
    paye: false,
    refuse: ["Refuser", "OUI"].includes(pp.exclusionActe) || ["Refuser", "OUI"].includes(pp.ExclusionActae),
    partielle: pp.exclusionActe === "Partielle",
    dejaPaye: pp.actePayeCaisse === "Payé",
    partAssurance: Math.round(Number(pp.partAssurance) || 0),
    partAssure: Math.round(Number(pp.partAssure) || 0),
    DATE: new Date().toISOString().split('T')[0],
    reference: pp.reference || "",
    stockInsuffisant: true,
  });

  // Ajoute au tableau les lignes écartées pour stock insuffisant
  const integrerLignesEcartees = () => {
    const presentes = new Set((lignesMedicaments || []).map((l) => l.id));
    const aAjouter = lignesEcartees.filter((l) => !presentes.has(l.id));
    setPresetLines([...(lignesMedicaments || []), ...aAjouter]);
    setLignesEcartees([]);
    setInfoMessage(
      `${aAjouter.length} médicament(s) intégré(s) malgré le stock insuffisant. ` +
      `À l'encaissement, le stock deviendra négatif : la quantité manquante sera due au patient.`
    );
  };

  // Fonction pour charger les patientprescription liées à la prescription
  const loadPatientPrescriptions = useCallback(async (codePrestation: string, prescriptionId?: string) => {
    try {
      // Charger les patientprescription par Code prestation (param attendu: CodePrestation)
      let url = `/api/patientprescriptionFacture?CodePrestation=${encodeURIComponent(codePrestation)}`;
      if (prescriptionId) {
        url += `&IDPRESCRIPTION=${encodeURIComponent(prescriptionId)}`;
      }

      console.log("📡 Chargement des patientprescription:", url);
      const response = await fetch(url);

      if (response.ok) {
        const patientPrescriptions = await response.json();
        console.log("✅ Patientprescription reçues:", patientPrescriptions);

        if (Array.isArray(patientPrescriptions) && patientPrescriptions.length > 0) {
          // Filtrer les patientprescriptions selon les critères (statut < 3, stock suffisant)
          const { eligibles: lignesValidées, ruptures, ecartees, ignores } = await filtrerPrescriptionsEligibles(patientPrescriptions);
    setLignesEcartees(ecartees.map(convertirLigneEcartee));

          // Afficher quels médicaments ont été écartés (le message reste affiché si stock insuffisant)
          const message = messageNonEligibles(ruptures, ignores);
          if (message) {
            setInfoMessage(message);
            if (!ruptures.length) setTimeout(() => setInfoMessage(null), 5000);
          }

          if (lignesValidées.length === 0) {
            console.log("ℹ️ Aucun médicament valide trouvé pour le paiement à la caisse");
            if (!ruptures.length) setInfoMessage("Aucun médicament éligible pour le paiement (déjà payé ou sans médicament lié)");
            setPresetLines([]);
            setResetKey(prev => prev + 1);
            return;
          }

          // Convertir les patientprescription validées en ILigneMedicament
          const lignesConverties: ILigneMedicament[] = lignesValidées.map((pp: any) => ({
            id: pp._id || Math.random().toString(36).substr(2, 9),
            medicamentId: pp.medicament?.toString() || pp.IDMEDICAMENT || "",
            designation: pp.nomMedicament || "",
            quantite: Number(pp.QteP) || 1,
            posologie: pp.posologie || "",
            prixUnitaire: Math.round(Number(pp.prixUnitaire) || 0),
            total: Math.round(Number(pp.prixTotal) || 0),
            paye: pp.actePayeCaisse === "Payé" || false,
            refuse: ["Refuser", "OUI"].includes(pp.exclusionActe) || ["Refuser", "OUI"].includes(pp.ExclusionActae),
            partielle: pp.exclusionActe === "Partielle",
            dejaPaye: pp.actePayeCaisse === "Payé",
            partAssurance: Math.round(Number(pp.partAssurance) || 0),
            partAssure: Math.round(Number(pp.partAssure) || 0),
            DATE: pp.DatePres ? (typeof pp.DatePres === 'string' ? pp.DatePres : new Date(pp.DatePres).toISOString().split('T')[0]) : new Date().toISOString().split('T')[0],
            reference: pp.reference || "",
            payeLe: pp.payeLe ? (typeof pp.payeLe === 'string' ? pp.payeLe : new Date(pp.payeLe).toISOString().split('T')[0]) : undefined,
            payePar: pp.payePar || undefined,
            payeA: pp.heure || undefined,
          }));

          console.log("📋 Lignes converties:", lignesConverties);
          setPresetLines(lignesConverties);
          setResetKey(prev => prev + 1);
        } else {
          setPresetLines([]);
          setResetKey(prev => prev + 1);
        }
      } else {
        setPresetLines([]);
        setResetKey(prev => prev + 1);
      }
    } catch (error) {
      console.error("❌ Erreur lors du chargement des patientprescription:", error);
      setPresetLines([]);
      setResetKey(prev => prev + 1);
    }
  }, [modeSimple]);

  const handleCodePrestationChange = useCallback((code: string) => {
    setCodePrestation(code);
    // À la saisie du code, on remet tout à zéro côté pharmacie
    // et on attend qu'une prescription valide soit trouvée
    setLignesMedicaments([]);
    setLignesEcartees([]);
    setPresetLines(undefined);
    setMontantEncaisse(0);
    setModePaiement("");
    setTotaux({
      montantTotal: 0,
      partAssurance: 0,
      partAssure: 0,
      montantRecu: 0,
      resteAPayer: 0,
      remise: 0
    });
    setAccordApplique(undefined);
    setResetKey(prev => prev + 1);
  }, []);

  const handlePatientChange = useCallback((patientData: Patient) => {
    setPatient(patientData);
  }, []);

  const handleConsultationChange = useCallback(
    (consultationData: Consultation) => {
      setConsultation(consultationData);
    },
    [],
  );

  // Handler pour les changements de prescription (mis à jour)
  const handlePrescriptionChangeUpdated = useCallback(
    async (prescriptionData: Prescription) => {
      console.log("📋 Prescription reçue de InfoPatient:", prescriptionData);
      // Retirer les champs que nous ne devons pas conserver
      const {
        Ordonnerlannulation,
        AnnulationOrdonneLe,
        AnnulationOrdonnePar,
        Document,
        ExtensionF,
        ...sanitized
      } = prescriptionData as any;
      setPrescription(sanitized);

      if (sanitized.Modepaiement) {
        setModePaiement(sanitized.Modepaiement);
      }

      // Le chargement des patientprescriptions est maintenant géré par InfoPatient
      // via handlePatientPrescriptionsChange - plus besoin de charger manuellement ici
    },
    [],
  );

  // Handler pour les changements de patientprescriptions venant de InfoPatient.
  // C'est la fin de la chaîne de chargement initiale (code → consultation →
  // prescription → lignes → filtre stock) : le skeleton se ferme ici, y compris
  // sur les chemins d'erreur (resetForm notifie aussi un tableau vide).
  const handlePatientPrescriptionsChange = useCallback(async (patientPrescriptions: any[]) => {
    console.log("📋 Patientprescriptions reçues de InfoPatient:", patientPrescriptions);

    try {

    if (!Array.isArray(patientPrescriptions) || patientPrescriptions.length === 0) {
      console.log("ℹ️ Aucune patientprescription reçue - table vide");
      setPresetLines([]);
      setResetKey(prev => prev + 1);
      return;
    }

    // Filtrer les patientprescriptions selon les critères (statut < 3, stock suffisant)
    const { eligibles: lignesValidées, ruptures, ecartees, ignores } = await filtrerPrescriptionsEligibles(patientPrescriptions);
    setLignesEcartees(ecartees.map(convertirLigneEcartee));

    // Afficher quels médicaments ont été écartés (le message reste affiché si stock insuffisant)
    const message = messageNonEligibles(ruptures, ignores);
    if (message) {
      setInfoMessage(message);
      if (!ruptures.length) setTimeout(() => setInfoMessage(null), 5000);
    }

    if (lignesValidées.length === 0) {
      console.log("ℹ️ Aucun médicament valide trouvé pour le paiement à la caisse");
      if (!ruptures.length) setInfoMessage("Aucun médicament éligible pour le paiement (déjà payé ou sans médicament lié)");
      setPresetLines([]);
      setResetKey(prev => prev + 1);
      return;
    }

    // Convertir les patientprescriptions validées en ILigneMedicament
    const lignesConverties: ILigneMedicament[] = lignesValidées.map((pp: any) => ({
      id: pp._id || Math.random().toString(36).substr(2, 9),
      medicamentId: pp.medicament?.toString() || pp.IDMEDICAMENT || "",
      designation: pp.nomMedicament || "",
      quantite: Number(pp.QteP) || 1,
      prixUnitaire: Math.round(Number(pp.prixUnitaire) || 0),
      total: Math.round(Number(pp.prixTotal) || 0),
      paye: pp.actePayeCaisse === "Payé" || false,
      refuse: ["Refuser", "OUI"].includes(pp.exclusionActe) || ["Refuser", "OUI"].includes(pp.ExclusionActae),
      partielle: pp.exclusionActe === "Partielle",
      dejaPaye: pp.actePayeCaisse === "Payé",
      partAssurance: Math.round(Number(pp.partAssurance) || 0),
      partAssure: Math.round(Number(pp.partAssure) || 0),
      DATE: new Date().toISOString().split('T')[0], // Toujours la date du jour par défaut
      reference: pp.reference || "",
      payeLe: pp.payeLe ? (typeof pp.payeLe === 'string' ? pp.payeLe : new Date(pp.payeLe).toISOString().split('T')[0]) : undefined,
      payePar: pp.payePar || undefined,
      payeA: pp.heure || undefined,
    }));

    console.log("📋 Lignes converties:", lignesConverties);
    setPresetLines(lignesConverties);
    setResetKey(prev => prev + 1);
    } finally {
      setChargementFiche(false);
    }
  }, [setInfoMessage, modeSimple]);

  const handleTotauxChange = useCallback((newTotaux: {
    montantTotal: number;
    partAssurance: number;
    partAssure: number;
    montantRecu: number;
    resteAPayer: number;
  }) => {
    setTotaux(prev => ({
      ...prev,
      montantTotal: newTotaux.montantTotal,
      partAssurance: newTotaux.partAssurance,
      partAssure: newTotaux.partAssure,
      resteAPayer: newTotaux.resteAPayer
    }));
  }, []);

  const handleLignesChange = useCallback((lignes: ILigneMedicament[]) => {
    setLignesMedicaments(lignes);
  }, []);

  const handleFormDataChange = useCallback((newFormData: PrescriptionForm | ((prev: PrescriptionForm) => PrescriptionForm)) => {
    if (typeof newFormData === 'function') {
      setFormData(newFormData);
    } else {
      setFormData(newFormData);
      // Mettre à jour les totaux si la remise change
      if (newFormData.Remise !== totaux.remise) {
        setTotaux(prev => ({ ...prev, remise: newFormData.Remise || 0 }));
      }
    }
  }, [totaux.remise]);

  const handleMontantEncaisseChange = useCallback((value: number) => {
    setMontantEncaisse(value);
  }, []);

  const handlePaiementValide = useCallback(async (): Promise<{ facturationId: string; prescriptionId: string }> => {
    const gsUtilisateur = currentUser;
    const now = new Date();

    const toTimeHHMMSS = (d: Date) => d.toTimeString().slice(0, 8);

    const fetchJson = async <T,>(url: string, init?: RequestInit): Promise<T> => {
      const res = await fetch(url, init);
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const msg = (data && (data.error || data.message)) ? (data.error || data.message) : `HTTP ${res.status}`;
        throw new Error(msg);
      }
      return data as T;
    };

    const isModification = Boolean(prescription?._id);
    const patientId = patient._id || "";

    const medicamentsDesLignes = await fetchMedicamentsByIds((lignesMedicaments || []).map((l) => l.medicamentId));
    const enUnites = (ligne: ILigneMedicament) => {
      const qteParCond = medicamentsDesLignes.find((m) => m._id === ligne.medicamentId)?.QteParConditionnement || 1;
      return ligne.modeVente === "BOITE" ? Number(ligne.quantite) * qteParCond : Number(ligne.quantite);
    };

    // Sortie déjà enregistrée pour cette ligne (même prescription, même patient, même médicament)
    const getSortiesForLine = async (ligne: ILigneMedicament, idPrescription: string) => {
      if (!idPrescription) return [];
      const chercher = async (critere: "IDMEDICAMENT" | "reference", valeur: string) => {
        const qs = new URLSearchParams();
        qs.set("IDPRESCRIPTION", idPrescription);
        if (patientId) qs.set("Patient", patientId);
        qs.set(critere, valeur);
        return await fetchJson<any[]>(`/api/sortiestock?${qs.toString()}`);
      };
      const reference = (ligne.reference || "").trim();
      const parId = ligne.medicamentId ? await chercher("IDMEDICAMENT", ligne.medicamentId) : [];
      if (parId?.length) return parId;
      // Ventes enregistrées avant la correction : sans IDMEDICAMENT, retrouvées par référence
      const parRef = reference ? await chercher("reference", reference) : [];
      return (parRef || []).filter((s: any) => !s.IDMEDICAMENT);
    };

    // 0) Contrôle du stock AVANT toute écriture : sinon la facture serait créée
    //    sans sortie de stock. Inopérant en mode « simple » (pas de stock géré).
    if (!modeSimple) {
      // Stock potentiellement modifié depuis l'ouverture : on le recharge frais
      // pour ce contrôle (le serveur reste le garde-fou via STOCK_INSUFFISANT).
      stockMapRef.current = null;
      const besoinParMed = new Map<string, { designation: string; besoin: number }>();
      // Les lignes « intégrées » malgré un stock insuffisant ne sont pas contrôlées (stock négatif autorisé)
      // Sorties existantes recherchées en parallèle (une requête par ligne)
      await Promise.all(
        (lignesMedicaments || [])
          .filter((l) => l.paye && l.medicamentId && !l.stockInsuffisant)
          .map(async (ligne) => {
            const sorties = await getSortiesForLine(ligne, prescription?._id || "");
            const dejaSorti = Number(sorties?.[0]?.Quantite) || 0;
            const cur = besoinParMed.get(ligne.medicamentId) || { designation: ligne.designation, besoin: 0 };
            cur.besoin += enUnites(ligne) - dejaSorti;
            besoinParMed.set(ligne.medicamentId, cur);
          })
      );
      const stocks = await chargerStockMap();
      const manquants: string[] = [];
      for (const [idMed, { designation, besoin }] of besoinParMed) {
        if (besoin <= 0) continue;
        const dispo = stocks.get(idMed) || 0;
        if (dispo < besoin) manquants.push(`${designation} (disponible ${dispo}, demandé ${besoin})`);
      }
      if (manquants.length) {
        throw new Error(`Stock insuffisant : ${manquants.join(" ; ")}. Aucun paiement n'a été enregistré.`);
      }
    }

    // 1) Ajouter ou modifier la prescription (selon nMonid = 0 ou non)
    // Calculer TotalapayerPatient et Restapayer selon la logique WLangage
    let totalAPayerPatient = Math.round(Math.max(0, totaux.partAssure - (totaux.remise || 0)));
    let restapayer = 0;
    let montantEncaisseFinal = Math.round(montantEncaisse || 0);

    // SI montantEncaisse = TotalapayerPatient ALORS Restapayer = 0
    if (montantEncaisse >= totalAPayerPatient) {
      restapayer = 0;
      montantEncaisseFinal = totalAPayerPatient; // Limiter au montant exact
    }
    // SI montantEncaisse > TotalapayerPatient ALORS Restapayer = 0 et montantEncaisse = TotalapayerPatient
    else if (montantEncaisse > totalAPayerPatient) {
      restapayer = 0;
      montantEncaisseFinal = totalAPayerPatient; // Limiter au montant exact
    }
    // SI montantEncaisse < TotalapayerPatient ALORS Restapayer = TotalapayerPatient - montantEncaisse
    else {
      restapayer = Math.round(totalAPayerPatient - montantEncaisse);
    }

    let prescriptionPayload: any = {
      StatuPrescriptionMedecin: 3,
      FacturéPar: gsUtilisateur,
      Payele: now.toISOString(),
      Heure: toTimeHHMMSS(now),
      Payéoupas: true,
      PatientP: patient.Nom || "",
      IdPatient: consultation.IdPatient || consultation.patientId || patient._id || "",
      Numcarte: consultation.NumBon || "",
      NumBon: consultation.NumBon || "",
      Designation: "PHARMACIE",
      DatePres: consultation.DatePres || now,
      Rclinique: "",
      Montanttotal: Math.round(totaux.montantTotal || 0),
      PartAssuranceP: Math.round(totaux.partAssurance || 0),
      Partassure: Math.round(totaux.partAssure || 0),
      // Accord partiel : montant réellement accordé quand des parts ont été saisies manuellement
      MontantAccordeAssurance: (accordApplique !== undefined || (lignesMedicaments || []).some(l => l.partielle))
        ? Math.round(totaux.partAssurance || 0)
        : undefined,
      MontantRecu: Math.round(montantEncaisseFinal || 0),
      Assurance: consultation.assurance || "",
      Taux: consultation.tauxAssurance || 0,
      REMISE: Math.round(totaux.remise || 0),
      MotifRemise: (formData.MotifRemise || "").trim(),
      TotalapayerPatient: totalAPayerPatient,
      Restapayer: restapayer,
      CodePrestation: codePrestation,
      IDpriseCharge: "",
      IDMEDECIN: consultation.IDMEDECIN || "",
      NomMed: consultation.Medecin || "",
      StatutPaiement: "Facture payée",
      Modepaiement: modePaiement,
      IDASSURANCE: consultation.IDASSURANCE || "",
      IDSOCIETEASSURANCE: consultation.IDSOCIETEASSURANCE || "",
      SOCIETE_PATIENT: consultation.SOCIETE_PATIENT || ""
    };
    // S'assurer que les champs interdits ne sont jamais envoyés
    delete prescriptionPayload.Ordonnerlannulation;
    delete prescriptionPayload.AnnulationOrdonneLe;
    delete prescriptionPayload.AnnulationOrdonnePar;
    delete prescriptionPayload.Document;
    delete prescriptionPayload.ExtensionF;

    let prescriptionId = "";
    if (isModification && prescription._id) {
      const updated = await fetchJson<{ success: boolean; data?: any }>(`/api/prescription/${prescription._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(prescriptionPayload),
      });
      prescriptionId = updated?.data?._id || prescription._id;
    } else {
      const created = await fetchJson<{ success: boolean; data?: any }>(`/api/prescription`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(prescriptionPayload),
      });
      prescriptionId = created?.data?._id;
    }

    if (!prescriptionId) {
      throw new Error("Impossible de déterminer l'ID de prescription");
    }

    // 2) Ajouter une nouvelle facture (toujours)
    const facturePayload: any = {
      IDPRESCRIPTION: prescriptionId,
      StatuPrescriptionMedecin: 3,
      FacturéPar: gsUtilisateur,
      DateModif: now,
      DateFacturation: now,
      Heure_Facturation: toTimeHHMMSS(now),
      Payéoupas: true,
      PatientP: patient.Nom + " " + patient.Prenoms || "",
      IdPatient: consultation.IdPatient || consultation.patientId || patient._id || "",
      Code_dossier: consultation.Code_dossier || "",
      IDPARTIENT: patient._id || "",
      Numcarte: consultation.NumBon || "",
      NumBon: consultation.NumBon || "",
      Designationtypeacte: "PHARMACIE",
      IDSOCIETEASSURANCE: consultation.IDSOCIETEASSURANCE || "",
      SOCIETE_PATIENT: consultation.SOCIETE_PATIENT || "",
      // Champs supplémentaires selon la logique WLangage
      CodePrestation: codePrestation,
      NomMed: consultation.Medecin || "",
      DatePres: consultation.DatePres || now,
      SaisiPar: gsUtilisateur,
      Rclinique: "",
      Montanttotal: Math.round(totaux.montantTotal || 0),
      MontantRecu: Math.round(montantEncaisseFinal || 0),
      reduction: Math.round(totaux.remise || 0),
      MotifRemise: (formData.MotifRemise || "").trim(),
      Restapayer: restapayer,
      TotalapayerPatient: totalAPayerPatient,
      PartAssuranceP: Math.round(totaux.partAssurance || 0),
      Partassure: Math.round(totaux.partAssure || 0),
      PartAssuranceAccordee: (accordApplique !== undefined || (lignesMedicaments || []).some(l => l.partielle))
        ? Math.round(totaux.partAssurance || 0)
        : undefined,
      Taux: consultation.tauxAssurance || 0,
      Assurance: consultation.assurance || "",
      IDASSURANCE: consultation.IDASSURANCE || "",
      IDMEDECIN: consultation.IDMEDECIN || "",
      StatutFacture: false, // Toujours false à la création, la logique de validation se fait au niveau de la prescription
      Modepaiement: modePaiement,
      StatutPaiement: "Facture payée",
      typefacture: "PHARMACIE"
    };

    const factureCreated = await fetchJson<{ success: boolean; data?: any }>(`/api/facturation`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(facturePayload),
    });
    const facturationId = factureCreated?.data?._id;
    if (!facturationId) {
      throw new Error("Impossible de déterminer l'ID de facturation");
    }

    // 3) Charger l'état actuel des lignes en base (pour savoir si on modifie ou on ajoute)
    const existingLines = await fetchJson<any[]>(
      `/api/patientprescriptionFacture?IDPRESCRIPTION=${encodeURIComponent(prescriptionId)}&CodePrestation=${encodeURIComponent(codePrestation)}`,
    );
    const existingById = new Map<string, any>();
    for (const l of existingLines || []) {
      if (l?._id) existingById.set(String(l._id), l);
    }

    // 4) Appliquer les procédures ligne par ligne (Payé / Non Payé)
    // Mode « stock » : une ligne doit être liée à un médicament du catalogue.
    // Mode « simple » : une désignation saisie librement suffit (medicament vide).
    const lignesValides = (lignesMedicaments || []).filter(
      (l) => l.designation && (modeSimple || l.medicamentId)
    );

    for (const ligne of lignesValides) {
      const lineDate = ligne.DATE ? new Date(ligne.DATE) : now;
      const exclusionActe = ligne.refuse ? "Refuser" : ligne.partielle ? "Partielle" : "Accepter";

      const commonPayload: any = {
        IDPRESCRIPTION: prescriptionId,
        PatientP: patient.Nom || "",
        IdPatient: consultation.IdPatient || consultation.patientId || patient._id || "",
        reference: (ligne.reference || "").trim(),
        IDPARTIENT: patient._id || "",
        QteP: Number(ligne.quantite) || 1,
        QteConditionnement: ligne.modeVente === "BOITE" ? Number(ligne.quantite) : undefined,
        ModeVente: ligne.modeVente || "DETAIL",
        posologie: (ligne.posologie || "").trim(),
        DatePres: lineDate,
        heureFacturation: toTimeHHMMSS(now),
        prixUnitaire: Math.round(Number(ligne.prixUnitaire) || 0),
        prixTotal: Math.round(Number(ligne.total) || 0),
        nomMedicament: ligne.designation || "",
        partAssurance: Math.round(Number(ligne.partAssurance) || 0),
        partAssure: Math.round(Number(ligne.partAssure) || 0),
        CodePrestation: codePrestation,
        medicament: ligne.medicamentId,
        exclusionActe,
        IDSOCIETEASSURANCE: consultation.IDSOCIETEASSURANCE || "",
        SOCIETE_PATIENT: consultation.SOCIETE_PATIENT || "",
        //infos medecin et assurance
        IDMEDECIN: consultation.IDMEDECIN || "",
        NomMed: consultation.Medecin || "",
        IDASSURANCE: consultation.IDASSURANCE || "",
      };

      // Ligne en saisie libre (mode « simple ») : pas de lien catalogue à envoyer
      if (!commonPayload.medicament) delete commonPayload.medicament;

      const payloadPayee = {
        ...commonPayload,
        StatutPrescriptionMedecin: 3,
        actePayeCaisse: "Payé",
        payeLe: now,
        payePar: gsUtilisateur,
        datePaiement: now,
        heure: toTimeHHMMSS(now),
        facturation: facturationId,
      };

      const payloadNonPayee = {
        ...commonPayload,
        StatutPrescriptionMedecin: 1,
        actePayeCaisse: "Non Payé",
        payeLe: null,
        payePar: "",
        datePaiement: null,
        heure: "",
        facturation: null,
      };

      const shouldUpdate = ligne.id && existingById.has(String(ligne.id));
      const payload = ligne.paye ? payloadPayee : payloadNonPayee;

      if (shouldUpdate) {
        await fetchJson(`/api/patientprescriptionFacture/${ligne.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        // Important: ne jamais forcer un _id non ObjectId (sinon CastError côté Mongo)
        await fetchJson(`/api/patientprescriptionFacture`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }
    }

    // 5) Stock : le serveur convertit boîte/détail en unités, décrémente le stock de façon
    //    atomique (refus si insuffisant) et remet la quantité en stock quand on annule.
    //    Toute l'étape est ignorée en mode « simple » (aucune sortie de stock).
    // 5.a) Lignes Payé => création ou mise à jour de la sortie (le serveur applique l'écart)
    const lignesPayees = modeSimple ? [] : lignesValides.filter((l) => l.paye);
    for (const ligne of lignesPayees) {
      const sortiesExistantes = await getSortiesForLine(ligne, prescriptionId);

      const sortieStockData: any = {
        DateSortie: now,
        Reference: (ligne.reference || "").trim(),
        IDMEDICAMENT: ligne.medicamentId,
        Quantite: Number(ligne.quantite) || 0,
        ModeVente: ligne.modeVente || "DETAIL",
        Prix_unitaire: Math.round(Number(ligne.prixUnitaire) || 0),
        Prix_TotalS: Math.round(Number(ligne.total) || 0),
        Motif: "Vente",
        Observations: "",
        SaisiPar: gsUtilisateur,
        SaisiLe: now,
        ArticleS: ligne.designation,
        Prescription: prescriptionId,
        Patient: patientId || null,
        // Ligne intégrée malgré un stock insuffisant : le serveur autorise le stock négatif
        StockNegatifAutorise: ligne.stockInsuffisant === true,
      };

      if (sortiesExistantes && sortiesExistantes.length > 0) {
        await fetchJson(`/api/sortiestock/${sortiesExistantes[0]._id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sortieStockData),
        });
      } else {
        await fetchJson(`/api/sortiestock`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sortieStockData),
        });
      }
    }

    // 5.b) Lignes Non Payé => si une sortie existe, la supprimer (le serveur remet la quantité en stock)
    const lignesNonPayees = modeSimple ? [] : lignesValides.filter((l) => !l.paye);
    for (const ligne of lignesNonPayees) {
      const sortiesExistantes = await getSortiesForLine(ligne, prescriptionId);
      if (!sortiesExistantes || sortiesExistantes.length === 0) continue;
      await fetchJson(`/api/sortiestock/${sortiesExistantes[0]._id}`, { method: "DELETE" });
    }

    return { facturationId, prescriptionId };
  }, [currentUser, prescription, patient, consultation, totaux, montantEncaisse, formData.MotifRemise, modePaiement, codePrestation, lignesMedicaments, modeSimple, accordApplique]);

  const handleValiderPaiement = useCallback(async (): Promise<{ success: boolean; message?: string }> => {
    if (!codePrestation) {
      const msg = "Veuillez d'abord saisir un N° de prestation";
      setErrorMessage(msg);
      return { success: false, message: msg };
    }

    // Utiliser la fonction de validation
    const validation = validerPaiement();

    if (!validation.isValid) {
      setErrorMessage(validation.message);
      return { success: false, message: validation.message };
    }

    try {
      const { facturationId, prescriptionId } = await handlePaiementValide();
      console.log("✅ Paiement terminé. Prescription:", prescriptionId, "Facturation:", facturationId);
      afficherRecuPharmacie(facturationId);
      onPaiementSuccess?.();
      return { success: true };
    } catch (e: any) {
      const msg = e?.message || "Erreur lors du traitement du paiement";
      setErrorMessage(msg);
      return { success: false, message: msg };
    }
  }, [codePrestation, validerPaiement, handlePaiementValide, onPaiementSuccess]);

  const handleHide = useCallback(() => {
    // Réinitialiser les états à la fermeture
    setCodePrestation("");
    setLignesEcartees([]);
    setPatient({});
    setConsultation({});
    setPrescription({});
    setLignesMedicaments([]);
    setMontantEncaisse(0);
    setModePaiement("");
    setTotaux({
      montantTotal: 0,
      partAssurance: 0,
      partAssure: 0,
      montantRecu: 0,
      resteAPayer: 0,
      remise: 0,
    });
    setAccordApplique(undefined);
    setErrorMessage(null);
    onHide();
  }, [onHide]);

  return (
    <>
      <Modal 
 show={show} 
 onHide={handleHide} 
 fullscreen={true}
 centered backdrop="static" keyboard={false}>
        <Modal.Header closeButton className="bg-primary text-white">
          <Modal.Title className="fs-4 fw-bold">
            <i className="bi bi-cash-stack me-2"></i>
            CAISSE PHARMACIE
          </Modal.Title>
        </Modal.Header>

        <Modal.Body className="p-0 position-relative">
          {/* Skeleton shimmer pendant le chargement initial (les composants
              restent montés en dessous et poursuivent leurs requêtes) */}
          {chargementFiche && <FicheChargement />}
          {errorMessage && (
            <Alert
              variant="danger"
              onClose={() => setErrorMessage(null)}
              dismissible
              className="m-3"
            >
              {errorMessage}
            </Alert>
          )}

          {infoMessage && (
            <Alert
              variant="info"
              onClose={() => setInfoMessage(null)}
              dismissible
              className="m-3"
            >
              <div className="d-flex flex-wrap align-items-center gap-2">
                <span className="flex-grow-1">{infoMessage}</span>
                {lignesEcartees.length > 0 && (
                  <Button
                    size="sm"
                    variant="warning"
                    onClick={integrerLignesEcartees}
                    title="Ajouter ces médicaments au tableau à facturer ; le stock deviendra négatif à l'encaissement"
                  >
                    <i className="bi bi-plus-circle me-1"></i>
                    Intégrer au paiement ({lignesEcartees.length})
                  </Button>
                )}
              </div>
            </Alert>
          )}

          <Row className="g-0 h-100">
            {/* Colonne de gauche : Informations patient */}
            <Col lg={4} xl={3} className="border-end bg-light">
              <div className="p-3">
                <InfoPatient
                  onPatientChange={handlePatientChange}
                  onConsultationChange={handleConsultationChange}
                  onPrescriptionChange={handlePrescriptionChangeUpdated}
                  onCodePrestationChange={handleCodePrestationChange}
                  onPatientPrescriptionsChange={handlePatientPrescriptionsChange}
                  initialCodePrestation={codePrestation}
                />
              </div>
            </Col>

            {/* Colonne de droite : Médicaments et paiement */}
            <Col lg={8} xl={9} className="d-flex flex-column">
              <div className="flex-grow-1 overflow-auto">
                {/* Tableau des médicaments */}
                <Card className="shadow-sm border-0 h-100">
                  <Card.Header className="bg-primary text-white py-3">
                    <h5 className="mb-0">
                      <i className="bi bi-capsule me-2"></i>
                      Médicaments Prescrits
                    </h5>
                  </Card.Header>
                  <Card.Body className="p-3">
                    <div style={{ maxHeight: "calc(100vh - 400px)", overflow: "auto" }}>
                      <TableMedicaments
                        onLignesChange={handleLignesChange}
                        tauxAssurance={consultation.tauxAssurance || 0}
                        onTotauxChange={handleTotauxChange}
                        remise={totaux.remise}
                        presetLines={presetLines}
                        externalResetKey={resetKey}
                        modeSimple={modeSimple}
                        accordAppliquer={accordApplique}
                      />
                    </div>
                  </Card.Body>
                </Card>
              </div>

              {/* Section paiement fixe en bas */}
              <div className="border-top bg-white p-3">
                <ModePaiement
                  formData={formData}
                  setFormData={handleFormDataChange}
                  modePaiement={modePaiement}
                  setModePaiement={setModePaiement}
                  montantEncaisse={montantEncaisse}
                  setMontantEncaisse={handleMontantEncaisseChange}
                  totaux={totaux}
                  patientId={consultation.IdPatient || consultation.patientId || patient._id || ""}
                  onAccord={(montant) => setAccordApplique(prev => ({ montant, seq: (prev?.seq || 0) + 1 }))}
                />

                {/* Bouton de validation */}
                <ValidationPaiement onValidate={handleValiderPaiement} onHide={onHide} />
              </div>
            </Col>
          </Row>
        </Modal.Body>

        <Modal.Footer>
          <Button variant="secondary" onClick={onHide}>
            Annuler
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Modal pour afficher le reçu pharmacie */}
      <Modal
 show={showRecuModal}
 onHide={() => {
 setShowRecuModal(false);
 setRecuFacturation(null);
 setRecuLignes([]);
 }}
 size="xl"
 centered
 fullscreen="lg-down" backdrop="static" keyboard={false}>
        <Modal.Header closeButton>
          <Modal.Title>Reçu de pharmacie</Modal.Title>
        </Modal.Header>
        <Modal.Body style={{ minHeight: '80vh' }}>
          {recuFacturation && (
            <RecuPharmaciePrint
              facturation={recuFacturation}
              lignes={recuLignes}
            />
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => {
            setShowRecuModal(false);
            setRecuFacturation(null);
            setRecuLignes([]);
            onHide(); // Fermer aussi la modal principale
          }}>
            Fermer
          </Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}

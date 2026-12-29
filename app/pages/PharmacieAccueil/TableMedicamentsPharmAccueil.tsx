"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { Table, Form, Button, InputGroup, Row, Col, Alert } from "react-bootstrap";

import { fetchMedicamentsEnStock, searchMedicaments } from "@/components/MedicamentSearchSelect";
import { repartirAccordProrata } from "@/lib/accordAssurance";
import FloatingDropdown from "@/components/FloatingDropdown";
// Type pour un médicament
export interface IMedicament {
  _id: string;
  Designation: string;
  Reference?: string;
  CodeBarre?: string;
  PrixVente?: number;
  StockDisponible?: number;
  // ... autres champs si nécessaire
}

// Type pour une ligne de médicament
export interface ILigneMedicament {
  id: string;
  medicamentId: string;
  designation: string;
  quantite: number;
  prixUnitaire: number;
  total: number;
  refuse: boolean;
  partAssurance: number;
  partAssure: number;
  DatePres?: string; // Ajout du champ DatePres
  DATE?: string; // Ajout du champ DATE
  reference?: string; // Ajout du champ reference
  Exclus?: string; // Ajout du champ Exclus
  StatuPrescriptionMedecin?: number; // Ajout du champ StatuPrescriptionMedecin
  posologie?: string; // Ajout du champ posologie
}

// Composant de sélection de médicament avec recherche
interface MedicamentSelectProps {
  selectedId: string;
  selectedLabel?: string; // Désignation de la ligne (le catalogue n'est plus chargé en entier)
  stockParId: Map<string, number>;
  onSelect: (medicament: IMedicament) => void;
  disabled?: boolean; // Ajout de la propriété disabled
}

function MedicamentSelect({ selectedId, selectedLabel = "", stockParId, onSelect, disabled = false }: MedicamentSelectProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [filteredMedicaments, setFilteredMedicaments] = useState<IMedicament[]>([]);

  // Recherche serveur (50 résultats, insensible aux accents) avec anti-rebond
  useEffect(() => {
    if (!showDropdown) return;
    let annule = false;
    const timer = setTimeout(async () => {
      try {
        const { items } = await searchMedicaments(searchTerm, 50);
        if (!annule) {
          setFilteredMedicaments(items.map((m) => ({
            ...(m as unknown as IMedicament),
            StockDisponible: stockParId.get(String(m._id)),
          })));
        }
      } catch {
        if (!annule) setFilteredMedicaments([]);
      }
    }, 250);
    return () => { annule = true; clearTimeout(timer); };
  }, [searchTerm, showDropdown, stockParId]);

  // Calculer la position du dropdown

  // Fermer le dropdown si on clique à l'extérieur
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node) &&
          inputRef.current && !inputRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelect = (medicament: IMedicament) => {
    onSelect(medicament);
    setSearchTerm("");
    setShowDropdown(false);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
    setShowDropdown(true);
  };

  const selectedMedicament = selectedId ? { Designation: selectedLabel } : undefined;

  // Si le composant est désactivé, afficher simplement le médicament sélectionné en lecture seule
  if (disabled) {
    const displayValue = selectedMedicament ? selectedMedicament.Designation || "" : "";
    return (
      <Form.Control
        value={displayValue}
        readOnly
        disabled
        style={{ fontSize: '13px' }}
        title="Ligne verrouillée - statut prescription = 3"
      />
    );
  }

  return (
    <div style={{ position: 'relative' }}>
      <Form.Control
        ref={inputRef}
        type="text"
        size="sm"
        placeholder="Rechercher un médicament..."
        value={searchTerm || (selectedMedicament?.Designation || "")}
        onChange={handleInputChange}
        onFocus={() => setShowDropdown(true)}
        style={{ fontSize: '13px' }}
        disabled={disabled}
      />
      {showDropdown && (
                <FloatingDropdown
                    anchorRef={inputRef}
                    open={showDropdown}
                    innerRef={dropdownRef}
                    maxHeight={200}
                >
          {filteredMedicaments.length === 0 ? (
            <div style={{ padding: '8px', color: '#6c757d', fontSize: '13px' }}>
              Aucun médicament trouvé
            </div>
          ) : (
            filteredMedicaments.map((medicament) => (
              <div
                key={medicament._id}
                onClick={() => handleSelect(medicament)}
                style={{
                  padding: '8px',
                  cursor: 'pointer',
                  fontSize: '13px',
                  borderBottom: '1px solid #f8f9fa',
                  backgroundColor: medicament._id === selectedId ? '#e3f2fd' : 'white'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#f8f9fa';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = medicament._id === selectedId ? '#e3f2fd' : 'white';
                }}
              >
                <div>
                  <strong>{medicament.Designation}</strong>
                </div>
                {medicament.Reference && (
                  <div style={{ fontSize: '11px', color: '#6c757d' }}>
                    📋 {medicament.Reference}
                  </div>
                )}
                {medicament.StockDisponible !== undefined && (
                  <div style={{ fontSize: '11px', color: '#007bff' }}>
                    📦 Stock: {medicament.StockDisponible}
                  </div>
                )}
                {medicament.PrixVente && (
                  <div style={{ fontSize: '11px', color: '#28a745' }}>
                    💰 {toInt(medicament.PrixVente).toLocaleString()} FCFA
                  </div>
                )}
              </div>
            ))
          )}
        </FloatingDropdown>
      )}
    </div>
  );
}

// Fonction utilitaire pour générer un ID unique
function generateLineId(): string {
  return Math.random().toString(36).substr(2, 9);
}

// Tous les montants doivent être des entiers
const toInt = (n: number) => Math.round(n || 0);

// Fonction pour créer une nouvelle ligne vide
function emptyLigne(medicament?: IMedicament): ILigneMedicament {
  const prixVente = toInt(medicament?.PrixVente || 0);
  return {
    id: generateLineId(),
    medicamentId: medicament?._id || "",
    designation: medicament?.Designation || "",
    quantite: 1,
    prixUnitaire: prixVente,
    total: prixVente,
    refuse: false,
    partAssurance: 0,
    partAssure: prixVente,
    DATE: new Date().toISOString().split('T')[0], // Date du jour par défaut
    reference: medicament?.Reference || "", // Ajouter la référence du médicament
    Exclus: "", // Ajouter le champ Exclus
    StatuPrescriptionMedecin: 0, // Ajouter le champ StatuPrescriptionMedecin
    posologie: "" // Ajouter le champ posologie
  };
}

type Props = {
  medicaments?: IMedicament[];
  onLignesChange?: (lignes: ILigneMedicament[]) => void;
  tauxAssurance?: number;
  onTotauxChange?: (totaux: {
    montantTotal: number;
    partAssurance: number;
    partAssure: number;
    resteAPayer: number;
  }) => void;
  remise?: number;
  presetLines?: ILigneMedicament[]; // Lignes pré-remplies depuis patientprescription
  externalResetKey?: number; // Clé pour réinitialiser les lignes
  /** Accord global de l'assurance à répartir au prorata (déclenché quand `seq` change). */
  accordAppliquer?: { montant: number; seq: number };
};

export default function TableMedicamentsPharmAccueil({ onLignesChange, tauxAssurance = 0, onTotauxChange, remise = 0, presetLines, externalResetKey = 0, accordAppliquer }: Props) {
  const [lignes, setLignes] = useState<ILigneMedicament[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [currentUser] = useState("Utilisateur"); // Simuler gsUtilisateur
  const [medicamentsEnStock, setMedicamentsEnStock] = useState<IMedicament[]>([]);
  const stockParId = React.useMemo(
    () => new Map(medicamentsEnStock.map((m) => [String(m._id), m.StockDisponible || 0])),
    [medicamentsEnStock]
  );

  // Charger les lignes pré-remplies quand elles changent
  useEffect(() => {
    if (presetLines && presetLines.length > 0) {
      console.log("📋 Chargement des lignes pré-remplies:", presetLines);
      
      // Debug: afficher les dates reçues
      presetLines.forEach((ligne, index: number) => {
        console.log(`📅 Ligne ${index + 1} reçue - DatePres:`, ligne.DatePres, "DATE:", ligne.DATE, "Valeur affichée:", ligne.DatePres || ligne.DATE || "");
      });
      
      setLignes(presetLines);
    } else if (externalResetKey > 0 && presetLines === undefined) {
      // Réinitialiser si externalResetKey change et presetLines est undefined
      setLignes([]);
    }
  }, [presetLines, externalResetKey]);

  // Accord global de l'assurance : réparti au prorata sur les lignes
  // couvertes (hors exclusions et lignes verrouillées déjà facturées).
  const accordSeqRef = useRef(0);
  useEffect(() => {
    if (!accordAppliquer || accordAppliquer.seq === accordSeqRef.current) return;
    accordSeqRef.current = accordAppliquer.seq;
    setLignes(prev => {
      const eligibles = prev.filter(l => l.Exclus !== "OUI" && l.Exclus !== "Refuser" && l.StatuPrescriptionMedecin !== 3);
      const parts = repartirAccordProrata(accordAppliquer.montant, eligibles.map(l => l.quantite * l.prixUnitaire));
      const partsParId = new Map(eligibles.map((l, i) => [l.id, parts[i]]));
      return prev.map(l => {
        const part = partsParId.get(l.id);
        if (part === undefined) return l;
        const prixTotal = toInt(l.quantite * l.prixUnitaire);
        return { ...l, Exclus: "Partielle", partAssurance: part, partAssure: toInt(prixTotal - part) };
      });
    });
  }, [accordAppliquer]);

  // Charger les médicaments en stock au montage du composant (uniquement ceux qui ont du stock)
  useEffect(() => {
    fetchMedicamentsEnStock<IMedicament>()
      .then(setMedicamentsEnStock)
      .catch((error) => console.error("Erreur lors du chargement des médicaments en stock:", error));
  }, []);

  // PROCÉDURE Facture_Pharmacie()
  // SAI_MontantRendu=""
  // SAI_Montanttotal=""
  // SAI_PartAssuranceP=""
  // SAI_Partassuré=""
  // MONTOTAL est un monétaire=""
  // moToassurance est un monétaire=""
  // moNtoassure est un monétaire=""
  const calculerTotaux = useCallback(() => {
    let MONTOTAL = 0; // MONTOTAL est un monétaire
    let moToassurance = 0; // moToassurance est un monétaire
    let moNtoassure = 0; // moNtoassure est un monétaire

    // POUR TOUTE LIGNE DE TABLE_PARTIENT_PRESCRIPTION
    lignes.forEach(ligne => {
      // TABLE_PARTIENT_PRESCRIPTION.COL_PrixTotal=TABLE_PARTIENT_PRESCRIPTION.COL_QtéP*TABLE_PARTIENT_PRESCRIPTION.COL_Prixunitaire
      const prixTotal = toInt(ligne.quantite * ligne.prixUnitaire);
      ligne.total = prixTotal;

      // Accepter, Refuser ou prise en charge partielle
      // SI TABLE_PARTIENT_PRESCRIPTION.COL_Exclus="NON" ALORS
      if (ligne.Exclus === "NON") {
        // TABLE_PARTIENT_PRESCRIPTION.COL_PartAssurance=(TABLE_PARTIENT_PRESCRIPTION.COL_PrixTotal*SAI_Taux_Assurance)/100
        ligne.partAssurance = toInt((prixTotal * tauxAssurance) / 100);
        // TABLE_PARTIENT_PRESCRIPTION.COL_PartAssure=TABLE_PARTIENT_PRESCRIPTION.COL_PrixTotal-TABLE_PARTIENT_PRESCRIPTION.COL_PartAssurance
        ligne.partAssure = toInt(prixTotal - ligne.partAssurance);
      } else if (ligne.Exclus === "Partielle") {
        // Part accordée saisie manuellement : bornée au prix total de la ligne
        ligne.partAssurance = Math.min(Math.max(0, toInt(ligne.partAssurance)), prixTotal);
        ligne.partAssure = toInt(prixTotal - ligne.partAssurance);
      } else {
        // SINON
        // TABLE_PARTIENT_PRESCRIPTION.COL_PartAssurance=0
        ligne.partAssurance = 0;
        // TABLE_PARTIENT_PRESCRIPTION.COL_PartAssure=TABLE_PARTIENT_PRESCRIPTION.COL_PrixTotal
        ligne.partAssure = toInt(prixTotal);
      }

      // MONTOTAL+=TABLE_PARTIENT_PRESCRIPTION.COL_PrixTotal
      MONTOTAL += prixTotal;
      // moToassurance+=TABLE_PARTIENT_PRESCRIPTION.COL_PartAssurance
      moToassurance += ligne.partAssurance;
      // moNtoassure+=TABLE_PARTIENT_PRESCRIPTION.COL_PartAssure
      moNtoassure += ligne.partAssure;
    });

    // on applique la remise
    let SAI_Montanttotal = 0;
    let SAI_PartAssuranceP = 0;
    let SAI_Partassuré = 0;

    // SI SAI_REMISE="" OU SAI_REMISE=0 ALORS
    if (remise === 0) {
      // SAI_Partassuré=moNtoassure
      SAI_Partassuré = toInt(moNtoassure);
      // SAI_PartAssuranceP=moToassurance
      SAI_PartAssuranceP = toInt(moToassurance);
      // SAI_Montanttotal=MONTOTAL
      SAI_Montanttotal = toInt(MONTOTAL);
    } else {
      // SINON
      // SAI_Montanttotal=MONTOTAL-SAI_REMISE
      SAI_Montanttotal = toInt(MONTOTAL - remise);
      // Avec des parts accordées manuellement, on conserve leur somme
      // (la formule au taux écraserait l'accord partiel de l'assurance).
      const aPartAccordee = lignes.some(l => l.Exclus === "Partielle");
      // SAI_PartAssuranceP=(SAI_Montanttotal*SAI_Taux_Assurance)/100
      SAI_PartAssuranceP = aPartAccordee ? toInt(moToassurance) : toInt((SAI_Montanttotal * tauxAssurance) / 100);
      // SAI_Partassuré=SAI_Montanttotal-SAI_PartAssuranceP
      SAI_Partassuré = toInt(SAI_Montanttotal - SAI_PartAssuranceP);
    }

    // SAI_MontantRendu=SAI_MontantRecu-SAI_Partassuré
    // Note: SAI_MontantRecu serait géré par un autre composant de paiement

    // Notifier le parent des nouveaux totaux selon la logique WLangage
    if (onTotauxChange) {
      onTotauxChange({
        montantTotal: SAI_Montanttotal,
        partAssurance: SAI_PartAssuranceP,
        partAssure: SAI_Partassuré,
        resteAPayer: SAI_Partassuré // Correspond à SAI_MontantRendu
      });
    }
  }, [lignes, tauxAssurance, remise, onTotauxChange]);

  // Recalculer les totaux quand les lignes, le taux d'assurance ou la remise changent
  useEffect(() => {
    calculerTotaux();
  }, [lignes, tauxAssurance, remise, calculerTotaux]);

  // Notifier le parent des changements
  useEffect(() => {
    if (onLignesChange) {
      onLignesChange(lignes);
    }
  }, [lignes]); // Retirer onLignesChange des dépendances

  // Ajouter une nouvelle ligne
  const addLigne = () => {
    setLignes(prev => [...prev, emptyLigne()]);
  };

  // Mettre à jour une ligne
  const updateLigne = (id: string, updates: Partial<ILigneMedicament>) => {
    setLignes(prev =>
      prev.map(ligne =>
        ligne.id === id ? { ...ligne, ...updates } : ligne
      )
    );
  };

  // Supprimer une ligne
  const removeLigne = (id: string) => {
    setLignes(prev => prev.filter(l => l.id !== id));
  };

  // Gérer la sélection d'un médicament
  const handleSelectMedicament = (id: string, medicament: IMedicament) => {
    // HLitRecherche(PHARMACIE,Designation,MoiMême..ValeurAffichée)
    // SI HTrouve(PHARMACIE)=Vrai ALORS	
    if (medicament && medicament._id) {
      // TABLE_PARTIENT_PRESCRIPTION.COL_Date=DateSys()
      // TABLE_PARTIENT_PRESCRIPTION.COL_Exclus="NON"
      // TABLE_PARTIENT_PRESCRIPTION.COL_QtéP=1
      // TABLE_PARTIENT_PRESCRIPTION.COL_Prixunitaire=PHARMACIE.PrixVente
      // TABLE_PARTIENT_PRESCRIPTION.COL_MédicamentID=PHARMACIE.IDMEDICAMENT
      // TABLE_PARTIENT_PRESCRIPTION.COL_Reference=PHARMACIE.Reference
      // TABLE_PARTIENT_PRESCRIPTION.COL_StatuPrescriptionMedecin=2

      const prixVente = toInt(medicament.PrixVente || 0);
      updateLigne(id, {
        medicamentId: medicament._id, // COL_MédicamentID=PHARMACIE.IDMEDICAMENT
        designation: medicament.Designation,
        prixUnitaire: prixVente, // COL_Prixunitaire=PHARMACIE.PrixVente
        quantite: 1, // COL_QtéP=1
        total: prixVente,
        DATE: new Date().toISOString().split('T')[0], // COL_Date=DateSys()
        Exclus: "NON", // COL_Exclus="NON"
        StatuPrescriptionMedecin: 2, // COL_StatuPrescriptionMedecin=2
        reference: medicament.Reference || "", // COL_Reference=PHARMACIE.Reference
        partAssurance: 0,
        partAssure: prixVente
      });

      // Facture_Pharmacie() - Calcul des totaux
      calculerTotaux();
    }
  };

  // Mettre à jour la quantité et recalculer le total
  const handleQuantiteChange = (id: string, quantite: number) => {
    const ligne = lignes.find(l => l.id === id);
    if (ligne) {
      const newTotal = toInt(quantite * ligne.prixUnitaire);
      // Ligne « Partielle » : la part accordée est un montant fixe, conservée et bornée au nouveau total
      const part = ligne.Exclus === "Partielle"
        ? Math.min(toInt(ligne.partAssurance), newTotal)
        : (!ligne.refuse ? toInt((newTotal * tauxAssurance) / 100) : 0);
      updateLigne(id, {
        quantite,
        total: newTotal,
        partAssurance: part,
        partAssure: toInt(newTotal - part)
      });
      // Facture_Pharmacie() - Recalculer les totaux
      calculerTotaux();
    }
  };

  // Lignes dont le prix a été modifié à la main (le catalogue n'est mis à jour que pour celles-ci)
  const [prixModifies, setPrixModifies] = useState<Set<string>>(new Set());

  // Saisie du prix unitaire : chiffres uniquement, total et parts recalculés comme pour la quantité
  const handlePrixChange = (id: string, valeur: string) => {
    const ligne = lignes.find(l => l.id === id);
    if (!ligne) return;
    const prixUnitaire = toInt(Number(valeur.replace(/\D/g, "")) || 0);
    const newTotal = toInt(ligne.quantite * prixUnitaire);
    const part = ligne.Exclus === "Partielle"
      ? Math.min(toInt(ligne.partAssurance), newTotal)
      : (!ligne.refuse ? toInt((newTotal * tauxAssurance) / 100) : 0);
    updateLigne(id, {
      prixUnitaire,
      total: newTotal,
      partAssurance: part,
      partAssure: toInt(newTotal - part)
    });
    setPrixModifies(prev => new Set(prev).add(id));
    calculerTotaux();
  };

  // En quittant le champ : le prix modifié (> 0) devient le prix de vente du catalogue
  const handlePrixBlur = async (id: string) => {
    if (!prixModifies.has(id)) return;
    setPrixModifies(prev => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    const ligne = lignes.find(l => l.id === id);
    if (!ligne?.medicamentId || !(ligne.prixUnitaire > 0)) return;
    try {
      const res = await fetch(`/api/medicaments/${ligne.medicamentId}/prix-vente`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ PrixVente: toInt(ligne.prixUnitaire) }),
      });
      if (!res.ok) throw new Error();
    } catch {
      setErrorMsg(`Le prix de « ${ligne.designation} » n'a pas pu être enregistré dans le catalogue. Il reste appliqué à cette prescription.`);
    }
  };

  // Lignes avec un médicament mais sans prix
  const lignesSansPrix = lignes.filter(l => l.medicamentId && !(l.prixUnitaire > 0));

  // Mettre à jour la date
  const handleDateChange = (id: string, date: string) => {
    // Vérifier si la ligne a un DatePres (mode modification) ou DATE (mode création)
    const ligne = lignes.find(l => l.id === id);
    if (ligne?.DatePres !== undefined) {
      // Mode modification : mettre à jour DatePres
      updateLigne(id, { DatePres: date });
    } else {
      // Mode création : mettre à jour DATE
      updateLigne(id, { DATE: date });
    }
  };

  // Bascher l'état de refus
  const toggleRefuse = useCallback((id: string) => {
    setLignes(prev => {
      const newLignes = prev.map(ligne => {
        if (ligne.id === id) {
          const updatedLigne = { ...ligne, refuse: !ligne.refuse };

          // Recalculer les parts assurance/patient immédiatement
          const prixTotal = toInt(updatedLigne.quantite * updatedLigne.prixUnitaire);
          if (!updatedLigne.refuse) {
            updatedLigne.partAssurance = toInt((prixTotal * tauxAssurance) / 100);
            updatedLigne.partAssure = toInt(prixTotal - updatedLigne.partAssurance);
          } else {
            updatedLigne.partAssurance = 0;
            updatedLigne.partAssure = toInt(prixTotal);
          }

          return updatedLigne;
        }
        return ligne;
      });

      // Facture_Pharmacie() - Recalculer les totaux
      setTimeout(() => calculerTotaux(), 0);

      return newLignes;
    });
  }, [tauxAssurance]);

  // Calculer le total général
  const totalGeneral = lignes.reduce((sum, ligne) => sum + ligne.total, 0);

  return (
    <div>
      <Row className="mb-2">
        <Col className="text-end">
          <Button variant="primary" size="sm" onClick={addLigne}>
            + Ajouter un médicament
          </Button>
        </Col>
      </Row>

      {errorMsg && <Alert variant="danger">{errorMsg}</Alert>}

      {lignesSansPrix.length > 0 && (
        <Alert variant="warning" className="mb-2 py-2">
          <small>
            <i className="bi bi-exclamation-triangle me-2"></i>
            Prix unitaire à 0 pour : {lignesSansPrix.map(l => l.designation).join(", ")}. Ces lignes seront facturées 0 FCFA si le prix n'est pas saisi.
          </small>
        </Alert>
      )}

      {/* Message informatif pour les lignes verrouillées */}
      {lignes.some(ligne => ligne.StatuPrescriptionMedecin === 3) && (
        <Alert variant="warning" className="mb-2">
          <small>
            <i className="bi bi-info-circle me-2"></i>
            Les lignes surlignées en jaune avec l'icône 🔒 sont verrouillées (statut prescription = 3) et ne peuvent pas être modifiées ni supprimées.
          </small>
        </Alert>
      )}

      <div className="table-responsive" style={{ maxHeight: "60vh", overflow: "auto" }}>
        <Table bordered hover size="sm" className="mb-0">
          <thead className="table-light" style={{ position: "sticky", top: 0, zIndex: 2 }}>

            <tr>
              <th style={{ width: '3%' }}>#</th>
              <th style={{ width: '10%' }}>Date</th>
              <th style={{ width: '26%' }}>Médicament</th>
              <th style={{ width: '16%' }}>Posologie</th>
              <th style={{ width: '7%' }}>Qté</th>
              <th style={{ width: '10%' }}>P.U (FCFA)</th>
              <th style={{ width: '10%' }}>Total (FCFA)</th>
              <th style={{ width: '10%' }}>Exclusion</th>
              <th style={{ width: '10%' }}>Part assur.</th>
              <th style={{ width: '4%' }}></th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((ligne, index) => {
              // Vérifier si la ligne est verrouillée (StatutPrescriptionMedecin = 3)
              const isLigneLocked = ligne.StatuPrescriptionMedecin === 3;
              
              return (
                <tr key={ligne.id} className={ligne.refuse ? 'table-danger' : (isLigneLocked ? 'table-warning' : '')}>
                  <td>{index + 1}</td>
                  <td>
                    <Form.Control
                      type="date"
                      value={ligne.DatePres || ligne.DATE || ""}
                      onChange={(e) => handleDateChange(ligne.id, e.target.value)}
                      size="sm"
                      style={{ fontSize: '13px' }}
                      disabled={isLigneLocked}
                      title={isLigneLocked ? "Ligne verrouillée - statut prescription = 3" : ""}
                    />
                  </td>
                  <td>
                    <MedicamentSelect
                      stockParId={stockParId}
                      selectedId={ligne.medicamentId || ""}
                      selectedLabel={ligne.designation}
                      onSelect={(medicament: IMedicament) => handleSelectMedicament(ligne.id, medicament)}
                      disabled={isLigneLocked}
                    />
                  </td>
                  <td>
                    <Form.Control
                      type="text"
                      value={ligne.posologie || ""}
                      onChange={(e) => updateLigne(ligne.id, { posologie: e.target.value })}
                      placeholder="Posologie"
                      size="sm"
                      disabled={isLigneLocked}
                      title={isLigneLocked ? "Ligne verrouillée - statut prescription = 3" : ""}
                    />
                  </td>
                  <td>
                    <Form.Control
                      type="number"
                      min="1"
                      value={ligne.quantite || 1}
                      onChange={(e) => handleQuantiteChange(ligne.id, parseInt(e.target.value) || 1)}
                      size="sm"
                      disabled={isLigneLocked}
                      title={isLigneLocked ? "Ligne verrouillée - statut prescription = 3" : ""}
                    />
                  </td>
                  <td>
                    <Form.Control
                      type="text"
                      inputMode="numeric"
                      value={ligne.prixUnitaire ? String(toInt(ligne.prixUnitaire)) : ""}
                      onChange={(e) => handlePrixChange(ligne.id, e.target.value)}
                      onBlur={() => handlePrixBlur(ligne.id)}
                      placeholder="0"
                      size="sm"
                      className={`text-end ${ligne.medicamentId && !(ligne.prixUnitaire > 0) ? 'border-warning' : ''}`}
                      disabled={isLigneLocked || !ligne.medicamentId}
                      title={isLigneLocked ? "Ligne verrouillée - statut prescription = 3" : !ligne.medicamentId ? "Sélectionnez d'abord un médicament" : "Prix de vente unitaire (FCFA)"}
                      aria-label={`Prix unitaire de ${ligne.designation || "la ligne"}`}
                    />
                  </td>
                  <td className="text-end fw-bold">{toInt(ligne.total).toLocaleString()}</td>
                  <td className="text-center">
                    <Form.Select
                      value={ligne.Exclus || "NON"}
                      onChange={(e) => {
                        const valeur = e.target.value;
                        if (valeur === "Partielle" && ligne.Exclus !== "Partielle") {
                          // Initialise la part accordée avec la valeur au taux
                          const prixTotal = toInt(ligne.quantite * ligne.prixUnitaire);
                          const part = toInt((prixTotal * tauxAssurance) / 100);
                          updateLigne(ligne.id, { Exclus: valeur, partAssurance: part, partAssure: toInt(prixTotal - part) });
                        } else {
                          updateLigne(ligne.id, { Exclus: valeur });
                        }
                      }}
                      size="sm"
                      disabled={isLigneLocked}
                      title={isLigneLocked ? "Ligne verrouillée - statut prescription = 3" : "NON = prise en charge au taux · Partielle = montant accordé saisi · OUI = exclue"}
                    >
                      <option value="NON">NON</option>
                      <option value="Partielle">Partielle</option>
                      <option value="OUI">OUI</option>
                    </Form.Select>
                  </td>
                  <td>
                    <Form.Control
                      type="number"
                      min={0}
                      max={toInt(ligne.quantite * ligne.prixUnitaire)}
                      value={Math.round(ligne.partAssurance || 0)}
                      onChange={(e) => {
                        const prixTotal = toInt(ligne.quantite * ligne.prixUnitaire);
                        const accord = Math.min(Math.max(0, toInt(Number(e.target.value))), prixTotal);
                        updateLigne(ligne.id, { partAssurance: accord, partAssure: toInt(prixTotal - accord) });
                      }}
                      size="sm"
                      className="text-end"
                      disabled={isLigneLocked || ligne.Exclus !== "Partielle"}
                      title={ligne.Exclus === "Partielle" ? "Montant accordé par l'assurance pour cette ligne" : "Passer l'exclusion sur « Partielle » pour saisir un montant accordé"}
                    />
                  </td>
                  <td className="text-center">
                    {!isLigneLocked ? (
                      <Button
                        variant="outline-danger"
                        size="sm"
                        onClick={() => removeLigne(ligne.id)}
                        title="Supprimer"
                      >
                        ×
                      </Button>
                    ) : (
                      <span 
                        className="text-muted" 
                        title="Ligne verrouillée - statut prescription = 3"
                        style={{ cursor: 'not-allowed', fontSize: '18px' }}
                      >
                        🔒
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
            {lignes.length === 0 && (
              <tr>
                <td colSpan={10} className="text-center text-muted py-3">
                  Aucun médicament ajouté. Cliquez sur "Ajouter un médicament" pour commencer.
                </td>
              </tr>
            )}
          </tbody>
        </Table>
      </div>
    </div>
  );
}

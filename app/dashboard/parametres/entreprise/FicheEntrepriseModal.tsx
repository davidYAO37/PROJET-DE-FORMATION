"use client";

import React, { useEffect, useState } from "react";
import { Modal, Button, Form, Row, Col, Card, InputGroup, Badge, Spinner } from "react-bootstrap";
import RTFEditor from "@/components/RTFEditor";
import styles from "./FicheEntreprise.module.css";

export interface FicheEntrepriseValeurs {
  NomSociete: string;
  NCC: string;
  dbName: string;
  EnteteSociete: string;
  PiedPageSociete: string;
  LogoE: string;
  logoFile: File | null;
  logoPreview: string;
  maintenancePrice: number | string;
  licencePrice: number | string;
  maintenanceAccepted: boolean;
  travailleAvecApporteur: boolean;
  appliquerTaxeHonoraireMedecin: boolean;
  appliquerTaxeHonoraireApporteur: boolean;
  portailPatient: boolean;
  gestionIntrants: boolean;
  suiviTempsReel: boolean;
  caisseSessions: boolean;
  cleConnect: string;
}

export const VALEURS_FICHE_VIDE: FicheEntrepriseValeurs = {
  NomSociete: "",
  NCC: "",
  dbName: "",
  EnteteSociete: "",
  PiedPageSociete: "",
  LogoE: "",
  logoFile: null,
  logoPreview: "",
  maintenancePrice: 0,
  licencePrice: 0,
  maintenanceAccepted: false,
  travailleAvecApporteur: false,
  appliquerTaxeHonoraireMedecin: true,
  appliquerTaxeHonoraireApporteur: false,
  portailPatient: false,
  gestionIntrants: false,
  suiviTempsReel: false,
  caisseSessions: false,
  cleConnect: "",
};

interface FicheEntrepriseModalProps {
  show: boolean;
  onHide: () => void;
  mode: "ajout" | "modification";
  valeurs: FicheEntrepriseValeurs;
  onChange: (patch: Partial<FicheEntrepriseValeurs>) => void;
  onSubmit: (e: React.FormEvent) => void;
  loading: boolean;
  entrepriseId?: string;
  onNomChange?: (nom: string) => void;
  onDbNameChange?: (v: string) => void;
}

interface OptionTileProps {
  id: string;
  icone: string;
  titre: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}

function OptionTile({ id, icone, titre, description, checked, onChange }: OptionTileProps) {
  return (
    <div
      role="button"
      tabIndex={0}
      className={`${styles.tuile} ${checked ? styles.tuileActive : ""}`}
      onClick={() => onChange(!checked)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onChange(!checked); } }}
    >
      <span className={`${styles.pastille} ${checked ? "bg-primary text-white" : "bg-light text-secondary"}`}>
        <i className={`bi ${icone}`}></i>
      </span>
      <span className="flex-grow-1">
        <span className="d-block fw-semibold">{titre}</span>
        <span className="d-block text-muted small">{description}</span>
      </span>
      <Form.Check
        type="switch"
        id={id}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        onClick={(e) => e.stopPropagation()}
        label=""
        aria-label={titre}
      />
    </div>
  );
}

function SectionCard({ id, icone, titre, description, children }: { id: string; icone: string; titre: string; description: string; children: React.ReactNode }) {
  return (
    <Card id={id} className="border-0 shadow-sm mb-3">
      <Card.Header className="bg-white border-0 pt-3 pb-0">
        <div className="d-flex align-items-center gap-3">
          <span className={`${styles.pastille} bg-primary-subtle text-primary`}>
            <i className={`bi ${icone}`}></i>
          </span>
          <div>
            <h6 className="mb-0">{titre}</h6>
            <small className="text-muted">{description}</small>
          </div>
        </div>
      </Card.Header>
      <Card.Body className="p-3">{children}</Card.Body>
    </Card>
  );
}

export default function FicheEntrepriseModal({
  show,
  onHide,
  mode,
  valeurs,
  onChange,
  onSubmit,
  loading,
  entrepriseId,
  onNomChange,
  onDbNameChange,
}: FicheEntrepriseModalProps) {
  const estAjout = mode === "ajout";
  const uid = mode;
  const formId = `fiche-entreprise-form-${uid}`;
  const [logoErreur, setLogoErreur] = useState(false);
  const [copie, setCopie] = useState<string | null>(null);

  useEffect(() => {
    setLogoErreur(false);
  }, [valeurs.logoPreview]);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        onChange({ logoFile: file, logoPreview: reader.result as string, LogoE: file.name });
      };
      reader.readAsDataURL(file);
    }
  };

  const retirerLogo = () => onChange({ logoFile: null, logoPreview: "", LogoE: "" });

  const copier = async (texte: string, cle: string) => {
    try {
      await navigator.clipboard.writeText(texte);
      setCopie(cle);
      setTimeout(() => setCopie((c) => (c === cle ? null : c)), 2000);
    } catch {
      // presse-papiers indisponible
    }
  };

  const allerA = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const sections = [
    { id: `s-identite-${uid}`, icone: "bi-building", titre: "Identité", description: "Nom, NCC et base de données dédiée." },
    { id: `s-licence-${uid}`, icone: "bi-cash-coin", titre: "Licence & maintenance", description: "Tarification annuelle et blocage lié à la maintenance." },
    { id: `s-honoraires-${uid}`, icone: "bi-percent", titre: "Honoraires & apporteurs", description: "Gestion des apporteurs et retenues de 7,5 %." },
    { id: `s-modules-${uid}`, icone: "bi-grid", titre: "Modules & options", description: "Fonctionnalités activées pour cette entreprise." },
    ...(!estAjout ? [{ id: `s-connect-${uid}`, icone: "bi-plug", titre: "Intégration CONNECT", description: "Réception push des automates de laboratoire." }] : []),
    { id: `s-documents-${uid}`, icone: "bi-file-richtext", titre: "Documents", description: "Entête et pied de page des impressions." },
  ];

  const optionsActives = [
    valeurs.maintenanceAccepted && "Maintenance",
    valeurs.travailleAvecApporteur && "Apporteurs",
    estAjout && valeurs.portailPatient && "Portail patient",
    valeurs.gestionIntrants && "Intrants",
    valeurs.suiviTempsReel && "Temps réel",
    valeurs.caisseSessions && "Sessions caisse",
  ].filter(Boolean) as string[];

  return (
    <Modal
      show={show}
      onHide={onHide}
      size="xl"
      fullscreen="lg-down"
      scrollable
      backdrop="static"
      keyboard={false}
      dialogClassName={styles.dialog}
    >
      <Modal.Header closeButton className={`${styles.entete} border-0`}>
        <Modal.Title className="d-flex align-items-center gap-3 w-100">
          <span className={`${styles.pastille} bg-white bg-opacity-25`}>
            <i className={`bi ${estAjout ? "bi-building-add" : "bi-building-gear"}`}></i>
          </span>
          <span className="flex-grow-1">
            <span className="d-block fs-5">{estAjout ? "Nouvelle entreprise" : "Modifier l'entreprise"}</span>
            <small className="d-block fw-normal opacity-75">
              {valeurs.NomSociete || "Renseignez la fiche de l'établissement"}
            </small>
          </span>
          {valeurs.dbName && (
            <Badge bg="light" text="dark" className="font-monospace fw-normal">
              <i className="bi bi-database me-1"></i>
              {valeurs.dbName}
            </Badge>
          )}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body className="p-4 bg-light">
        <Form id={formId} onSubmit={onSubmit}>
          <Row className="g-3">
            <Col xl={3} className={styles.colonneGauche}>
              <Card className="border-0 shadow-sm mb-3">
                <Card.Body className="p-3 text-center">
                  {valeurs.logoPreview && !logoErreur ? (
                    <img
                      src={valeurs.logoPreview}
                      alt="Logo de l'entreprise"
                      className={`${styles.logoApercu} rounded-3 border bg-white p-2 mb-3`}
                      onError={() => setLogoErreur(true)}
                    />
                  ) : (
                    <div
                      className="d-flex align-items-center justify-content-center rounded-3 mb-3 mx-auto"
                      style={{ width: 160, height: 160, backgroundColor: "#f8f9fa", border: "2px dashed #dee2e6" }}
                    >
                      <div className="text-center">
                        <i className={`bi ${valeurs.logoPreview && logoErreur ? "bi-image" : "bi-cloud-upload"} display-4 text-muted`}></i>
                        <div className="text-muted small mt-2">
                          {valeurs.logoPreview && logoErreur ? "Image non trouvée" : "Aucun logo"}
                        </div>
                      </div>
                    </div>
                  )}
                  <Form.Control
                    type="file"
                    accept="image/*"
                    onChange={handleImageChange}
                    style={{ display: "none" }}
                    id={`logo-upload-${uid}`}
                  />
                  <div className="d-flex gap-2 justify-content-center">
                    <Button as="label" htmlFor={`logo-upload-${uid}`} variant="outline-primary" size="sm">
                      <i className="bi bi-upload me-1"></i>
                      {valeurs.logoPreview ? "Changer" : "Ajouter"}
                    </Button>
                    {valeurs.logoPreview && (
                      <Button variant="outline-danger" size="sm" onClick={retirerLogo} title="Retirer le logo">
                        <i className="bi bi-trash me-1"></i>
                        Retirer
                      </Button>
                    )}
                  </div>
                </Card.Body>
              </Card>

              <Card className="border-0 shadow-sm mb-3">
                <Card.Body className="p-3">
                  <h6 className="text-muted text-uppercase small mb-3">Résumé</h6>
                  <div className="d-flex justify-content-between mb-2">
                    <span className="text-muted">NCC</span>
                    <span className="fw-semibold">{valeurs.NCC || "—"}</span>
                  </div>
                  <div className="d-flex justify-content-between mb-3">
                    <span className="text-muted">Base</span>
                    <span className="font-monospace small">{valeurs.dbName || "—"}</span>
                  </div>
                  <div className="d-flex flex-wrap gap-1">
                    {optionsActives.length ? (
                      optionsActives.map((o) => (
                        <Badge key={o} bg="primary-subtle" text="primary" className="fw-normal">{o}</Badge>
                      ))
                    ) : (
                      <span className="text-muted small">Aucune option active</span>
                    )}
                  </div>
                </Card.Body>
              </Card>

              <Card className="border-0 shadow-sm">
                <Card.Body className="p-2">
                  {sections.map((s) => (
                    <button key={s.id} type="button" className={styles.navSection} onClick={() => allerA(s.id)}>
                      <i className={`bi ${s.icone}`}></i>
                      {s.titre}
                    </button>
                  ))}
                </Card.Body>
              </Card>
            </Col>

            <Col xl={9}>
              <SectionCard id={`s-identite-${uid}`} icone="bi-building" titre="Identité" description="Nom, NCC et base de données dédiée.">
                <Row className="g-3">
                  <Col md={6}>
                    <Form.Group>
                      <Form.Label className="fw-semibold text-secondary">
                        Nom de l'entreprise <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        value={valeurs.NomSociete}
                        onChange={(e) => (onNomChange ? onNomChange(e.target.value) : onChange({ NomSociete: e.target.value }))}
                        placeholder="Entrez le nom de l'entreprise..."
                        required
                        className="shadow-sm"
                      />
                    </Form.Group>
                  </Col>
                  <Col md={6}>
                    <Form.Group>
                      <Form.Label className="fw-semibold text-secondary">
                        NCC <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        value={valeurs.NCC}
                        onChange={(e) => onChange({ NCC: e.target.value })}
                        placeholder="Entrez le NCC..."
                        required
                        className="shadow-sm"
                      />
                    </Form.Group>
                  </Col>
                  {estAjout ? (
                    <Col md={12}>
                      <Form.Group>
                        <Form.Label className="fw-semibold text-secondary">Base de données dédiée</Form.Label>
                        <InputGroup className="shadow-sm">
                          <InputGroup.Text><i className="bi bi-database"></i></InputGroup.Text>
                          <Form.Control
                            value={valeurs.dbName}
                            onChange={(e) => onDbNameChange?.(e.target.value)}
                            placeholder="bd_nom_entreprise"
                            className="font-monospace"
                          />
                        </InputGroup>
                        <Form.Text className="text-muted">
                          Générée automatiquement à partir du nom. Modifiable avant validation, mais non modifiable après création.
                        </Form.Text>
                      </Form.Group>
                    </Col>
                  ) : (
                    valeurs.dbName && (
                      <Col md={12}>
                        <Form.Group>
                          <Form.Label className="fw-semibold text-secondary">Base de données dédiée</Form.Label>
                          <InputGroup className="shadow-sm">
                            <InputGroup.Text><i className="bi bi-lock"></i></InputGroup.Text>
                            <Form.Control value={valeurs.dbName} disabled readOnly className="font-monospace" />
                          </InputGroup>
                          <Form.Text className="text-muted">Non modifiable après création.</Form.Text>
                        </Form.Group>
                      </Col>
                    )
                  )}
                </Row>
              </SectionCard>

              <SectionCard id={`s-licence-${uid}`} icone="bi-cash-coin" titre="Licence & maintenance" description="Tarification annuelle et blocage lié à la maintenance.">
                <Row className="g-3">
                  <Col md={6}>
                    <Form.Group>
                      <Form.Label className="fw-semibold text-secondary">Prix licence</Form.Label>
                      <InputGroup className="shadow-sm">
                        <Form.Control
                          type="number"
                          value={valeurs.licencePrice as any}
                          onChange={(e) => onChange({ licencePrice: e.target.value === "" ? "" : Number(e.target.value) })}
                          min={0}
                        />
                        <InputGroup.Text>XOF</InputGroup.Text>
                      </InputGroup>
                      <Form.Text className="text-muted">Prix annuel de la licence pour cette entreprise.</Form.Text>
                    </Form.Group>
                  </Col>
                  <Col md={6}>
                    <Form.Group>
                      <Form.Label className="fw-semibold text-secondary">Prix maintenance</Form.Label>
                      <InputGroup className="shadow-sm">
                        <Form.Control
                          type="number"
                          value={valeurs.maintenancePrice as any}
                          onChange={(e) => onChange({ maintenancePrice: e.target.value === "" ? "" : Number(e.target.value) })}
                          min={0}
                        />
                        <InputGroup.Text>XOF</InputGroup.Text>
                      </InputGroup>
                      <Form.Text className="text-muted">Prix de la maintenance annuelle pour cette entreprise.</Form.Text>
                    </Form.Group>
                  </Col>
                  <Col md={12}>
                    <OptionTile
                      id={`maintenance-accepted-switch-${uid}`}
                      icone="bi-shield-check"
                      titre="Maintenance annuelle acceptée par l'entreprise"
                      description="Activé = l'entreprise a accepté la maintenance : l'accès sera bloqué si la maintenance expire sans être renouvelée. Désactivé = aucun blocage lié à la maintenance (licence perpétuelle utilisable sans limite)."
                      checked={valeurs.maintenanceAccepted}
                      onChange={(v) => onChange({ maintenanceAccepted: v })}
                    />
                  </Col>
                </Row>
              </SectionCard>

              <SectionCard id={`s-honoraires-${uid}`} icone="bi-percent" titre="Honoraires & apporteurs" description="Gestion des apporteurs et retenues de 7,5 %.">
                <Row className="g-3">
                  <Col md={6} xxl={4}>
                    <OptionTile
                      id={`travaille-avec-apporteur-switch-${uid}`}
                      icone="bi-people"
                      titre="L'entreprise travaille avec des apporteurs"
                      description="Active la gestion des apporteurs et de leurs honoraires pour cette entreprise."
                      checked={valeurs.travailleAvecApporteur}
                      onChange={(v) => onChange({ travailleAvecApporteur: v })}
                    />
                  </Col>
                  <Col md={6} xxl={4}>
                    <OptionTile
                      id={`appliquer-taxe-honoraire-switch-${uid}`}
                      icone="bi-receipt"
                      titre="Appliquer la taxe (-7,5%) sur les honoraires médecins"
                      description="Activé = une retenue de 7,5% est déduite sur les bordereaux d'honoraires médecins. Désactivé = la part médecin est payée sans retenue."
                      checked={valeurs.appliquerTaxeHonoraireMedecin}
                      onChange={(v) => onChange({ appliquerTaxeHonoraireMedecin: v })}
                    />
                  </Col>
                  <Col md={6} xxl={4}>
                    <OptionTile
                      id={`appliquer-taxe-apporteur-switch-${uid}`}
                      icone="bi-receipt-cutoff"
                      titre="Appliquer la taxe (-7,5%) sur les honoraires apporteurs"
                      description="Activé = une retenue de 7,5% est déduite sur les bordereaux d'honoraires apporteurs. Désactivé = la part apporteur est payée sans retenue."
                      checked={valeurs.appliquerTaxeHonoraireApporteur}
                      onChange={(v) => onChange({ appliquerTaxeHonoraireApporteur: v })}
                    />
                  </Col>
                </Row>
              </SectionCard>

              <SectionCard id={`s-modules-${uid}`} icone="bi-grid" titre="Modules & options" description="Fonctionnalités activées pour cette entreprise.">
                <Row className="g-3">
                  {estAjout && (
                    <Col md={6} xxl={4}>
                      <OptionTile
                        id={`portail-patient-switch-${uid}`}
                        icone="bi-person-badge"
                        titre="Activer le portail patient"
                        description="Activé = les patients de cette entreprise peuvent se connecter au portail (consultation du dossier, résultats, demandes de rendez-vous) et l'entreprise apparaît dans la liste des établissements du portail."
                        checked={valeurs.portailPatient}
                        onChange={(v) => onChange({ portailPatient: v })}
                      />
                    </Col>
                  )}
                  <Col md={6} xxl={4}>
                    <OptionTile
                      id={`gestion-intrants-switch-${uid}`}
                      icone="bi-eyedropper"
                      titre="Activer la gestion des intrants laboratoire"
                      description="Activé = le module intrants (réactifs, kits, consommables) est disponible pour cette entreprise. L'admin du tenant choisit ensuite les services autorisés et les utilisateurs ayant accès."
                      checked={valeurs.gestionIntrants}
                      onChange={(v) => onChange({ gestionIntrants: v })}
                    />
                  </Col>
                  <Col md={6} xxl={4}>
                    <OptionTile
                      id={`suivi-temps-reel-switch-${uid}`}
                      icone="bi-activity"
                      titre="Activer le suivi d'activité en temps réel"
                      description="Activé = l'entreprise peut utiliser le tableau de bord temps réel. L'admin du tenant consent ensuite en choisissant les services suivis (chaque changement est tracé)."
                      checked={valeurs.suiviTempsReel}
                      onChange={(v) => onChange({ suiviTempsReel: v })}
                    />
                  </Col>
                  <Col md={6} xxl={4}>
                    <OptionTile
                      id={`caisse-sessions-switch-${uid}`}
                      icone="bi-cash-stack"
                      titre="Exiger des sessions de caisse pour les encaissements"
                      description="Activé = chaque caissier (équipe jour/nuit) doit ouvrir sa session de caisse avant d'encaisser, et la fermer en fin de poste avec comptage des espèces et écart contrôlé."
                      checked={valeurs.caisseSessions}
                      onChange={(v) => onChange({ caisseSessions: v })}
                    />
                  </Col>
                </Row>
              </SectionCard>

              {!estAjout && (
                <SectionCard id={`s-connect-${uid}`} icone="bi-plug" titre="Intégration CONNECT" description="Réception push des automates de laboratoire.">
                  <Form.Group>
                    <Form.Label className="fw-semibold text-secondary">Clé API CONNECT (automates)</Form.Label>
                    <InputGroup className="shadow-sm">
                      <Form.Control
                        value={valeurs.cleConnect}
                        onChange={(e) => onChange({ cleConnect: e.target.value })}
                        placeholder="Clé secrète partagée avec la passerelle CONNECT"
                        className="font-monospace"
                      />
                      <Button
                        variant="outline-secondary"
                        type="button"
                        onClick={() => onChange({ cleConnect: crypto.randomUUID() })}
                        title="Générer une nouvelle clé"
                      >
                        <i className="bi bi-arrow-clockwise"></i>
                      </Button>
                      <Button
                        variant="outline-secondary"
                        type="button"
                        onClick={() => copier(valeurs.cleConnect, "cle")}
                        title="Copier la clé"
                        disabled={!valeurs.cleConnect}
                      >
                        <i className={`bi ${copie === "cle" ? "bi-check" : "bi-clipboard"}`}></i>
                      </Button>
                    </InputGroup>
                    <Form.Text className="text-muted">
                      À copier dans CONNECT → Paramètres → « Clé API automate ».
                      L&apos;ID entreprise à renseigner dans CONNECT est :{" "}
                      <code>{entrepriseId}</code>{" "}
                      <Button
                        variant="link"
                        size="sm"
                        className="p-0 align-baseline"
                        type="button"
                        onClick={() => entrepriseId && copier(entrepriseId, "id")}
                        title="Copier l'ID"
                      >
                        <i className={`bi ${copie === "id" ? "bi-check" : "bi-clipboard"}`}></i>
                      </Button>
                      . Laissez vide pour désactiver la réception push des automates.
                    </Form.Text>
                  </Form.Group>
                </SectionCard>
              )}

              <SectionCard id={`s-documents-${uid}`} icone="bi-file-richtext" titre="Documents" description="Entête et pied de page des impressions.">
                <Row className="g-3">
                  <Col xxl={6}>
                    <RTFEditor
                      value={valeurs.EnteteSociete}
                      onChange={(v) => onChange({ EnteteSociete: v })}
                      label="Entête des documents"
                      placeholder="Entrez le contenu de l'entête avec formatage riche..."
                      required
                    />
                  </Col>
                  <Col xxl={6}>
                    <RTFEditor
                      value={valeurs.PiedPageSociete}
                      onChange={(v) => onChange({ PiedPageSociete: v })}
                      label="Pied de page des documents"
                      placeholder="Entrez le contenu du pied de page avec formatage riche..."
                      required
                    />
                  </Col>
                </Row>
              </SectionCard>
            </Col>
          </Row>
        </Form>
      </Modal.Body>
      <Modal.Footer className="d-flex justify-content-between align-items-center">
        <span className="text-muted small">
          <span className="text-danger">*</span> Champs obligatoires
        </span>
        <div className="d-flex gap-2">
          <Button variant="secondary" onClick={onHide} className="px-4" disabled={loading}>
            <i className="bi bi-x-circle me-2"></i>
            Annuler
          </Button>
          <Button variant="success" type="submit" form={formId} disabled={loading} className="px-4 shadow-sm">
            {loading ? (
              <>
                <Spinner as="span" animation="border" size="sm" className="me-2" role="status" aria-hidden="true" />
                Enregistrement...
              </>
            ) : (
              <>
                <i className="bi bi-check-circle me-2"></i>
                {estAjout ? "Ajouter l'entreprise" : "Enregistrer les modifications"}
              </>
            )}
          </Button>
        </div>
      </Modal.Footer>
    </Modal>
  );
}

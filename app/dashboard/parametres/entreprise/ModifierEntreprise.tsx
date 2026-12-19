"use client";
import RTFEditor from "@/components/RTFEditor";
import { Entreprise } from "@/types/entreprise";
import React, { useState, useEffect } from "react";
import { Modal, Button, Form, Row, Col, Card } from "react-bootstrap";

interface ModifierEntrepriseProps {
  show: boolean;
  onHide: () => void;
  entreprise: Entreprise | null;
  onSave: (updatedEntreprise: Entreprise) => void;
}

export default function ModifierEntreprise({
  show,
  onHide,
  entreprise,
  onSave,
}: ModifierEntrepriseProps) {
  const [NomSociete, setNomSociete] = useState("");
  const [EnteteSociete, setEnteteSociete] = useState("");
  const [LogoE, setLogoE] = useState("");
  const [LogoEFile, setLogoEFile] = useState<File | null>(null);
  const [LogoEPreview, setLogoEPreview] = useState<string>("");
  const [PiedPageSociete, setPiedPageSociete] = useState("");
  const [NCC, setNCC] = useState("");
  const [maintenancePrice, setMaintenancePrice] = useState<number | string>(0);
  const [licencePrice, setLicencePrice] = useState<number | string>(0);
  const [maintenanceAccepted, setMaintenanceAccepted] = useState(false);
  const [travailleAvecApporteur, setTravailleAvecApporteur] = useState(false);
  const [appliquerTaxeHonoraireMedecin, setAppliquerTaxeHonoraireMedecin] = useState(true);
  const [appliquerTaxeHonoraireApporteur, setAppliquerTaxeHonoraireApporteur] = useState(false);
  const [cleConnect, setCleConnect] = useState("");
  const [gestionIntrants, setGestionIntrants] = useState(false);
  const [suiviTempsReel, setSuiviTempsReel] = useState(false);
  const [caisseSessions, setCaisseSessions] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setLogoEFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setLogoEPreview(reader.result as string);
        setLogoE(file.name);
      };
      reader.readAsDataURL(file);
    }
  };

  useEffect(() => {
    if (entreprise) {
      setNomSociete(entreprise?.NomSociete!);
      setEnteteSociete(entreprise?.EnteteSociete!);
      setLogoE(entreprise?.LogoE!);
      setPiedPageSociete(entreprise?.PiedPageSociete!);
      setNCC(entreprise?.NCC!);
      setMaintenancePrice(entreprise?.maintenancePrice ?? 0);
      setLicencePrice(entreprise?.licencePrice ?? 0);
      setMaintenanceAccepted(!!entreprise?.maintenanceAccepted);
      setTravailleAvecApporteur(!!entreprise?.travailleAvecApporteur);
      setAppliquerTaxeHonoraireMedecin(entreprise?.appliquerTaxeHonoraireMedecin !== false);
      setAppliquerTaxeHonoraireApporteur(entreprise?.appliquerTaxeHonoraireApporteur === true);
      setCleConnect(entreprise?.cleConnect ?? "");
      setGestionIntrants(entreprise?.gestionIntrants === true);
      setSuiviTempsReel(entreprise?.suiviTempsReel === true);
      setCaisseSessions(entreprise?.caisseSessions === true);

      // Configurer le preview du logo existant
      if (entreprise.LogoE) {
        if (entreprise.LogoE.startsWith("data:")) {
          // Si c'est déjà une data URL
          setLogoEPreview(entreprise.LogoE);
        } else if (entreprise.LogoE.startsWith("/uploads/")) {
          // Si c'est un chemin relatif, construire l'URL complète
          setLogoEPreview(entreprise.LogoE);
        } else {
          // Si c'est juste un nom de fichier, construire le chemin
          setLogoEPreview(`/uploads/logos/${entreprise.LogoE}`);
        }
      } else {
        setLogoEPreview("");
      }
    }
  }, [entreprise]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entreprise) return;

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("NomSociete", NomSociete);
      formData.append("EnteteSociete", EnteteSociete);
      formData.append("PiedPageSociete", PiedPageSociete);
      formData.append("LogoE", LogoE);
      formData.append("NCC", NCC);
      formData.append("maintenancePrice", String(maintenancePrice ?? 0));
      formData.append("licencePrice", String(licencePrice ?? 0));
      formData.append("maintenanceAccepted", String(maintenanceAccepted));
      formData.append("travailleAvecApporteur", String(travailleAvecApporteur));
      formData.append("appliquerTaxeHonoraireMedecin", String(appliquerTaxeHonoraireMedecin));
      formData.append("appliquerTaxeHonoraireApporteur", String(appliquerTaxeHonoraireApporteur));
      formData.append("cleConnect", cleConnect);
      formData.append("gestionIntrants", String(gestionIntrants));
      formData.append("suiviTempsReel", String(suiviTempsReel));
      formData.append("caisseSessions", String(caisseSessions));

      // Ajouter le fichier seulement si un nouveau fichier est sélectionné
      if (LogoEFile) {
        formData.append("logoFile", LogoEFile);
      }

      const response = await fetch(`/api/entreprise/${entreprise._id}`, {
        method: "PUT",
        body: formData,
      });

      if (response.ok) {
        const updated = await response.json();
        onSave(updated);
        onHide();
      }
    } catch (error) {
      console.error("Erreur modification entreprise", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
 show={show}
 onHide={onHide}
 centered
 size="lg" backdrop="static" keyboard={false}>
      <Modal.Header closeButton className="bg-primary text-white border-0">
        <Modal.Title className="d-flex align-items-center">
          <i className="bi bi-building-add me-2"></i>
          Modifier une Entreprise
        </Modal.Title>
      </Modal.Header>
      <Modal.Body className="p-4 bg-light">
        <Form onSubmit={handleSubmit}>
          <Row className="g-3">
            <Col lg={8}>
              <Card className="border-0 shadow-sm mb-3">
                <Card.Header className="bg-white border-0 pt-3">
                  <h6 className="mb-0 text-primary">
                    <i className="bi bi-info-circle me-2"></i>
                    Informations générales
                  </h6>
                </Card.Header>
                <Card.Body className="p-3">
                  <Row className="g-3">
                    <Col md={12}>
                      <Form.Group className="mb-3">
                        <Form.Label className="fw-semibold text-secondary">
                          Nom de l'entreprise{" "}
                          <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          value={NomSociete}
                          onChange={(e) => setNomSociete(e.target.value)}
                          placeholder="Entrez le nom de l'entreprise..."
                          required
                          className="shadow-sm"
                        />
                      </Form.Group>
                    </Col>
                    <Col md={12}>
                      <Form.Group className="mb-3">
                        <Form.Label className="fw-semibold text-secondary">
                          NCC <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          value={NCC}
                          onChange={(e) => setNCC(e.target.value)}
                          placeholder="Entrez le NCC..."
                          required
                          className="shadow-sm"
                        />
                      </Form.Group>
                    </Col>
                    <Col md={12}>
                      <Form.Group className="mb-3">
                        <Form.Label className="fw-semibold text-secondary">
                          Prix maintenance (XOF)
                        </Form.Label>
                        <Form.Control
                          type="number"
                          value={maintenancePrice as any}
                          onChange={(e) => setMaintenancePrice(e.target.value === '' ? '' : Number(e.target.value))}
                          min={0}
                          className="shadow-sm"
                        />
                        <Form.Text className="text-muted">Prix de la maintenance annuelle pour cette entreprise.</Form.Text>
                      </Form.Group>
                    </Col>
                    <Col md={12}>
                      <Form.Group className="mb-3">
                        <Form.Label className="fw-semibold text-secondary">
                          Prix licence (XOF)
                        </Form.Label>
                        <Form.Control
                          type="number"
                          value={licencePrice as any}
                          onChange={(e) => setLicencePrice(e.target.value === '' ? '' : Number(e.target.value))}
                          min={0}
                          className="shadow-sm"
                        />
                        <Form.Text className="text-muted">Prix annuel de la licence pour cette entreprise.</Form.Text>
                      </Form.Group>
                    </Col>
                    <Col md={12}>
                      <Form.Group className="mb-3">
                        <Form.Check
                          type="switch"
                          id="maintenance-accepted-switch-edit"
                          label="Maintenance annuelle acceptée par l'entreprise"
                          checked={maintenanceAccepted}
                          onChange={(e) => setMaintenanceAccepted(e.target.checked)}
                        />
                        <Form.Text className="text-muted">
                          Activé = l&apos;entreprise a accepté la maintenance : l&apos;accès sera bloqué si la maintenance expire sans être renouvelée.
                          Désactivé = aucun blocage lié à la maintenance (licence perpétuelle utilisable sans limite).
                        </Form.Text>
                      </Form.Group>
                    </Col>
                    <Col md={12}>
                      <Form.Group className="mb-3">
                        <Form.Check
                          type="switch"
                          id="travaille-avec-apporteur-switch-edit"
                          label="L'entreprise travaille avec des apporteurs"
                          checked={travailleAvecApporteur}
                          onChange={(e) => setTravailleAvecApporteur(e.target.checked)}
                        />
                        <Form.Text className="text-muted">
                          Active la gestion des apporteurs et de leurs honoraires pour cette entreprise.
                        </Form.Text>
                      </Form.Group>
                    </Col>
                    <Col md={12}>
                      <Form.Group className="mb-3">
                        <Form.Check
                          type="switch"
                          id="appliquer-taxe-honoraire-switch-edit"
                          label="Appliquer la taxe (-7,5%) sur les honoraires médecins"
                          checked={appliquerTaxeHonoraireMedecin}
                          onChange={(e) => setAppliquerTaxeHonoraireMedecin(e.target.checked)}
                        />
                        <Form.Text className="text-muted">
                          Activé = une retenue de 7,5% est déduite sur les bordereaux d&apos;honoraires médecins.
                          Désactivé = la part médecin est payée sans retenue.
                        </Form.Text>
                      </Form.Group>
                    </Col>
                    <Col md={12}>
                      <Form.Group className="mb-3">
                        <Form.Check
                          type="switch"
                          id="appliquer-taxe-apporteur-switch-edit"
                          label="Appliquer la taxe (-7,5%) sur les honoraires apporteurs"
                          checked={appliquerTaxeHonoraireApporteur}
                          onChange={(e) => setAppliquerTaxeHonoraireApporteur(e.target.checked)}
                        />
                        <Form.Text className="text-muted">
                          Activé = une retenue de 7,5% est déduite sur les bordereaux d&apos;honoraires apporteurs.
                          Désactivé = la part apporteur est payée sans retenue.
                        </Form.Text>
                      </Form.Group>
                    </Col>
                    <Col md={12}>
                      <Form.Group className="mb-3">
                        <Form.Check
                          type="switch"
                          id="gestion-intrants-switch-edit"
                          label="Activer la gestion des intrants laboratoire"
                          checked={gestionIntrants}
                          onChange={(e) => setGestionIntrants(e.target.checked)}
                        />
                        <Form.Text className="text-muted">
                          Activé = le module intrants (réactifs, kits, consommables) est disponible
                          pour cette entreprise. L&apos;admin du tenant choisit ensuite les services
                          autorisés et les utilisateurs ayant accès.
                        </Form.Text>
                      </Form.Group>
                    </Col>
                    <Col md={12}>
                      <Form.Group className="mb-3">
                        <Form.Check
                          type="switch"
                          id="suivi-temps-reel-switch-edit"
                          label="Activer le suivi d'activité en temps réel"
                          checked={suiviTempsReel}
                          onChange={(e) => setSuiviTempsReel(e.target.checked)}
                        />
                        <Form.Text className="text-muted">
                          Activé = l&apos;entreprise peut utiliser le tableau de bord temps réel.
                          L&apos;admin du tenant consent ensuite en choisissant les services
                          suivis (chaque changement est tracé).
                        </Form.Text>
                      </Form.Group>
                    </Col>
                    <Col md={12}>
                      <Form.Group className="mb-3">
                        <Form.Check
                          type="switch"
                          id="caisse-sessions-switch-edit"
                          label="Exiger des sessions de caisse pour les encaissements"
                          checked={caisseSessions}
                          onChange={(e) => setCaisseSessions(e.target.checked)}
                        />
                        <Form.Text className="text-muted">
                          Activé = chaque caissier (équipe jour/nuit) doit ouvrir sa session de
                          caisse avant d&apos;encaisser, et la fermer en fin de poste avec
                          comptage des espèces et écart contrôlé.
                        </Form.Text>
                      </Form.Group>
                    </Col>
                    <Col md={12}>
                      <Form.Group className="mb-3">
                        <Form.Label className="fw-semibold text-secondary">
                          Clé API CONNECT (automates)
                        </Form.Label>
                        <div className="d-flex gap-2">
                          <Form.Control
                            value={cleConnect}
                            onChange={(e) => setCleConnect(e.target.value)}
                            placeholder="Clé secrète partagée avec la passerelle CONNECT"
                            className="shadow-sm font-monospace"
                          />
                          <Button
                            variant="outline-secondary"
                            type="button"
                            onClick={() => setCleConnect(crypto.randomUUID())}
                            title="Générer une nouvelle clé"
                          >
                            <i className="bi bi-arrow-clockwise"></i>
                          </Button>
                        </div>
                        <Form.Text className="text-muted">
                          À copier dans CONNECT → Paramètres → « Clé API automate ».
                          L&apos;ID entreprise à renseigner dans CONNECT est :{" "}
                          <code>{entreprise?._id}</code>. Laissez vide pour désactiver
                          la réception push des automates.
                        </Form.Text>
                      </Form.Group>
                    </Col>
                    {entreprise?.dbName && (
                      <Col md={12}>
                        <Form.Group className="mb-3">
                          <Form.Label className="fw-semibold text-secondary">
                            Base de données dédiée
                          </Form.Label>
                          <Form.Control
                            value={entreprise.dbName}
                            disabled
                            readOnly
                            className="shadow-sm"
                          />
                          <Form.Text className="text-muted">
                            Non modifiable après création.
                          </Form.Text>
                        </Form.Group>
                      </Col>
                    )}
                  </Row>
                </Card.Body>
              </Card>
            </Col>

            <Col lg={4}>
              <Card className="border-0 shadow-sm h-100">
                <Card.Header className="bg-white border-0 pt-3">
                  <h6 className="mb-0 text-primary">
                    <i className="bi bi-image me-2"></i>
                    Logo de l'entreprise
                  </h6>
                </Card.Header>
                <Card.Body className="p-3 d-flex flex-column">
                  <Form.Group className="mb-3 flex-grow-1">
                    <div className="text-center">
                      {LogoEPreview ? (
                        <div className="mb-3">
                          <div className="position-relative d-inline-block">
                            <img
                              src={LogoEPreview}
                              alt="Logo preview"
                              className="img-fluid rounded-3 border shadow-sm"
                              style={{
                                maxWidth: "200px",
                                maxHeight: "200px",
                                objectFit: "cover",
                              }}
                              onError={(e) => {
                                const target = e.target as HTMLImageElement;
                                console.log(
                                  "Erreur chargement logo dans ModifierEntreprise:",
                                  LogoEPreview,
                                );

                                // Cacher l'image et afficher un message
                                target.style.display = "none";
                                const parent =
                                  target.parentElement?.parentElement;
                                if (parent) {
                                  parent.innerHTML =
                                    '<div class="text-center p-4"><i class="bi bi-image text-muted display-4"></i><p class="text-muted mt-2">Image non trouvée</p></div>';
                                }
                              }}
                            />
                            <Button
                              variant="danger"
                              size="sm"
                              className="position-absolute top-0 end-0 m-2"
                              onClick={() => {
                                setLogoEPreview("");
                                setLogoE("");
                                setLogoEFile(null);
                              }}
                              title="Supprimer le logo"
                            >
                              <i className="bi bi-trash"></i>
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div
                          className="mb-3 d-flex align-items-center justify-content-center border-2 border-dashed rounded-3 p-4 bg-white"
                          style={{
                            height: "200px",
                            backgroundColor: "#f8f9fa",
                            border: "2px dashed #dee2e6",
                          }}
                        >
                          <div className="text-center">
                            <i className="bi bi-cloud-upload display-4 text-muted mb-2"></i>
                            <div className="text-muted">
                              <small>Aucun logo</small>
                            </div>
                          </div>
                        </div>
                      )}
                      <Form.Control
                        type="file"
                        accept="image/*"
                        onChange={handleImageChange}
                        style={{ display: "none" }}
                        id="logo-upload"
                      />
                      <Button
                        as="label"
                        htmlFor="logo-upload"
                        variant="outline-primary"
                        className="w-100 shadow-sm"
                      >
                        <i className="bi bi-upload me-2"></i>
                        {LogoEPreview ? "Changer le logo" : "Ajouter une image"}
                      </Button>
                    </div>
                  </Form.Group>
                </Card.Body>
              </Card>
            </Col>
          </Row>
          <Row>
            <Card className="border-0 shadow-sm mb-3">
              <Card.Header className="bg-white border-0 pt-3">
                <h6 className="mb-0 text-primary">
                  <i className="bi bi-file-text me-2"></i>
                  Contenu des documents
                </h6>
              </Card.Header>
              <Card.Body className="p-3">
                <Row className="g-3">
                  <Col md={12}>
                    <RTFEditor
                      value={EnteteSociete}
                      onChange={setEnteteSociete}
                      label="Entête des documents"
                      placeholder="Entrez le contenu de l'entête avec formatage riche..."
                      required
                    />
                  </Col>
                  <Col md={12}>
                    <RTFEditor
                      value={PiedPageSociete}
                      onChange={setPiedPageSociete}
                      label="Pied de page des documents"
                      placeholder="Entrez le contenu du pied de page avec formatage riche..."
                      required
                    />
                  </Col>
                </Row>
              </Card.Body>
            </Card>
          </Row>

          <div className="d-flex justify-content-end gap-2 mt-4 pt-3 border-top">
            <Button
              variant="secondary"
              onClick={onHide}
              className="px-4"
              disabled={loading}
            >
              <i className="bi bi-x-circle me-2"></i>
              Annuler
            </Button>
            <Button
              variant="success"
              type="submit"
              disabled={loading}
              className="px-4 shadow-sm"
            >
              {loading ? (
                <>
                  <span
                    className="spinner-border spinner-border-sm me-2"
                    role="status"
                    aria-hidden="true"
                  ></span>
                  Ajout en cours...
                </>
              ) : (
                <>
                  <i className="bi bi-check-circle me-2"></i>
                  Modifier l'entreprise
                </>
              )}
            </Button>
          </div>
        </Form>
      </Modal.Body>
    </Modal>
  );
}

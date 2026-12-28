"use client";

import { useEffect, useState } from "react";
import { Alert, Badge, Button, Card, Col, Form, Modal, Row, Spinner, Table } from "react-bootstrap";
import SalleAttenteGuard from "@/components/salleAttente/SalleAttenteGuard";
import { SERVICE_FILE_LABELS, SERVICES_FILE, ServiceFile, MODES_ANNONCE, MODE_ANNONCE_LABELS, type ModeAnnonce, GENRES_VOIX, GENRE_VOIX_LABELS, ELEMENTS_ANNONCE, ELEMENT_ANNONCE_LABELS, type ElementAnnonce, type GenreVoix, type ParametresVoix, VOIX_DEFAUT } from "@/lib/salleAttente";
import { annoncerLocalement, choisirVoix, phraseAppel, voixCorrespondAuGenre } from "@/lib/annonceVocale";

interface Poste {
  _id?: string;
  libelle: string;
  service: ServiceFile;
}

interface Ecran {
  _id: string;
  nom: string;
  services: string[];
  actif: boolean;
  aJeton: boolean;
  jetonCreeLe?: string | null;
}

interface Reglages {
  postes: Poste[];
  ecrans: Ecran[];
  annonce: { voix: boolean; repetitions: number; carillon: boolean; mode: ModeAnnonce } & ParametresVoix;
}

export default function ParametresSalleAttentePage() {
  return (
    <SalleAttenteGuard>
      <Parametrage />
    </SalleAttenteGuard>
  );
}

function Parametrage() {
  const [reglages, setReglages] = useState<Reglages | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [sauvegarde, setSauvegarde] = useState(false);
  const [lienGenere, setLienGenere] = useState<string | null>(null);

  const charger = () => {
    fetch("/api/salle-attente/reglages")
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => setReglages(data.data))
      .catch(() => setErreur("Impossible de charger les réglages."));
  };

  useEffect(charger, []);

  const appliquerDefaut = async () => {
    setSauvegarde(true);
    setErreur(null);
    try {
      const res = await fetch("/api/salle-attente/reglages/defaut", { method: "POST" });
      const corps = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(corps.error || "Application du paramétrage par défaut impossible.");
        return;
      }
      setReglages(corps.data);
      const { postes = 0, ecrans = 0 } = corps.ajoutes || {};
      setMessage(postes || ecrans ? `${postes} poste(s) et ${ecrans} écran(s) ajoutés.` : "Le paramétrage par défaut est déjà en place.");
      setTimeout(() => setMessage(null), 4000);
    } catch {
      setErreur("Erreur réseau.");
    } finally {
      setSauvegarde(false);
    }
  };

  const sauvegarder = async (partiel: Partial<Reglages>) => {
    if (!reglages) return;
    setSauvegarde(true);
    setErreur(null);
    const donnees = { postes: reglages.postes, ecrans: reglages.ecrans, annonce: reglages.annonce, ...partiel };
    // Les lignes de poste encore sans libellé (en cours de saisie) ne sont pas envoyées.
    const postesSaisis = donnees.postes.filter((p) => p.libelle.trim());
    try {
      const res = await fetch("/api/salle-attente/reglages", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...donnees, postes: postesSaisis }),
      });
      const corps = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(corps.error || "Enregistrement impossible.");
        return;
      }
      const enCours = donnees.postes.filter((p) => !p.libelle.trim());
      setReglages({ ...corps.data, postes: [...corps.data.postes, ...enCours] });
      setMessage("Réglages enregistrés.");
      setTimeout(() => setMessage(null), 3000);
    } catch {
      setErreur("Erreur réseau.");
    } finally {
      setSauvegarde(false);
    }
  };

  // Ajout local : le poste est enregistré dès que son libellé est saisi (sortie du champ).
  const ajouterPoste = () => {
    if (!reglages) return;
    setReglages({ ...reglages, postes: [...reglages.postes, { libelle: "", service: "accueil" } as Poste] });
  };

  const majPoste = (index: number, champ: keyof Poste, valeur: string) => {
    if (!reglages) return;
    const postes = reglages.postes.map((p, i) => (i === index ? { ...p, [champ]: valeur } : p));
    setReglages({ ...reglages, postes });
  };

  const supprimerPoste = (index: number) =>
    sauvegarder({ postes: reglages!.postes.filter((_, i) => i !== index) });

  const ajouterEcran = () =>
    sauvegarder({
      ecrans: [
        ...(reglages?.ecrans || []),
        { _id: `nouveau-${Date.now()}`, nom: `Écran ${(reglages?.ecrans.length || 0) + 1}`, services: [], actif: true, aJeton: false } as Ecran,
      ],
    });

  const majEcran = (index: number, partiel: Partial<Ecran>) => {
    if (!reglages) return;
    setReglages({ ...reglages, ecrans: reglages.ecrans.map((e, i) => (i === index ? { ...e, ...partiel } : e)) });
  };

  const basculerServiceEcran = (index: number, service: string) => {
    const ecran = reglages!.ecrans[index];
    const services = ecran.services.includes(service)
      ? ecran.services.filter((s) => s !== service)
      : [...ecran.services, service];
    majEcran(index, { services });
  };

  const supprimerEcran = (index: number) =>
    sauvegarder({ ecrans: reglages!.ecrans.filter((_, i) => i !== index) });

  const genererLien = async (ecran: Ecran) => {
    setErreur(null);
    setLienGenere(null);
    try {
      const res = await fetch(`/api/salle-attente/reglages/ecrans/${ecran._id}/jeton`, { method: "POST" });
      const corps = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(corps.error || "Génération impossible.");
        return;
      }
      setLienGenere(`${window.location.origin}/ecran-attente#t=${corps.jeton}`);
      charger();
    } catch {
      setErreur("Erreur réseau.");
    }
  };

  if (!reglages) {
    return (
      <div className="text-center p-5">
        <Spinner animation="border" />
      </div>
    );
  }

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h4 className="mb-0">
          <i className="bi bi-display me-2 text-primary"></i>Paramétrage — appel patients
        </h4>
        <Button size="sm" variant="outline-secondary" onClick={appliquerDefaut} disabled={sauvegarde} title="Ajoute les postes et écrans par défaut manquants, sans rien modifier ni supprimer">
          <i className="bi bi-magic me-1"></i>Paramétrage par défaut
        </Button>
      </div>
      {erreur && <Alert variant="danger" dismissible onClose={() => setErreur(null)}>{erreur}</Alert>}
      {message && <Alert variant="success">{message}</Alert>}

      <Card className="mb-4">
        <Card.Header className="d-flex justify-content-between align-items-center">
          <strong>Postes d&apos;appel</strong>
          <Button size="sm" variant="outline-primary" onClick={ajouterPoste} disabled={sauvegarde}>
            <i className="bi bi-plus-lg me-1"></i>Ajouter
          </Button>
        </Card.Header>
        <Card.Body>
          <Table bordered hover size="sm" responsive>
            <thead>
              <tr>
                <th>Libellé du poste</th>
                <th>Service</th>
                <th style={{ width: 80 }}></th>
              </tr>
            </thead>
            <tbody>
              {reglages.postes.length === 0 && (
                <tr>
                  <td colSpan={3} className="text-center text-muted">
                    Aucun poste : les appels afficheront le nom du service.
                  </td>
                </tr>
              )}
              {reglages.postes.map((p, i) => (
                <tr key={p._id || i}>
                  <td>
                    <Form.Control
                      size="sm"
                      value={p.libelle}
                      maxLength={100}
                      placeholder="Ex. Bureau 3, Caisse 1"
                      onChange={(e) => majPoste(i, "libelle", e.target.value)}
                      onBlur={() => p.libelle.trim() && sauvegarder({ postes: reglages.postes })}
                    />
                  </td>
                  <td>
                    <Form.Select
                      size="sm"
                      value={p.service}
                      onChange={(e) => {
                        const postes = reglages.postes.map((x, j) => (j === i ? { ...x, service: e.target.value as ServiceFile } : x));
                        if (p.libelle.trim()) sauvegarder({ postes });
                        else setReglages({ ...reglages, postes });
                      }}
                    >
                      {SERVICES_FILE.map((s) => (
                        <option key={s} value={s}>{SERVICE_FILE_LABELS[s]}</option>
                      ))}
                    </Form.Select>
                  </td>
                  <td className="text-center">
                    <Button size="sm" variant="outline-danger" onClick={() => supprimerPoste(i)} disabled={sauvegarde}>
                      <i className="bi bi-trash"></i>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card.Body>
      </Card>

      <Card className="mb-4">
        <Card.Header className="d-flex justify-content-between align-items-center">
          <strong>Écrans TV</strong>
          <Button size="sm" variant="outline-primary" onClick={ajouterEcran} disabled={sauvegarde}>
            <i className="bi bi-plus-lg me-1"></i>Ajouter
          </Button>
        </Card.Header>
        <Card.Body>
          <Table bordered hover size="sm" responsive>
            <thead>
              <tr>
                <th>Nom de l&apos;écran</th>
                <th>Services affichés (vide = tous)</th>
                <th>Actif</th>
                <th>Lien d&apos;accès</th>
                <th style={{ width: 60 }}></th>
              </tr>
            </thead>
            <tbody>
              {reglages.ecrans.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center text-muted">
                    Aucun écran configuré.
                  </td>
                </tr>
              )}
              {reglages.ecrans.map((e, i) => (
                <tr key={e._id || i}>
                  <td>
                    <Form.Control
                      size="sm"
                      value={e.nom}
                      maxLength={100}
                      onChange={(ev) => majEcran(i, { nom: ev.target.value })}
                      onBlur={() => e.nom.trim() && sauvegarder({ ecrans: reglages.ecrans })}
                    />
                  </td>
                  <td>
                    <div className="d-flex flex-wrap gap-2">
                      {SERVICES_FILE.map((s) => (
                        <Form.Check
                          key={s}
                          type="checkbox"
                          id={`ecran-${e._id}-${s}`}
                          label={SERVICE_FILE_LABELS[s]}
                          checked={e.services.includes(s)}
                          onChange={() => basculerServiceEcran(i, s)}
                          onBlur={() => sauvegarder({ ecrans: reglages.ecrans })}
                        />
                      ))}
                    </div>
                  </td>
                  <td className="text-center">
                    <Form.Check
                      type="switch"
                      id={`ecran-actif-${e._id}`}
                      checked={e.actif}
                      onChange={(ev) => {
                        majEcran(i, { actif: ev.target.checked });
                        sauvegarder({ ecrans: reglages.ecrans.map((x, j) => (j === i ? { ...x, actif: ev.target.checked } : x)) });
                      }}
                    />
                  </td>
                  <td>
                    <Button size="sm" variant="outline-success" onClick={() => genererLien(e)} disabled={!e._id || String(e._id).startsWith("nouveau-")}>
                      {e.aJeton ? "Régénérer le lien" : "Générer le lien"}
                    </Button>
                    {e.aJeton && <Badge bg="secondary" className="ms-1">jeton actif</Badge>}
                  </td>
                  <td className="text-center">
                    <Button size="sm" variant="outline-danger" onClick={() => supprimerEcran(i)} disabled={sauvegarde}>
                      <i className="bi bi-trash"></i>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card.Body>
      </Card>

      <Card className="mb-4">
        <Card.Header>
          <strong>Annonce vocale</strong>
        </Card.Header>
        <Card.Body>
          <Form.Group className="mb-3">
            <Form.Label className="fw-semibold mb-1">Où jouer l&apos;annonce ?</Form.Label>
            <div className="d-flex flex-wrap gap-4">
              {MODES_ANNONCE.map((m) => (
                <Form.Check
                  key={m}
                  type="radio"
                  name="annonce-mode"
                  id={`annonce-mode-${m}`}
                  label={MODE_ANNONCE_LABELS[m]}
                  checked={reglages.annonce.mode === m}
                  onChange={() => sauvegarder({ annonce: { ...reglages.annonce, mode: m } })}
                />
              ))}
            </div>
            <Form.Text muted>
              « PC de l&apos;agent » : l&apos;appel est annoncé par les haut-parleurs de l&apos;ordinateur qui clique sur
              « Appeler » (aucun écran nécessaire) ; les écrans TV éventuels affichent l&apos;appel sans le son.
            </Form.Text>
          </Form.Group>
          <Row className="g-3 align-items-end">
            <Col md={3}>
              <Form.Check
                type="switch"
                id="annonce-voix"
                label="Annonce vocale"
                checked={reglages.annonce.voix}
                onChange={(e) => sauvegarder({ annonce: { ...reglages.annonce, voix: e.target.checked } })}
              />
            </Col>
            <Col md={3}>
              <Form.Check
                type="switch"
                id="annonce-carillon"
                label="Carillon avant l'annonce"
                checked={reglages.annonce.carillon}
                onChange={(e) => sauvegarder({ annonce: { ...reglages.annonce, carillon: e.target.checked } })}
              />
            </Col>
            <Col md={3}>
              <Form.Label className="small text-muted mb-1">Répétitions (1 à 3)</Form.Label>
              <Form.Select
                size="sm"
                value={reglages.annonce.repetitions}
                onChange={(e) => sauvegarder({ annonce: { ...reglages.annonce, repetitions: Number(e.target.value) } })}
              >
                {[1, 2, 3].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </Form.Select>
            </Col>
          </Row>
          <hr className="my-3" />
          <ReglagesVoix reglages={reglages} sauvegarder={sauvegarder} />
        </Card.Body>
      </Card>

      <Modal show={!!lienGenere} onHide={() => setLienGenere(null)} centered>
        <Modal.Header closeButton>
          <Modal.Title>Lien de l&apos;écran</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Alert variant="warning" className="small">
            Copiez ce lien maintenant : il ne sera <strong>plus affiché</strong>. Le régénérer révoque l&apos;ancien lien.
          </Alert>
          <Form.Control readOnly value={lienGenere || ""} onFocus={(e) => e.target.select()} />
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="primary"
            onClick={() => {
              navigator.clipboard?.writeText(lienGenere || "");
              setMessage("Lien copié.");
              setTimeout(() => setMessage(null), 3000);
            }}
          >
            Copier
          </Button>
          <Button variant="secondary" onClick={() => setLienGenere(null)}>
            Fermer
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}

const VITESSES_VOIX: { valeur: number; libelle: string }[] = [
  { valeur: 0.6, libelle: "Très lente" },
  { valeur: 0.7, libelle: "Lente" },
  { valeur: 0.8, libelle: "Normale (défaut)" },
  { valeur: 0.9, libelle: "Un peu rapide" },
  { valeur: 1, libelle: "Rapide" },
  { valeur: 1.2, libelle: "Très rapide" },
];

const VOLUMES_VOIX = [0.25, 0.5, 0.75, 1];

function ReglagesVoix({
  reglages,
  sauvegarder,
}: {
  reglages: Reglages;
  sauvegarder: (partiel: Partial<Reglages>) => Promise<void>;
}) {
  const annonce = { ...VOIX_DEFAUT, ...reglages.annonce };
  const [intro, setIntro] = useState(annonce.intro ?? "");
  const [voixPoste, setVoixPoste] = useState<string | null>(null);
  const [voixRepli, setVoixRepli] = useState(false);

  useEffect(() => {
    setIntro(annonce.intro ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reglages.annonce?.intro]);

  useEffect(() => {
    const maj = () => {
      if (typeof window === "undefined" || !window.speechSynthesis) return;
      const v = choisirVoix(annonce.genre ?? "auto");
      setVoixPoste(v ? v.name : null);
      setVoixRepli(annonce.genre !== "auto" && !!v && !voixCorrespondAuGenre(v, annonce.genre));
    };
    maj();
    window.speechSynthesis?.addEventListener?.("voiceschanged", maj);
    return () => window.speechSynthesis?.removeEventListener?.("voiceschanged", maj);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [annonce.genre]);

  const posteExemple = reglages.postes[0]?.libelle || "Caisse 1";
  const appelExemple = { numero: "A 4789", nomComplet: "KOUASSI JEAN", poste: posteExemple, serviceLibelle: posteExemple };

  const elements = annonce.elements;
  const basculerElement = (element: ElementAnnonce, actif: boolean) => {
    const suivants = actif
      ? ELEMENTS_ANNONCE.filter((e) => elements.includes(e) || e === element)
      : elements.filter((e) => e !== element);
    sauvegarder({ annonce: { ...reglages.annonce, elements: suivants } });
  };

  const vitesseConnue = VITESSES_VOIX.some((v) => v.valeur === annonce.vitesse);

  return (
    <Row className="g-2 align-items-end">
      <Col md={3}>
        <Form.Label className="small text-muted mb-1">Voix</Form.Label>
        {GENRES_VOIX.map((genre) => (
          <Form.Check
            key={genre}
            type="radio"
            name="genreVoix"
            id={`genre-voix-${genre}`}
            label={GENRE_VOIX_LABELS[genre]}
            checked={annonce.genre === genre}
            onChange={() => sauvegarder({ annonce: { ...reglages.annonce, genre } })}
          />
        ))}
      </Col>
      <Col md={3}>
        <Form.Label className="small text-muted mb-1">Vitesse</Form.Label>
        <Form.Select
          size="sm"
          value={String(annonce.vitesse)}
          onChange={(e) => sauvegarder({ annonce: { ...reglages.annonce, vitesse: Number(e.target.value) } })}
        >
          {VITESSES_VOIX.map((v) => (
            <option key={v.valeur} value={String(v.valeur)}>{v.libelle}</option>
          ))}
          {!vitesseConnue && <option value={String(annonce.vitesse)}>Personnalisée ({annonce.vitesse})</option>}
        </Form.Select>
      </Col>
      <Col md={3}>
        <Form.Label className="small text-muted mb-1">Volume</Form.Label>
        <Form.Select
          size="sm"
          value={String(annonce.volume)}
          onChange={(e) => sauvegarder({ annonce: { ...reglages.annonce, volume: Number(e.target.value) } })}
        >
          {VOLUMES_VOIX.map((v) => (
            <option key={v} value={String(v)}>{Math.round(v * 100)} %</option>
          ))}
          {!VOLUMES_VOIX.includes(annonce.volume) && (
            <option value={String(annonce.volume)}>{Math.round(annonce.volume * 100)} %</option>
          )}
        </Form.Select>
      </Col>
      <Col md={3}>
        <Form.Label className="small text-muted mb-1">Texte d&apos;introduction</Form.Label>
        <Form.Control
          size="sm"
          maxLength={30}
          placeholder="Ticket"
          value={intro}
          onChange={(e) => setIntro(e.target.value)}
          onBlur={() => {
            const valeur = intro.trim();
            if (valeur !== (annonce.intro ?? "")) sauvegarder({ annonce: { ...reglages.annonce, intro: valeur } });
          }}
        />
      </Col>
      <Col md={6}>
        <Form.Label className="small text-muted mb-1">Éléments lus</Form.Label>
        <div>
          {ELEMENTS_ANNONCE.map((element) => (
            <span key={element} className="me-3">
              <Form.Check
                inline
                type="checkbox"
                id={`element-${element}`}
                label={ELEMENT_ANNONCE_LABELS[element]}
                checked={elements.includes(element)}
                disabled={elements.length === 1 && elements.includes(element)}
                onChange={(e) => basculerElement(element, e.target.checked)}
              />
              {element === "nom" && elements.includes("nom") && (
                <Form.Text className="text-warning d-block">
                  Confidentialité : le nom sera prononcé à voix haute dans la salle d&apos;attente.
                </Form.Text>
              )}
            </span>
          ))}
        </div>
      </Col>
      <Col md={6} className="d-flex align-items-center gap-2">
        <Button
          size="sm"
          variant="outline-primary"
          onClick={() => annoncerLocalement(appelExemple, { ...annonce, voix: true, repetitions: 1 })}
        >
          🔊 Tester la voix
        </Button>
        <div>
          <Form.Text className="d-block">
            Aperçu : « {phraseAppel(appelExemple, annonce)} »
          </Form.Text>
          <Form.Text className="d-block">
            Voix utilisée sur ce poste : {voixPoste || "voix par défaut de l'appareil"}
          </Form.Text>
          {voixRepli && (
            <Form.Text className="d-block text-warning">
              Aucune voix {annonce.genre === "homme" ? "homme" : "femme"} française sur ce poste : voix par défaut utilisée. La TV peut avoir d&apos;autres voix.
            </Form.Text>
          )}
        </div>
      </Col>
    </Row>
  );
}

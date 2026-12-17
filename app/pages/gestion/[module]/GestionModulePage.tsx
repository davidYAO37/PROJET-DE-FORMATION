"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Alert, Badge, Button, Form, Modal, Spinner, Table } from "react-bootstrap";
import { GESTION_MODULES, type GestionModule } from "@/lib/gestionCatalogue";
import { STATUTS_GESTION } from "@/lib/gestionValidation";
import styles from "./gestion.module.css";
import { useLicenceModules } from "@/hooks/useLicenceModules";
import GestionParcoursPanel from "./GestionParcoursPanel";
import GestionPaiePanel from "./GestionPaiePanel";
import GestionNotificationsPanel from "./GestionNotificationsPanel";

type Fiche = Record<string, any>;
type Champ = { cle: string; label: string; type?: string; choix?: readonly string[]; requis?: boolean };
const champsSpecifiques: Record<GestionModule, Champ[]> = {
  personnel: [
    { cle: "poste", label: "Poste / fonction" }, { cle: "email", label: "Email professionnel", type: "email" },
    { cle: "telephone", label: "Téléphone" }, { cle: "contrat", label: "Type de contrat", choix: ["CDI", "CDD", "Stage", "Prestation"], requis: true },
    { cle: "debut", label: "Date d’embauche", type: "date", requis: true }, { cle: "fin", label: "Fin du contrat", type: "date" },
  ],
  parc_informatique: [
    { cle: "marque", label: "Marque / modèle" }, { cle: "serie", label: "Numéro de série" },
    { cle: "detenteur", label: "Détenteur / responsable" }, { cle: "prochaineMaintenance", label: "Prochain entretien", type: "date" },
  ],
  consommables: [{ cle: "unite", label: "Unité de stock", requis: true }, { cle: "seuil", label: "Seuil d’alerte", type: "number" }],
};
const date = (value: unknown) => value ? new Date(String(value)).toLocaleDateString("fr-CI", { timeZone: "Africa/Abidjan" }) : "—";
const icones: Record<string, string> = {
  personnel: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  parc_informatique: "M3 3h18v13H3zM8 21h8M12 16v5M7 7h10M7 11h6",
  consommables: "m12 3 9 5-9 5-9-5 9-5ZM3 8v9l9 5 9-5V8M12 13v9M7.5 5.5l9 5",
  calendrier: "M8 2v4M16 2v4M3 10h18M3 4h18v18H3zM8 14h2M14 14h2M8 18h2",
  configuration: "M12 3 3 7v6c0 5 9 9 9 9s9-4 9-9V7l-9-4ZM8 12l3 3 5-6",
  recherche: "M21 21l-5-5M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13",
  retour: "m14 7-5 5 5 5M9 12h12", plus: "M12 5v14M5 12h14",
};
function Icone({ nom, taille = 19 }: { nom: string; taille?: number }) {
  return <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icones[nom] || icones.configuration} /></svg>;
}
const titresRegistre: Record<GestionModule, { titre: string; description: string; compteur: string }> = {
  personnel: { titre: "Répertoire du personnel", description: "Un point d’accès à vos collaborateurs, contrats et parcours RH.", compteur: "Collaborateurs enregistrés" },
  parc_informatique: { titre: "Inventaire des équipements", description: "Retrouvez vos équipements, leurs affectations et leurs échéances.", compteur: "Équipements inventoriés" },
  consommables: { titre: "Catalogue des consommables", description: "Consultez les disponibilités et accédez aux mouvements de chaque article.", compteur: "Articles référencés" },
};

export default function GestionModulePage({ module }: { module: GestionModule }) {
  const { modules, loading, isBlocked } = useLicenceModules();
  if (loading) return <div className="text-center p-5" role="status"><Spinner size="sm" /> Vérification de la licence…</div>;
  if (isBlocked || !modules?.includes(module)) return <Alert variant="warning" className="m-4">Ce module n’est pas inclus dans votre licence ou votre licence est bloquée. <Link href="/dashboard">Retour au tableau de bord</Link></Alert>;
  return <GestionModuleContenu key={module} module={module} modulesInclus={modules} />;
}

function GestionModuleContenu({ module, modulesInclus }: { module: GestionModule; modulesInclus: readonly string[] }) {
  const catalogue = GESTION_MODULES[module];
  const [board, setBoard] = useState<Fiche>({ data: [], alertes: [], total: 0, totalGlobal: 0 });
  const [page, setPage] = useState(1);
  const [recherche, setRecherche] = useState("");
  const [onglet, setOnglet] = useState("fiches");
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState("");
  const [succes, setSucces] = useState("");
  const [busy, setBusy] = useState(false);
  const [fiche, setFiche] = useState<Fiche | null>(null);
  const [operation, setOperation] = useState<{ type: string; fiche: Fiche } | null>(null);
  const [operationData, setOperationData] = useState<Fiche>({});
  const [detail, setDetail] = useState<Fiche | null>(null);
  const [defaut, setDefaut] = useState(false);
  const [reglages, setReglages] = useState<Fiche | null>(null);
  const [revision, setRevision] = useState(0);
  const [dossierParcours, setDossierParcours] = useState<string | null>(null);
  const endpoint = `/api/gestion/${module}`;

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setChargement(true);
      setErreur("");
      try {
        const res = await fetch(`${endpoint}?page=${page}&q=${encodeURIComponent(recherche)}`, { signal: controller.signal });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Chargement impossible.");
        setBoard(json);
      } catch (e: any) {
        if (e.name !== "AbortError") { setErreur(e.message); setBoard({ data: [], alertes: [], total: 0, totalGlobal: 0 }); }
      } finally { if (!controller.signal.aborted) setChargement(false); }
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [endpoint, page, recherche, revision]);

  const envoyer = useCallback(async (payload: Fiche) => {
    setBusy(true); setErreur(""); setSucces("");
    try {
      const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Opération impossible.");
      setRevision((n) => n + 1);
      setSucces(json.message || "Enregistrement effectué.");
      return true;
    } catch (e: any) { setErreur(e.message); return false; }
    finally { setBusy(false); }
  }, [endpoint]);

  const champs: Champ[] = [
    { cle: "reference", label: module === "personnel" ? "Matricule" : "Référence", requis: true },
    { cle: "designation", label: module === "personnel" ? "Nom et prénoms" : "Désignation", requis: true },
    { cle: "categorie", label: module === "personnel" ? "Catégorie / équipe" : "Catégorie", choix: board.parametres?.categories || catalogue.categories },
    { cle: "statut", label: "Statut", choix: STATUTS_GESTION[module], requis: true },
    { cle: "service", label: "Service" }, { cle: "site", label: "Site / emplacement" }, ...champsSpecifiques[module],
  ];
  const modifier = (item?: Fiche) => {
    const initial: Fiche = item ? { ...item } : { statut: STATUTS_GESTION[module][0], site: board.parametres?.site || "Site principal", contrat: "CDI", unite: "pièce", seuil: 0 };
    for (const champ of champs.filter((c) => c.type === "date")) initial[champ.cle] = initial[champ.cle]?.slice(0, 10) || "";
    setFiche(initial);
  };
  const ouvrirDetail = async (item: Fiche) => {
    setErreur("");
    try {
      const res = await fetch(`${endpoint}?id=${item._id}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Historique indisponible.");
      setDetail(json.data);
    } catch (e: any) { setErreur(e.message); }
  };
  const soumettreOperation = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!operation) return;
    if (await envoyer({ action: operation.type, id: operation.fiche._id, version: operation.fiche.version, ...operationData,
      quantite: operationData.sens === "sortie" ? -Number(operationData.quantite) : Number(operationData.quantite),
    })) setOperation(null);
  };

  const groupes = board.statistiques?.statuts || [];
  const actifs = board.statistiques ? groupes.filter((g: Fiche) => (module === "parc_informatique" ? ["Disponible", "Affecté"] : ["Actif"]).includes(g._id)).reduce((n: number, g: Fiche) => n + g.total, 0) : null;
  const alertesTotal = board.statistiques?.alertesTotal ?? board.alertes.length;
  const categories = board.statistiques?.categories || [];
  return <div className={styles.page} style={{ "--accent": module === "consommables" ? "#047857" : catalogue.color } as React.CSSProperties}>
    <aside className={styles.sidebar}>
      <Link href="/dashboard" className={styles.brand}><span className={styles.brandMark}><Icone nom="configuration" taille={23} /></span><div><strong>Easy Medical</strong><small>Gestion administrative</small></div></Link>
      <div className={styles.sidebarCaption}>ESPACE DE TRAVAIL</div>
      <nav className={styles.modules} aria-label="Modules de gestion">
        {(Object.keys(GESTION_MODULES) as GestionModule[]).filter((key) => modulesInclus.includes(key)).map((key) => <Link key={key} href={`/pages/gestion/${key}`} aria-label={GESTION_MODULES[key].label} aria-current={key === module ? "page" : undefined}><Icone nom={key} taille={20} /><span className={styles.moduleLabel}>{GESTION_MODULES[key].label}</span><span className={styles.moduleCompact} aria-hidden="true">{key === "personnel" ? "Personnel" : key === "parc_informatique" ? "Informatique" : "Consommables"}</span></Link>)}
      </nav>
      <div className={styles.sidebarHelp}><span className={styles.sidebarCaption}>VOTRE ÉTABLISSEMENT</span><strong>Côte d’Ivoire</strong><p>XOF · Africa/Abidjan</p><span className={styles.tag}><Icone nom="configuration" taille={14} />Données par entreprise</span></div>
      <Link href="/dashboard" className={styles.back}><Icone nom="retour" taille={17} />Retour à l’accueil</Link>
    </aside>
    <main className={styles.workspace}>
    <div className={styles.contextbar}><span>Administration <span aria-hidden="true">/</span> <strong>{catalogue.label}</strong></span><span className={styles.contextBadge}><Icone nom="configuration" taille={15} />Espace de gestion sécurisé</span></div>
    <header className={styles.header}>
      <div className={styles.heading}><span className={styles.moduleMark}><Icone nom={module} taille={28} /></span><div>
        <div className={styles.eyebrow}>Gestion administrative / {module === "personnel" ? "Ressources humaines" : module === "consommables" ? "Approvisionnements" : "Patrimoine informatique"}</div>
        <h1>{catalogue.label}</h1><p>{catalogue.description}</p>
      </div></div>
      <div className={styles.actions}><Button variant="outline-secondary" onClick={() => setDefaut(true)}><Icone nom="configuration" taille={16} />Paramétrage par défaut</Button>
        <Button onClick={() => modifier()}><Icone nom="plus" taille={17} />{module === "personnel" ? "Nouveau salarié" : module === "consommables" ? "Nouvel article" : "Nouvel équipement"}</Button></div>
    </header>
    {erreur && <Alert variant="danger" role="alert">{erreur}</Alert>}
    {succes && <Alert variant="success" dismissible onClose={() => setSucces("")}>{succes}</Alert>}
    <section className={styles.stats} aria-label="Indicateurs">
      <article><div className={styles.statIcon}><Icone nom={module} taille={23} /></div><span>{titresRegistre[module].compteur}</span><strong>{chargement ? "—" : board.totalGlobal}</strong><small>Total dans votre établissement</small></article>
      <article><div className={`${styles.statIcon} ${styles.statSuccess}`}><Icone nom="configuration" taille={23} /></div><span>{module === "parc_informatique" ? "Équipements opérationnels" : module === "personnel" ? "Collaborateurs actifs" : "Articles actifs"}</span><strong>{chargement || actifs === null ? "—" : actifs}</strong><small>{module === "parc_informatique" ? "Disponibles ou affectés" : "Fiches au statut actif"}</small></article>
      <article><div className={`${styles.statIcon} ${styles.statWarning}`}><Icone nom="calendrier" taille={23} /></div><span>Points d’attention</span><strong>{chargement ? "—" : alertesTotal}</strong><small>{module === "personnel" ? "Contrats à échéance ou dépassés" : module === "parc_informatique" ? "Entretiens à prévoir sous 30 jours" : "Seuils minimums et ruptures"}</small></article>
      <article><div className={styles.statIcon}><Icone nom="consommables" taille={23} /></div><span>Catégories représentées</span><strong>{chargement || !board.statistiques ? "—" : board.statistiques.categoriesTotal?.[0]?.total || 0}</strong><small>Répartition de l’ensemble du registre</small></article>
    </section>
    {onglet === "fiches" && <section className={styles.insights} aria-label="Vue d’ensemble du module">
      <article className={styles.insightCard}><div className={styles.insightHeading}><div><h2>Répartition par catégorie</h2><p>Les 5 principales catégories de votre registre</p></div><span className={styles.tag}>Vue globale</span></div>
        {categories.length ? <div className={styles.chartRows}>{categories.map((g: Fiche, i: number) => <div className={styles.chartRow} key={g._id || "sans-categorie"}><div><span><i style={{ background: ["var(--accent)", "#7c7bea", "#f5ae58", "#39b8ae", "#97a9c5"][i % 5] }} />{g._id || "Non classé"}</span><strong>{g.total}</strong></div><div className={styles.chartTrack}><span style={{ width: `${board.totalGlobal ? g.total / board.totalGlobal * 100 : 0}%`, background: ["var(--accent)", "#7c7bea", "#f5ae58", "#39b8ae", "#97a9c5"][i % 5] }} /></div></div>)}</div> : <div className={styles.chartEmpty}>{chargement ? "Chargement de la répartition…" : "La répartition apparaîtra dès que vos dossiers seront renseignés."}</div>}
      </article>
      <article className={styles.insightCard}><div className={styles.insightHeading}><div><h2>À surveiller</h2><p>Vos prochaines échéances et priorités</p></div><span className={styles.priorityCount}>{alertesTotal}</span></div>
        <div className={styles.priorities}>{board.alertes.slice(0, 3).map((item: Fiche) => <button key={item._id} onClick={() => modifier(item)}><span className={styles.priorityIcon}><Icone nom="calendrier" taille={18} /></span><span><strong>{item.designation}</strong><small>{module === "consommables" ? `${item.stock} disponible(s) · seuil ${item.seuil}` : date(item.fin || item.prochaineMaintenance)}</small></span><span aria-hidden="true">›</span></button>)}{!board.alertes.length && <div className={styles.chartEmpty}>Aucune échéance à signaler pour le moment.</div>}</div>
        {!!board.alertes.length && <button className={styles.textLink} onClick={() => setOnglet("alertes")}>Voir toutes les alertes <span aria-hidden="true">→</span></button>}
      </article>
    </section>}
    {module === "personnel" && <aside className={styles.guide}><Icone nom="configuration" taille={18} /><span>Les congés, avenants et départs se gèrent dans <strong>Dossier & opérations</strong>. La paie dispose de ses propres permissions et barèmes approuvés.</span></aside>}
    <section className={styles.panel}>
      <div className={styles.toolbar}><div className={styles.tabs} role="tablist" aria-label="Vues du module">
        {[["fiches", "Registre"], ["alertes", "Échéances & alertes"], ["notifications", "Notifications & rappels"], ...(board.droits?.paie ? [["paie", "Paie & bulletins"]] : []), ["parametres", "Paramètres"]].map(([key, label]) => <button key={key} role="tab" aria-selected={onglet === key} onClick={() => setOnglet(key)}>{label}</button>)}
      </div><Button size="sm" variant="outline-secondary" disabled={chargement} onClick={() => setRevision((n) => n + 1)}>Actualiser</Button></div>
      {onglet === "fiches" && <>
        <div className={`${styles.sectionIntro} ${styles.registerIntro}`}><div><h2>{titresRegistre[module].titre}</h2><p>{titresRegistre[module].description}</p></div><span className={styles.tag}>Registre de l’établissement</span></div>
        <div className={styles.search}><div className={styles.searchField}><Icone nom="recherche" taille={18} /><Form.Control aria-label="Rechercher dans le registre" placeholder="Rechercher par nom, référence, catégorie ou service…" value={recherche} onChange={(e) => { setRecherche(e.target.value); setPage(1); }} /></div><span>{board.total} résultat(s) dans le registre</span></div>
        {chargement ? <div className={styles.empty}><Spinner size="sm" /> Chargement du registre…</div> : <Table responsive hover className={styles.table}>
          <thead><tr><th>Référence / désignation</th><th>Catégorie / service</th><th>Statut</th><th>{module === "consommables" ? "Stock disponible" : "Échéance"}</th><th>Actions</th></tr></thead>
          <tbody>{board.data.map((item: Fiche) => <tr key={item._id}>
            <td><div className={styles.recordIdentity}><span className={styles.avatar}>{module === "personnel" ? String(item.designation).split(/\s+/).filter(Boolean).slice(0, 2).map((mot: string) => mot[0]).join("").toUpperCase() : <Icone nom={module} taille={18} />}</span><div className={styles.recordMeta}><strong>{item.designation}</strong><small>{item.reference}</small></div></div></td><td><span className={styles.category}>{item.categorie || "Non classé"}</span><small>{item.service || item.site}</small></td>
            <td><Badge className={styles.statusBadge} data-tone={["En panne", "Suspendu", "Perdu", "Volé"].includes(item.statut) ? "warning" : ["Sorti", "Réformé", "Inactif"].includes(item.statut) ? "neutral" : "success"} bg="light">{item.statut}</Badge></td>
            <td>{module === "consommables" ? <><strong className={item.stock <= item.seuil ? styles.warning : ""}>{item.stock} {item.unite}</strong><small>Seuil : {item.seuil}</small></> : date(module === "personnel" ? item.fin : item.prochaineMaintenance)}</td>
            <td><div className={styles.rowActions}><Button variant="outline-secondary" size="sm" onClick={() => modifier(item)}>Modifier</Button><Button variant="light" size="sm" onClick={() => ouvrirDetail(item)}>Historique</Button><Button variant="outline-primary" size="sm" onClick={() => setDossierParcours(item._id)}>Dossier & opérations</Button>
              {module !== "personnel" && <Button variant="outline-primary" size="sm" onClick={() => { setOperation({ type: module === "consommables" ? "mouvement" : "maintenance", fiche: item }); setOperationData({ sens: "entree", quantite: 1, motif: "", beneficiaire: "", cle: crypto.randomUUID() }); }}>{module === "consommables" ? "Entrée / sortie" : "Entretien réalisé"}</Button>}</div></td>
          </tr>)}{!board.data.length && <tr><td colSpan={5}><div className={styles.empty}><strong>{recherche ? "Aucun résultat" : "Votre registre est prêt"}</strong><p>{recherche ? "Essayez un autre terme de recherche." : "Ajoutez votre première fiche avec le bouton en haut de page."}</p></div></td></tr>}</tbody>
        </Table>}
        <footer className={styles.pagination}><Button variant="light" size="sm" disabled={page === 1 || chargement} onClick={() => setPage((n) => n - 1)}>Précédent</Button><span>Page {page} / {Math.max(1, Math.ceil(board.total / 25))}</span><Button variant="light" size="sm" disabled={page * 25 >= board.total || chargement} onClick={() => setPage((n) => n + 1)}>Suivant</Button></footer>
      </>}
      {onglet === "alertes" && <div className={styles.content}><Alert variant="light">Vue instantanée des échéances. Consultez « Notifications & rappels » pour le suivi persistant, les emails et l’état du planificateur.</Alert>
        {board.alertes.map((item: Fiche) => <div className={styles.alertRow} key={item._id}><div><strong>{item.designation}</strong><small>{item.reference}</small></div><span>{module === "consommables" ? `${item.stock} disponible(s) · seuil ${item.seuil}` : date(item.fin || item.prochaineMaintenance)}</span><Button variant="outline-secondary" size="sm" onClick={() => modifier(item)}>Consulter</Button></div>)}
        {!board.alertes.length && <div className={styles.empty}>Aucune alerte à afficher.</div>}</div>}
      {onglet === "notifications" && <GestionNotificationsPanel module={module} />}
      {onglet === "paie" && board.droits?.paie && <GestionPaiePanel />}
      {onglet === "parametres" && <div className={styles.content}><h2>Configuration de l’entreprise</h2><p>Les valeurs proposées sont des recommandations de gestion. L’initialisation ne remplace jamais vos paramètres existants.</p>
        {board.parametres && <Button variant="outline-primary" onClick={() => setReglages({ site: board.parametres.site, categories: board.parametres.categories.join("\n") })}>Personnaliser les paramètres</Button>}
        {board.parametres ? <dl className={styles.settings}>{Object.entries({ Pays: "Côte d’Ivoire", Devise: board.parametres.devise, "Fuseau horaire": board.parametres.fuseau, "Site par défaut": board.parametres.site, Catégories: board.parametres.categories?.join(", "), "Version des défauts": board.parametres.versionDefaut }).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{String(value || "—")}</dd></div>)}</dl> : <div className={styles.empty}>Cliquez sur « Paramétrage par défaut » pour initialiser ce module.</div>}
      </div>}
    </section>
    {dossierParcours && <GestionParcoursPanel module={module} dossierId={dossierParcours} onHide={() => setDossierParcours(null)} onChange={() => setRevision(n => n + 1)} />}
    <Modal className={styles.modal} show={!!fiche} onHide={() => !busy && setFiche(null)} size="lg" centered backdrop="static">
      <Form onSubmit={async (e) => { e.preventDefault(); if (await envoyer({ action: fiche?._id ? "modifier" : "creer", id: fiche?._id, version: fiche?.version, data: fiche })) setFiche(null); }}>
        <Modal.Header closeButton={!busy}><Modal.Title>{fiche?._id ? "Modifier la fiche" : "Nouvelle fiche"}</Modal.Title></Modal.Header>
        <Modal.Body>{erreur && <Alert variant="danger">{erreur}</Alert>}<div className={styles.modalIntro}><h3>Informations générales</h3><p>Renseignez les informations du dossier. Les champs marqués d’un astérisque sont obligatoires.</p></div><div className={styles.formGrid}>{champs.map((champ) => <Form.Group key={champ.cle} controlId={`gestion-${champ.cle}`}><Form.Label>{champ.label}{champ.requis ? " *" : ""}</Form.Label>
          {champ.choix ? <Form.Select required={champ.requis} value={fiche?.[champ.cle] || ""} onChange={(e) => setFiche((f) => ({ ...f, [champ.cle]: e.target.value }))}><option value="">Choisir…</option>{champ.choix.map((v) => <option key={v}>{v}</option>)}</Form.Select> : <Form.Control type={champ.type || "text"} min={champ.type === "number" ? 0 : undefined} maxLength={200} required={champ.requis} value={fiche?.[champ.cle] ?? ""} onChange={(e) => setFiche((f) => ({ ...f, [champ.cle]: e.target.value }))} />}</Form.Group>)}</div>
          <Form.Group className="mt-3" controlId="gestion-notes"><Form.Label>Notes internes</Form.Label><Form.Control as="textarea" rows={3} maxLength={2000} value={fiche?.notes || ""} onChange={(e) => setFiche((f) => ({ ...f, notes: e.target.value }))} /></Form.Group>
          {module === "consommables" && <p className="small text-muted mt-3">Le stock démarre à zéro. Enregistrez une entrée pour votre inventaire d’ouverture. Le stock est tenu en unités de base entières. Ajoutez des conditionnements et conversions dans « Dossier & opérations ».</p>}
        </Modal.Body><Modal.Footer><Button variant="light" disabled={busy} onClick={() => setFiche(null)}>Annuler</Button><Button type="submit" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</Button></Modal.Footer>
      </Form>
    </Modal>
    <Modal className={styles.modal} show={!!operation} onHide={() => !busy && setOperation(null)} centered backdrop="static"><Form onSubmit={soumettreOperation}>
      <Modal.Header closeButton={!busy}><Modal.Title>{operation?.fiche.designation}</Modal.Title></Modal.Header><Modal.Body>{erreur && <Alert variant="danger">{erreur}</Alert>}
        {operation?.type === "mouvement" ? <>
          <Form.Group controlId="mvt-sens" className="mb-3"><Form.Label>Type de mouvement</Form.Label><Form.Select value={operationData.sens} onChange={(e) => setOperationData((d) => ({ ...d, sens: e.target.value }))}><option value="entree">Entrée de stock</option><option value="sortie">Distribution / sortie</option></Form.Select></Form.Group>
          <Form.Group controlId="mvt-qte" className="mb-3"><Form.Label>Quantité ({operation.fiche.unite}) · disponible : {operation.fiche.stock}</Form.Label><Form.Control type="number" min={1} max={1000000} step={1} required value={operationData.quantite} onChange={(e) => setOperationData((d) => ({ ...d, quantite: e.target.value }))} /></Form.Group>
          <Form.Group controlId="mvt-motif" className="mb-3"><Form.Label>Motif / référence justificatif</Form.Label><Form.Control required maxLength={500} value={operationData.motif} onChange={(e) => setOperationData((d) => ({ ...d, motif: e.target.value }))} /></Form.Group>
          <Form.Group controlId="mvt-benef"><Form.Label>Bénéficiaire / service destinataire</Form.Label><Form.Control required={operationData.sens === "sortie"} maxLength={200} value={operationData.beneficiaire} onChange={(e) => setOperationData((d) => ({ ...d, beneficiaire: e.target.value }))} /></Form.Group>
        </> : <>
          <Form.Group controlId="entretien-cr" className="mb-3"><Form.Label>Compte-rendu de l’intervention</Form.Label><Form.Control as="textarea" rows={4} required maxLength={1800} value={operationData.compteRendu || ""} onChange={(e) => setOperationData((d) => ({ ...d, compteRendu: e.target.value }))} /></Form.Group>
          <Form.Group controlId="entretien-date"><Form.Label>Prochaine échéance</Form.Label><Form.Control type="date" required value={operationData.prochaine || ""} onChange={(e) => setOperationData((d) => ({ ...d, prochaine: e.target.value }))} /></Form.Group>
        </>}
      </Modal.Body><Modal.Footer><Button variant="light" disabled={busy} onClick={() => setOperation(null)}>Annuler</Button><Button type="submit" disabled={busy}>Valider</Button></Modal.Footer></Form></Modal>
    <Modal className={styles.modal} show={!!detail} onHide={() => setDetail(null)} size="lg" centered><Modal.Header closeButton><Modal.Title>Historique · {detail?.designation}</Modal.Title></Modal.Header><Modal.Body>
      {[...(detail?.historique || [])].reverse().map((event: Fiche, i) => <div className={styles.alertRow} key={i}><div><strong>{event.action}</strong><small>{event.detail || "Fiche créée"}</small><small>Utilisateur : {event.par}</small></div><span>{date(event.date)}</span></div>)}
      {!!detail?.mouvements?.length && <><h3 className="h6 mt-4">Journal de stock</h3><Table responsive size="sm"><thead><tr><th>Date</th><th>Quantité</th><th>Motif</th><th>Bénéficiaire</th></tr></thead><tbody>{[...detail.mouvements].reverse().map((m: Fiche) => <tr key={m.cle}><td>{date(m.date)}</td><td>{m.quantite > 0 ? "+" : ""}{m.quantite}</td><td>{m.motif}</td><td>{m.beneficiaire || "—"}</td></tr>)}</tbody></Table></>}
    </Modal.Body></Modal>
    <Modal className={styles.modal} show={!!reglages} onHide={() => !busy && setReglages(null)} centered><Form onSubmit={async (e) => { e.preventDefault(); if (await envoyer({ action: "parametres", site: reglages?.site, categories: reglages?.categories.split("\n").map((c: string) => c.trim()).filter(Boolean) })) setReglages(null); }}><Modal.Header closeButton={!busy}><Modal.Title>Personnaliser le module</Modal.Title></Modal.Header><Modal.Body>{erreur && <Alert variant="danger">{erreur}</Alert>}<Form.Group controlId="param-site" className="mb-3"><Form.Label>Site par défaut</Form.Label><Form.Control required maxLength={100} value={reglages?.site || ""} onChange={(e) => setReglages((d) => ({ ...d, site: e.target.value }))} /></Form.Group><Form.Group controlId="param-categories"><Form.Label>Catégories (une par ligne)</Form.Label><Form.Control as="textarea" rows={7} required value={reglages?.categories || ""} onChange={(e) => setReglages((d) => ({ ...d, categories: e.target.value }))} /></Form.Group><p className="small text-muted mt-3">Ces changements ne modifient pas les fiches existantes. Les barèmes de paie restent désactivés.</p></Modal.Body><Modal.Footer><Button variant="light" disabled={busy} onClick={() => setReglages(null)}>Annuler</Button><Button type="submit" disabled={busy}>Enregistrer</Button></Modal.Footer></Form></Modal>
    <Modal className={styles.modal} show={defaut} onHide={() => !busy && setDefaut(false)} centered><Modal.Header closeButton={!busy}><Modal.Title>Initialiser les paramètres CI</Modal.Title></Modal.Header><Modal.Body><p>Cette opération initialise uniquement les paramètres absents, sans changer les fiches ni les stocks.</p><ul><li>Côte d’Ivoire · XOF · Africa/Abidjan</li><li>Site principal</li><li>Catégories : {catalogue.categories.join(", ")}</li></ul>{module === "personnel" && <Alert variant="warning">Aucun barème légal ni calcul de salaire n’est activé par cette opération.</Alert>}{erreur && <Alert variant="danger">{erreur}</Alert>}</Modal.Body><Modal.Footer><Button variant="light" disabled={busy} onClick={() => setDefaut(false)}>Annuler</Button><Button disabled={busy} onClick={async () => { if (await envoyer({ action: "defaut" })) setDefaut(false); }}>Appliquer les défauts</Button></Modal.Footer></Modal>
  </main></div>;
}

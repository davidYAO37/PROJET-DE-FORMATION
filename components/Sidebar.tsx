"use client";

import { useEffect, useState } from "react";
import { Accordion, Button, Modal } from "react-bootstrap";
import { usePathname } from "next/navigation";
import Link from "next/link";
import ListePlanningModal from "./ListePlanningModal";
import DisponibiliteMedecinModal from "./DisponibiliteMedecinModal";
import { useAuthUser } from "@/hooks/useAuthUser";
import { useEntreprise } from "@/hooks/useEntreprise";
import ModifierMotDePasseModal from "@/components/ModifierMotDePasseModal";
import GestionLienAutomate from "@/components/GestionLienAutomate";
import GestionParametreNfs from "@/components/GestionParametreNfs";
import { useRouter } from "next/navigation";
import { ListeAnnulationEncaissementModal, ListeAnnulationFactureModal } from "@/app/pages/servicecaisse/components";
import ProtectedAccordionItem from "@/components/licence/ProtectedAccordionItem";
import { SERVICE_HOME } from "@/lib/permissions";
import { useLicenceModules } from "@/hooks/useLicenceModules";
import { SidebarAside, SidebarBurger, SidebarOverlay, useSidebarDrawer } from "@/components/SidebarShell";

export default function Sidebar() {
  const { open, toggle, close } = useSidebarDrawer();
  const [showListeAnnulationModal, setShowListeAnnulationModal] = useState(false);
  const [showListeEncaissementAnnulationModal, setShowListeEncaissementAnnulationModal] = useState(false);
  const [showModifierMotDePasseModal, setShowModifierMotDePasseModal] = useState(false);
  const [showListePlanningModal, setShowListePlanningModal] = useState(false);
  const [showDisponibiliteModal, setShowDisponibiliteModal] = useState(false);
  const [showLienAutomateModal, setShowLienAutomateModal] = useState(false);
  const [showParametreNfsModal, setShowParametreNfsModal] = useState(false);
  const { user, loading } = useAuthUser();
  const { entreprise } = useEntreprise();
  const { modules, loading: licenceLoading, isBlocked } = useLicenceModules();
  const pathname = usePathname();
  const router = useRouter();

  // Permissions : les utilisateurs non-admin n'ont accès au dashboard que
  // pour leurs actions de paramétrage autorisées.
  const isPrivileged = !loading && (user?.type === "admin" || user?.type === "adminsuper");
  const userActions: string[] = user?.permissions?.actions || [];
  const hasAction = (code: string) =>
    isPrivileged || userActions.includes("*") || userActions.includes(code);
  const hasAnyAction = (...codes: string[]) => codes.some(hasAction);
  const serviceHome = SERVICE_HOME[user?.permissions?.services?.[0] || ""];
  // Modules à inclusion explicite : masqués pendant le chargement ou si la licence est bloquée.
  const licenceOk = !licenceLoading && !isBlocked;
  const modulesGestionVisibles = (["personnel", "parc_informatique", "consommables"] as const).filter(
    (code) => licenceOk && modules?.includes(code) && (isPrivileged || (user?.permissions?.services || []).includes(code))
  );
  const salleAttenteVisible = licenceOk && !!modules?.includes("salle_attente") && isPrivileged;

  // Entrée « Suivi temps réel » : visible seulement si le module est
  // activé pour l'entreprise et accessible à l'utilisateur (admin
  // toujours quand le flag est on, sinon selon ses services).
  const [suiviVisible, setSuiviVisible] = useState(false);
  useEffect(() => {
    let actif = true;
    (async () => {
      try {
        const res = await fetch("/api/suivi/statut");
        const json = await res.json();
        const d = json?.data;
        if (actif) setSuiviVisible(!!d?.actif && (!!d?.autorise || !!d?.isAdmin));
      } catch {
        if (actif) setSuiviVisible(false);
      }
    })();
    return () => { actif = false; };
  }, []);

  const handleListePlanningClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowListePlanningModal(true);
  };

  const handleDisponibiliteClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowDisponibiliteModal(true);
  };

  const handleLogout = () => {
    localStorage.clear();
    router.push('/connexion');
  };

  return (
    <>
      <SidebarBurger open={open} onToggle={toggle} />
      <SidebarOverlay open={open} onClose={close} />
      <SidebarAside open={open} onRequestClose={close}>
        {/* Logo médical moderne */}
        <div className="sidebar-logo-medical mb-4">
          <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
            <rect x="20" y="8" width="8" height="32" rx="4" fill="#fff" />
            <rect x="8" y="20" width="32" height="8" rx="4" fill="#fff" />
            <rect x="22" y="10" width="4" height="28" rx="2" fill="#38bdf8" />
            <rect x="10" y="22" width="28" height="4" rx="2" fill="#38bdf8" />
          </svg>
          <span className="sidebar-title-medical ms-2">EasyMedical</span>
        </div>
        <hr className="sidebar-separator-medical" />
        <ul className="nav flex-column gap-2">
          {/* Tableau de bord */}
          <li>
            <Link
              href="/dashboard"
              className="sidebar-link-medical d-flex align-items-center"
            >
              <i className="bi bi-speedometer2 me-2 text-primary"></i>
              Tableau de bord
            </Link>
          </li>
          <li>
            <Link
              href="/dashboard/direction"
              className="sidebar-link-medical d-flex align-items-center"
            >
              <i className="bi bi-bar-chart-line-fill me-2 text-primary"></i>
              Vue direction
            </Link>
          </li>
          <li>
            <Link
              href="/dashboard/guide"
              className="sidebar-link-medical d-flex align-items-center"
            >
              <i className="bi bi-book-half me-2 text-primary"></i>
              Guide d&apos;utilisation
            </Link>
          </li>
          {!isPrivileged && serviceHome && (
            <li>
              <Link
                href={serviceHome}
                className="sidebar-link-medical d-flex align-items-center"
              >
                <i className="bi bi-arrow-left-circle me-2 text-success"></i>
                Retour à mon service
              </Link>
            </li>
          )}
        </ul>
        <Accordion alwaysOpen className="w-100 px-2">
          {isPrivileged && (
          <>
          <ProtectedAccordionItem
            eventKey="0"
            module="accueil"
            header={
              <>
                <i
                  className="bi bi-people-fill me-2 text-primary"
                  style={{ fontSize: "20px" }}
                ></i>
                Service accueil
              </>
            }
          >
            <ul className="nav flex-column gap-2">
              <li>
                <Link
                  href="/pages/serviceaccueil/tpatient"
                  className="sidebar-link-medical d-flex align-items-center"
                >
                  <i className="bi bi-hospital me-2 text-info"></i> Gestion
                  Accueil
                </Link>
              </li>
            </ul>
          </ProtectedAccordionItem>
          <ProtectedAccordionItem
            eventKey="1"
            module="medecin"
            header={
              <>
                <i
                  className="bi bi-person-badge-fill me-2 text-success"
                  style={{ fontSize: "20px" }}
                ></i>
                Service Médecin
              </>
            }
          >
            <ul className="nav flex-column gap-2">
              <li>
                <Link
                  href="/pages/servicemedecin/tmedecin"
                  className="sidebar-link-medical d-flex align-items-center"
                >
                  <i className="bi bi-person-gear me-2 text-success"></i>{" "}
                  Gestion Médecin
                </Link>
              </li>
            </ul>
            <ul className="nav flex-column gap-2">
              <li>
                <button
                  className="sidebar-link-medical d-flex align-items-center w-100 text-start border-0 bg-transparent"
                  onClick={handleListePlanningClick}
                  style={{ cursor: "pointer" }}
                >
                  <i className="bi bi-calendar-week me-2 text-primary"></i>{" "}
                  Planning Médecin
                </button>
              </li>
            </ul>
            <ul className="nav flex-column gap-2">
              <li>
                <button
                  className="sidebar-link-medical d-flex align-items-center w-100 text-start border-0 bg-transparent"
                  onClick={handleDisponibiliteClick}
                  style={{ cursor: "pointer" }}
                >
                  <i className="bi bi-clock me-2 text-warning"></i>{" "}
                  Disponibilité Médecin
                </button>
              </li>
            </ul>
          </ProtectedAccordionItem>
          <ProtectedAccordionItem
            eventKey="2"
            module="caisse"
            header={
              <>
                <i
                  className="bi bi-cash-stack me-2 text-warning"
                  style={{ fontSize: "20px" }}
                ></i>
                Service caisse
              </>
            }
          >
            <ul className="nav flex-column gap-2">
              <li>
                <Link
                  href="/pages/servicecaisse/tcaisse"
                  className="sidebar-link-medical d-flex align-items-center"
                >
                  <i className="bi bi-cash-coin me-2 text-warning"></i>{" "}
                  Gestion caisse
                </Link>
              </li>
            </ul>
            <ul className="nav flex-column gap-2">
              <li>
                <button
                  className="sidebar-link-medical d-flex align-items-center w-100 text-start border-0 bg-transparent"
                  onClick={() => setShowListeAnnulationModal(true)}
                  style={{ cursor: "pointer" }}
                >
                  <i className="bi bi-exclamation-triangle-fill me-2 text-danger"></i>{" "}
                  Liste à annuler
                </button>
              </li>
            </ul>
            <ul className="nav flex-column gap-2">
              <li>
                <button
                  className="sidebar-link-medical d-flex align-items-center w-100 text-start border-0 bg-transparent"
                  onClick={() =>
                    setShowListeEncaissementAnnulationModal(true)
                  }
                  style={{ cursor: "pointer" }}
                >
                  <i className="bi bi-exclamation-triangle-fill me-2 text-danger"></i>{" "}
                  Encaissements à annuler
                </button>
              </li>
            </ul>
          </ProtectedAccordionItem>
          <ProtectedAccordionItem
            eventKey="3"
            module="comptabilite"
            header={
              <>
                <i
                  className="bi bi-calculator-fill me-2 text-secondary"
                  style={{ fontSize: "20px" }}
                ></i>
                Service comptabilité
              </>
            }
          >
            <ul className="nav flex-column gap-2">
              <li>
                <Link
                  href="/pages/servicecomptabilite/tcompta"
                  className="sidebar-link-medical d-flex align-items-center"
                >
                  <i className="bi bi-receipt me-2 text-secondary"></i>{" "}
                  Gestion Comptabilité
                </Link>
              </li>
            </ul>
          </ProtectedAccordionItem>
          <ProtectedAccordionItem
            eventKey="3b"
            module="facturation"
            header={
              <>
                <i
                  className="bi bi-receipt-cutoff me-2 text-primary"
                  style={{ fontSize: "20px" }}
                ></i>
                Service Facturation
              </>
            }
          >
            <ul className="nav flex-column gap-2">
              <li>
                <Link
                  href="/pages/servicefacturation/tfacturation"
                  className="sidebar-link-medical d-flex align-items-center"
                >
                  <i className="bi bi-receipt-cutoff me-2 text-primary"></i>{" "}
                  Gestion Facturation
                </Link>
              </li>
            </ul>
          </ProtectedAccordionItem>
          <ProtectedAccordionItem
            eventKey="4"
            module="pharmacie"
            header={
              <>
                <i
                  className="bi bi-capsule me-2 text-danger"
                  style={{ fontSize: "20px" }}
                ></i>
                Service Pharmacie
              </>
            }
          >
            <ul className="nav flex-column gap-2">
              <li>
                <Link
                  href="/pages/servicepharmacie"
                  className="sidebar-link-medical d-flex align-items-center"
                >
                  <i className="bi bi-prescription2 me-2 text-danger"></i>{" "}
                  Gestion Pharmacie
                </Link>
              </li>
            </ul>
          </ProtectedAccordionItem>
          <ProtectedAccordionItem
            eventKey="5"
            module="biologiste"
            header={
              <>
                <i
                  className="bi bi-microscope me-2 text-info"
                  style={{ fontSize: "20px" }}
                ></i>
                Service biologiste
              </>
            }
          >
            <ul className="nav flex-column gap-2">
              <li>
                <Link
                  href="/pages/servicebiologiste/tbiologiste"
                  className="sidebar-link-medical d-flex align-items-center"
                >
                  <i className="bi bi-clipboard2-pulse me-2 text-info"></i>{" "}
                  Gestion Biologiste
                </Link>
              </li>
              {isPrivileged && (
                <>
                  <li>
                    <button
                      className="sidebar-link-medical d-flex align-items-center w-100 text-start border-0 bg-transparent"
                      onClick={() => setShowLienAutomateModal(true)}
                      style={{ cursor: "pointer" }}
                    >
                      <i className="bi bi-link-45deg me-2 text-danger"></i>{" "}
                      Liens Automates
                    </button>
                  </li>
                  <li>
                    <button
                      className="sidebar-link-medical d-flex align-items-center w-100 text-start border-0 bg-transparent"
                      onClick={() => setShowParametreNfsModal(true)}
                      style={{ cursor: "pointer" }}
                    >
                      <i className="bi bi-droplet-fill me-2 text-primary"></i>{" "}
                      Paramètres NFS
                    </button>
                  </li>
                </>
              )}
            </ul>
          </ProtectedAccordionItem>
          <ProtectedAccordionItem
            eventKey="6"
            module="laboratoire"
            header={
              <>
                <i
                  className="bi bi-virus me-2 text-primary"
                  style={{ fontSize: "20px" }}
                ></i>
                Service laboratoire
              </>
            }
          >
            <ul className="nav flex-column gap-2">
              <li>
                <Link
                  href="/pages/servicelaboratoire/tlaboratoire"
                  className="sidebar-link-medical d-flex align-items-center"
                >
                  <i className="bi bi-droplet me-2 text-primary"></i> Gestion
                  Laboratoire
                </Link>
              </li>
            </ul>
          </ProtectedAccordionItem>
          <ProtectedAccordionItem
            eventKey="7"
            module="infirmier"
            header={
              <>
                <i
                  className="bi bi-heart-pulse-fill me-2 text-info"
                  style={{ fontSize: "20px" }}
                ></i>
                Service Infirmerie
              </>
            }
          >
            <ul className="nav flex-column gap-2">
              <li>
                <Link
                  href="/pages/serviceinfirmier/tinfirmier"
                  className="sidebar-link-medical d-flex align-items-center"
                >
                  <i className="bi bi-bandaid me-2 text-info"></i> Gestion
                  Infirmerie
                </Link>
              </li>
            </ul>
          </ProtectedAccordionItem>
          <ProtectedAccordionItem
            eventKey="7b"
            module="sagefemme"
            header={
              <>
                <i
                  className="bi bi-person-hearts me-2 text-danger"
                  style={{ fontSize: "20px" }}
                ></i>
                Service Sage-Femme
              </>
            }
          >
            <ul className="nav flex-column gap-2">
              <li>
                <Link
                  href="/pages/servicesagefemme/tsagefemme"
                  className="sidebar-link-medical d-flex align-items-center"
                >
                  <i className="bi bi-person-hearts me-2 text-danger"></i> Gestion
                  Maternité
                </Link>
              </li>
            </ul>
          </ProtectedAccordionItem>
          <ProtectedAccordionItem
            eventKey="8"
            module="radio"
            header={
              <>
                <i
                  className="bi bi-broadcast me-2 text-info"
                  style={{ fontSize: "20px" }}
                ></i>
                Service Radiologie
              </>
            }
          >
            <ul className="nav flex-column gap-2">
              <li>
                <Link
                  href="/pages/serviceradio/tradio"
                  className="sidebar-link-medical d-flex align-items-center"
                >
                  <i className="bi bi-broadcast me-2 text-info"></i> Gestion
                  Radiologie
                </Link>
              </li>
            </ul>
          </ProtectedAccordionItem>
          </>
          )}
          {/* Gestion administrative : modules à inclusion explicite */}
          {modulesGestionVisibles.length > 0 && (
            <Accordion.Item eventKey="gestion">
              <Accordion.Header>
                <i className="bi bi-briefcase-fill me-2 text-primary" style={{ fontSize: "20px" }}></i>
                Gestion administrative
              </Accordion.Header>
              <Accordion.Body className="ps-2">
                <ul className="nav flex-column gap-2">
                  {modulesGestionVisibles.map((code) => (
                    <li key={code}>
                      <Link href={`/pages/gestion/${code}`} className="sidebar-link-medical d-flex align-items-center">
                        <i className={`bi ${code === "personnel" ? "bi-people" : code === "parc_informatique" ? "bi-pc-display" : "bi-box-seam"} me-2 text-primary`}></i>
                        {code === "personnel" ? "Personnel & contrats" : code === "parc_informatique" ? "Parc informatique" : "Consommables"}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Accordion.Body>
            </Accordion.Item>
          )}
          {/* Salle d'attente / appel patients (inclusion explicite) */}
          {salleAttenteVisible && (
            <Accordion.Item eventKey="salle-attente">
              <Accordion.Header>
                <i className="bi bi-megaphone-fill me-2 text-warning" style={{ fontSize: "20px" }}></i>
                Salle d&apos;attente
              </Accordion.Header>
              <Accordion.Body className="ps-2">
                <ul className="nav flex-column gap-2">
                  <li>
                    <Link href="/dashboard/salle-attente" className="sidebar-link-medical d-flex align-items-center">
                      <i className="bi bi-megaphone me-2 text-warning"></i>
                      Appel patients
                    </Link>
                  </li>
                </ul>
              </Accordion.Body>
            </Accordion.Item>
          )}
          {/* Paramètre utilisateur */}
          <Accordion.Item eventKey="9">
            <Accordion.Header>
              <i
                className="bi bi-gear-fill me-2 text-dark"
                style={{ fontSize: "22px" }}
              ></i>
              Paramètres
            </Accordion.Header>
            <Accordion.Body className="ps-2">
              <ul className="nav flex-column gap-2">
                {/* Parametre clinique */}
                {hasAnyAction(
                  "parametrage_actes_clinique",
                  "parametrage_assurances",
                  "parametrage_actes_radio",
                  "parametrage_medecins",
                  "parametrage_general",
                  "gestion_utilisateurs"
                ) && (
                <Accordion.Item eventKey="10">
                  <Accordion.Header>
                    <i
                      className="bi bi-clipboard-data me-2 text-primary"
                      style={{ fontSize: "20px" }}
                    ></i>
                    Paramètre clinique
                  </Accordion.Header>
                  <Accordion.Body className="ps-2">
                    <ul className="nav flex-column gap-2">
                      {hasAction("parametrage_actes_clinique") && (
                      <li>
                        <Link
                          href="/dashboard/parametres/actes"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-stethoscope me-2 text-success"></i>{" "}
                          Gestion Actes Cliniques
                        </Link>
                      </li>
                      )}
                      {hasAction("parametrage_assurances") && (
                      <li>
                        <Link
                          href="/dashboard/parametres/SocietePartenaire"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-people-fill me-2 text-primary"></i>{" "}
                          Gestion Sociétés Partenaires
                        </Link>
                      </li>
                      )}
                      {hasAction("parametrage_actes_clinique") && (
                      <li>
                        <Link
                          href="/dashboard/parametres/affection"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-heart-pulse me-2 text-danger"></i>{" "}
                          Gestion Affection
                        </Link>
                      </li>
                      )}
                      {hasAction("parametrage_actes_radio") && (
                      <li>
                        <Link
                          href="/dashboard/parametres/parametreCRendu"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-file-medical me-2 text-primary"></i>{" "}
                          Paramètre Compte rendu
                        </Link>
                      </li>
                      )}
                      {hasAction("gestion_utilisateurs") && (
                      <li>
                        {!loading && user ? (
                          user.type === "adminsuper" ? (
                            <Link
                              href="/dashboard/signupdev"
                              className="sidebar-link-medical d-flex align-items-center"
                            >
                              <i className="bi bi-person-plus-fill me-2 text-dark"></i>{" "}
                              Gestion Utilisateurs
                            </Link>
                          ) : (
                            <Link
                              href="/dashboard/signup"
                              className="sidebar-link-medical d-flex align-items-center"
                            >
                              <i className="bi bi-person-plus-fill me-2 text-dark"></i>{" "}
                              Gestion Utilisateurs
                            </Link>
                          )
                        ) : (
                          <Link
                            href="/dashboard/signup"
                            className="sidebar-link-medical d-flex align-items-center"
                          >
                            <i className="bi bi-person-plus-fill me-2 text-dark"></i>{" "}
                            Gestion Utilisateurs
                          </Link>
                        )}
                      </li>
                      )}
                      {/* gestion des chambres */}
                      {hasAction("parametrage_general") && (
                      <li>
                        <Link
                          href="/dashboard/parametres/chambres"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-door-closed-fill me-2 text-info"></i>{" "}
                          Gestion Chambres
                        </Link>
                      </li>
                      )}



                      {hasAction("parametrage_medecins") && (
                      <li>
                        <Link
                          href="/dashboard/parametres/medecin"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-person-badge-fill me-2 text-success"></i>{" "}
                          Gestion Medecins
                        </Link>
                      </li>
                      )}
                      {hasAction("parametrage_medecins") && (
                      <li>
                        <Link
                          href="/dashboard/parametres/prescripteurs"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-person-vcard me-2 text-secondary"></i>{" "}
                          Prescripteurs externes
                        </Link>
                      </li>
                      )}
                      {hasAction("parametrage_general") && entreprise?.travailleAvecApporteur && (
                      <li>
                        <Link
                          href="/dashboard/parametres/apporteurs"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-person-lines-fill me-2 text-warning"></i>{" "}
                          Gestion Apporteurs
                        </Link>
                      </li>
                      )}
                      {hasAction("parametrage_assurances") && (
                      <li>
                        <Link
                          href="/dashboard/parametres/assurances"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-shield-check me-2 text-primary"></i>{" "}
                          Gestion Assurances
                        </Link>
                      </li>
                      )}

                      {hasAction("parametrage_actes_clinique") && (
                      <li>
                        <Link
                          href="/dashboard/parametres/Typeacte"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-tags-fill me-2 text-primary"></i>{" "}
                          Gestion Type d'actes
                        </Link>
                      </li>
                      )}
                      {hasAction("parametrage_general") && (
                      <li>
                        <Link
                          href="/dashboard/parametres/modepaiement"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-credit-card-fill me-2 text-primary"></i>{" "}
                          Gestion Mode Paiement
                        </Link>
                      </li>
                      )}
                      {!loading && user && user.type === "admin" && (
                      <li>
                        <Link
                          href="/dashboard/parametres/nettoyage-factures"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-eraser-fill me-2 text-danger"></i>{" "}
                          Nettoyage factures à solder
                        </Link>
                      </li>
                      )}
                      <li>
                        <button
                          className="sidebar-link-medical d-flex align-items-center w-100 text-start border-0 bg-transparent"
                          onClick={() => setShowModifierMotDePasseModal(true)}
                          style={{ cursor: "pointer" }}
                        >
                          <i className="bi bi-key-fill me-2 text-primary"></i>{" "}
                          Mot de passe
                        </button>
                      </li>
                    </ul>
                  </Accordion.Body>
                </Accordion.Item>
                )}

                {/* parametre medicament */}
                {hasAction("parametrage_pharmacie") && (
                <Accordion.Item eventKey="11">
                  <Accordion.Header>
                    <i
                      className="bi bi-capsule me-2 text-primary"
                      style={{ fontSize: "20px" }}
                    ></i>
                    Paramètre médicament
                  </Accordion.Header>
                  <Accordion.Body className="ps-2">
                    <ul className="nav flex-column gap-2">
                      {hasAction("parametrage_pharmacie") && (
                      <li>
                        <Link
                          href="/dashboard/parametres/pharmacie"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-gear-fill me-2 text-secondary"></i>{" "}
                          Mode de gestion
                        </Link>
                      </li>
                      )}
                      {hasAction("parametrage_pharmacie") && (
                      <li>
                        <Link
                          href="/dashboard/parametres/medicaments"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-capsule me-2 text-info"></i>{" "}
                          Liste médicaments
                        </Link>
                      </li>
                      )}
                      {hasAction("parametrage_pharmacie") && (
                      <li>
                        <Link
                          href="/dashboard/medicamentachat"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-cart-check-fill me-2 text-primary"></i>{" "}
                          Gestion Achats
                        </Link>
                      </li>
                      )}
                    </ul>
                  </Accordion.Body>
                </Accordion.Item>
                )}

                {/* Paramètre laboratoire */}
                {hasAction("parametrage_actes_biologie") && (
                <Accordion.Item eventKey="12">
                  <Accordion.Header>
                    <i
                      className="bi bi-virus me-2 text-primary"
                      style={{ fontSize: "20px" }}
                    ></i>
                    Paramètre laboratoire
                  </Accordion.Header>
                  <Accordion.Body className="ps-2">
                    <ul className="nav flex-column gap-2">
                      <li>
                        <Link
                          href="/dashboard/parametres/familleacte"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-collection me-2 text-warning"></i>{" "}
                          Familles Biologiques et actes
                        </Link>
                      </li>
                      <li>
                        <Link
                          href="/dashboard/parametres/parametreLabo"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-droplet-fill me-2 text-primary"></i>{" "}
                          Paramètre Biologie
                        </Link>
                      </li>


                      <li>
                        <Link
                          href="/dashboard/parametres/acteBiologie"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-clipboard-data me-2 text-success"></i>{" "}
                          Acte Biologie
                        </Link>
                      </li>
                      <li>
                        <Link
                          href="/dashboard/parametres/ParametreBiochimie"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-flask me-2 text-info"></i>{" "}
                          Paramètre Biochimie
                        </Link>
                      </li>
                      <li>
                        <Link
                          href="/dashboard/parametres/acteBiochimie"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-clipboard-pulse me-2 text-danger"></i>{" "}
                          Acte Biochimie
                        </Link>
                      </li>
                    </ul>
                  </Accordion.Body>
                </Accordion.Item>
                )}

                {/* Paramètre salle d'attente */}
                {salleAttenteVisible && (
                <Accordion.Item eventKey="13">
                  <Accordion.Header>
                    <i className="bi bi-display me-2 text-primary" style={{ fontSize: "20px" }}></i>
                    Paramètre salle d&apos;attente
                  </Accordion.Header>
                  <Accordion.Body className="ps-2">
                    <ul className="nav flex-column gap-2">
                      <li>
                        <Link
                          href="/dashboard/parametres/salle-attente"
                          className="sidebar-link-medical d-flex align-items-center"
                        >
                          <i className="bi bi-display me-2 text-primary"></i>{" "}
                          Écrans &amp; postes d&apos;appel
                        </Link>
                      </li>
                    </ul>
                  </Accordion.Body>
                </Accordion.Item>
                )}
                {suiviVisible && (
                  <li>
                    <Link
                      href="/pages/suivi-temps-reel"
                      className="sidebar-link-medical d-flex align-items-center"
                    >
                      <i className="bi bi-activity me-2 text-danger"></i>{" "}
                      Suivi temps réel
                    </Link>
                  </li>
                )}
                {!loading && user && user.type !== "adminsuper" && (
                  <li>
                    <Link
                      href="/dashboard/licence"
                      className="sidebar-link-medical d-flex align-items-center"
                    >
                      <i className="bi bi-key me-2 text-success"></i>{" "}
                      Ma licence
                    </Link>
                  </li>
                )}
                {!loading && user && user.type === "adminsuper" && (
                  <>
                    <li>
                      <Link
                        href="/dashboard/parametres/entreprise"
                        className="sidebar-link-medical d-flex align-items-center"
                      >
                        <i className="bi bi-building me-2 text-primary"></i>{" "}
                        Gestion entreprise
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/dashboard/parametres/licences"
                        className="sidebar-link-medical d-flex align-items-center"
                      >
                        <i className="bi bi-key me-2 text-warning"></i>{" "}
                        Gestion licences
                      </Link>
                    </li>

                  </>
                )}
              </ul>
            </Accordion.Body>
          </Accordion.Item>
        </Accordion>
        <div className="px-3 pb-3 mt-3">
          <button
            className="btn btn-danger w-100 d-flex align-items-center justify-content-center gap-2 fw-semibold"
            onClick={handleLogout}
            style={{ cursor: 'pointer' }}
          >
            <i className="bi bi-box-arrow-right"></i>
            <span>Se déconnecter</span>
          </button>
        </div>
      </SidebarAside>

      {/* Modal Liens Automates */}
      <Modal show={showLienAutomateModal} onHide={() => setShowLienAutomateModal(false)} centered size="lg" scrollable backdrop="static" keyboard={false}>
        <Modal.Header closeButton>
          <Modal.Title><i className="bi bi-link-45deg me-2"></i>Liens Automates</Modal.Title>
        </Modal.Header>
        <Modal.Body className="bg-light p-4">
          <GestionLienAutomate />
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowLienAutomateModal(false)}>Fermer</Button>
        </Modal.Footer>
      </Modal>

      {/* Modal Paramètres NFS */}
      <Modal show={showParametreNfsModal} onHide={() => setShowParametreNfsModal(false)} centered size="xl" scrollable backdrop="static" keyboard={false}>
        <Modal.Header closeButton>
          <Modal.Title><i className="bi bi-droplet-fill me-2"></i>Paramètres NFS</Modal.Title>
        </Modal.Header>
        <Modal.Body className="bg-light p-4">
          <GestionParametreNfs />
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowParametreNfsModal(false)}>Fermer</Button>
        </Modal.Footer>
      </Modal>

      {/* Modal pour modifier le mot de passe */}
      <ModifierMotDePasseModal
        show={showModifierMotDePasseModal}
        onHide={() => setShowModifierMotDePasseModal(false)}
      />

      {/* Modal pour la liste des plannings */}
      <ListePlanningModal
        show={showListePlanningModal}
        onHide={() => setShowListePlanningModal(false)}
      />

      {/* Modal pour les disponibilités médecin */}
      <DisponibiliteMedecinModal
        show={showDisponibiliteModal}
        onHide={() => setShowDisponibiliteModal(false)}
      />
      
      {/* Modal pour la liste des annulations factures */}
      <ListeAnnulationFactureModal
        show={showListeAnnulationModal}
        onHide={() => setShowListeAnnulationModal(false)}
      />
      
      {/* Modal pour la liste des annulations encaissements */}
      <ListeAnnulationEncaissementModal
        show={showListeEncaissementAnnulationModal}
        onHide={() => setShowListeEncaissementAnnulationModal(false)}
      />
    </>
  );
}

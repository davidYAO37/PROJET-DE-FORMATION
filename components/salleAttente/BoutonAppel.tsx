"use client";

import { useState } from "react";
import { Badge, Button, Form } from "react-bootstrap";
import { ServiceFile, numeroAffiche } from "@/lib/salleAttente";
import { EtatAppel } from "./useEtatsAppel";
import { annoncerTicketLocalement } from "@/lib/annonceVocale";

export interface BoutonAppelProps {
  service: ServiceFile;
  reference: string;
  nomComplet: string;
  codePrestation?: string;
  IdPatient?: string;
  codeDossier?: string;
  medecinId?: string;
  medecinNom?: string;
  poste?: string;
  etat?: EtatAppel;
  onAppele?: () => void;
}

/**
 * Bouton « Appeler » par ligne d'une liste métier. Affiche ensuite le badge
 * « Appelé HH:MM · n× · poste » et permet le rappel. Invisible tant que le
 * module n'est pas licencié (le parent ne le monte pas).
 */
export default function BoutonAppel(props: BoutonAppelProps) {
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const appeler = async () => {
    setEnCours(true);
    setErreur(null);
    try {
      const res = await fetch("/api/salle-attente/appel-direct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service: props.service,
          reference: props.reference,
          nomComplet: props.nomComplet,
          codePrestation: props.codePrestation,
          IdPatient: props.IdPatient,
          codeDossier: props.codeDossier,
          medecinId: props.medecinId,
          medecinNom: props.medecinNom,
          poste: props.poste,
        }),
      });
      const corps = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(corps.error || "Appel impossible.");
        return;
      }
      annoncerTicketLocalement(corps.data, corps.annonceLocale);
      props.onAppele?.();
    } catch {
      setErreur("Erreur réseau.");
    } finally {
      setEnCours(false);
    }
  };

  const etat = props.etat;
  // Le ticket peut se trouver dans un autre service (même patient, autre étape) :
  // seul l'état dans le service courant pilote le bouton.
  const ici = etat?.serviceCourant === props.service;
  const dejaAppele = ici && etat?.statut === "appele";
  const prisEnCharge = ici && !!etat && ["en_service", "termine"].includes(etat.statut);

  return (
    <span className="d-inline-flex align-items-center gap-1">
      {etat && (
        <Badge bg={prisEnCharge ? "success" : dejaAppele ? "warning" : "secondary"} text={dejaAppele ? "dark" : undefined}>
          {etat.codePrestation || numeroAffiche(etat.numero)}
          {ici && etat.dernierAppel &&
            ` · ${new Date(etat.dernierAppel.date).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} · ${etat.dernierAppel.nb}× · ${etat.dernierAppel.poste}`}
        </Badge>
      )}
      {!prisEnCharge && (
        <Button size="sm" variant={dejaAppele ? "outline-primary" : "primary"} disabled={enCours} onClick={appeler}>
          {enCours ? "…" : dejaAppele ? "Rappeler" : "Appeler"}
        </Button>
      )}
      {erreur && <span className="text-danger small">{erreur}</span>}
    </span>
  );
}

/**
 * Sélecteur compact du poste d'appel à placer au-dessus d'une liste métier.
 * Le choix est mémorisé en localStorage par service (même clé que
 * FileAttenteService).
 */
export function SelecteurPoste({ service, postes }: { service: ServiceFile; postes: { _id: string; libelle: string; service: string }[] }) {
  const postesDuService = postes.filter((p) => p.service === service);
  const [poste, setPoste] = useState(() =>
    typeof window === "undefined" ? "" : localStorage.getItem(`salleAttente.poste.${service}`) || ""
  );
  if (!postesDuService.length) return null;
  const effectif = poste || postesDuService[0].libelle;
  return (
    <Form.Select
      size="sm"
      style={{ width: "auto" }}
      value={effectif}
      onChange={(e) => {
        setPoste(e.target.value);
        localStorage.setItem(`salleAttente.poste.${service}`, e.target.value);
      }}
    >
      {postesDuService.map((p, i) => (
        <option key={p._id || `${p.service}-${p.libelle}-${i}`} value={p.libelle}>
          {p.libelle}
        </option>
      ))}
    </Form.Select>
  );
}

/** Poste d'appel courant (mémorisé) pour un service donné. */
export function posteCourant(service: ServiceFile, postes: { libelle: string; service: string }[]): string | undefined {
  const postesDuService = postes.filter((p) => p.service === service);
  if (!postesDuService.length) return undefined;
  if (typeof window === "undefined") return postesDuService[0].libelle;
  return localStorage.getItem(`salleAttente.poste.${service}`) || postesDuService[0].libelle;
}

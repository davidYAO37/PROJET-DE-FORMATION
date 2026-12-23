"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Form, Spinner, Table } from "react-bootstrap";
import BoutonAppel, { SelecteurPoste, posteCourant } from "@/components/salleAttente/BoutonAppel";
import { useEtatsAppel, usePostesAppel } from "@/components/salleAttente/useEtatsAppel";
import { useSalleAttenteAcces } from "@/hooks/useSalleAttenteAcces";

interface PatientConsultation {
  id: string;
  heure: string;
  nomComplet: string;
  codePrestation?: string;
  designation?: string;
  medecinId?: string;
  medecinNom?: string;
}

interface Medecin {
  _id: string;
  nom?: string;
  prenoms?: string;
  userId?: string;
}

function nomMedecin(m: Medecin): string {
  return [m.nom, m.prenoms].filter(Boolean).join(" ") || "Médecin";
}

/**
 * File « Appel patients » du médecin : liste des consultations du jour
 * affectées au médecin choisi (le médecin connecté par défaut, comme
 * ListePatientAttentes), avec un bouton Appeler par patient.
 */
export default function FileAttenteMedecin() {
  const router = useRouter();
  const moduleActif = useSalleAttenteAcces();
  const postesAppel = usePostesAppel(moduleActif);
  const [medecins, setMedecins] = useState<Medecin[]>([]);
  const [medecinChoisi, setMedecinChoisi] = useState<string | null>(null); // null = pas encore résolu
  const [patients, setPatients] = useState<PatientConsultation[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);

  const references = useMemo(() => patients.map((p) => `consultation:${p.id}`), [patients]);
  const { etats, rafraichir } = useEtatsAppel("medecin", references);

  // Médecin connecté par défaut (même logique que ListePatientAttentes).
  useEffect(() => {
    let actif = true;
    (async () => {
      try {
        const res = await fetch("/api/medecins");
        const liste: Medecin[] = res.ok ? await res.json() : [];
        if (!actif) return;
        setMedecins(Array.isArray(liste) ? liste : []);
        const profilStr = localStorage.getItem("profil");
        const profil = profilStr ? JSON.parse(profilStr) : null;
        const connecte = profil
          ? liste.find(
              (m) =>
                (m.userId && String(m.userId) === String(profil._id)) ||
                String(m._id) === String(profil._id) ||
                (m.nom === profil.nom && m.prenoms === profil.prenom)
            )
          : null;
        setMedecinChoisi(connecte ? String(connecte._id) : "");
      } catch {
        if (actif) setMedecinChoisi("");
      }
    })();
    return () => {
      actif = false;
    };
  }, []);

  const charger = useCallback(
    async (silencieux = false) => {
      if (medecinChoisi === null) return; // résolution du profil en cours
      try {
        if (!silencieux) setChargement(true);
        let lignes: PatientConsultation[] = [];
        if (medecinChoisi === "") {
          // « Tous » : consultations du jour non terminées.
          const res = await fetch("/api/consultation/date", { method: "POST", headers: { "Content-Type": "application/json" } });
          if (!res.ok) throw new Error();
          const data = await res.json();
          lignes = (Array.isArray(data) ? data : []).map((c: any) => ({
            id: String(c.IDCONSULTATION),
            heure: c.Heure_Consultation || "--:--",
            nomComplet: c.PatientNom || "Inconnu",
            codePrestation: c.CodePrestation || undefined,
            designation: c.designationC || undefined,
            medecinId: c.IDMEDECIN || undefined,
            medecinNom: c.MedecinNom || undefined,
          }));
        } else {
          const res = await fetch(`/api/consultations/statistiques?medecinId=${encodeURIComponent(medecinChoisi)}`);
          if (!res.ok) throw new Error();
          const data = await res.json();
          // Même filtre que ListePatientAttentes : attenteMedecin < 2.
          lignes = (data.consultations || [])
            .filter((c: any) => (c.attenteMedecin ?? 0) < 2)
            .map((c: any) => {
              const m = typeof c.IDMEDECIN === "object" && c.IDMEDECIN ? c.IDMEDECIN : null;
              // PatientP contient déjà « Nom Prénoms » : repli sur le patient peuplé seulement s'il est vide.
              const p = typeof c.IdPatient === "object" && c.IdPatient ? c.IdPatient : null;
              const nomPatient = (c.PatientP || "").trim() || [p?.Nom, p?.Prenoms].filter(Boolean).join(" ").trim();
              return {
                id: String(c._id),
                heure: c.Heure_Consultation || "--:--",
                nomComplet: nomPatient || "Inconnu",
                codePrestation: c.CodePrestation || undefined,
                designation: c.designationC || undefined,
                medecinId: m ? String(m._id) : c.IDMEDECIN ? String(c.IDMEDECIN) : medecinChoisi,
                medecinNom: c.Medecin || (m ? nomMedecin(m) : undefined),
              };
            });
        }
        setPatients(lignes);
        setErreur(null);
      } catch {
        setErreur("Erreur de chargement des consultations du jour.");
      } finally {
        setChargement(false);
      }
    },
    [medecinChoisi]
  );

  useEffect(() => {
    if (medecinChoisi === null) return;
    charger();
    const interval = setInterval(() => charger(true), 15000);
    return () => clearInterval(interval);
  }, [charger, medecinChoisi]);

  const medecinCourant = medecinChoisi ? medecins.find((m) => String(m._id) === medecinChoisi) : null;

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <h4 className="mb-0">
          <i className="bi bi-megaphone-fill me-2 text-primary"></i>Appel patients — salle d&apos;attente
        </h4>
      </div>

      <div className="d-flex flex-wrap align-items-end gap-3 mb-3">
        <Form.Group>
          <Form.Label className="small text-muted mb-1">Médecin</Form.Label>
          <Form.Select
            size="sm"
            value={medecinChoisi ?? ""}
            disabled={medecinChoisi === null}
            onChange={(e) => setMedecinChoisi(e.target.value)}
          >
            <option value="">Tous</option>
            {medecins.map((m) => (
              <option key={m._id} value={String(m._id)}>
                {nomMedecin(m)}
              </option>
            ))}
          </Form.Select>
        </Form.Group>
        <Form.Group>
          <Form.Label className="small text-muted mb-1">Poste d&apos;appel</Form.Label>
          <SelecteurPoste service="medecin" postes={postesAppel} />
        </Form.Group>
      </div>

      {medecinCourant && (
        <p className="text-muted small">
          Patients affectés à <strong>{nomMedecin(medecinCourant)}</strong> aujourd&apos;hui (en attente ou en cours).
        </p>
      )}

      {erreur && (
        <Alert variant="danger" dismissible onClose={() => setErreur(null)}>
          {erreur}
        </Alert>
      )}
      {chargement && (
        <div className="text-center p-3">
          <Spinner animation="border" size="sm" />
        </div>
      )}
      {!chargement && patients.length === 0 && (
        <p className="text-muted text-center">Aucun patient en consultation aujourd&apos;hui.</p>
      )}
      {patients.length > 0 && (
        <Table striped bordered hover responsive size="sm">
          <thead>
            <tr>
              <th>Heure</th>
              <th>Patient</th>
              <th>Code prestation</th>
              <th>Motif</th>
              {medecinChoisi === "" && <th>Médecin</th>}
              <th>Appel</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {patients.map((p) => {
              const reference = `consultation:${p.id}`;
              return (
                <tr key={p.id}>
                  <td>{p.heure}</td>
                  <td className="fw-semibold">{p.nomComplet}</td>
                  <td>{p.codePrestation || "—"}</td>
                  <td className="small">{p.designation || "—"}</td>
                  {medecinChoisi === "" && <td className="small">{p.medecinNom || "—"}</td>}
                  <td>
                    <BoutonAppel
                      service="medecin"
                      reference={reference}
                      nomComplet={p.nomComplet}
                      codePrestation={p.codePrestation}
                      medecinId={p.medecinId || (medecinChoisi || undefined)}
                      medecinNom={p.medecinNom || (medecinCourant ? nomMedecin(medecinCourant) : undefined)}
                      poste={posteCourant("medecin", postesAppel)}
                      etat={etats[reference]}
                      onAppele={rafraichir}
                    />
                  </td>
                  <td>
                    <Button
                      variant="outline-primary"
                      size="sm"
                      title="Saisir fiche prescription"
                      onClick={() => router.push(`/pages/servicemedecin/FichePrescriptionMedecin?consultationId=${p.id}`)}
                    >
                      <i className="bi bi-file-earmark-text"></i>
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </div>
  );
}

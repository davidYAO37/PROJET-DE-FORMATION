"use client";

import { useEffect, useState } from "react";
import { Alert, Form, Spinner } from "react-bootstrap";
import { apiIntrant } from "./api";

const SERVICES = [
  { code: "laboratoire", label: "Service laboratoire", detail: "Techniciens laboratoire" },
  { code: "biologiste", label: "Service biologie", detail: "Biologistes" },
] as const;

/**
 * Paramètres d'accès aux intrants — visible uniquement par l'admin du tenant.
 * Choisit les services autorisés ; l'accès fin reste géré par utilisateur via
 * l'actions "intrants_lecture" / "intrants_gestion" (gestion des utilisateurs). L'activation globale
 * (gestionIntrants) est réservée au super-admin.
 */
export default function IntrantParametres() {
  const [services, setServices] = useState<string[]>([]);
  const [gestionIntrants, setGestionIntrants] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "danger"; text: string } | null>(null);

  useEffect(() => {
    apiIntrant("/api/intrants/parametres")
      .then((d) => {
        setServices(d.data?.intrantsServices || []);
        setGestionIntrants(d.data?.gestionIntrants === true);
      })
      .catch((e) => setMessage({ type: "danger", text: e.message }))
      .finally(() => setLoading(false));
  }, []);

  const toggle = async (code: string, coche: boolean) => {
    const nouveaux = coche ? [...new Set([...services, code])] : services.filter((s) => s !== code);
    setServices(nouveaux);
    setSaving(true);
    setMessage(null);
    try {
      const d = await apiIntrant("/api/intrants/parametres", {
        method: "PUT",
        body: JSON.stringify({ services: nouveaux }),
      });
      setServices(d.data?.intrantsServices || nouveaux);
      setMessage({ type: "success", text: "Paramètres enregistrés." });
    } catch (e: any) {
      setMessage({ type: "danger", text: e.message || "Erreur d'enregistrement." });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="d-flex justify-content-center py-5">
        <Spinner animation="border" size="sm" />
      </div>
    );
  }

  return (
    <div className="card border-0 shadow-sm">
      <div className="card-body p-4" style={{ maxWidth: 640 }}>
        <h6 className="mb-1">
          <i className="bi bi-gear me-2 text-primary"></i>Accès à la gestion des intrants
        </h6>
        <p className="text-muted small mb-3">
          Choisissez les services autorisés à utiliser le module. L'accès peut ensuite être
          affiné utilisateur par utilisateur via les actions « intrants_lecture » / « intrants_gestion » dans la gestion
          des utilisateurs.
        </p>

        {!gestionIntrants && (
          <Alert variant="warning" className="py-2 small">
            <i className="bi bi-exclamation-triangle me-1"></i>
            La gestion des intrants n'est pas encore activée pour cette entreprise
            (activation réservée à l'éditeur). Vous pouvez néanmoins préconfigurer les services.
          </Alert>
        )}

        {message && <Alert variant={message.type} className="py-2 small">{message.text}</Alert>}

        {SERVICES.map((s) => (
          <Form.Check
            key={s.code}
            type="checkbox"
            id={`intrant-service-${s.code}`}
            className="mb-2"
            checked={services.includes(s.code)}
            disabled={saving}
            onChange={(e) => toggle(s.code, e.target.checked)}
            label={
              <span>
                <strong>{s.label}</strong>{" "}
                <span className="text-muted small">({s.detail})</span>
              </span>
            }
          />
        ))}

        {saving && <div className="text-muted small mt-2"><Spinner animation="border" size="sm" className="me-2" />Enregistrement…</div>}
      </div>
    </div>
  );
}

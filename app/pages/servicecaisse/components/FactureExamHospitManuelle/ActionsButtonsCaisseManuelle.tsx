"use client";

import { ExamenHospitalisationForm } from "@/types/examenHospitalisation";
import { useState } from "react";
import { Button, Row, Col, Alert } from "react-bootstrap";

type Props = {
  disabled?: boolean;
  formData: ExamenHospitalisationForm;
  lignes?: any[];
  modeModification?: boolean;
  examenHospitId?: string;
  onSubmit?: (payload: any) => Promise<void>;
  onSuccess?: () => void;
  onError?: (message: string) => void;
};

export default function ActionsButtonsCaisseManuelle({
  disabled = false,
  modeModification = false,
  onSubmit,
  onError,
}: Props) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>("");

  const handleSubmit = async () => {
    if (isSubmitting || disabled || !onSubmit) return;

    try {
      setErrorMessage("");
      setIsSubmitting(true);
      await onSubmit({});
    } catch (err: any) {
      const message = err?.message || "❌ Erreur lors de l'enregistrement";
      setErrorMessage(message);
      onError?.(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Row className="mt-4">
      <Col>
        {errorMessage && (
          <Alert
            variant="danger"
            dismissible
            onClose={() => setErrorMessage("")}
          >
            {errorMessage}
          </Alert>
        )}
        <Button
          variant="success"
          size="lg"
          className="w-100"
          disabled={disabled || isSubmitting}
          onClick={handleSubmit}
        >
          {isSubmitting
            ? "⏳ Enregistrement en cours..."
            : modeModification
              ? "📝 Valider la facture"
              : "💾 Enregistrer la facture"}
        </Button>
      </Col>
    </Row>
  );
}

"use client";

import { Accordion, Alert, Badge } from "react-bootstrap";
import { GuideService } from "@/lib/guideContent";

interface ServiceGuidePointsProps {
  service: GuideService;
  idPrefix?: string;
}

export default function ServiceGuidePoints({ service, idPrefix }: ServiceGuidePointsProps) {
  const prefix = idPrefix ?? service.code;

  return (
    <Accordion alwaysOpen={false}>
      {service.points.map((point, pointIndex) => (
        <Accordion.Item eventKey={`${prefix}-${pointIndex}`} key={point.title} className="mb-2 border rounded">
          <Accordion.Header>
            <Badge bg={service.color} className="me-2">{pointIndex + 1}</Badge>
            <span className="fw-semibold">{point.title}</span>
          </Accordion.Header>
          <Accordion.Body>
            <p>{point.detail}</p>
            {point.steps && point.steps.length > 0 && (
              <ol className="text-muted">
                {point.steps.map((step, stepIndex) => (
                  <li key={stepIndex} className="mb-1">{step}</li>
                ))}
              </ol>
            )}
            {point.astuce && (
              <Alert variant="info" className="d-flex align-items-start gap-2 py-2">
                <i className="bi bi-lightbulb"></i>
                <div>{point.astuce}</div>
              </Alert>
            )}
            <a
              href={point.image}
              target="_blank"
              rel="noopener noreferrer"
              title="Ouvrir la capture en pleine taille"
              className="d-block border rounded overflow-hidden"
            >
              <img
                src={point.image}
                alt={`Capture d'écran : ${point.title} (${service.label})`}
                loading="lazy"
                style={{ width: "100%", display: "block" }}
              />
            </a>
          </Accordion.Body>
        </Accordion.Item>
      ))}
    </Accordion>
  );
}

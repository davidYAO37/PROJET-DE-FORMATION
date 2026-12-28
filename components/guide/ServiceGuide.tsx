"use client";

import { Badge, Card, Col, Row } from "react-bootstrap";
import { GuideService } from "@/lib/guideContent";
import ServiceGuidePoints from "./ServiceGuidePoints";

interface ServiceGuideProps {
  service: GuideService;
  showHeader?: boolean;
}

export default function ServiceGuide({ service, showHeader = true }: ServiceGuideProps) {
  return (
    <div className="service-guide">
      {showHeader && (
        <Card className={`shadow-sm border-0 mb-4 bg-gradient bg-${service.color} text-white`}>
          <Card.Body className="d-flex align-items-center gap-3">
            <i className={`bi ${service.icon} fs-1`}></i>
            <div>
              <h2 className="mb-1 fw-bold">Guide d&apos;utilisation — {service.label}</h2>
              <p className="mb-0 opacity-75">{service.intro}</p>
            </div>
          </Card.Body>
        </Card>
      )}

      <Card className="shadow-sm border mb-4">
        <Card.Body>
          <h4 className="fw-bold mb-3">
            <i className="bi bi-rocket-takeoff me-2 text-primary"></i>
            Prise en main
          </h4>
          <Row className="g-3 mb-3">
            <Col md={6}>
              <div className="p-3 rounded bg-light h-100">
                <div className="fw-semibold mb-1">
                  <i className="bi bi-person-check me-2"></i>Profils concernés
                </div>
                <p className="mb-0 text-muted small">{service.profils}</p>
              </div>
            </Col>
            <Col md={6}>
              <div className="p-3 rounded bg-light h-100">
                <div className="fw-semibold mb-1">
                  <i className="bi bi-box-arrow-in-right me-2"></i>Accès
                </div>
                <p className="mb-0 text-muted small">{service.acces}</p>
                {service.module && (
                  <Badge bg="light" text="dark" className="border mt-2">
                    Module licence : {service.module}
                  </Badge>
                )}
              </div>
            </Col>
          </Row>

          <h5 className="fw-semibold mb-3">Scénarios du quotidien</h5>
          {service.priseEnMain.map((scenario, index) => (
            <Card key={scenario.title} className="border mb-3">
              <Card.Body>
                <div className="fw-semibold mb-2">
                  <Badge bg={service.color} className="me-2">{index + 1}</Badge>
                  {scenario.title}
                </div>
                <ol className="mb-0 text-muted">
                  {scenario.steps.map((step, stepIndex) => (
                    <li key={stepIndex} className="mb-1">{step}</li>
                  ))}
                </ol>
              </Card.Body>
            </Card>
          ))}
        </Card.Body>
      </Card>

      <h4 className="fw-bold mb-3">
        <i className="bi bi-list-ul me-2 text-primary"></i>
        Détail du menu, point par point
      </h4>
      <ServiceGuidePoints service={service} />
    </div>
  );
}

"use client";

import Link from "next/link";
import { Container, Row, Col, Navbar, Nav, Badge } from "react-bootstrap";
import { GUIDE_SERVICES } from "@/lib/guideContent";
import ServiceGuide from "./ServiceGuide";

export default function PublicGuideContent() {
  return (
    <div style={{ minHeight: "100vh", background: "#f8fafc" }}>
      <Navbar bg="white" expand="lg" className="shadow-sm fixed-top" style={{ zIndex: 1030 }}>
        <Container>
          <Navbar.Brand as={Link} href="/" style={{ fontWeight: 700, color: "#0d6efd", display: "flex", alignItems: "center", gap: 8 }}>
            <img src="/images/logo-easy.png" alt="Easy Medical" style={{ height: 32, width: "auto" }} />
            EasyMedical
          </Navbar.Brand>
          <Navbar.Toggle aria-controls="guide-navbar" />
          <Navbar.Collapse id="guide-navbar">
            <Nav className="ms-auto align-items-center gap-2">
              <Nav.Link as={Link} href="/">Accueil</Nav.Link>
              <Link href="/connexion" className="btn btn-primary btn-sm fw-semibold px-3">
                Se connecter
              </Link>
            </Nav>
          </Navbar.Collapse>
        </Container>
      </Navbar>

      <Container className="pb-4" style={{ paddingTop: 100 }}>
        <div className="mb-4">
          <h1 className="fw-bold text-primary">Guide de prise en main</h1>
          <p className="text-muted lead mb-0">
            Apprenez à utiliser Easy Medical service par service : scénarios du quotidien et détail de chaque
            entrée de menu, avec des captures d&apos;écran réelles de l&apos;application (données de démonstration).
          </p>
        </div>

        <Row>
          <Col lg={3} className="d-none d-lg-block">
            <div className="position-sticky" style={{ top: 90 }}>
              <div className="fw-semibold mb-2 text-uppercase small text-muted">Sommaire</div>
              <Nav className="flex-column small">
                {GUIDE_SERVICES.map((service) => (
                  <Nav.Link key={service.code} href={`#${service.code}`} className="px-0 py-1 d-flex align-items-center gap-2">
                    <i className={`bi ${service.icon} text-${service.color}`}></i>
                    <span>{service.label}</span>
                    <Badge bg="light" text="dark" className="border ms-auto">{service.points.length}</Badge>
                  </Nav.Link>
                ))}
              </Nav>
            </div>
          </Col>
          <Col lg={9}>
            {GUIDE_SERVICES.map((service) => (
              <section key={service.code} id={service.code} className="mb-5" style={{ scrollMarginTop: 90 }}>
                <ServiceGuide service={service} />
              </section>
            ))}
          </Col>
        </Row>
      </Container>
    </div>
  );
}

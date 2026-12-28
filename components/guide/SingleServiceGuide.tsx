"use client";

import { Container, Alert } from "react-bootstrap";
import { getGuideService } from "@/lib/guideContent";
import ServiceGuide from "./ServiceGuide";

interface SingleServiceGuideProps {
  code: string;
}

export default function SingleServiceGuide({ code }: SingleServiceGuideProps) {
  const service = getGuideService(code);

  if (!service) {
    return (
      <Container className="py-4">
        <Alert variant="warning">Guide indisponible pour ce service.</Alert>
      </Container>
    );
  }

  return (
    <Container fluid className="py-2">
      <ServiceGuide service={service} />
    </Container>
  );
}

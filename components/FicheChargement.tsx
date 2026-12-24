"use client";

import React from "react";
import { Card, Col, Placeholder, Row } from "react-bootstrap";

/**
 * Skeleton shimmer affiché par-dessus une fiche pendant son chargement initial.
 * À rendre dans un conteneur `position: relative` : l'overlay couvre le corps
 * de la fiche et bloque les clics pendant que les données arrivent.
 * Les composants en dessous restent montés et poursuivent leurs requêtes.
 */
export default function FicheChargement() {
    return (
        <div
            className="placeholder-glow"
            style={{
                position: "absolute",
                inset: 0,
                zIndex: 20,
                backgroundColor: "rgba(255, 255, 255, 0.97)",
                overflowY: "auto",
                padding: "1.25rem",
            }}
            aria-busy="true"
            aria-label="Chargement de la fiche"
        >
            <Row className="g-3">
                {/* Colonne informations patient */}
                <Col md={3}>
                    <Card className="shadow-sm">
                        <Card.Body>
                            <Placeholder xs={6} className="mb-3" />
                            <Placeholder xs={10} className="mb-2" />
                            <Placeholder xs={8} className="mb-2" />
                            <Placeholder xs={10} className="mb-2" />
                            <Placeholder xs={7} className="mb-2" />
                            <Placeholder xs={9} />
                        </Card.Body>
                    </Card>
                    <Card className="shadow-sm mt-3">
                        <Card.Body>
                            <Placeholder xs={5} className="mb-3" />
                            <Placeholder xs={9} className="mb-2" />
                            <Placeholder xs={7} />
                        </Card.Body>
                    </Card>
                </Col>

                {/* Zone principale : sélection + lignes + totaux */}
                <Col md={9}>
                    <Card className="shadow-sm mb-3">
                        <Card.Body>
                            <Placeholder xs={4} className="mb-3" />
                            <Placeholder xs={3} style={{ height: 38 }} />
                        </Card.Body>
                    </Card>
                    <Card className="shadow-sm mb-3">
                        <Card.Body>
                            <Placeholder xs={5} className="mb-3" />
                            {Array.from({ length: 5 }).map((_, i) => (
                                <Placeholder key={i} xs={12} className="mb-2" style={{ height: 30 }} />
                            ))}
                        </Card.Body>
                    </Card>
                    <Card className="shadow-sm">
                        <Card.Body>
                            <Row>
                                <Col md={6}>
                                    <Placeholder xs={8} className="mb-2" />
                                    <Placeholder xs={6} />
                                </Col>
                                <Col md={6}>
                                    <Placeholder xs={8} className="mb-2" />
                                    <Placeholder xs={6} />
                                </Col>
                            </Row>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>
        </div>
    );
}

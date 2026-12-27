'use client';

import React, { useEffect, useState } from 'react';
import {
  Button, Container, Form, InputGroup,
  Row, Col, Pagination, Alert,
} from 'react-bootstrap';
import { FaBed } from 'react-icons/fa';
import { Patient } from '@/types/patient';
import TablePatients from '@/components/TablePatients';
import FiltrePatientsJour from '@/components/FiltrePatientsJour';
import HospitalisationsPatientModal from './HospitalisationsPatientModal';

const ITEMS_PER_PAGE = 10;

export default function ListePatientsInfirmier() {
  const [patients, setPatients]               = useState<Patient[]>([]);
  const [loading, setLoading]                 = useState(true);
  const [error, setError]                     = useState<string | null>(null);
  const [searchTerm, setSearchTerm]           = useState('');
  // true = n'affiche que les patients ayant reçu au moins une consultation aujourd'hui
  const [duJour, setDuJour]                   = useState(false);
  const [currentPage, setCurrentPage]         = useState(1);

  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [showHospitalisations, setShowHospitalisations] = useState(false);

  // (?duJour=1 = uniquement les patients consultés aujourd'hui)
  useEffect(() => {
    const fetchPatients = async () => {
      setLoading(true);
      try {
        const res = await fetch(duJour ? '/api/patients?duJour=1' : '/api/patients');
        if (!res.ok) throw new Error('Erreur de chargement');
        const data = await res.json();
        setPatients(data);
      } catch {
        setError('Impossible de charger les patients');
      } finally {
        setLoading(false);
      }
    };
    fetchPatients();
  }, [duJour]);

  const handleHospitalisations = (patient: Patient) => {
    setSelectedPatient(patient);
    setShowHospitalisations(true);
  };

  const filteredPatients = patients.filter((p) =>
    p.Nom?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.Prenoms?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.Code_dossier?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.Contact?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalPages    = Math.ceil(filteredPatients.length / ITEMS_PER_PAGE);
  const paginated     = filteredPatients.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  return (
    <Container className="py-4">
      <Row className="mb-3 align-items-center">
        <Col><h2>Liste des Patients</h2></Col>
      </Row>

      <Row className="mb-3">
        <Col xs={12} md={5}>
          <InputGroup>
            <Form.Control
              placeholder="Rechercher par nom, prénoms ou code dossier..."
              value={searchTerm}
              onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
            />
          </InputGroup>
        </Col>
        <Col xs={12} md="auto" className="mt-2 mt-md-0">
          <FiltrePatientsJour
            duJour={duJour}
            onChange={(v) => { setDuJour(v); setCurrentPage(1); }}
            nombre={filteredPatients.length}
          />
        </Col>
      </Row>

      {error ? (
        <Alert variant="danger" className="text-center">{error}</Alert>
      ) : (
        <TablePatients
          patients={paginated}
          loading={loading}
          messageVide={duJour ? "Aucun patient consulté aujourd'hui." : 'Aucun patient trouvé.'}
          rendreActions={(patient) => (
            <div className="d-flex flex-wrap gap-1">
              <Button
                variant="outline-info"
                size="sm"
                title="Voir les hospitalisations du patient"
                onClick={() => handleHospitalisations(patient)}
              >
                <FaBed className="me-1" />
                Voir les hospitalisations
              </Button>
            </div>
          )}
        />
      )}

      {totalPages > 1 && (
        <div className="d-flex justify-content-center mt-3">
          <Pagination>
            <Pagination.Prev onClick={() => setCurrentPage(currentPage - 1)} disabled={currentPage === 1}>
              Précédent
            </Pagination.Prev>
            <Pagination.Next onClick={() => setCurrentPage(currentPage + 1)} disabled={currentPage === totalPages}>
              Suivant
            </Pagination.Next>
          </Pagination>
        </div>
      )}

      {selectedPatient && (
        <HospitalisationsPatientModal
          show={showHospitalisations}
          onHide={() => setShowHospitalisations(false)}
          patientId={selectedPatient._id?.toString() || ''}
          patientNom={selectedPatient.Nom}
          patientPrenoms={selectedPatient.Prenoms}
        />
      )}
    </Container>
  );
}

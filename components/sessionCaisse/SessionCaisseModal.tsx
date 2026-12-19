'use client';

import { Modal } from 'react-bootstrap';
import { FaCashRegister } from 'react-icons/fa';
import SessionCaisseWidget from './SessionCaisseWidget';

interface Props {
  show: boolean;
  onHide: () => void;
}

/** Modal « Ma session de caisse » (ouverture / fermeture de poste). */
export default function SessionCaisseModal({ show, onHide }: Props) {
  return (
    <Modal show={show} onHide={onHide} size="lg" backdrop="static" keyboard={false}>
      <Modal.Header closeButton className="bg-success text-white">
        <Modal.Title className="d-flex align-items-center" style={{ fontSize: '1rem' }}>
          <FaCashRegister className="me-2" />
          Ma session de caisse
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <SessionCaisseWidget />
      </Modal.Body>
    </Modal>
  );
}

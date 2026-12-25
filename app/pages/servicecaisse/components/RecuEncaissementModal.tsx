'use client';

import { Modal, Button } from 'react-bootstrap';
import { FaPrint, FaReceipt, FaTimes, FaCheckCircle } from 'react-icons/fa';
import { useEntreprise } from '@/hooks/useEntreprise';
import { generatePrintHeader, generatePrintFooter, createPrintWindow80mm } from '@/utils/printRecu';

interface RecuEncaissementModalProps {
    show: boolean;
    onHide: () => void;
    encaissement: any | null;
    /** Affiche un bandeau de confirmation (après un paiement « Solder »). */
    justeEnregistre?: boolean;
}

const formatDate = (d?: string | Date) => (d ? new Date(d).toLocaleDateString('fr-FR') : '-');
const formatHeure = (d?: string | Date, heure?: string) => {
    if (heure && String(heure).trim()) return String(heure).slice(0, 5);
    return d ? new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '-';
};

export default function RecuEncaissementModal({ show, onHide, encaissement, justeEnregistre }: RecuEncaissementModalProps) {
    const { entreprise } = useEntreprise();

    if (!encaissement) return null;

    const nomPatient = String(encaissement.Patient || '').split('--Encaissement--')[0].trim() || '-';
    const numeroMatch = String(encaissement.Patient || '').match(/N°\s*(\d+)/);
    const numeroRecu = numeroMatch ? `N°${numeroMatch[1]}` : `N°${String(encaissement._id || '').slice(-6).toUpperCase()}`;
    const montant = Number(encaissement.Montantencaisse) || 0;
    const resteAPayer = Math.max(0, Number(encaissement.restapayerBilan) || 0);
    const solde = resteAPayer <= 0;

    const getFooterHTML = () => {
        const user = typeof window !== 'undefined'
            ? localStorage.getItem('nom_utilisateur') || 'Utilisateur inconnu'
            : 'Utilisateur inconnu';
        const societeFooter = generatePrintFooter(entreprise);
        return `
            <div>
                <div class="fw-bold fs-6" style="margin-bottom:5px;">Merci pour votre confiance</div>
                <small>Imprimé par : ${user} le : ${new Date().toLocaleString()}</small>
                ${societeFooter}
            </div>
        `;
    };

    const handlePrint = () => {
        const content = document.getElementById('thermal-encaissement-content');
        if (!content) return;
        createPrintWindow80mm(
            `Reçu encaissement ${numeroRecu} - Ticket 80 mm`,
            generatePrintHeader(entreprise),
            content.innerHTML,
            getFooterHTML()
        );
    };

    const renderThermalCopy = (copyLabel: 'Patient' | 'Caisse') => (
        <section className="thermal-copy">
            <div className="thermal-title">REÇU D'ENCAISSEMENT</div>
            <div className="thermal-label">{numeroRecu} — Exemplaire {copyLabel}</div>
            <div className="thermal-separator"></div>
            <div className="thermal-row"><span>Patient</span><span>{nomPatient}</span></div>
            <div className="thermal-row"><span>Prestation</span><span>{encaissement.Designation || '-'}</span></div>
            <div className="thermal-row"><span>Du</span><span>{formatDate(encaissement.DatePrest)}</span></div>
            {encaissement.Medecin ? (
                <div className="thermal-row"><span>Médecin</span><span>{encaissement.Medecin}</span></div>
            ) : null}
            {encaissement.Assurance ? (
                <div className="thermal-row"><span>Assurance</span><span>{encaissement.Assurance}</span></div>
            ) : null}
            <div className="thermal-separator"></div>
            <div className="thermal-total">
                <div className="thermal-row"><span>Montant encaissé</span><span>{montant.toLocaleString('fr-FR')} F</span></div>
                <div className="thermal-row"><span>Reste à payer</span><span>{resteAPayer.toLocaleString('fr-FR')} F</span></div>
            </div>
            <div className="thermal-row"><span>Paiement</span><span>{encaissement.Modepaiement || '-'}</span></div>
            <div className="thermal-row"><span>Caissier(ère)</span><span>{encaissement.Utilisateur || '-'}</span></div>
            <div className="thermal-row">
                <span>Encaissé le</span>
                <span>{formatDate(encaissement.DateEncaissement)} {formatHeure(encaissement.DateEncaissement, encaissement.HeureEncaissement)}</span>
            </div>
            <div className="thermal-row"><span>Statut</span><span>{solde ? 'SOLDÉ' : 'PARTIEL'}</span></div>
        </section>
    );

    return (
        <Modal show={show} onHide={onHide} centered backdrop="static" keyboard={false} dialogClassName="recu-encaissement-modal">
            <Modal.Header
                className="border-0 text-white"
                style={{ background: 'linear-gradient(135deg, #0d6efd 0%, #084298 100%)', borderTopLeftRadius: '0.5rem', borderTopRightRadius: '0.5rem' }}
            >
                <Modal.Title className="d-flex align-items-center gap-2 fs-5">
                    <FaReceipt /> Reçu d'encaissement
                </Modal.Title>
                <button type="button" className="btn-close btn-close-white" aria-label="Fermer" onClick={onHide} />
            </Modal.Header>

            <Modal.Body className="bg-light d-flex flex-column align-items-center py-4">
                {justeEnregistre && (
                    <div
                        className="d-flex align-items-center gap-2 mb-3 px-3 py-2 w-100"
                        style={{ background: '#d1e7dd', color: '#0f5132', borderRadius: 10, border: '1px solid #badbcc' }}
                    >
                        <FaCheckCircle size={18} />
                        <div>
                            <strong>Paiement enregistré avec succès</strong>
                            <div className="small">Vous pouvez imprimer le ticket de caisse ci-dessous.</div>
                        </div>
                    </div>
                )}

                {/* Aperçu « papier » du ticket 80 mm */}
                <div
                    className="recu-enc-paper"
                    style={{
                        width: 320,
                        background: '#fff',
                        borderRadius: 4,
                        padding: '14px 16px',
                        boxShadow: '0 8px 24px rgba(0,0,0,.18)',
                        fontFamily: "'Courier New', monospace",
                        fontSize: 12,
                        color: '#000',
                    }}
                >
                    <style>{`
                        .recu-enc-paper .thermal-title { text-align:center; font-weight:bold; font-size:15px; margin:4px 0; }
                        .recu-enc-paper .thermal-label { text-align:center; font-weight:bold; font-size:11px; margin-bottom:4px; }
                        .recu-enc-paper .thermal-row { display:flex; justify-content:space-between; gap:8px; margin-bottom:2px; }
                        .recu-enc-paper .thermal-row span:first-child { font-weight:bold; }
                        .recu-enc-paper .thermal-row span:last-child { text-align:right; overflow-wrap:anywhere; }
                        .recu-enc-paper .thermal-separator { border-top:1px dashed #000; margin:6px 0; }
                        .recu-enc-paper .thermal-total { border-top:1px solid #000; border-bottom:1px solid #000; padding:4px 0; margin:6px 0; font-size:13px; }
                    `}</style>

                    {/* En-tête du tenant : logo + entête société (comme sur le ticket imprimé) */}
                    <div style={{ textAlign: 'center', marginBottom: 6 }}>
                        {entreprise?.LogoE && (
                            <img
                                src={entreprise.LogoE}
                                alt="Logo"
                                style={{ maxWidth: 110, maxHeight: 60, objectFit: 'contain', marginBottom: 4 }}
                            />
                        )}
                        {entreprise?.EnteteSociete ? (
                            <div
                                style={{ fontSize: 10, lineHeight: 1.35 }}
                                dangerouslySetInnerHTML={{ __html: entreprise.EnteteSociete }}
                            />
                        ) : (
                            <div style={{ fontWeight: 'bold', fontSize: 14 }}>
                                {entreprise?.NomSociete || 'CENTRE MÉDICAL'}
                            </div>
                        )}
                    </div>
                    <div className="thermal-separator"></div>

                    {renderThermalCopy('Patient')}

                    {/* Pied de page du tenant */}
                    {entreprise?.PiedPageSociete && (
                        <>
                            <div className="thermal-separator"></div>
                            <div
                                style={{ fontSize: 10, textAlign: 'center', lineHeight: 1.35 }}
                                dangerouslySetInnerHTML={{ __html: entreprise.PiedPageSociete }}
                            />
                        </>
                    )}
                </div>

                {/* Contenu envoyé à l'imprimante thermique (2 exemplaires) */}
                <div id="thermal-encaissement-content" style={{ display: 'none' }}>
                    {renderThermalCopy('Patient')}
                    <div className="thermal-cut"><span>À découper</span></div>
                    {renderThermalCopy('Caisse')}
                </div>
            </Modal.Body>

            <Modal.Footer className="border-0 d-flex justify-content-between bg-white">
                <Button variant="outline-secondary" onClick={onHide} className="rounded-pill px-4">
                    <FaTimes className="me-1" /> Fermer
                </Button>
                <Button variant="primary" onClick={handlePrint} className="rounded-pill px-4">
                    <FaPrint className="me-1" /> Imprimer ticket 80 mm
                </Button>
            </Modal.Footer>
        </Modal>
    );
}

"use client";

import { Table, Button, Badge } from "react-bootstrap";

interface Props {
    data: { _id: string; Designation: string; Hospitalisation: boolean; LettresCles?: string[]; ActesInclus?: string[] }[];
    onEdit: (item: any) => void;
    onDelete: (id: string) => void;
    onGererActes: (item: any) => void;
}

export default function ListeTypeActe({ data, onEdit, onDelete, onGererActes }: Props) {
    return (
        <Table bordered hover responsive className="mt-3 text-center align-middle">
            <thead>
                <tr>
                    <th>Désignation</th>
                    <th>Acte d'hospitalisation</th>
                    <th>Lettres clés</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                {data.length > 0 ? (
                    data.map((item) => (
                        <tr key={item._id}>
                            <td>{item.Designation}</td>
                            <td>{item.Hospitalisation ? 'Oui' : 'Non'}</td>
                            <td>
                                {item.LettresCles && item.LettresCles.length > 0 ? (
                                    item.LettresCles.map((l) => (
                                        <Badge key={l} bg="info" className="me-1">{l}</Badge>
                                    ))
                                ) : (
                                    <span className="text-muted">—</span>
                                )}
                                {item.ActesInclus && item.ActesInclus.length > 0 && (
                                    <Badge bg="secondary" className="ms-1">+{item.ActesInclus.length} manuel(s)</Badge>
                                )}
                            </td>
                            <td>
                                <Button variant="primary" size="sm" onClick={() => onGererActes(item)}>Gérer les actes</Button>{" "}
                                <Button variant="warning" size="sm" onClick={() => onEdit(item)}>Modifier</Button>{" "}
                                <Button variant="danger" size="sm" onClick={() => onDelete(item._id)}>Supprimer</Button>
                            </td>
                        </tr>
                    ))
                ) : (
                    <tr>
                        <td colSpan={4}>Aucun type d’acte enregistré.</td>
                    </tr>
                )}
            </tbody>
        </Table>
    );
}

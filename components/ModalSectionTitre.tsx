"use client";

/** En-tête de section des modals : icône ronde + titre + aide contextuelle. */
export default function ModalSectionTitre({ icon, titre, hint }: { icon: string; titre: string; hint?: string }) {
  return (
    <div className="d-flex align-items-center mb-3">
      <span
        className="d-inline-flex align-items-center justify-content-center rounded-circle bg-primary bg-opacity-10 text-primary me-2"
        style={{ width: 32, height: 32 }}
      >
        <i className={`bi ${icon}`}></i>
      </span>
      <div>
        <div className="fw-semibold">{titre}</div>
        {hint && <div className="text-muted" style={{ fontSize: '0.78rem' }}>{hint}</div>}
      </div>
    </div>
  );
}

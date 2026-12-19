"use client";

import { useMemo } from "react";

export const TAILLES_PAGE = [25, 75, 100] as const;

interface Props {
  total: number;
  page: number;
  pageSize: number;
  onChange: (page: number, pageSize: number) => void;
}

/**
 * Pagination moderne partagée : « X–Y sur Z », sélecteur de taille
 * (25 / 75 / 100) et numéros de pages avec ellipses.
 */
export default function FnePagination({ total, page, pageSize, onChange }: Props) {
  const nbPages = Math.max(1, Math.ceil(total / pageSize));
  const debut = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const fin = Math.min(total, page * pageSize);

  const numeros = useMemo<(number | "…")[]>(() => {
    const candidats = new Set<number>([1, nbPages, page - 1, page, page + 1]);
    if (nbPages <= 7) {
      for (let p = 1; p <= nbPages; p++) candidats.add(p);
    }
    const tries = [...candidats].filter((p) => p >= 1 && p <= nbPages).sort((a, b) => a - b);
    const res: (number | "…")[] = [];
    let prec = 0;
    for (const p of tries) {
      if (prec && p - prec > 1) res.push("…");
      res.push(p);
      prec = p;
    }
    return res;
  }, [page, nbPages]);

  return (
    <div className="card-footer d-flex flex-wrap align-items-center gap-2 bg-white">
      <small className="text-muted">
        {total === 0 ? "Aucun résultat" : `${debut}–${fin} sur ${total} facture(s)`}
      </small>

      <div className="ms-auto d-flex align-items-center gap-2 flex-wrap">
        <div className="d-flex align-items-center gap-1">
          <select
            className="form-select form-select-sm"
            style={{ width: "auto" }}
            value={pageSize}
            onChange={(e) => onChange(1, Number(e.target.value))}
            aria-label="Lignes par page"
          >
            {TAILLES_PAGE.map((t) => (
              <option key={t} value={t}>{t} / page</option>
            ))}
          </select>
        </div>

        <nav aria-label="Pagination">
          <ul className="pagination pagination-sm mb-0">
            <li className={`page-item ${page <= 1 ? "disabled" : ""}`}>
              <button
                className="page-link"
                onClick={() => onChange(page - 1, pageSize)}
                disabled={page <= 1}
                aria-label="Page précédente"
              >
                <i className="bi bi-chevron-left"></i>
              </button>
            </li>
            {numeros.map((n, i) =>
              n === "…" ? (
                <li key={`e${i}`} className="page-item disabled">
                  <span className="page-link">…</span>
                </li>
              ) : (
                <li key={n} className={`page-item ${n === page ? "active" : ""}`}>
                  <button className="page-link" onClick={() => onChange(n, pageSize)}>
                    {n}
                  </button>
                </li>
              )
            )}
            <li className={`page-item ${page >= nbPages ? "disabled" : ""}`}>
              <button
                className="page-link"
                onClick={() => onChange(page + 1, pageSize)}
                disabled={page >= nbPages}
                aria-label="Page suivante"
              >
                <i className="bi bi-chevron-right"></i>
              </button>
            </li>
          </ul>
        </nav>
      </div>
    </div>
  );
}

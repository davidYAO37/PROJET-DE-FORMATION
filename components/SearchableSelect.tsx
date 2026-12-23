"use client";

import React, { useEffect, useRef, useState } from "react";
import { Form } from "react-bootstrap";
import { normalizeText } from "@/lib/searchText";

export type SearchableSelectOption = {
  value: string;
  label: string;
  hint?: string;
};

type Props = {
  options: SearchableSelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  size?: "sm" | "lg";
  disabled?: boolean;
  /** Libellé de l'option « vide » pour effacer la sélection (masquée si absent). */
  clearLabel?: string;
};

/** Dropdown recherchable côté client (insensible aux accents) — même
 *  ergonomie que MedicamentSearchSelect mais sur une liste déjà chargée. */
export default function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = "-- Rechercher --",
  size,
  disabled,
  clearLabel,
}: Props) {
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0 });
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selection = options.find((o) => o.value === value) || null;
  const terme = normalizeText(term);
  const filtres = terme
    ? options.filter((o) => normalizeText(`${o.label} ${o.hint || ""}`).includes(terme))
    : options;

  useEffect(() => {
    if (open && inputRef.current) {
      const rect = inputRef.current.getBoundingClientRect();
      setPosition({ top: rect.bottom + 4, left: rect.left, width: Math.max(rect.width, 280) });
    }
  }, [open]);

  useEffect(() => {
    const handle = (e: MouseEvent) => {
      if (!dropdownRef.current?.contains(e.target as Node) && !inputRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setTerm("");
      }
    };
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, []);

  const choisir = (v: string) => {
    onChange(v);
    setOpen(false);
    setTerm("");
  };

  return (
    <div style={{ position: "relative" }}>
      <Form.Control
        ref={inputRef}
        size={size}
        type="text"
        placeholder={placeholder}
        disabled={disabled}
        value={open ? term : selection ? selection.label : ""}
        onChange={(e) => { setTerm(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && open && filtres.length > 0) {
            e.preventDefault();
            choisir(filtres[0].value);
          } else if (e.key === "Escape") {
            setOpen(false);
            setTerm("");
          }
        }}
        autoComplete="off"
        style={{ fontSize: 13 }}
      />
      {open && (
        <div
          ref={dropdownRef}
          style={{
            position: "fixed", top: position.top, left: position.left, width: position.width,
            maxHeight: 260, overflow: "auto", background: "white", border: "1px solid #dee2e6",
            borderRadius: 6, boxShadow: "0 .5rem 1rem rgba(0,0,0,.15)", zIndex: 2000,
          }}
        >
          <div style={{ padding: "4px 8px", fontSize: 11, color: "#6c757d", background: "#f8f9fa", borderBottom: "1px solid #eee" }}>
            {filtres.length} résultat{filtres.length > 1 ? "s" : ""}
          </div>
          {clearLabel !== undefined && !terme && (
            <div
              onClick={() => choisir("")}
              style={{ padding: 8, cursor: "pointer", fontSize: 13, fontStyle: "italic", color: "#6c757d", borderBottom: "1px solid #f8f9fa" }}
            >
              {clearLabel}
            </div>
          )}
          {filtres.length === 0 && (
            <div style={{ padding: 8, fontSize: 13, color: "#6c757d", textAlign: "center" }}>Aucun résultat</div>
          )}
          {filtres.map((o) => (
            <div
              key={o.value}
              onClick={() => choisir(o.value)}
              style={{ padding: 8, cursor: "pointer", fontSize: 13, borderBottom: "1px solid #f8f9fa", background: o.value === value ? "#e3f2fd" : "white" }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "#f8f9fa")}
              onMouseLeave={(e) => (e.currentTarget.style.background = o.value === value ? "#e3f2fd" : "white")}
            >
              {o.label}
              {o.hint && <span className="text-muted" style={{ fontSize: 11 }}> — {o.hint}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

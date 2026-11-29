"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Form } from "react-bootstrap";
import { matchesSearch } from "@/lib/searchText";

export interface ComboOption {
  value: string;
  label: string;
  detail?: string;
}

/**
 * Combo avec recherche — même présentation que le sélecteur d'actes
 * (ActeSelect de ActesTable) : liste déroulante fixe sous le champ,
 * filtrage insensible aux accents.
 */
export default function ComboRecherche({
  options,
  selected,
  onSelect,
  placeholder = "Rechercher...",
  disabled,
}: {
  options: ComboOption[];
  selected: ComboOption | null;
  onSelect: (opt: ComboOption | null) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [dropdownPosition, setDropdownPosition] = useState({ top: 0, left: 0, width: 0 });

  const filtered = useMemo(() => {
    if (!searchTerm) return options;
    return options.filter((o) => matchesSearch(searchTerm, o.label, o.detail));
  }, [searchTerm, options]);

  useEffect(() => {
    if (showDropdown && inputRef.current) {
      const rect = inputRef.current.getBoundingClientRect();
      setDropdownPosition({ top: rect.bottom + 5, left: rect.left, width: rect.width });
    }
  }, [showDropdown]);

  const handleClickOutside = useCallback((event: MouseEvent) => {
    if (
      dropdownRef.current && !dropdownRef.current.contains(event.target as Node) &&
      inputRef.current && !inputRef.current.contains(event.target as Node)
    ) {
      setShowDropdown(false);
    }
  }, []);

  useEffect(() => {
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [handleClickOutside]);

  const choisir = useCallback((opt: ComboOption) => {
    onSelect(opt);
    setSearchTerm("");
    setShowDropdown(false);
  }, [onSelect]);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
    setShowDropdown(true);
  }, []);

  return (
    <div style={{ position: "relative" }}>
      <Form.Control
        ref={inputRef}
        type="text"
        size="sm"
        disabled={disabled}
        placeholder={placeholder}
        value={searchTerm || (selected?.label || "")}
        onChange={handleInputChange}
        onFocus={() => setShowDropdown(true)}
        autoComplete="off"
        style={{ fontSize: "13px" }}
      />
      {selected && !showDropdown && (
        <button
          type="button"
          className="btn btn-link position-absolute text-muted p-0"
          style={{ right: "8px", top: "50%", transform: "translateY(-50%)", fontSize: "0.8rem" }}
          onClick={() => onSelect(null)}
          title="Effacer"
        >
          <i className="bi bi-x-circle-fill"></i>
        </button>
      )}
      {showDropdown && (
        <div
          ref={dropdownRef}
          style={{
            position: "fixed",
            top: `${dropdownPosition.top}px`,
            left: `${dropdownPosition.left}px`,
            width: `${dropdownPosition.width}px`,
            maxHeight: "200px",
            overflow: "auto",
            backgroundColor: "white",
            border: "1px solid #dee2e6",
            borderRadius: "0.375rem",
            boxShadow: "0 0.5rem 1rem rgba(0, 0, 0, 0.15)",
            zIndex: 1060,
          }}
        >
          {filtered.length === 0 ? (
            <div style={{ padding: "8px", color: "#6c757d", fontSize: "13px" }}>Aucun résultat</div>
          ) : (
            filtered.map((o) => (
              <div
                key={o.value}
                onMouseDown={(e) => { e.preventDefault(); choisir(o); }}
                style={{
                  padding: "8px",
                  cursor: "pointer",
                  fontSize: "13px",
                  borderBottom: "1px solid #f8f9fa",
                  backgroundColor: selected?.value === o.value ? "#e3f2fd" : "white",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = "#f8f9fa"; }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = selected?.value === o.value ? "#e3f2fd" : "white";
                }}
              >
                <div><strong>{o.label}</strong></div>
                {o.detail && (
                  <div style={{ fontSize: "11px", color: "#6c757d" }}>{o.detail}</div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

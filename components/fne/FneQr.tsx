"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** QR code du token de vérification FNE (rendu en image data URL). */
export default function FneQr({ valeur, taille = 96 }: { valeur?: string | null; taille?: number }) {
  const [src, setSrc] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    if (!valeur) {
      setSrc("");
      return;
    }
    QRCode.toDataURL(valeur, { margin: 1, width: taille * 4 })
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .catch(() => {
        if (!cancelled) setSrc("");
      });
    return () => {
      cancelled = true;
    };
  }, [valeur, taille]);

  if (!valeur || !src) {
    return (
      <div
        className="d-flex align-items-center justify-content-center border rounded bg-light text-muted"
        style={{ width: taille, height: taille }}
      >
        <i className="bi bi-qr-code"></i>
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} width={taille} height={taille} alt="QR de vérification FNE" className="border rounded" />
  );
}

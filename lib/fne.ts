// Client bas niveau de l'API FNE (Facture Normalisée Électronique, DGI Côte
// d'Ivoire). Convention identique à lib/wave.ts : les champs du payload suivent
// la procédure d'interfaçage DGI (mai 2025) ; à adapter à réception de la
// spécification officielle complète du tenant.
//
// - Auth : Authorization: Bearer <token API de l'espace FNE du contribuable>
// - Sandbox : http://54.247.95.108/ws ; production : URL transmise par la DGI
//   après validation des spécimens (propre à chaque contribuable).
// - Un seul appel de certification (POST) : pas de confirmation ensuite.
//   Un double envoi consomme un sticker supplémentaire -> idempotence gérée
//   en amont par lib/fneService.ts.

export interface FneParametresConfig {
  environnement: "sandbox" | "production";
  apiToken?: string;
  urlProduction?: string;
}

export const FNE_URL_SANDBOX = "http://54.247.95.108/ws";

export interface FneItemPayload {
  reference?: string;
  description: string;
  quantity: number;
  /** Prix unitaire HT. */
  amount: number;
  /** Codes taxe DGI : TVA (18 %), TVAB (9 %), TVAC/TVAD (0 %). */
  taxes: string[];
}

export interface FneInvoicePayload {
  invoiceType: "sale" | "purchase";
  paymentMethod: "cash" | "card" | "check" | "mobile-money" | "transfer" | "deferred";
  template: "B2B" | "B2C" | "B2F" | "B2G";
  clientNcc?: string;
  clientCompanyName?: string;
  clientPhone?: string;
  clientEmail?: string;
  pointOfSale?: string;
  establishment?: string;
  foreignCurrency?: string;
  foreignCurrencyRate?: number;
  items: FneItemPayload[];
}

export interface FneSignResult {
  success: boolean;
  /** Identifiant du document côté plateforme (requis pour le refund). */
  fneId?: string;
  reference?: string;
  tokenQr?: string;
  soldeStickers?: number;
  raw?: Record<string, unknown>;
  simulateur?: boolean;
  error?: string;
}

function baseUrl(params: FneParametresConfig): string | null {
  if (params.environnement === "sandbox") return FNE_URL_SANDBOX;
  return params.urlProduction || null;
}

export function fneEstConfigure(params: FneParametresConfig): boolean {
  return Boolean(params.apiToken) && (params.environnement === "sandbox" || Boolean(params.urlProduction));
}

async function appelerFne(
  params: FneParametresConfig,
  path: string,
  body: Record<string, unknown>
): Promise<{ ok: boolean; status: number; data: Record<string, any> }> {
  const url = baseUrl(params);
  if (!url) {
    return { ok: false, status: 0, data: { error: "URL de production FNE non configurée." } };
  }
  try {
    const res = await fetch(`${url}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        Authorization: `Bearer ${params.apiToken}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: { error: err instanceof Error ? err.message : "Plateforme FNE injoignable" },
    };
  }
}

function referenceSimulee(prefix = "FNE-SIM") {
  const stamp = Date.now().toString(36).toUpperCase();
  const alea = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}-${stamp}${alea}`;
}

/**
 * Certifie une facture de vente (ou un bordereau d'achat). En l'absence de
 * token configuré, bascule sur un simulateur local qui imite la réponse DGI :
 * permet de tester le parcours avant l'obtention de la clé API.
 */
export async function fneSignInvoice(
  params: FneParametresConfig,
  payload: FneInvoicePayload
): Promise<FneSignResult> {
  if (!fneEstConfigure(params)) {
    const reference = referenceSimulee();
    return {
      success: true,
      simulateur: true,
      fneId: `sim_${reference}`,
      reference,
      tokenQr: `https://fne.dgi.gouv.ci/verification/${reference}`,
      soldeStickers: 9999,
      raw: { simulateur: true, payload },
    };
  }

  const { ok, status, data } = await appelerFne(params, "/external/invoices/sign", {
    ...payload,
  });

  if (!ok) {
    return {
      success: false,
      error:
        data?.message || data?.error || `Erreur FNE (${status || "réseau"})`,
      raw: data,
    };
  }

  // Noms de champs de la réponse : à confirmer avec la spec officielle.
  const fneId = data?.id || data?.invoiceId || data?.reference;
  const reference = data?.reference || data?.invoice?.reference || data?.number;
  const tokenQr =
    data?.token || data?.qrToken || data?.verificationUrl || data?.invoice?.token;
  const solde = data?.balance ?? data?.stickerBalance ?? data?.invoice?.balance;

  return {
    success: true,
    fneId: fneId ? String(fneId) : undefined,
    reference: reference ? String(reference) : undefined,
    tokenQr: tokenQr ? String(tokenQr) : undefined,
    soldeStickers: typeof solde === "number" ? solde : undefined,
    raw: data,
  };
}

/**
 * Émet un avoir (remboursement total ou partiel) sur un document certifié.
 * `lignes` reprend le format des items (quantités retournées) ; la DGI n'accepte
 * pas de valeurs négatives.
 */
export async function fneRefundInvoice(
  params: FneParametresConfig,
  fneId: string,
  lignes: FneItemPayload[]
): Promise<FneSignResult> {
  if (!fneEstConfigure(params)) {
    const reference = referenceSimulee("AVOIR-SIM");
    return {
      success: true,
      simulateur: true,
      fneId: `sim_${reference}`,
      reference,
      raw: { simulateur: true, fneId, lignes },
    };
  }

  const { ok, status, data } = await appelerFne(
    params,
    `/external/invoices/${encodeURIComponent(fneId)}/refund`,
    { items: lignes }
  );

  if (!ok) {
    return {
      success: false,
      error:
        data?.message || data?.error || `Erreur FNE (${status || "réseau"})`,
      raw: data,
    };
  }

  const reference = data?.reference || data?.invoice?.reference || data?.number;
  const solde = data?.balance ?? data?.stickerBalance;
  return {
    success: true,
    fneId: data?.id ? String(data.id) : undefined,
    reference: reference ? String(reference) : undefined,
    soldeStickers: typeof solde === "number" ? solde : undefined,
    raw: data,
  };
}

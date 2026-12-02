const BASE = "https://api.chariow.com/v1";

type Res<T> = { ok: true; status: number; data: T } | { ok: false; status: number; code: string; message: string; raw: unknown };

export function chariowConfigured() {
  return !!process.env["CHARIOW_API_KEY"];
}

export async function callChariow<T = any>(path: string, init: { method: "GET" | "POST"; body?: unknown }): Promise<Res<T>> {
  const key = process.env["CHARIOW_API_KEY"];
  if (!key) return { ok: false, status: 0, code: "not_configured", message: "Paiement non configuré.", raw: null };
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: init.method,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json" },
      ...(init.body ? { body: JSON.stringify(init.body) } : {}),
    });
    const text = await res.text();
    let json: any = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
    if (!res.ok) return { ok: false, status: res.status, code: json?.code ?? `http_${res.status}`, message: json?.message ?? "Erreur Chariow", raw: json };
    return { ok: true, status: res.status, data: (json?.data ?? json) as T };
  } catch (e) {
    return { ok: false, status: 0, code: "network_error", message: e instanceof Error ? e.message : "Erreur réseau", raw: null };
  }
}

export async function createCheckout(input: {
  product_id: string; email: string; first_name: string; last_name: string;
  phone: { country_code: string; number: string }; redirect_url: string; custom_metadata: Record<string, string>;
}) {
  const res = await callChariow<any>("/checkout", { method: "POST", body: input });
  if (!res.ok) return res;
  const d = res.data ?? {};
  const url: string | null = d.payment?.checkout_url ?? d.payment?.url ?? d.checkout?.url ?? d.checkout_url ?? d.url ?? d.payment_url ?? d.link ?? d.redirect_url ?? null;
  // Réponse Chariow : { step, purchase: { id: "SALE…" }, payment: { checkout_url } }.
  const saleId: string | null = d.purchase?.id ?? d.sale?.id ?? null;
  const step: string = String(d.step ?? (url ? "payment" : "")).toLowerCase();
  return { ok: true as const, status: res.status, data: { url, saleId, step } };
}

/** Identifiant de vente Chariow (« SALE… » en production, « sal_… » dans la doc). Les ventes de test « test_… » sont exclues. */
export const isChariowSaleId = (v: unknown): v is string =>
  typeof v === "string" && /^(SALE[A-Z0-9]{4,190}|sal_[A-Za-z0-9]{3,190})$/.test(v);

export const getSaleById = (id: string) => callChariow<any>(`/sales/${encodeURIComponent(id)}`, { method: "GET" });

export function saleAmount(s: any): number | null {
  const v = s?.amount?.value ?? s?.amount ?? s?.total ?? s?.price;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function saleCurrency(s: any): string {
  return String(s?.amount?.currency ?? s?.currency ?? "XOF").toUpperCase();
}

import "server-only";

// Payterra Partner online stores (mitra.payterra.id/<toko>): a public page per
// agent, served from mobile-partner-service /store/* (PARTNER_STORE_API_URL).
// Prices are the agent's selling prices; payment is a QRIS top-up into the
// agent's Payterra wallet, then the product is bought as the agent. This
// store's own catalog, orders and payment gateways are not involved.

const BASE = (process.env.PARTNER_STORE_API_URL ?? "").replace(/\/$/, "");

export function partnerStoreEnabled(): boolean {
  return BASE !== "";
}

export interface PartnerProduct {
  code: string;
  name: string;
  provider_code: string;
  provider_name: string;
  category: string;
  price: number;
}

export interface PartnerStore {
  slug: string;
  name: string;
  city: string;
  logo_url: string;
  products: PartnerProduct[];
}

export interface PartnerOrderPayment {
  qr_code?: string;
  va_number?: string;
  bank_code?: string;
  redirect_url?: string;
  payment_code?: string;
  gross_amount?: number;
  fee?: number;
  expired_at?: string | null;
}

export interface PartnerOrder {
  order_no: string;
  product_code: string;
  product_name: string;
  customer_number: string;
  buyer_phone: string;
  sell_price: number;
  payment: PartnerOrderPayment;
  status: "PENDING_PAYMENT" | "PAID" | "PROCESSING" | "SUCCESS" | "FAILED" | "EXPIRED";
  expires_at: string;
  created_at: string;
}

export class PartnerStoreError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  if (!BASE) throw new PartnerStoreError(503, "DISABLED", "Toko online belum aktif");
  const res = await fetch(BASE + path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const body = (await res.json().catch(() => null)) as { code?: string; message?: string; data?: T } | null;
  if (!res.ok || body?.code !== "OK") {
    throw new PartnerStoreError(res.status, body?.code ?? "UPSTREAM_ERROR", body?.message ?? "Layanan sedang sibuk");
  }
  return body.data as T;
}

const enc = encodeURIComponent;

export function getPartnerStore(slug: string): Promise<PartnerStore> {
  return call<PartnerStore>(`/store/${enc(slug)}`);
}

export function createPartnerOrder(slug: string, input: { product_code: string; customer_number: string; buyer_phone: string }): Promise<PartnerOrder> {
  return call<PartnerOrder>(`/store/${enc(slug)}/orders`, { method: "POST", body: JSON.stringify(input) });
}

export function getPartnerOrder(slug: string, orderNo: string): Promise<{ order: PartnerOrder; sn?: string; message?: string }> {
  return call(`/store/${enc(slug)}/orders/${enc(orderNo)}`);
}

export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

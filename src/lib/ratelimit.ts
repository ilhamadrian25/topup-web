import "server-only";
import { headers } from "next/headers";

// Fixed-window limiter in-memory. Cukup untuk single instance; ganti ke Redis
// jika aplikasi dijalankan multi-replica.
const g = globalThis as unknown as { rl?: Map<string, { n: number; reset: number }> };
const buckets = (g.rl ??= new Map());

export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

/** true jika masih diizinkan (per IP klien). */
export async function rateLimit(name: string, limit: number, windowMs: number): Promise<boolean> {
  return hit(`${name}:${await clientIp()}`, limit, windowMs);
}

/**
 * Limiter dengan kunci bebas, mis. kuota global satu endpoint untuk semua IP.
 * Dipakai melawan bot yang memutar ratusan IP proxy (tiap IP hanya 1–2 request,
 * jadi limit per IP tidak pernah tersentuh).
 */
export function hit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { n: 1, reset: now + windowMs });
    if (buckets.size > 10_000) for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
    return true;
  }
  b.n++;
  return b.n <= limit;
}

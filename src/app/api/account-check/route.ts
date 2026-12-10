import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { activeBiller } from "@/lib/biller";
import type { AccountCheckResult } from "@/lib/biller/types";
import { OrderError, parseAccount } from "@/lib/orders";
import { hit, rateLimit } from "@/lib/ratelimit";
import type { InputField } from "@/lib/types";

// Setiap cek akun = satu inquiry ke Payterra (dan ke supplier). Bot pernah memakai
// ratusan IP proxy untuk menebak ID Free Fire (2026-12-10), jadi selain limit per IP
// ada kuota global, dan hasil per (game, akun) di-cache.
const n = (v: string | undefined, d: number) => (Number(v) > 0 ? Number(v) : d);
const PER_IP_MIN = n(process.env.ACCOUNT_CHECK_PER_IP_PER_MIN, 6);
const PER_IP_HOUR = n(process.env.ACCOUNT_CHECK_PER_IP_PER_HOUR, 30);
const GLOBAL_MIN = n(process.env.ACCOUNT_CHECK_GLOBAL_PER_MIN, 30);
const OK_TTL = 30 * 60_000;
const FAIL_TTL = 5 * 60_000;

const g = globalThis as unknown as { acCache?: Map<string, { r: AccountCheckResult; exp: number }> };
const cache = (g.acCache ??= new Map());

const busy = (message: string) => NextResponse.json({ ok: false, message }, { status: 429, headers: { "Retry-After": "60" } });

function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false; // fetch() dari browser selalu mengirim Origin pada POST
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return false;
  }
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ ok: false, message: "Request tidak valid" }, { status: 403 });
  if (!(await rateLimit("account-check", PER_IP_MIN, 60_000)) || !(await rateLimit("account-check-h", PER_IP_HOUR, 3_600_000)))
    return busy("Terlalu banyak percobaan, tunggu sebentar");

  const body = await req.json().catch(() => null);
  const game = body?.gameSlug ? await db.game.findUnique({ where: { slug: String(body.gameSlug) } }) : null;
  if (!game?.isActive) return NextResponse.json({ ok: false, message: "Game tidak ditemukan" }, { status: 404 });
  if (!game.nicknameCheck) return NextResponse.json({ ok: false, message: "Cek akun tidak tersedia untuk game ini" }, { status: 400 });

  try {
    const account = parseAccount(game.inputFields as InputField[], body.account ?? {});
    const key = `${game.id}:${Object.keys(account).sort().map((k) => `${k}=${account[k]}`).join("&")}`;
    const now = Date.now();
    const cached = cache.get(key);
    if (cached && cached.exp > now) return NextResponse.json(cached.r, { status: cached.r.ok ? 200 : 422 });

    // Kuota global dihitung hanya untuk inquiry yang benar-benar dikirim ke biller.
    if (!hit("account-check:global", GLOBAL_MIN, 60_000)) {
      console.warn("account-check: global limit reached");
      return busy("Layanan cek akun sedang ramai, coba lagi dalam 1 menit");
    }

    // Inquiry ke produk yang dipilih; belum pilih nominal → produk aktif pertama game ini (urutan tampil).
    const productId = typeof body.productId === "string" ? body.productId : null;
    const sellable = { gameId: game.id, isActive: true, billerAvailable: true };
    const product =
      (productId ? await db.product.findFirst({ where: { id: productId, ...sellable }, select: { billerProductCode: true } }) : null) ??
      (await db.product.findFirst({ where: sellable, orderBy: [{ sortOrder: "asc" }, { price: "asc" }], select: { billerProductCode: true } }));
    const r = await (await activeBiller()).adapter.checkAccount({
      brandCode: game.billerBrandCode,
      productCode: product?.billerProductCode,
      account,
    });
    // Cache hanya hasil pasti (ketemu / tidak ditemukan), bukan "sedang lambat".
    if (r.ok || r.message.startsWith("Akun tidak ditemukan")) cache.set(key, { r, exp: now + (r.ok ? OK_TTL : FAIL_TTL) });
    if (cache.size > 20_000) for (const [k, v] of cache) if (v.exp < now) cache.delete(k);
    return NextResponse.json(r, { status: r.ok ? 200 : 422 });
  } catch (e) {
    if (e instanceof OrderError) return NextResponse.json({ ok: false, message: e.message }, { status: 400 });
    console.error("account-check", e);
    return NextResponse.json({ ok: false, message: "Layanan cek akun sedang gangguan" }, { status: 502 });
  }
}

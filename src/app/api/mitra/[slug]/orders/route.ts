import { NextResponse, type NextRequest } from "next/server";
import QRCode from "qrcode";
import { normalizePhone } from "@/lib/format";
import { createPartnerOrder, PartnerStoreError, SLUG_RE } from "@/lib/partner-store";
import { rateLimit } from "@/lib/ratelimit";

// POST /api/mitra/:slug/orders — proxies the buyer's order to
// mobile-partner-service and adds an SVG of the QRIS string.
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!SLUG_RE.test(slug)) return NextResponse.json({ error: "Toko tidak ditemukan" }, { status: 404 });
  if (!(await rateLimit("mitra-order", 10, 60_000))) {
    return NextResponse.json({ error: "Terlalu banyak percobaan, coba sebentar lagi" }, { status: 429 });
  }
  const body = (await req.json().catch(() => null)) as { product_code?: string; customer_number?: string; buyer_phone?: string } | null;
  const productCode = String(body?.product_code ?? "").trim();
  const customer = String(body?.customer_number ?? "").replace(/\s/g, "");
  const phone = body?.buyer_phone ? normalizePhone(String(body.buyer_phone)) : "";
  if (!productCode || customer.length < 4) return NextResponse.json({ error: "Pilih produk dan isi nomor tujuan" }, { status: 400 });
  if (body?.buyer_phone && !phone) return NextResponse.json({ error: "Nomor WhatsApp tidak valid" }, { status: 400 });
  try {
    const order = await createPartnerOrder(slug, { product_code: productCode, customer_number: customer, buyer_phone: phone ?? "" });
    const qr = order.payment?.qr_code
      ? await QRCode.toString(order.payment.qr_code, { type: "svg", margin: 1, width: 240, color: { dark: "#000", light: "#fff" } })
      : null;
    return NextResponse.json({ order, qr_svg: qr });
  } catch (e) {
    if (e instanceof PartnerStoreError) {
      const msg = e.code === "PRODUCT_UNAVAILABLE" ? "Produk sedang tidak tersedia" : e.message;
      return NextResponse.json({ error: msg }, { status: e.status >= 400 ? e.status : 502 });
    }
    return NextResponse.json({ error: "Layanan sedang sibuk" }, { status: 502 });
  }
}

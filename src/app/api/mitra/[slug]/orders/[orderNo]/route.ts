import { NextResponse } from "next/server";
import { getPartnerOrder, PartnerStoreError, SLUG_RE } from "@/lib/partner-store";

// GET /api/mitra/:slug/orders/:orderNo — status polling for the buyer page.
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; orderNo: string }> }) {
  const { slug, orderNo } = await params;
  if (!SLUG_RE.test(slug) || !/^[A-Z0-9]{6,24}$/.test(orderNo)) {
    return NextResponse.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
  }
  try {
    return NextResponse.json(await getPartnerOrder(slug, orderNo));
  } catch (e) {
    const status = e instanceof PartnerStoreError && e.status >= 400 ? e.status : 502;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Layanan sedang sibuk" }, { status });
  }
}

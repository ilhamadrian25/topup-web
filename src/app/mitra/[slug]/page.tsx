import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPartnerStore, PartnerStoreError, SLUG_RE, type PartnerStore } from "@/lib/partner-store";
import StoreOrder from "./StoreOrder";

export const dynamic = "force-dynamic";

async function load(slug: string): Promise<PartnerStore | null> {
  if (!SLUG_RE.test(slug)) return null;
  try {
    return await getPartnerStore(slug);
  } catch (e) {
    if (e instanceof PartnerStoreError && (e.status === 404 || e.code === "NOT_FOUND")) return null;
    throw e;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const s = await load(slug).catch(() => null);
  if (!s) return { title: "Toko tidak ditemukan" };
  return {
    title: `${s.name} — Pulsa, Token PLN & PPOB`,
    description: `Beli pulsa, paket data, token PLN dan voucher di ${s.name}${s.city ? `, ${s.city}` : ""}. Bayar QRIS.`,
  };
}

/// Public online store of one Payterra Partner agent (mitra.payterra.id/<slug>).
export default async function PartnerStorePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const store = await load(slug);
  if (!store) notFound();
  return (
    <main className="mx-auto min-h-screen max-w-xl bg-[#F7F8FA] px-4 pb-16 pt-6">
      <header className="flex items-center gap-3 rounded-3xl bg-[#2563EB] p-5 text-white">
        {store.logo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={store.logo_url} alt="" className="h-14 w-14 rounded-2xl bg-white object-cover" />
        ) : (
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20 text-2xl font-bold">{store.name.slice(0, 1)}</div>
        )}
        <div>
          <h1 className="text-xl font-extrabold">{store.name}</h1>
          <p className="text-sm text-blue-100">{store.city ? `${store.city} · ` : ""}Pulsa, data, token PLN &amp; PPOB</p>
        </div>
      </header>
      <StoreOrder slug={store.slug} products={store.products ?? []} />
      <p className="mt-8 text-center text-xs text-slate-400">Pembayaran diproses oleh Payterra. Didukung Payterra Partner.</p>
    </main>
  );
}

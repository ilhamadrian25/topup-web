import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BadgeCheck, Clock, MapPin, QrCode, Zap } from "lucide-react";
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
    <div className="min-h-screen bg-[#F4F6FB]">
      <div className="relative overflow-hidden bg-gradient-to-br from-[#2563EB] via-[#1D4ED8] to-[#1E3A8A] pb-16 text-white">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-10 h-56 w-56 rounded-full bg-sky-300/20 blur-2xl" />
        <header className="relative mx-auto flex max-w-xl items-center gap-4 px-5 pt-8">
          {store.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={store.logo_url} alt="" className="h-16 w-16 shrink-0 rounded-2xl bg-white object-cover shadow-lg ring-4 ring-white/20" />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white text-2xl font-black text-[#2563EB] shadow-lg ring-4 ring-white/20">
              {store.name.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-2xl font-extrabold tracking-tight">{store.name}</h1>
              <BadgeCheck className="h-5 w-5 shrink-0 text-sky-200" aria-label="Mitra Payterra" />
            </div>
            {store.city && (
              <p className="mt-0.5 flex items-center gap-1 text-sm text-blue-100">
                <MapPin className="h-3.5 w-3.5" /> {store.city}
              </p>
            )}
            <p className="mt-0.5 text-sm text-blue-100">Pulsa, data, token PLN, e-wallet &amp; game</p>
          </div>
        </header>
        <div className="relative mx-auto mt-5 flex max-w-xl gap-2 px-5 text-xs font-semibold">
          <span className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 backdrop-blur"><QrCode className="h-3.5 w-3.5" /> Bayar QRIS</span>
          <span className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 backdrop-blur"><Zap className="h-3.5 w-3.5" /> Proses otomatis</span>
          <span className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 backdrop-blur"><Clock className="h-3.5 w-3.5" /> 24 jam</span>
        </div>
      </div>
      <main className="relative mx-auto -mt-10 max-w-xl px-4 pb-36">
        <StoreOrder slug={store.slug} products={store.products ?? []} />
        <p className="mt-10 text-center text-xs text-slate-400">
          Pembayaran diproses oleh Payterra · Toko ini adalah Mitra Payterra
        </p>
      </main>
    </div>
  );
}

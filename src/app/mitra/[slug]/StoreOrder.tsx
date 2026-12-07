"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  Copy,
  Gamepad2,
  Loader2,
  type LucideIcon,
  Search,
  Smartphone,
  Ticket,
  Timer,
  Wallet,
  Wifi,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import { rupiah } from "@/lib/format";

type Product = { code: string; name: string; provider_code: string; provider_name: string; category: string; price: number };
type Order = {
  order_no: string;
  product_name: string;
  customer_number: string;
  sell_price: number;
  status: "PENDING_PAYMENT" | "PAID" | "PROCESSING" | "SUCCESS" | "FAILED" | "EXPIRED";
  expires_at: string;
  payment: { qr_code?: string; va_number?: string; bank_code?: string; redirect_url?: string; gross_amount?: number; fee?: number };
};

type Cat = { label: string; icon: LucideIcon; number: string; placeholder: string };

const CATS: Record<string, Cat> = {
  PULSA: { label: "Pulsa", icon: Smartphone, number: "Nomor HP", placeholder: "08xxxxxxxxxx" },
  DATA: { label: "Paket Data", icon: Wifi, number: "Nomor HP", placeholder: "08xxxxxxxxxx" },
  PLN: { label: "Token PLN", icon: Zap, number: "Nomor meter / ID pelanggan", placeholder: "Contoh: 14234567890" },
  EMONEY: { label: "E-Wallet", icon: Wallet, number: "Nomor HP / akun e-wallet", placeholder: "08xxxxxxxxxx" },
  GAME: { label: "Game", icon: Gamepad2, number: "ID game", placeholder: "User ID (dan server bila ada)" },
  UTILITY: { label: "Voucher", icon: Ticket, number: "Nomor tujuan", placeholder: "Nomor HP / ID" },
};
const CAT_ORDER = ["PULSA", "DATA", "PLN", "EMONEY", "GAME", "UTILITY"];
const catOf = (c: string): Cat => CATS[c] ?? { label: c.charAt(0) + c.slice(1).toLowerCase(), icon: Ticket, number: "Nomor tujuan", placeholder: "Nomor / ID" };

const STATUS: Record<Order["status"], { text: string; tone: string }> = {
  PENDING_PAYMENT: { text: "Menunggu pembayaran", tone: "bg-amber-50 text-amber-700" },
  PAID: { text: "Pembayaran diterima", tone: "bg-blue-50 text-blue-700" },
  PROCESSING: { text: "Sedang diproses", tone: "bg-blue-50 text-blue-700" },
  SUCCESS: { text: "Berhasil", tone: "bg-emerald-50 text-emerald-700" },
  FAILED: { text: "Gagal — hubungi toko untuk pengembalian dana", tone: "bg-red-50 text-red-700" },
  EXPIRED: { text: "Kedaluwarsa", tone: "bg-slate-100 text-slate-600" },
};
const STEPS = ["Bayar", "Diproses", "Selesai"];
const stepOf = (s: Order["status"]) => (s === "PENDING_PAYMENT" || s === "EXPIRED" ? 0 : s === "PAID" || s === "PROCESSING" ? 1 : 2);

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  return {
    copied,
    copy: (key: string, text: string) => {
      navigator.clipboard?.writeText(text).then(() => {
        setCopied(key);
        setTimeout(() => setCopied(null), 1500);
      });
    },
  };
}

function useCountdown(until?: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!until) return null;
  const left = Math.max(0, new Date(until).getTime() - now);
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/// Pilih kategori → provider → nomor → nominal, bayar QRIS, lalu pantau status.
export default function StoreOrder({ slug, products }: { slug: string; products: Product[] }) {
  const cats = useMemo(() => {
    const have = new Set(products.map((p) => p.category));
    return [...CAT_ORDER.filter((c) => have.has(c)), ...[...have].filter((c) => !CAT_ORDER.includes(c)).sort()];
  }, [products]);
  const [cat, setCat] = useState(cats[0] ?? "");
  const providers = useMemo(() => {
    const m = new Map<string, { name: string; count: number; from: number }>();
    for (const p of products) {
      if (p.category !== cat) continue;
      const cur = m.get(p.provider_code);
      if (cur) {
        cur.count++;
        cur.from = Math.min(cur.from, p.price);
      } else m.set(p.provider_code, { name: p.provider_name || p.provider_code, count: 1, from: p.price });
    }
    return [...m.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name));
  }, [products, cat]);
  const [provider, setProvider] = useState("");
  const [query, setQuery] = useState("");
  const [product, setProduct] = useState<Product | null>(null);
  const [number, setNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [sn, setSn] = useState<string | null>(null);

  // Few providers (pulsa, PLN): open the first one; many (game): pick from the list.
  const autoProvider = providers.length > 0 && providers.length <= 8;
  const activeProvider = provider || (autoProvider ? providers[0][0] : "");

  useEffect(() => {
    if (!order || ["SUCCESS", "FAILED", "EXPIRED"].includes(order.status)) return;
    const t = setInterval(async () => {
      const r = await fetch(`/api/mitra/${slug}/orders/${order.order_no}`, { cache: "no-store" });
      if (!r.ok) return;
      const d = (await r.json()) as { order: Order; sn?: string };
      setOrder(d.order);
      if (d.sn) setSn(d.sn);
    }, 4000);
    return () => clearInterval(t);
  }, [order, slug]);

  function pickCat(c: string) {
    setCat(c);
    setProvider("");
    setProduct(null);
    setQuery("");
  }

  async function submit() {
    if (!product) return setError("Pilih nominal dulu");
    if (number.trim().length < 4) return setError(`Isi ${catOf(cat).number.toLowerCase()} dulu`);
    setBusy(true);
    setError(null);
    const r = await fetch(`/api/mitra/${slug}/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product_code: product.code, customer_number: number.trim(), buyer_phone: phone.trim() }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setError(d.error ?? "Gagal membuat pesanan");
    setOrder(d.order);
    setQr(d.qr_svg ?? null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (order) return <OrderView order={order} qr={qr} sn={sn} onAgain={() => { setOrder(null); setSn(null); setQr(null); setProduct(null); }} />;

  if (products.length === 0) {
    return <p className="rounded-3xl bg-white p-8 text-center text-slate-500 shadow-sm">Belum ada produk yang dijual.</p>;
  }

  const c = catOf(cat);
  const list = products.filter((p) => p.category === cat && p.provider_code === activeProvider).sort((a, b) => a.price - b.price);
  const shownProviders = query ? providers.filter(([, v]) => v.name.toLowerCase().includes(query.toLowerCase())) : providers;
  const providerName = providers.find(([k]) => k === activeProvider)?.[1].name ?? "";

  return (
    <div className="space-y-4">
      {/* Kategori */}
      <nav className="rounded-3xl bg-white p-2 shadow-sm">
        <div className="flex gap-1 overflow-x-auto">
          {cats.map((k) => {
            const kc = catOf(k);
            const Icon = kc.icon;
            const on = k === cat;
            return (
              <button
                key={k}
                onClick={() => pickCat(k)}
                className={`flex min-w-[76px] flex-1 flex-col items-center gap-1 rounded-2xl px-2 py-2.5 text-xs font-semibold transition ${
                  on ? "bg-[#2563EB] text-white shadow-md shadow-blue-600/25" : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="whitespace-nowrap">{kc.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Provider */}
      {!activeProvider ? (
        <section className="rounded-3xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 font-bold text-slate-800">Pilih {c.label.toLowerCase()}</h2>
          {providers.length > 8 && (
            <label className="mb-3 flex items-center gap-2 rounded-2xl bg-slate-100 px-3 py-2.5">
              <Search className="h-4 w-4 text-slate-400" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Cari ${c.label.toLowerCase()}…`} className="w-full bg-transparent text-sm outline-none" />
              {query && <button onClick={() => setQuery("")} aria-label="Hapus"><X className="h-4 w-4 text-slate-400" /></button>}
            </label>
          )}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {shownProviders.map(([code, v]) => (
              <button key={code} onClick={() => { setProvider(code); setProduct(null); }} className="flex items-center gap-2.5 rounded-2xl border border-slate-100 p-3 text-left transition hover:border-blue-200 hover:bg-blue-50/40">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-sm font-black text-[#2563EB]">{v.name.slice(0, 1).toUpperCase()}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-800">{v.name}</span>
                  <span className="block text-xs text-slate-400">mulai {rupiah(v.from)}</span>
                </span>
              </button>
            ))}
            {shownProviders.length === 0 && <p className="col-span-full py-6 text-center text-sm text-slate-400">Tidak ditemukan.</p>}
          </div>
        </section>
      ) : (
        <>
          <section className="rounded-3xl bg-white p-4 shadow-sm">
            {autoProvider && providers.length > 1 ? (
              <div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1">
                {providers.map(([code, v]) => (
                  <button
                    key={code}
                    onClick={() => { setProvider(code); setProduct(null); }}
                    className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${code === activeProvider ? "bg-[#2563EB] text-white" : "bg-slate-100 text-slate-600"}`}
                  >
                    {v.name}
                  </button>
                ))}
              </div>
            ) : (
              <button onClick={() => { setProvider(""); setProduct(null); }} className="mb-3 flex items-center gap-1 text-sm font-semibold text-[#2563EB]">
                <ChevronLeft className="h-4 w-4" /> {providerName} · ganti
              </button>
            )}
            <label className="text-xs font-semibold text-slate-500">{c.number}</label>
            <div className="mt-1 flex items-center gap-2 rounded-2xl border border-slate-200 px-4 py-3 focus-within:border-[#2563EB] focus-within:ring-4 focus-within:ring-blue-100">
              <input
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                inputMode={cat === "GAME" ? "text" : "tel"}
                placeholder={c.placeholder}
                className="w-full bg-transparent text-lg font-semibold tracking-wide outline-none placeholder:text-base placeholder:font-normal placeholder:text-slate-300"
              />
              {number && <button onClick={() => setNumber("")} aria-label="Hapus"><X className="h-4 w-4 text-slate-400" /></button>}
            </div>
          </section>

          <section>
            <h2 className="mb-2 px-1 text-sm font-bold text-slate-700">Pilih nominal</h2>
            <div className="grid grid-cols-2 gap-3">
              {list.map((p) => {
                const on = product?.code === p.code;
                return (
                  <button
                    key={p.code}
                    onClick={() => setProduct(p)}
                    className={`relative rounded-2xl bg-white p-4 text-left shadow-sm transition ${on ? "ring-2 ring-[#2563EB] bg-blue-50/40" : "ring-1 ring-slate-100 hover:ring-blue-200"}`}
                  >
                    {on && <CheckCircle2 className="absolute right-3 top-3 h-5 w-5 text-[#2563EB]" />}
                    <p className="pr-6 text-sm font-semibold leading-snug text-slate-800">{p.name}</p>
                    <p className="mt-2 text-base font-extrabold text-[#2563EB]">{rupiah(p.price)}</p>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-3xl bg-white p-4 shadow-sm">
            <label className="text-xs font-semibold text-slate-500">No. WhatsApp untuk kirim SN (opsional)</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="tel"
              placeholder="08xxxxxxxxxx"
              className="mt-1 w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none focus:border-[#2563EB] focus:ring-4 focus:ring-blue-100"
            />
          </section>
        </>
      )}

      {error && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {/* Bar bayar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-slate-500">{product ? product.name : "Belum pilih nominal"}</p>
            <p className="text-lg font-extrabold text-slate-900">{product ? rupiah(product.price) : "—"}</p>
          </div>
          <button
            disabled={busy || !product}
            onClick={submit}
            className="flex items-center gap-2 rounded-2xl bg-[#2563EB] px-6 py-3.5 font-bold text-white shadow-lg shadow-blue-600/25 transition disabled:opacity-40 disabled:shadow-none"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy ? "Memproses…" : "Bayar QRIS"}
          </button>
        </div>
      </div>
    </div>
  );
}

function OrderView({ order, qr, sn, onAgain }: { order: Order; qr: string | null; sn: string | null; onAgain: () => void }) {
  const { copied, copy } = useCopy();
  const left = useCountdown(order.status === "PENDING_PAYMENT" ? order.expires_at : undefined);
  const total = order.payment?.gross_amount || order.sell_price + (order.payment?.fee ?? 0);
  const st = STATUS[order.status];
  const step = stepOf(order.status);
  const done = ["SUCCESS", "FAILED", "EXPIRED"].includes(order.status);

  return (
    <section className="space-y-4">
      <div className="rounded-3xl bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-slate-400">Pesanan {order.order_no}</p>
            <p className="mt-0.5 text-lg font-bold leading-snug text-slate-900">{order.product_name}</p>
            <p className="text-sm text-slate-500">{order.customer_number}</p>
          </div>
          <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${st.tone}`}>{st.text.split(" — ")[0]}</span>
        </div>

        <ol className="mt-5 flex items-center">
          {STEPS.map((s, i) => {
            // Expired = never paid (step 1 fails); failed = paid, delivery failed (step 3).
            const bad = (order.status === "EXPIRED" && i === 0) || (order.status === "FAILED" && i === 2);
            const reached = !bad && (i < step || (i === step && order.status === "SUCCESS"));
            return (
              <li key={s} className="flex flex-1 items-center last:flex-none">
                <div className="flex flex-col items-center gap-1">
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${
                      bad ? "bg-red-100 text-red-600" : reached ? "bg-[#2563EB] text-white" : i === step ? "bg-blue-100 text-[#2563EB] ring-4 ring-blue-50" : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    {bad ? <XCircle className="h-4 w-4" /> : reached ? <Check className="h-4 w-4" /> : i + 1}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">{s}</span>
                </div>
                {i < STEPS.length - 1 && <span className={`mx-1 mb-5 h-0.5 flex-1 rounded ${i < step ? "bg-[#2563EB]" : "bg-slate-200"}`} />}
              </li>
            );
          })}
        </ol>
        {order.status === "FAILED" && <p className="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{st.text}</p>}
        {(order.status === "PAID" || order.status === "PROCESSING") && (
          <p className="mt-4 flex items-center justify-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Pesanan sedang diproses, halaman ini diperbarui otomatis.</p>
        )}
      </div>

      {order.status === "PENDING_PAYMENT" && (
        <div className="rounded-3xl bg-white p-5 text-center shadow-sm">
          <p className="text-sm text-slate-500">Total bayar</p>
          <button onClick={() => copy("total", String(total))} className="mx-auto mt-1 flex items-center gap-2 text-3xl font-extrabold tracking-tight text-slate-900">
            {rupiah(total)}
            {copied === "total" ? <Check className="h-5 w-5 text-emerald-600" /> : <Copy className="h-5 w-5 text-slate-300" />}
          </button>
          {left && (
            <p className="mx-auto mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-sm font-bold text-amber-700">
              <Timer className="h-4 w-4" /> Bayar dalam {left}
            </p>
          )}
          {qr && (
            <div className="mx-auto mt-5 w-64 rounded-3xl border border-slate-100 p-3 shadow-inner">
              <div dangerouslySetInnerHTML={{ __html: qr }} />
            </div>
          )}
          {order.payment?.va_number && (
            <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3 text-left">
              <div className="min-w-0">
                <p className="text-xs text-slate-500">Virtual account {order.payment.bank_code}</p>
                <p className="truncate font-mono text-lg font-bold">{order.payment.va_number}</p>
              </div>
              <button onClick={() => copy("va", order.payment.va_number!)} className="rounded-xl bg-[#2563EB] p-2.5 text-white" aria-label="Salin">
                {copied === "va" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          )}
          {order.payment?.redirect_url && (
            <a href={order.payment.redirect_url} className="mt-4 block rounded-2xl bg-[#2563EB] py-3.5 text-center font-bold text-white">
              Buka halaman bayar
            </a>
          )}
          <p className="mt-4 text-xs text-slate-400">Scan QRIS dengan aplikasi bank atau e-wallet apa pun. Halaman ini diperbarui otomatis.</p>
        </div>
      )}

      {order.status === "SUCCESS" && (
        <div className="rounded-3xl bg-gradient-to-br from-emerald-500 to-emerald-600 p-5 text-center text-white shadow-sm">
          <CheckCircle2 className="mx-auto h-10 w-10" />
          <p className="mt-2 text-lg font-bold">Transaksi berhasil</p>
          {sn && (
            <button onClick={() => copy("sn", sn)} className="mt-4 w-full rounded-2xl bg-white/15 px-4 py-3 text-left backdrop-blur">
              <span className="flex items-center justify-between text-xs text-emerald-50">
                SN / Token {copied === "sn" ? <span className="flex items-center gap-1"><Check className="h-3.5 w-3.5" /> Disalin</span> : <Copy className="h-3.5 w-3.5" />}
              </span>
              <span className="mt-1 block select-all break-all font-mono text-xl font-bold">{sn}</span>
            </button>
          )}
        </div>
      )}

      {done && (
        <button onClick={onAgain} className="w-full rounded-2xl bg-[#2563EB] py-4 font-bold text-white shadow-lg shadow-blue-600/25">
          Beli lagi
        </button>
      )}
    </section>
  );
}

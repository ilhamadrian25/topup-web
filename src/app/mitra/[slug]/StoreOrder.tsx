"use client";

import { useEffect, useMemo, useState } from "react";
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

const STATUS: Record<Order["status"], string> = {
  PENDING_PAYMENT: "Menunggu pembayaran",
  PAID: "Pembayaran diterima, diproses…",
  PROCESSING: "Sedang diproses…",
  SUCCESS: "Berhasil",
  FAILED: "Gagal — hubungi toko untuk pengembalian dana",
  EXPIRED: "Kedaluwarsa",
};

/// Pilih nominal, harga jual agen, bayar QRIS, lalu pantau status.
export default function StoreOrder({ slug, products }: { slug: string; products: Product[] }) {
  const providers = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of products) m.set(p.provider_code, p.provider_name || p.provider_code);
    return [...m.entries()];
  }, [products]);
  const [provider, setProvider] = useState(providers[0]?.[0] ?? "");
  const [product, setProduct] = useState<Product | null>(null);
  const [number, setNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [sn, setSn] = useState<string | null>(null);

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

  async function submit() {
    if (!product) return setError("Pilih produk dulu");
    setBusy(true);
    setError(null);
    const r = await fetch(`/api/mitra/${slug}/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product_code: product.code, customer_number: number, buyer_phone: phone }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setError(d.error ?? "Gagal membuat pesanan");
    setOrder(d.order);
    setQr(d.qr_svg ?? null);
  }

  if (order) {
    const total = order.payment?.gross_amount || order.sell_price + (order.payment?.fee ?? 0);
    return (
      <section className="mt-5 space-y-4 rounded-3xl bg-white p-5 shadow-sm">
        <div className="text-center">
          <p className="text-sm text-slate-500">Pesanan {order.order_no}</p>
          <p className="text-lg font-bold">{order.product_name}</p>
          <p className="text-sm text-slate-500">{order.customer_number}</p>
          <p className="mt-2 inline-block rounded-full bg-blue-50 px-3 py-1 text-sm font-semibold text-[#2563EB]">{STATUS[order.status]}</p>
        </div>
        {order.status === "PENDING_PAYMENT" && (
          <>
            <p className="text-center text-2xl font-extrabold">{rupiah(total)}</p>
            {qr && <div className="mx-auto w-60" dangerouslySetInnerHTML={{ __html: qr }} />}
            {order.payment?.va_number && (
              <p className="text-center">
                VA {order.payment.bank_code}: <span className="font-mono text-lg font-bold">{order.payment.va_number}</span>
              </p>
            )}
            {order.payment?.redirect_url && (
              <a href={order.payment.redirect_url} className="block rounded-2xl bg-[#2563EB] py-3 text-center font-bold text-white">
                Buka halaman bayar
              </a>
            )}
            <p className="text-center text-xs text-slate-400">Scan QRIS dengan aplikasi bank atau e-wallet. Halaman ini diperbarui otomatis.</p>
          </>
        )}
        {order.status === "SUCCESS" && sn && (
          <div className="rounded-2xl bg-green-50 p-4 text-center">
            <p className="text-sm text-green-700">SN / Token</p>
            <p className="select-all font-mono text-xl font-bold text-green-800">{sn}</p>
          </div>
        )}
        {["SUCCESS", "FAILED", "EXPIRED"].includes(order.status) && (
          <button onClick={() => { setOrder(null); setSn(null); setQr(null); }} className="w-full rounded-2xl border border-slate-200 py-3 font-semibold">
            Beli lagi
          </button>
        )}
      </section>
    );
  }

  const list = products.filter((p) => p.provider_code === provider).sort((a, b) => a.price - b.price);
  return (
    <section className="mt-5 space-y-4">
      {products.length === 0 ? (
        <p className="rounded-3xl bg-white p-6 text-center text-slate-500">Belum ada produk yang dijual.</p>
      ) : (
        <>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {providers.map(([code, name]) => (
              <button
                key={code}
                onClick={() => { setProvider(code); setProduct(null); }}
                className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${provider === code ? "bg-[#2563EB] text-white" : "bg-white text-slate-600"}`}
              >
                {name}
              </button>
            ))}
          </div>
          <input
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            inputMode="tel"
            placeholder="Nomor HP / ID pelanggan"
            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3"
          />
          <div className="grid grid-cols-2 gap-3">
            {list.map((p) => (
              <button
                key={p.code}
                onClick={() => setProduct(p)}
                className={`rounded-2xl bg-white p-4 text-left shadow-sm ring-2 ${product?.code === p.code ? "ring-[#2563EB]" : "ring-transparent"}`}
              >
                <p className="text-sm font-semibold">{p.name}</p>
                <p className="mt-1 font-extrabold text-[#2563EB]">{rupiah(p.price)}</p>
              </button>
            ))}
          </div>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            inputMode="tel"
            placeholder="No. WhatsApp untuk kirim SN (opsional)"
            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3"
          />
          {error && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
          <button disabled={busy || !product} onClick={submit} className="w-full rounded-2xl bg-[#2563EB] py-4 font-bold text-white disabled:opacity-50">
            {busy ? "Memproses…" : product ? `Bayar ${rupiah(product.price)} dengan QRIS` : "Pilih produk"}
          </button>
        </>
      )}
    </section>
  );
}

"use client";

import { Check, CheckCircle2, Headphones, Info, ShoppingCart, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { rupiah } from "@/lib/format";
import { PayLogo } from "@/components/PayLogo";
import type { InputField } from "@/lib/types";
import { saveRecentOrder } from "@/lib/recent-orders";

type Product = { id: string; name: string; group: string; featured: boolean; price: number; normalPrice: number; memberPrice: number | null };
type Method = {
  code: string;
  name: string;
  group: "QRIS" | "VIRTUAL_ACCOUNT" | "EWALLET" | "RETAIL";
  feeFlat: number;
  feeBps: number;
  minAmount: number;
  maxAmount: number | null;
  imageUrl: string | null;
};

const GROUP_LABEL: Record<Method["group"], string> = {
  QRIS: "QRIS",
  EWALLET: "E-Wallet",
  VIRTUAL_ACCOUNT: "Virtual Account",
  RETAIL: "Gerai Retail",
};

/** Nominal per kelompok yang langsung terlihat; sisanya dibuka lewat tombol. */
const VISIBLE = 12;

const fee = (price: number, m: Method) => m.feeFlat + Math.ceil((price * m.feeBps) / 10000);

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="card overflow-hidden">
      <h2 className="section-head">
        <span className="section-num">{n}</span>
        {title}
      </h2>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

function Gem({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <defs>
        <linearGradient id="gem" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7dd3fc" />
          <stop offset="1" stopColor="#2563eb" />
        </linearGradient>
      </defs>
      <path d="M6 3h12l4 6-10 12L2 9z" fill="url(#gem)" />
      <path d="M2 9h20M8 3l4 18 4-18M6 3l2 6m10-6-2 6" stroke="#fff" strokeOpacity=".55" strokeWidth=".8" fill="none" />
    </svg>
  );
}

function ProductCard({ p, selected, isMember, onSelect }: { p: Product; selected: boolean; isMember: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={`relative flex min-h-[76px] flex-col justify-between gap-2 rounded-xl border p-3 text-left transition ${
        selected ? "border-accent bg-orange-50 ring-1 ring-accent" : "border-line bg-surface hover:border-accent/60"
      }`}
    >
      {selected && (
        <span className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-white"><Check className="h-3 w-3" strokeWidth={3} /></span>
      )}
      <span className="flex items-start gap-1.5 text-[13px] leading-snug font-semibold">
        {/diamond/i.test(p.name) && <Gem className="mt-px h-4 w-4 shrink-0" />}
        {p.name}
      </span>
      <span>
        <span className="block text-sm font-extrabold tabular-nums">{rupiah(p.price)}</span>
        {isMember && p.normalPrice > p.price && <span className="block text-[11px] text-muted line-through">{rupiah(p.normalPrice)}</span>}
        {p.memberPrice != null && <span className="block text-[11px] text-muted">Member {rupiah(p.memberPrice)}</span>}
      </span>
    </button>
  );
}

function ProductGroup({ title, products, selectedId, isMember, onSelect }: { title: string | null; products: Product[]; selectedId: string | null; isMember: boolean; onSelect: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  // Pilihan yang ada di bagian tersembunyi tetap ditampilkan.
  const list = open ? products : products.filter((p, i) => i < VISIBLE || p.id === selectedId);
  const hidden = products.length - list.length;
  return (
    <div>
      {title && <h3 className="mb-2.5 text-sm font-bold">{title}</h3>}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {list.map((p) => <ProductCard key={p.id} p={p} selected={p.id === selectedId} isMember={isMember} onSelect={() => onSelect(p.id)} />)}
      </div>
      {(hidden > 0 || open) && products.length > VISIBLE && (
        <button type="button" onClick={() => setOpen(!open)} className="btn-ghost mt-3 w-full">
          {open ? "Tampilkan lebih sedikit" : `Tampilkan ${hidden} nominal lain`}
        </button>
      )}
    </div>
  );
}

/** Jumlah transaksi asli baru ditampilkan setelah cukup banyak. */
const MIN_SOLD_SHOWN = 100;

export function OrderForm(props: {
  gameSlug: string;
  fields: InputField[];
  inputHint: string | null;
  nicknameCheck: boolean;
  gameName: string;
  soldCount: number;
  lowPrice: number | null;
  products: Product[];
  methods: Method[];
  isMember: boolean;
}) {
  const router = useRouter();
  const [account, setAccount] = useState<Record<string, string>>({});
  const [nick, setNick] = useState<{ state: "idle" | "loading" | "ok" | "err"; text?: string; for?: string }>({ state: "idle" });
  const [productId, setProductId] = useState<string | null>(null);
  const [methodCode, setMethodCode] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const accountKey = JSON.stringify(account);
  const product = props.products.find((p) => p.id === productId) ?? null;
  const method = props.methods.find((m) => m.code === methodCode) ?? null;
  const accountFilled = props.fields.every((f) => account[f.key]?.trim());
  const nickValid = !props.nicknameCheck || (nick.state === "ok" && nick.for === accountKey);

  const productGroups = useMemo(() => {
    const out = new Map<string, Product[]>();
    for (const p of props.products) out.set(p.group, [...(out.get(p.group) ?? []), p]);
    return [...out.entries()];
  }, [props.products]);
  const featured = props.products.filter((p) => p.featured);
  const activeGroup = productGroups.find(([g]) => g === group) ?? productGroups[0];

  const groups = useMemo(() => {
    const out = new Map<Method["group"], Method[]>();
    for (const m of props.methods) out.set(m.group, [...(out.get(m.group) ?? []), m]);
    return [...out.entries()];
  }, [props.methods]);

  async function checkNick() {
    setNick({ state: "loading" });
    const res = await fetch("/api/account-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gameSlug: props.gameSlug, productId, account }),
    }).catch(() => null);
    const j = await res?.json().catch(() => null);
    if (j?.ok) setNick({ state: "ok", text: j.nickname, for: accountKey });
    else setNick({ state: "err", text: j?.message ?? "Gagal cek akun" });
  }

  async function submit() {
    setError(null);
    if (!accountFilled) return setError("Lengkapi data akun terlebih dahulu");
    if (!nickValid) return setError("Cek akun dulu untuk memastikan ID benar");
    if (!product) return setError("Pilih nominal top up");
    if (!method) return setError("Pilih metode pembayaran");
    if (!phone.trim()) return setError("Isi nomor WhatsApp");
    setSubmitting(true);
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        gameSlug: props.gameSlug,
        productId: product.id,
        account,
        paymentMethodCode: method.code,
        phone,
        email: email || undefined,
      }),
    }).catch(() => null);
    const j = await res?.json().catch(() => null);
    if (res?.ok && j?.invoice) {
      // Simpan dulu di browser: kalau tab tertutup sebelum invoice terbuka,
      // pesanan tetap muncul di Cek Transaksi. Halaman invoice melengkapinya.
      const now = new Date();
      saveRecentOrder({
        invoice: j.invoice,
        gameName: props.gameName,
        gameSlug: props.gameSlug,
        productName: product.name,
        total: product.price + fee(product.price, method),
        paymentStatus: "UNPAID",
        fulfillmentStatus: "WAITING",
        expiresAt: new Date(now.getTime() + 60 * 60_000).toISOString(),
        createdAt: now.toISOString(),
      });
      router.push(`/invoice/${j.invoice}`);
      return;
    }
    setSubmitting(false);
    setError(j?.message ?? "Gagal membuat pesanan");
  }

  const total = product && method ? product.price + fee(product.price, method) : null;

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      <div className="space-y-5">
        {props.fields.length > 0 && (
          <Step n={1} title="Masukkan data akun">
            <div className={`grid gap-3 ${props.fields.length > 1 ? "sm:grid-cols-2" : ""}`}>
              {props.fields.map((f) => (
                <div key={f.key}>
                  <label className="label" htmlFor={`acc-${f.key}`}>
                    {f.label}
                  </label>
                  {f.options ? (
                    <select
                      id={`acc-${f.key}`}
                      className="input"
                      value={account[f.key] ?? ""}
                      onChange={(e) => setAccount({ ...account, [f.key]: e.target.value })}
                    >
                      <option value="">Pilih {f.label}</option>
                      {f.options.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={`acc-${f.key}`}
                      className="input"
                      inputMode="numeric"
                      placeholder={f.placeholder}
                      value={account[f.key] ?? ""}
                      onChange={(e) => setAccount({ ...account, [f.key]: e.target.value })}
                    />
                  )}
                </div>
              ))}
            </div>
            {props.nicknameCheck && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={!accountFilled || nick.state === "loading"}
                  onClick={checkNick}
                >
                  {nick.state === "loading" ? "Mengecek…" : "Cek Akun"}
                </button>
                {nick.state === "ok" && nick.for === accountKey && (
                  <span className="rounded-lg bg-green-50 px-3 py-1.5 text-sm text-success">
                    <CheckCircle2 className="mr-1 inline h-4 w-4" />Nama akun: <b>{nick.text}</b>
                  </span>
                )}
                {nick.state === "ok" && nick.for !== accountKey && (
                  <span className="text-sm text-warning">Data berubah, cek ulang akun</span>
                )}
                {nick.state === "err" && <span className="text-sm text-danger">{nick.text}</span>}
              </div>
            )}
            {props.inputHint && <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 flex gap-2 text-xs text-muted"><Info className="h-4 w-4 shrink-0 text-accent" />{props.inputHint}</p>}
          </Step>
        )}

        <Step n={props.fields.length ? 2 : 1} title="Pilih nominal">
          {props.products.length === 0 ? (
            <p className="text-sm text-muted">Semua nominal sedang tidak tersedia. Coba lagi nanti, ya.</p>
          ) : (
            <div className="space-y-6">
              {featured.length > 0 && (
                <ProductGroup title="Pilihan" products={featured} selectedId={productId} isMember={props.isMember} onSelect={setProductId} />
              )}
              <div>
                {productGroups.length > 1 && (
                  <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="group" aria-label="Jenis produk">
                    {productGroups.map(([g]) => (
                      <button
                        key={g}
                        type="button"
                        aria-pressed={g === activeGroup[0]}
                        onClick={() => setGroup(g)}
                        className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold ${g === activeGroup[0] ? "bg-fg text-white" : "border border-line bg-surface text-muted hover:text-fg"}`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                )}
                <ProductGroup
                  key={activeGroup[0]}
                  title={productGroups.length === 1 && featured.length > 0 ? "Semua nominal" : null}
                  products={activeGroup[1]}
                  selectedId={productId}
                  isMember={props.isMember}
                  onSelect={setProductId}
                />
              </div>
            </div>
          )}
          {!props.isMember && props.products.some((p) => p.memberPrice != null) && (
            <p className="mt-3 text-xs text-muted">
              <Link href="/login" className="text-accent hover:underline">
                Masuk
              </Link>{" "}
              untuk dapat harga member.
            </p>
          )}
        </Step>

        <Step n={props.fields.length ? 3 : 2} title="Pilih pembayaran">
          <div className="space-y-4">
            {groups.map(([group, ms]) => (
              <div key={group}>
                <div className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">{GROUP_LABEL[group]}</div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {ms.map((m) => {
                    const t = product ? product.price + fee(product.price, m) : null;
                    const outOfRange = t != null && (t < m.minAmount || (m.maxAmount != null && t > m.maxAmount));
                    return (
                      <button
                        key={m.code}
                        type="button"
                        disabled={outOfRange}
                        onClick={() => setMethodCode(m.code)}
                        className={`flex items-center justify-between rounded-xl border px-3.5 py-3 text-left text-sm transition disabled:opacity-40 ${
                          methodCode === m.code ? "border-accent bg-orange-50 ring-1 ring-accent" : "border-line bg-surface hover:border-accent/50"
                        }`}
                      >
                        <span className="flex items-center gap-2.5 font-semibold"><PayLogo name={m.name} code={m.code} imageUrl={m.imageUrl} />{m.name}</span>
                        <span className="text-xs font-bold text-fg">
                          {t != null ? (outOfRange ? "Tidak tersedia" : rupiah(t)) : m.feeBps ? `+${m.feeBps / 100}%` : `+${rupiah(m.feeFlat)}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </Step>

        <Step n={props.fields.length ? 4 : 3} title="Detail kontak">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="phone">
                No. WhatsApp
              </label>
              <input
                id="phone"
                className="input"
                inputMode="tel"
                placeholder="08xxxxxxxxxx"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="email">
                Email (opsional)
              </label>
              <input
                id="email"
                className="input"
                type="email"
                placeholder="kamu@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>
          <p className="mt-2 text-xs text-muted">Bukti transaksi dikirim ke kontak ini.</p>
        </Step>
      </div>

      <aside className="space-y-3 lg:sticky lg:top-32 lg:self-start">
        <div className="card p-4">
          <div className={`grid divide-x divide-line text-center ${props.soldCount >= MIN_SOLD_SHOWN ? "grid-cols-2" : ""}`}>
            {props.soldCount >= MIN_SOLD_SHOWN && (
              <div className="px-2">
                <div className="flex items-center justify-center gap-1 text-2xl font-black">
                  <TrendingUp className="h-5 w-5 text-accent" />
                  {props.soldCount.toLocaleString("id-ID")}
                </div>
                <div className="text-xs text-muted">transaksi sukses</div>
              </div>
            )}
            <div className="px-2">
              <div className="text-2xl font-black text-accent">{props.lowPrice != null ? rupiah(props.lowPrice) : "-"}</div>
              <div className="text-xs text-muted">harga mulai</div>
            </div>
          </div>
        </div>

        <div className="card flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-orange-50 text-accent"><Headphones className="h-5 w-5" /></span>
          <div className="text-sm">
            <div className="font-bold">Butuh Bantuan?</div>
            <div className="text-xs text-muted">Simpan nomor invoice, CS kami siap 24 jam.</div>
          </div>
        </div>

        <div className="card p-4">
          {product ? (
            <dl className="space-y-2 text-sm">
              <div className="flex items-center gap-3 border-b border-line pb-3">
                <Gem className="h-8 w-8 shrink-0" />
                <div className="min-w-0">
                  <div className="truncate font-bold">{product.name}</div>
                  {nick.state === "ok" && nick.for === accountKey && (
                    <div className="truncate text-xs text-success">{nick.text}</div>
                  )}
                </div>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Harga</dt>
                <dd className="font-semibold">{rupiah(product.price)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Biaya {method ? `(${method.name})` : "layanan"}</dt>
                <dd className="font-semibold">{method ? rupiah(fee(product.price, method)) : "-"}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-dashed border-line pt-3">
                <dt className="font-bold">Total</dt>
                <dd className="text-lg font-black text-accent">{total != null ? rupiah(total) : "-"}</dd>
              </div>
            </dl>
          ) : (
            <p className="py-6 text-center text-sm text-muted">Belum ada item produk yang dipilih.</p>
          )}
        </div>

        {error && <p role="alert" className="hidden rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-danger lg:block">{error}</p>}
        <button type="button" className="btn-primary hidden w-full !py-3.5 text-base lg:flex" disabled={submitting} onClick={submit}>
          <ShoppingCart className="h-5 w-5" /> {submitting ? "Memproses…" : "Pesan sekarang"}
        </button>
      </aside>

      {/* Di HP total & tombol pesan selalu terlihat, tidak perlu gulir ke bawah. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(16,24,40,0.08)] lg:hidden">
        {error && <p role="alert" className="mb-2 text-sm font-medium text-danger">{error}</p>}
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs text-muted">{product ? `${product.name}${method ? ` · ${method.name}` : ""}` : "Pilih nominal dulu"}</div>
            <div className="text-lg leading-tight font-extrabold tabular-nums">{total != null ? rupiah(total) : product ? rupiah(product.price) : "-"}</div>
          </div>
          <button type="button" className="btn-primary shrink-0 !px-6 !py-3" disabled={submitting} onClick={submit}>{submitting ? "Memproses…" : "Pesan"}</button>
        </div>
      </div>
      <div className="h-20 lg:hidden" aria-hidden />
    </div>
  );
}

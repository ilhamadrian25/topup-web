"use client";

import { Search, Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { rupiah } from "@/lib/format";
import { saveProductsAction } from "../actions";

export type EditorProduct = {
  id: string;
  name: string;
  code: string;
  group: string;
  basePrice: number;
  price: number;
  memberPrice: number | null;
  available: boolean;
  isActive: boolean;
  isFeatured: boolean;
};
type Edit = Pick<EditorProduct, "name" | "isActive" | "isFeatured">;
type Filter = "sold" | "off" | "gone" | "all";

const FILTERS: [Filter, string, (p: EditorProduct) => boolean][] = [
  ["sold", "Dijual", (p) => p.available && p.isActive],
  ["off", "Dimatikan", (p) => p.available && !p.isActive],
  ["gone", "Tidak ada di biller", (p) => !p.available],
  ["all", "Semua", () => true],
];

export function ProductEditor({ gameId, products }: { gameId: string; products: EditorProduct[] }) {
  const router = useRouter();
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [filter, setFilter] = useState<Filter>(products.some((p) => p.available && p.isActive) ? "sold" : "all");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [saving, start] = useTransition();

  const val = (p: EditorProduct): Edit => edits[p.id] ?? { name: p.name, isActive: p.isActive, isFeatured: p.isFeatured };
  const set = (list: EditorProduct[], patch: Partial<Edit>) => {
    setMsg(null);
    setEdits((cur) => {
      const next = { ...cur };
      for (const p of list) {
        const v = { ...(cur[p.id] ?? { name: p.name, isActive: p.isActive, isFeatured: p.isFeatured }), ...patch };
        if (v.name === p.name && v.isActive === p.isActive && v.isFeatured === p.isFeatured) delete next[p.id];
        else next[p.id] = v;
      }
      return next;
    });
  };

  // Filter memakai nilai tersimpan, jadi baris tidak menghilang saat sedang diubah.
  const groups = useMemo(() => {
    const s = q.trim().toLowerCase();
    const test = FILTERS.find(([k]) => k === filter)![2];
    const out = new Map<string, EditorProduct[]>();
    for (const p of products)
      if (test(p) && (!s || p.name.toLowerCase().includes(s) || p.code.toLowerCase().includes(s))) out.set(p.group, [...(out.get(p.group) ?? []), p]);
    return [...out.entries()];
  }, [products, filter, q]);

  const changed = Object.keys(edits).length;
  const pickedList = products.filter((p) => picked.has(p.id));
  const toggle = (list: EditorProduct[], on: boolean) =>
    setPicked((cur) => {
      const n = new Set(cur);
      for (const p of list) if (on) n.add(p.id); else n.delete(p.id);
      return n;
    });

  const save = () =>
    start(async () => {
      const r = await saveProductsAction(gameId, Object.entries(edits).map(([id, e]) => ({ id, ...e }))).catch(() => ({ ok: false, message: "Gagal menyimpan, coba lagi" }));
      setMsg(r);
      if (r.ok) {
        setEdits({});
        setPicked(new Set());
        router.refresh();
      }
    });

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {FILTERS.map(([k, l, test]) => (
          <button
            key={k}
            type="button"
            aria-pressed={filter === k}
            onClick={() => { setFilter(k); setPicked(new Set()); }}
            className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${filter === k ? "bg-fg text-white" : "border border-line bg-surface text-muted hover:text-fg"}`}
          >
            {l} {products.filter(test).length}
          </button>
        ))}
        <label className="relative ml-auto w-full sm:w-60">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama atau kode" aria-label="Cari produk" className="input !py-2 !pl-9" />
        </label>
      </div>

      <div className="card overflow-x-auto">
        <table className="table min-w-[720px]">
          <thead>
            <tr>
              <th className="w-10"><span className="sr-only">Pilih</span></th>
              <th>Produk</th>
              <th className="text-right">Modal</th>
              <th className="text-right">Harga jual</th>
              <th className="text-right">Laba</th>
              <th className="text-center">Pilihan</th>
              <th className="text-center">Dijual</th>
            </tr>
          </thead>
          {groups.length === 0 && <tbody><tr><td colSpan={7} className="!py-8 text-center text-muted">Tidak ada produk di sini.</td></tr></tbody>}
          {groups.map(([group, list]) => (
            <tbody key={group}>
              <tr className="bg-surface-2/60">
                <td>
                  <input type="checkbox" aria-label={`Pilih semua ${group}`} className="h-4 w-4 accent-[var(--accent)]" checked={list.every((p) => picked.has(p.id))} onChange={(e) => toggle(list, e.target.checked)} />
                </td>
                <td colSpan={6} className="text-xs font-bold text-muted">{group} · {list.length} produk</td>
              </tr>
              {list.map((p) => {
                const v = val(p);
                return (
                  <tr key={p.id} className={edits[p.id] ? "bg-orange-50/70" : undefined}>
                    <td className="!align-middle">
                      <input type="checkbox" aria-label={`Pilih ${p.name}`} className="h-4 w-4 accent-[var(--accent)]" checked={picked.has(p.id)} onChange={(e) => toggle([p], e.target.checked)} />
                    </td>
                    <td>
                      <input value={v.name} aria-label={`Nama ${p.code}`} onChange={(e) => set([p], { name: e.target.value })} className="w-full min-w-44 rounded-md border border-transparent bg-transparent px-2 py-1 -ml-2 font-semibold outline-none hover:border-line focus:border-accent focus:bg-surface" />
                      <div className="text-xs text-muted"><span className="font-mono">{p.code}</span>{!p.available && <span className="text-danger"> · tidak tersedia</span>}</div>
                    </td>
                    <td className="text-right !align-middle whitespace-nowrap tabular-nums">{rupiah(p.basePrice)}</td>
                    <td className="text-right !align-middle whitespace-nowrap tabular-nums">
                      {rupiah(p.price)}
                      {p.memberPrice != null && <div className="text-xs text-muted">member {rupiah(p.memberPrice)}</div>}
                    </td>
                    <td className="text-right !align-middle whitespace-nowrap tabular-nums text-success">{rupiah(p.price - p.basePrice)}</td>
                    <td className="text-center !align-middle">
                      <button type="button" aria-pressed={v.isFeatured} aria-label={`Tampilkan ${p.name} di Pilihan`} onClick={() => set([p], { isFeatured: !v.isFeatured })} className="rounded-lg p-1.5 hover:bg-surface-2">
                        <Star className={`h-5 w-5 ${v.isFeatured ? "fill-accent text-accent" : "text-muted/60"}`} />
                      </button>
                    </td>
                    <td className="text-center !align-middle">
                      <button type="button" role="switch" aria-checked={v.isActive} aria-label={`Jual ${p.name}`} onClick={() => set([p], { isActive: !v.isActive })} className={`relative h-6 w-10 rounded-full transition-colors ${v.isActive ? "bg-success" : "bg-line"}`}>
                        <span className={`absolute top-1 left-1 h-4 w-4 rounded-full bg-white transition-transform ${v.isActive ? "translate-x-4" : ""}`} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>

      {msg && <p role="status" className={`mt-3 text-sm ${msg.ok ? "text-success" : "text-danger"}`}>{msg.message}</p>}

      {(changed > 0 || pickedList.length > 0) && (
        <div className="sticky bottom-3 z-10 mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-fg px-4 py-3 text-sm text-white shadow-xl">
          {pickedList.length > 0 && (
            <>
              <span className="mr-1 font-semibold">{pickedList.length} dipilih</span>
              {([["Jual", { isActive: true }], ["Matikan", { isActive: false }], ["Jadikan pilihan", { isFeatured: true }], ["Lepas pilihan", { isFeatured: false }]] as const).map(([l, patch]) => (
                <button key={l} type="button" onClick={() => set(pickedList, patch)} className="rounded-lg bg-white/15 px-3 py-1.5 font-semibold hover:bg-white/25">{l}</button>
              ))}
            </>
          )}
          {changed > 0 && (
            <span className="ml-auto flex items-center gap-2">
              <span className="text-white/70">{changed} perubahan</span>
              <button type="button" onClick={() => setEdits({})} className="rounded-lg px-3 py-1.5 font-semibold hover:bg-white/15">Batal</button>
              <button type="button" onClick={save} disabled={saving} className="rounded-lg bg-accent px-4 py-1.5 font-bold disabled:opacity-60">{saving ? "Menyimpan…" : "Simpan"}</button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { guessTemplate, INPUT_TEMPLATES } from "@/lib/input-templates";
import { createPageFromBrandsAction, mapBrandAction } from "../actions";
import { SubmitButton } from "../SubmitButton";

type Brand = { code: string; name: string; gameId: string | null; isIgnored: boolean; productCount: number; availableCount: number };
type Opt = { id: string; name: string };
type Filter = "todo" | "mapped" | "ignored";

const state = (b: Brand): Filter => (b.gameId ? "mapped" : b.isIgnored ? "ignored" : "todo");

export function BrandMapper({ brands, games, categories }: { brands: Brand[]; games: Opt[]; categories: Opt[] }) {
  const [filter, setFilter] = useState<Filter>(brands.some((b) => state(b) === "todo" && b.productCount) ? "todo" : "mapped");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);

  const count = (f: Filter) => brands.filter((b) => state(b) === f).length;
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return brands.filter((b) => state(b) === filter && (!s || b.name.toLowerCase().includes(s) || b.code.toLowerCase().includes(s)));
  }, [brands, filter, q]);
  const pickedBrands = brands.filter((b) => picked.includes(b.code));

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Centang beberapa brand untuk dijadikan satu halaman, misalnya semua brand Telkomsel. Brand yang sudah punya halaman tinggal dipilih di kolom kanan.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {([["todo", "Belum dipasang"], ["mapped", "Terpasang"], ["ignored", "Diabaikan"]] as const).map(([k, l]) => (
          <button
            key={k}
            type="button"
            aria-pressed={filter === k}
            onClick={() => { setFilter(k); setPicked([]); }}
            className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${filter === k ? "bg-fg text-white" : "border border-line bg-surface text-muted hover:text-fg"}`}
          >
            {l} {count(k)}
          </button>
        ))}
        <label className="relative ml-auto w-full sm:w-60">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari brand" aria-label="Cari brand" className="input !py-2 !pl-9" />
        </label>
      </div>

      <ul className="card divide-y divide-line/70">
        {rows.length === 0 && <li className="p-8 text-center text-sm text-muted">{q ? "Tidak ada brand yang cocok." : "Tidak ada brand di sini."}</li>}
        {rows.map((b) => (
          <li key={b.code} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
            {filter === "todo" && (
              <input
                type="checkbox"
                aria-label={`Pilih ${b.name}`}
                className="h-4 w-4 accent-[var(--accent)]"
                checked={picked.includes(b.code)}
                onChange={(e) => setPicked(e.target.checked ? [...picked, b.code] : picked.filter((c) => c !== b.code))}
              />
            )}
            <div className="min-w-40 flex-1">
              <div className="font-semibold">{b.name}</div>
              <div className="text-xs text-muted">
                <span className="font-mono">{b.code}</span> · {b.productCount ? `${b.availableCount} dari ${b.productCount} produk tersedia` : "tidak ada di katalog Payterra"}
              </div>
            </div>
            <form action={mapBrandAction} className="flex w-full items-center gap-2 sm:w-auto">
              <input type="hidden" name="code" value={b.code} />
              <select name="target" aria-label={`Halaman untuk ${b.name}`} defaultValue={b.gameId ?? (b.isIgnored ? "ignore" : "")} className="input !py-2 sm:!w-52">
                <option value="">Belum dipasang</option>
                <option value="ignore">Abaikan (tidak dijual)</option>
                <optgroup label="Pasang ke halaman">
                  {games.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </optgroup>
              </select>
              <SubmitButton className="btn-ghost !py-2" pending="…">Simpan</SubmitButton>
            </form>
          </li>
        ))}
      </ul>

      {/* Di bawah daftar, supaya baris tidak bergeser saat dicentang. */}
      {pickedBrands.length > 0 && <CreatePage key={picked.join()} brands={pickedBrands} categories={categories} onCancel={() => setPicked([])} />}
    </div>
  );
}

function CreatePage({ brands, categories, onCancel }: { brands: Brand[]; categories: Opt[]; onCancel: () => void }) {
  const [category, setCategory] = useState(categories.length ? "" : "new");
  return (
    <form action={createPageFromBrandsAction} className="card grid gap-3 border-accent/50 p-4 sm:grid-cols-2">
      {brands.map((b) => <input key={b.code} type="hidden" name="code" value={b.code} />)}
      <div className="sm:col-span-2">
        <h2 className="font-bold">Halaman baru dari {brands.length} brand</h2>
        <p className="text-sm text-muted">{brands.map((b) => b.name).join(", ")}</p>
      </div>
      <div>
        <label className="label" htmlFor="np-name">Nama halaman</label>
        <input id="np-name" name="name" required className="input" defaultValue={brands.length === 1 ? brands[0].name : brands[0].name.split(" ")[0]} />
      </div>
      <div>
        <label className="label" htmlFor="np-tpl">Isian tujuan pembeli</label>
        <select id="np-tpl" name="template" className="input" defaultValue={guessTemplate(brands[0])}>
          {INPUT_TEMPLATES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="np-cat">Kategori</label>
        <select id="np-cat" name="categoryId" required className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="" disabled>Pilih kategori</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          <option value="new">+ Kategori baru</option>
        </select>
      </div>
      {category === "new" && (
        <div className="grid grid-cols-[1fr_120px] gap-2">
          <div>
            <label className="label" htmlFor="np-newcat">Nama kategori</label>
            <input id="np-newcat" name="newCategory" required className="input" placeholder="Pulsa & Data" />
          </div>
          <div>
            <label className="label" htmlFor="np-flat">Markup (Rp)</label>
            <input id="np-flat" name="newCategoryFlat" type="number" min={1} required className="input" defaultValue={20} />
          </div>
        </div>
      )}
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="isActive" className="h-4 w-4 accent-[var(--accent)]" /> Langsung tampil di toko (kalau tidak dicentang, jadi draf dulu)
      </label>
      <div className="flex gap-2 sm:col-span-2">
        <SubmitButton pending="Membuat & sync…">Buat halaman</SubmitButton>
        <button type="button" className="btn-ghost" onClick={onCancel}>Batal</button>
      </div>
    </form>
  );
}

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { categoryMarkups, getSettings, type Margin } from "@/lib/settings";
import { GameCover } from "@/components/GameCover";
import { GameForm } from "../GameForm";
import { ProductEditor } from "../ProductEditor";
import { Flash, type FlashSP } from "../../Flash";
import { SubmitButton } from "../../SubmitButton";
import { mapBrandAction, saveGameBrandsAction } from "../../actions";

const markupLabel = (m: Margin) => [m.bps ? `${m.bps / 100}%` : null, m.flat ? `Rp ${m.flat.toLocaleString("id-ID")}` : null].filter(Boolean).join(" + ") || "0";

export default async function AdminGameDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: FlashSP }) {
  const { id } = await params;
  const [game, categories, settings, freeBrands] = await Promise.all([
    db.game.findUnique({
      where: { id },
      include: { category: true, brands: { orderBy: [{ sortOrder: "asc" }, { code: "asc" }] }, products: { orderBy: [{ basePrice: "asc" }] } },
    }),
    db.category.findMany({ orderBy: { sortOrder: "asc" } }),
    getSettings(),
    db.billerBrand.findMany({ where: { gameId: null, productCount: { gt: 0 } }, orderBy: { name: "asc" } }),
  ]);
  if (!game) notFound();
  const m = categoryMarkups(game.category, settings);
  const brandOrder = new Map(game.brands.map((b, i) => [b.code, { i, label: b.label || b.name }]));
  const products = game.products
    .map((p) => ({ p, b: brandOrder.get(p.brandCode ?? "") }))
    .sort((x, y) => (x.b?.i ?? 999) - (y.b?.i ?? 999))
    .map(({ p, b }) => ({
      id: p.id, name: p.name, code: p.billerProductCode, group: b?.label ?? "Tanpa brand", basePrice: p.basePrice, price: p.price,
      memberPrice: p.memberPrice, available: p.billerAvailable, isActive: p.isActive, isFeatured: p.isFeatured,
    }));

  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin/games" className="text-sm text-muted hover:text-fg">‹ Halaman & Produk</Link>
        <div className="mt-2 flex items-center gap-3">
          <GameCover name={game.name} imageUrl={game.imageUrl} className="h-12 w-12 shrink-0 rounded-xl text-sm" />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold">{game.name}</h1>
            <p className="text-sm text-muted">{game.isActive ? "Tampil di toko" : "Draf, belum tampil di toko"}</p>
          </div>
          {game.isActive && (
            <Link href={`/games/${game.slug}`} target="_blank" className="btn-ghost ml-auto shrink-0"><ExternalLink className="h-4 w-4" /> <span className="hidden sm:inline">Lihat halaman</span></Link>
          )}
        </div>
        <div className="mt-4"><Flash sp={await searchParams} /></div>
      </div>

      <section>
        <h2 className="text-lg font-bold">Brand di halaman ini</h2>
        <p className="mt-1 mb-3 text-sm text-muted">Tiap brand jadi satu kelompok nominal. Angka urutan kecil tampil lebih dulu.</p>
        <div className="card divide-y divide-line/70">
          {game.brands.length === 0 && <p className="p-4 text-sm text-muted">Belum ada brand, jadi belum ada produk yang masuk.</p>}
          <form action={saveGameBrandsAction} id="brand-groups"><input type="hidden" name="gameId" value={game.id} /></form>
          {game.brands.map((b) => (
            <div key={b.code} className="flex flex-wrap items-center gap-2 px-4 py-3">
              <input type="hidden" name="code" value={b.code} form="brand-groups" />
              <div className="min-w-36 flex-1">
                <div className="text-sm font-semibold">{b.name}</div>
                <div className="text-xs text-muted"><span className="font-mono">{b.code}</span> · {b.productCount ? `${b.availableCount} tersedia` : "tidak ada di katalog Payterra"}</div>
              </div>
              <input form="brand-groups" name={`label_${b.code}`} defaultValue={b.label ?? ""} placeholder={b.name} aria-label={`Judul kelompok ${b.name}`} className="input !w-48 !py-2" />
              <input form="brand-groups" name={`sort_${b.code}`} type="number" defaultValue={b.sortOrder} aria-label={`Urutan ${b.name}`} className="input !w-18 !py-2" />
              <form action={mapBrandAction}>
                <input type="hidden" name="code" value={b.code} />
                <input type="hidden" name="target" value="" />
                <input type="hidden" name="from" value={game.id} />
                <SubmitButton className="btn-ghost !py-2" pending="…">Lepas</SubmitButton>
              </form>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2 p-4">
            {game.brands.length > 0 && <button form="brand-groups" className="btn-ghost">Simpan judul & urutan</button>}
            {freeBrands.length > 0 && (
              <form action={mapBrandAction} className="flex flex-1 items-center gap-2 sm:justify-end">
                <input type="hidden" name="target" value={game.id} />
                <input type="hidden" name="from" value={game.id} />
                <select name="code" required defaultValue="" aria-label="Brand yang mau dipasang" className="input sm:!w-60">
                  <option value="" disabled>Pasang brand lain…</option>
                  {freeBrands.map((b) => <option key={b.code} value={b.code}>{b.name} ({b.availableCount})</option>)}
                </select>
                <SubmitButton pending="Memasang…">Pasang</SubmitButton>
              </form>
            )}
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-lg font-bold">Produk</h2>
        <p className="mt-1 mb-3 text-sm text-muted">
          Harga otomatis dari modal + markup kategori <b>{game.category.name}</b>: biasa {markupLabel(m.normal)}, member {markupLabel(m.member)}.{" "}
          <Link href="/admin/settings" className="text-accent hover:underline">Ubah markup</Link>
        </p>
        <ProductEditor gameId={game.id} products={products} />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold">Detail halaman</h2>
        <GameForm game={game} categories={categories} />
      </section>
    </div>
  );
}

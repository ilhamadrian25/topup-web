import type { PrismaClient } from "@prisma/client";
import type { BillerAdapter } from "./biller/types";
import { categoryMarkups, pricesFor, type StoreSettings } from "./settings";

export type SyncReport = {
  created: number;
  updated: number;
  repriced: { code: string; oldPrice: number; newPrice: number }[];
  unavailable: number;
  /** Brand yang belum dipasang ke halaman mana pun (tidak termasuk yang diabaikan). */
  unknownBrands: string[];
};

export type MarkupDefaults = Pick<StoreSettings, "defaultMarginBps" | "defaultMemberMarginBps"> & { priceRounding?: number };

/**
 * Tarik produk dari biller dan pasang ke halaman (Game) lewat mapping BillerBrand.
 * Harga jual & harga member selalu = modal terbaru + markup kategori (markup biasa / markup member),
 * jadi ikut naik/turun mengikuti harga Payterra. Produk yang hilang dari biller atau yang brand-nya
 * dilepas dari halaman: billerAvailable = false.
 * Baris yang tidak berubah tidak ditulis ulang (sync dijalankan berkala).
 */
export async function syncProducts(db: PrismaClient, biller: BillerAdapter, defaults: MarkupDefaults): Promise<SyncReport> {
  const items = await biller.listProducts();
  await syncBrands(db, items);
  const [brandRows, existingRows] = await Promise.all([
    db.billerBrand.findMany({ include: { game: { include: { category: true } } } }),
    db.product.findMany(),
  ]);
  const brands = new Map(brandRows.map((b) => [b.code, b]));
  const existing = new Map(existingRows.map((p) => [p.billerProductCode, p]));

  const report: SyncReport = { created: 0, updated: 0, repriced: [], unavailable: 0, unknownBrands: [] };
  const seen = new Set<string>();
  const unknown = new Set<string>();

  for (const [i, it] of items.entries()) {
    const brand = brands.get(it.brandCode);
    const game = brand?.game;
    if (!game) {
      if (!brand?.isIgnored) unknown.add(`${it.brandCode} (${it.brandName})`);
      continue;
    }
    seen.add(it.code);
    const { price, memberPrice } = pricesFor(it.price, categoryMarkups(game.category, defaults));
    const cur = existing.get(it.code);
    const next = { gameId: game.id, brandCode: it.brandCode, basePrice: it.price, price, memberPrice, billerAvailable: it.available };
    if (!cur) {
      await db.product.create({ data: { ...next, name: it.name, billerProductCode: it.code, sortOrder: i } });
      report.created++;
      continue;
    }
    if (price !== cur.price) report.repriced.push({ code: it.code, oldPrice: cur.price, newPrice: price });
    if ((Object.keys(next) as (keyof typeof next)[]).every((k) => next[k] === cur[k])) continue;
    await db.product.update({ where: { id: cur.id }, data: next });
    report.updated++;
  }

  const gone = existingRows.filter((p) => !seen.has(p.billerProductCode) && p.billerAvailable);
  if (gone.length) {
    await db.product.updateMany({ where: { id: { in: gone.map((p) => p.id) } }, data: { billerAvailable: false } });
    report.unavailable = gone.length;
  }
  report.unknownBrands = [...unknown];
  return report;
}

/** Catat brand di katalog biller beserta jumlah produknya. Mapping yang diatur admin tidak disentuh. */
async function syncBrands(db: PrismaClient, items: Awaited<ReturnType<BillerAdapter["listProducts"]>>) {
  const stats = new Map<string, { name: string; productCount: number; availableCount: number }>();
  for (const it of items) {
    const s = stats.get(it.brandCode) ?? { name: it.brandName, productCount: 0, availableCount: 0 };
    s.productCount++;
    if (it.available) s.availableCount++;
    stats.set(it.brandCode, s);
  }
  const current = new Map((await db.billerBrand.findMany()).map((b) => [b.code, b]));
  const now = new Date();
  for (const [code, s] of stats) {
    const cur = current.get(code);
    if (!cur) await db.billerBrand.create({ data: { code, ...s, lastSeenAt: now } });
    else if (cur.name !== s.name || cur.productCount !== s.productCount || cur.availableCount !== s.availableCount || !cur.lastSeenAt)
      await db.billerBrand.update({ where: { code }, data: { ...s, lastSeenAt: now } });
  }
  const missing = [...current.values()].filter((b) => !stats.has(b.code) && (b.productCount || b.availableCount)).map((b) => b.code);
  if (missing.length) await db.billerBrand.updateMany({ where: { code: { in: missing } }, data: { productCount: 0, availableCount: 0 } });
}

/**
 * Samakan Game.billerBrandCode (brand utama, wajib & unik) dengan mapping BillerBrand.
 * Dilakukan dua tahap supaya brand yang pindah halaman tidak menabrak kolom unik.
 */
export async function refreshPrimaryBrands(db: PrismaClient): Promise<void> {
  const games = await db.game.findMany({
    select: { id: true, billerBrandCode: true, brands: { orderBy: [{ sortOrder: "asc" }, { code: "asc" }], select: { code: true } } },
  });
  const changed = games
    // Brand utama yang masih terpasang dibiarkan.
    .filter((g) => !g.brands.some((b) => b.code === g.billerBrandCode))
    .map((g) => ({ id: g.id, from: g.billerBrandCode, to: g.brands[0]?.code ?? `NONE:${g.id}` }))
    .filter((c) => c.from !== c.to);
  if (!changed.length) return;
  await db.$transaction([
    ...changed.map((c) => db.game.update({ where: { id: c.id }, data: { billerBrandCode: `TMP:${c.id}` } })),
    ...changed.map((c) => db.game.update({ where: { id: c.id }, data: { billerBrandCode: c.to } })),
  ]);
}

/** Hitung ulang harga semua produk dari modal yang tersimpan (tanpa memanggil biller), mis. setelah markup diubah. */
export async function repriceFromBase(db: PrismaClient, defaults: MarkupDefaults, where: { game?: { categoryId: string } } = {}): Promise<number> {
  const products = await db.product.findMany({ where, include: { game: { include: { category: true } } } });
  const changed = products
    .map((p) => ({ p, next: pricesFor(p.basePrice, categoryMarkups(p.game.category, defaults)) }))
    .filter(({ p, next }) => next.price !== p.price || next.memberPrice !== p.memberPrice);
  await db.$transaction(changed.map(({ p, next }) => db.product.update({ where: { id: p.id }, data: next })));
  return changed.length;
}

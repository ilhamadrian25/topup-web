import { AlertTriangle, ChevronRight, Flame, RefreshCw } from "lucide-react";
import Link from "next/link";
import { db } from "@/lib/db";
import { getLastSync } from "@/lib/product-sync";
import { GameCover } from "@/components/GameCover";
import { syncAction } from "../actions";
import { Flash } from "../Flash";
import { SubmitButton } from "../SubmitButton";
import { BrandMapper } from "./BrandMapper";
import { GameForm } from "./GameForm";

type SP = Promise<{ ok?: string; err?: string; tab?: string }>;

export default async function AdminGames({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const [games, categories, brands, live, last] = await Promise.all([
    db.game.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { category: true, brands: { orderBy: { sortOrder: "asc" } }, _count: { select: { products: true } } },
    }),
    db.category.findMany({ orderBy: { sortOrder: "asc" } }),
    db.billerBrand.findMany({ orderBy: { name: "asc" } }),
    db.product.groupBy({ by: ["gameId"], where: { isActive: true, billerAvailable: true }, _count: true }),
    getLastSync(),
  ]);
  const liveBy = new Map(live.map((l) => [l.gameId, l._count]));
  const unmapped = brands.filter((b) => !b.gameId && !b.isIgnored && b.productCount > 0);
  const empty = games.filter((g) => g.isActive && !liveBy.get(g.id));
  const tab = sp.tab === "brand" ? "brand" : "halaman";

  const tabCls = (on: boolean) => `border-b-2 px-1 pb-2.5 text-sm font-semibold ${on ? "border-accent text-accent" : "border-transparent text-muted hover:text-fg"}`;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Halaman & Produk</h1>
          <p className="mt-1 text-sm text-muted">
            {last
              ? `Sync terakhir ${new Date(last.at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" })} WIB${last.ok ? "" : ", gagal"}`
              : "Belum pernah sync"}
          </p>
        </div>
        <form action={syncAction}>
          <input type="hidden" name="from" value="games" />
          <SubmitButton className="btn-ghost" pending="Sync berjalan…"><RefreshCw className="h-4 w-4" /> Sync sekarang</SubmitButton>
        </form>
      </div>
      <Flash sp={sp} />

      <nav className="mb-5 flex gap-6 border-b border-line">
        <Link href="/admin/games" className={tabCls(tab === "halaman")}>Halaman ({games.length})</Link>
        <Link href="/admin/games?tab=brand" className={tabCls(tab === "brand")}>
          Brand Payterra
          {unmapped.length > 0 && <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold text-white">{unmapped.length} belum dipasang</span>}
        </Link>
      </nav>

      {tab === "brand" ? (
        <BrandMapper
          brands={brands.map(({ code, name, gameId, isIgnored, productCount, availableCount }) => ({ code, name, gameId, isIgnored, productCount, availableCount }))}
          games={games.map((g) => ({ id: g.id, name: g.name }))}
          categories={categories.map((c) => ({ id: c.id, name: c.name }))}
        />
      ) : (
        <>
          {empty.length > 0 && (
            <p className="mb-4 flex gap-2 rounded-xl bg-warning/10 px-3.5 py-3 text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <span>
                <b>{empty.length} halaman tampil di toko tapi tidak ada yang bisa dibeli:</b> {empty.map((g) => g.name).join(", ")}. Pasang brand yang
                tersedia, atau nonaktifkan halamannya.
              </span>
            </p>
          )}
          <ul className="card divide-y divide-line/70">
            {games.map((g) => {
              const n = liveBy.get(g.id) ?? 0;
              return (
                <li key={g.id}>
                  <Link href={`/admin/games/${g.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-surface-2/60">
                    <GameCover name={g.name} imageUrl={g.imageUrl} className="h-11 w-11 shrink-0 rounded-xl text-sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <span className="truncate">{g.name}</span>
                        {g.isPopular && <Flame className="h-4 w-4 shrink-0 text-accent" aria-label="Populer" />}
                        {!g.isActive && <span className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 text-[11px] font-medium text-muted">Draf</span>}
                      </div>
                      <div className="truncate text-xs text-muted">
                        {g.category.name} · {g.brands.length ? g.brands.map((b) => b.name).join(", ") : "belum ada brand"}
                      </div>
                    </div>
                    <div className="shrink-0 text-right text-sm">
                      <div className={`font-semibold tabular-nums ${n ? "text-success" : "text-danger"}`}>{n ? `${n} dijual` : "Kosong"}</div>
                      <div className="text-xs text-muted tabular-nums">dari {g._count.products}</div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
                  </Link>
                </li>
              );
            })}
          </ul>
          <details className="mt-6">
            <summary className="cursor-pointer text-sm font-semibold">Tambah halaman kosong secara manual</summary>
            <div className="mt-3"><GameForm categories={categories} /></div>
          </details>
        </>
      )}
    </div>
  );
}

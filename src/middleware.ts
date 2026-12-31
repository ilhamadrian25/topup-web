import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

// Payterra Partner online stores live on their own host
// (PARTNER_STORE_HOST, e.g. mitra.payterra.id): /<slug> there is served by
// /mitra/<slug>; everything else on that host is not this store's.
const STORE_HOST = (process.env.PARTNER_STORE_HOST ?? "").toLowerCase();
const SLUG = /^\/([a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9]))\/?$/;

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const host = (req.headers.get("host") ?? "").split(":")[0].toLowerCase();

  if (STORE_HOST && host === STORE_HOST) {
    const m = SLUG.exec(pathname);
    if (m) return NextResponse.rewrite(new URL(`/mitra/${m[1]}`, req.url));
    if (pathname.startsWith("/api/mitra/") || pathname.startsWith("/mitra/") || pathname.startsWith("/_next/")) return NextResponse.next();
    return new NextResponse("Toko tidak ditemukan", { status: 404 });
  }

  if (!pathname.startsWith("/admin") && !pathname.startsWith("/akun")) return NextResponse.next();

  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (pathname.startsWith("/admin") && session?.role !== "ADMIN") {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  if (pathname.startsWith("/akun") && !session) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

// Store-host pages need the middleware on any path; static assets are skipped.
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|logo.png|email-logo.png|uploads).*)"] };

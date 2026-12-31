import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";

// Tanpa ini robots.txt dibekukan saat build, ketika APP_URL belum ada → sitemap menunjuk localhost.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/akun", "/invoice/", "/api/", "/login", "/register", "/verifikasi"] }],
    sitemap: siteUrl("/sitemap.xml"),
    host: siteUrl(),
  };
}

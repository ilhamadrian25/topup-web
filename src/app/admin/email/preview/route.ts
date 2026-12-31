import { requireAdmin } from "@/lib/auth";
import { mailBrand } from "@/lib/mail";
import { verificationEmail } from "@/lib/mail/template";
import { CODE_MINUTES } from "@/lib/registration";

/** Pratinjau template email dengan data contoh. */
export async function GET() {
  const admin = await requireAdmin();
  const { html } = verificationEmail(await mailBrand(), { name: admin.name, code: "123456", minutes: CODE_MINUTES });
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

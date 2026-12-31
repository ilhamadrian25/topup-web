import "server-only";
import { db } from "../db";
import { decryptJson, encryptJson } from "../secrets";
import { siteUrl } from "../seo";
import { getSettings } from "../settings";
import type { Brand } from "./template";

/** Konfigurasi email (Brevo), diatur di Admin → Email. API key disimpan terenkripsi, tidak pernah di kode/env. */
type Stored = { isActive: boolean; senderName: string; senderEmail: string; secrets: string | null };
const KEY = "mail";
const EMPTY: Stored = { isActive: false, senderName: "", senderEmail: "noreply@topupin.xyz", secrets: null };

export async function getMailConfig() {
  const row = await db.setting.findUnique({ where: { key: KEY } });
  const c = { ...EMPTY, ...((row?.value as Partial<Stored>) ?? {}) };
  let apiKey = "";
  let broken = false;
  try {
    apiKey = decryptJson(c.secrets).apiKey ?? "";
  } catch {
    broken = true;
  }
  return { isActive: c.isActive, senderName: c.senderName, senderEmail: c.senderEmail, apiKey, broken };
}

export async function saveMailConfig(c: { isActive: boolean; senderName: string; senderEmail: string; apiKey: string }) {
  const value: Stored = { isActive: c.isActive, senderName: c.senderName, senderEmail: c.senderEmail, secrets: c.apiKey ? encryptJson({ apiKey: c.apiKey }) : null };
  await db.setting.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } });
}

export async function mailBrand(): Promise<Brand> {
  const s = await getSettings();
  return {
    storeName: s.storeName,
    siteUrl: siteUrl("/"),
    logoUrl: siteUrl("/email-logo.png"),
    supportEmail: s.contactEmail,
    businessName: s.businessName,
    address: s.businessAddress,
    socials: s.socials,
  };
}

export class MailError extends Error {}

export async function sendMail(to: { email: string; name?: string }, m: { subject: string; html: string; text: string }, tag: string) {
  const [c, s] = await Promise.all([getMailConfig(), getSettings()]);
  if (!c.apiKey || !c.senderEmail) throw new MailError("API key atau email pengirim belum diisi");
  let res: Response;
  try {
    res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": c.apiKey, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { name: c.senderName || s.storeName, email: c.senderEmail },
        to: [{ email: to.email, ...(to.name ? { name: to.name } : {}) }],
        ...(s.contactEmail ? { replyTo: { email: s.contactEmail } } : {}),
        subject: m.subject,
        htmlContent: m.html,
        textContent: m.text,
        tags: [tag],
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (e) {
    throw new MailError("Brevo tidak bisa dihubungi: " + (e instanceof Error ? e.message : String(e)));
  }
  if (!res.ok) {
    const j = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new MailError(`Brevo menolak (${res.status}): ${j?.message ?? "tanpa keterangan"}`);
  }
}

import "server-only";
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { mailBrand, sendMail } from "./mail";
import { greetingName, verificationEmail } from "./mail/template";
import { hit } from "./ratelimit";

/**
 * Pendaftaran menunggu verifikasi. User baru dibuat setelah kode benar, jadi email orang lain
 * tidak bisa "dikunci" dan data dua pendaftar dengan email sama tidak saling menimpa.
 */
const COOKIE = "topup_reg";
export const CODE_MINUTES = 15;
export const RESEND_SECONDS = 60;
const MAX_ATTEMPTS = 5;
const MAX_SENDS = 5;

const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
const hashCode = (id: string, code: string) => createHmac("sha256", process.env.AUTH_SECRET!).update(`reg:${id}:${code}`).digest("hex");
const expiry = () => new Date(Date.now() + CODE_MINUTES * 60_000);

/** Lindungi inbox orang lain & kuota Brevo dari bot yang memutar IP. */
const maySend = (email: string) => hit(`mail:${email}`, 6, 60 * 60_000) && hit("mail:all", 30, 60_000);

async function deliver(p: { name: string; email: string }, code: string) {
  await sendMail({ email: p.email, name: greetingName(p.name) }, verificationEmail(await mailBrand(), { name: p.name, code, minutes: CODE_MINUTES }), "verifikasi");
}

/** false = terlalu sering kirim ke email ini. Melempar MailError kalau Brevo gagal. */
export async function startRegistration(d: { name: string; email: string; phone: string | null; passwordHash: string; next: string | null }): Promise<boolean> {
  if (!maySend(d.email)) return false;
  await db.pendingRegistration.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 86_400_000) } } });
  const id = randomBytes(24).toString("base64url");
  const code = newCode();
  await db.pendingRegistration.create({ data: { ...d, id, codeHash: hashCode(id, code), expiresAt: expiry() } });
  try {
    await deliver(d, code);
  } catch (e) {
    await db.pendingRegistration.delete({ where: { id } });
    throw e;
  }
  (await cookies()).set(COOKIE, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 86_400 });
  return true;
}

export async function getPending() {
  const id = (await cookies()).get(COOKIE)?.value;
  return id ? db.pendingRegistration.findUnique({ where: { id } }) : null;
}

export async function resendCode(): Promise<string | null> {
  const p = await getPending();
  if (!p) return "Sesi pendaftaran habis. Silakan daftar ulang.";
  if (p.sendCount >= MAX_SENDS) return "Kode sudah dikirim beberapa kali. Silakan daftar ulang nanti.";
  const code = newCode();
  // Syarat di WHERE supaya klik ganda tidak mengirim dua email.
  const { count } = await db.pendingRegistration.updateMany({
    where: { id: p.id, sendCount: { lt: MAX_SENDS }, lastSentAt: { lt: new Date(Date.now() - RESEND_SECONDS * 1000) } },
    data: { codeHash: hashCode(p.id, code), attempts: 0, sendCount: { increment: 1 }, lastSentAt: new Date(), expiresAt: expiry() },
  });
  if (!count) return "Tunggu sebentar sebelum minta kode lagi.";
  if (!maySend(p.email)) return "Terlalu banyak permintaan kode. Coba lagi nanti.";
  await deliver(p, code);
  return null;
}

export async function verifyCode(code: string) {
  const p = await getPending();
  if (!p) return { error: "Sesi pendaftaran habis. Silakan daftar ulang." };
  // Jatah percobaan dipotong dulu secara atomik, baru kode dicocokkan.
  const { count } = await db.pendingRegistration.updateMany({
    where: { id: p.id, attempts: { lt: MAX_ATTEMPTS }, expiresAt: { gt: new Date() } },
    data: { attempts: { increment: 1 } },
  });
  if (!count) return { error: "Kode sudah tidak berlaku. Klik Kirim ulang untuk dapat kode baru." };
  // Baca ulang: kode bisa saja baru diganti lewat kirim ulang.
  const cur = await db.pendingRegistration.findUnique({ where: { id: p.id } });
  if (!cur || !timingSafeEqual(Buffer.from(cur.codeHash), Buffer.from(hashCode(p.id, code)))) return { error: "Kode salah. Cek lagi email terbaru dari kami." };
  try {
    const [user] = await db.$transaction([
      db.user.create({ data: { name: p.name, email: p.email, phone: p.phone, passwordHash: p.passwordHash, emailVerifiedAt: new Date() } }),
      db.pendingRegistration.delete({ where: { id: p.id } }),
    ]);
    (await cookies()).delete(COOKIE);
    return { user, next: p.next };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && (e.code === "P2002" || e.code === "P2025")) return { error: "Email ini sudah terdaftar. Silakan masuk." };
    throw e;
  }
}

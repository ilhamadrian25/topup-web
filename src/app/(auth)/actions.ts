"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { checkPassword, endSession, hashPassword, startSession } from "@/lib/auth";
import { normalizePhone } from "@/lib/format";
import { getMailConfig, MailError } from "@/lib/mail";
import { rateLimit } from "@/lib/ratelimit";
import { resendCode, startRegistration, verifyCode } from "@/lib/registration";

export type AuthState = { error?: string; ok?: string } | undefined;

/** Hanya izinkan redirect ke path internal. */
function safeNext(v: FormDataEntryValue | null, fallback: string) {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : fallback;
}

export async function login(_: AuthState, fd: FormData): Promise<AuthState> {
  if (!(await rateLimit("login", 10, 5 * 60_000))) return { error: "Terlalu banyak percobaan. Coba lagi nanti." };
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const user = await db.user.findUnique({ where: { email } });
  if (!user || !(await checkPassword(password, user.passwordHash))) return { error: "Email atau password salah" };
  await startSession(user);
  redirect(safeNext(fd.get("next"), user.role === "ADMIN" ? "/admin" : "/akun"));
}

const RegisterSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(60),
  email: z.string().trim().toLowerCase().email("Email tidak valid"),
  phone: z.string().trim().optional(),
  password: z.string().min(8, "Password minimal 8 karakter").max(100),
});

export async function register(_: AuthState, fd: FormData): Promise<AuthState> {
  if (!(await rateLimit("register", 5, 10 * 60_000))) return { error: "Terlalu banyak percobaan. Coba lagi nanti." };
  const parsed = RegisterSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  const { name, email, password } = parsed.data;
  let phone: string | null = null;
  if (parsed.data.phone) {
    phone = normalizePhone(parsed.data.phone);
    if (!phone) return { error: "Nomor WhatsApp tidak valid" };
  }
  if (await db.user.findUnique({ where: { email } })) return { error: "Email sudah terdaftar" };
  const next = safeNext(fd.get("next"), "/akun");
  const passwordHash = await hashPassword(password);
  if ((await getMailConfig()).isActive) {
    try {
      if (!(await startRegistration({ name, email, phone, passwordHash, next }))) return { error: "Terlalu banyak permintaan kode. Coba lagi nanti." };
    } catch (e) {
      return mailFailed(e);
    }
    redirect("/verifikasi");
  }
  const user = await db.user.create({ data: { name, email, phone, passwordHash } });
  await startSession(user);
  redirect(next);
}

function mailFailed(e: unknown): AuthState {
  if (!(e instanceof MailError)) throw e;
  console.error("[mail]", e.message);
  return { error: "Email verifikasi gagal dikirim. Coba lagi sebentar lagi." };
}

export async function verify(_: AuthState, fd: FormData): Promise<AuthState> {
  if (!(await rateLimit("verify", 20, 10 * 60_000))) return { error: "Terlalu banyak percobaan. Coba lagi nanti." };
  const code = String(fd.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { error: "Masukkan 6 angka dari email" };
  const r = await verifyCode(code);
  if (!r.user) return { error: r.error };
  await startSession(r.user);
  redirect(safeNext(r.next, "/akun"));
}

export async function resend(): Promise<AuthState> {
  if (!(await rateLimit("resend", 10, 10 * 60_000))) return { error: "Terlalu banyak permintaan. Coba lagi nanti." };
  try {
    const error = await resendCode();
    if (error) return { error };
  } catch (e) {
    return mailFailed(e);
  }
  revalidatePath("/verifikasi");
  return { ok: "Kode baru sudah dikirim" };
}

export async function logout() {
  await endSession();
  redirect("/");
}

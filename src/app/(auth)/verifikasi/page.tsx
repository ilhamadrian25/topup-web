import Link from "next/link";
import { redirect } from "next/navigation";
import { CODE_MINUTES, getPending, RESEND_SECONDS } from "@/lib/registration";
import { VerifyForm } from "./VerifyForm";

export const metadata = { title: "Verifikasi Email", robots: { index: false } };

export default async function VerifyPage() {
  const p = await getPending();
  if (!p) redirect("/register");
  const wait = Math.max(0, Math.ceil(RESEND_SECONDS - (Date.now() - p.lastSentAt.getTime()) / 1000));
  return (
    <div className="mx-auto max-w-sm px-4 py-12">
      <h1 className="text-2xl font-extrabold">Cek email kamu</h1>
      <p className="mt-1 text-sm text-muted">
        Kode 6 angka sudah dikirim ke <b className="break-all text-fg">{p.email}</b>. Berlaku {CODE_MINUTES} menit. Belum ada? Cek juga folder spam.
      </p>
      <VerifyForm wait={wait} />
      <p className="mt-4 text-center text-sm text-muted">
        Email salah? <Link href="/register" className="text-accent hover:underline">Daftar ulang</Link>
      </p>
    </div>
  );
}

"use client";

import { useActionState, useEffect, useState } from "react";
import { resend, verify, type AuthState } from "../actions";

export function VerifyForm({ wait }: { wait: number }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(verify, undefined);
  const [sent, resendAction, sending] = useActionState<AuthState, FormData>(resend, undefined);
  const [left, setLeft] = useState(wait);
  // Setelah kirim ulang, server mengirim `wait` baru.
  useEffect(() => setLeft(wait), [wait, sent]);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return (
    <div className="card mt-6 space-y-4 p-5">
      <form action={action} className="space-y-3">
        <label className="label" htmlFor="code">Kode verifikasi</label>
        <input
          id="code"
          name="code"
          className="input text-center font-mono !text-2xl font-bold tracking-[0.4em]"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,7}"
          maxLength={7}
          placeholder="000000"
          required
          autoFocus
        />
        {state?.error && <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{state.error}</p>}
        <button className="btn-primary w-full" disabled={pending}>{pending ? "Memeriksa…" : "Verifikasi"}</button>
      </form>
      <form action={resendAction} className="text-center text-sm">
        {sent?.error && <p role="alert" className="mb-2 text-danger">{sent.error}</p>}
        {sent?.ok && <p role="status" className="mb-2 text-success">{sent.ok}</p>}
        <button className="font-semibold text-accent disabled:text-muted" disabled={sending || left > 0}>
          {sending ? "Mengirim…" : left > 0 ? `Kirim ulang dalam ${left} detik` : "Kirim ulang kode"}
        </button>
      </form>
    </div>
  );
}

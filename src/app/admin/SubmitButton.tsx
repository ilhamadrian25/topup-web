"use client";

import { useFormStatus } from "react-dom";

/** Tombol submit yang mati selama aksi berjalan (sync bisa makan beberapa detik). */
export function SubmitButton({ children, pending = "Memproses…", className = "btn-primary" }: { children: React.ReactNode; pending?: string; className?: string }) {
  const s = useFormStatus();
  return (
    <button className={className} disabled={s.pending}>
      {s.pending ? pending : children}
    </button>
  );
}

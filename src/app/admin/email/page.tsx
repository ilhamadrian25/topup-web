import { requireAdmin } from "@/lib/auth";
import { getMailConfig } from "@/lib/mail";
import { mask } from "@/lib/secrets";
import { saveMailAction, testMailAction } from "../actions";
import { Flash, type FlashSP } from "../Flash";
import { SubmitButton } from "../SubmitButton";

export default async function AdminEmail({ searchParams }: { searchParams: FlashSP }) {
  const [admin, c] = await Promise.all([requireAdmin(), getMailConfig()]);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Email</h1>
        <p className="mt-1 text-sm text-muted">
          {c.isActive ? "Aktif: pendaftar baru harus memasukkan kode dari email." : "Mati: pendaftar baru langsung jadi member tanpa verifikasi."}
        </p>
      </div>
      <Flash sp={await searchParams} />
      {c.broken && <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">API key tersimpan tidak bisa dibaca. Isi ulang.</p>}

      <form action={saveMailAction} className="card grid gap-3 p-4 sm:grid-cols-2">
        <h2 className="font-bold sm:col-span-2">Pengirim (Brevo)</h2>
        <div>
          <label className="label" htmlFor="senderName">Nama pengirim</label>
          <input id="senderName" name="senderName" defaultValue={c.senderName} placeholder="Kosong = nama toko" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="senderEmail">Email pengirim</label>
          <input id="senderEmail" name="senderEmail" type="email" defaultValue={c.senderEmail} placeholder="noreply@topupin.xyz" className="input" />
          <p className="mt-1 text-xs text-muted">Domainnya harus sudah terautentikasi di Brevo</p>
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="apiKey">API key Brevo</label>
          <input id="apiKey" name="apiKey" type="password" autoComplete="off" placeholder={c.apiKey ? `${mask(c.apiKey)} (kosong = tetap)` : "xkeysib-…"} className="input" />
          <p className="mt-1 text-xs text-muted">Disimpan terenkripsi di database</p>
        </div>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="isActive" defaultChecked={c.isActive} /> Wajibkan verifikasi email saat daftar
        </label>
        <div className="sm:col-span-2"><SubmitButton pending="Menyimpan…">Simpan</SubmitButton></div>
      </form>

      <section className="card p-4">
        <h2 className="font-bold">Template</h2>
        <p className="mt-1 text-sm text-muted">Logo, kontak, alamat, dan media sosial ikut Pengaturan. Email tes dikirim ke {admin.email}.</p>
        <iframe src="/admin/email/preview" title="Pratinjau email verifikasi" className="mt-3 h-[780px] w-full rounded-xl border border-line bg-white" />
        <form action={testMailAction} className="mt-3"><SubmitButton pending="Mengirim…" className="btn-ghost">Kirim email tes</SubmitButton></form>
      </section>
    </div>
  );
}

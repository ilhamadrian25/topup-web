import { SOCIALS, type Socials } from "../socials";

export type Brand = {
  storeName: string;
  siteUrl: string;
  logoUrl: string;
  supportEmail: string;
  businessName: string;
  address: string;
  socials: Socials;
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const FONT = "font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";

/**
 * Nama sapaan: kata pertama, huruf saja. Kolom nama diisi bebas oleh pendaftar, jadi tanpa ini
 * orang bisa menitipkan tautan/pesan spam ke email korban lewat domain kita.
 */
export function greetingName(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? "";
  return /^[\p{L}\p{M}'-]{2,20}$/u.test(first) ? first : "Kak";
}

/** Kerangka semua email. Tabel + style inline karena Gmail/Outlook mengabaikan CSS modern. */
function layout(b: Brand, preheader: string, title: string, body: string): string {
  const social = SOCIALS.filter((s) => b.socials[s.key])
    .map((s) => `<a href="${esc(b.socials[s.key]!)}" style="color:#e64500;text-decoration:none;font-weight:600;">${s.label}</a>`)
    .join(" &nbsp;·&nbsp; ");
  return `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#f3f4f6;${FONT}color:#111827;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f3f4f6"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:20px;overflow:hidden;">
<tr><td align="center" bgcolor="#e64500" style="background:#e64500;background-image:linear-gradient(135deg,#ff8a1f 0%,#f4511e 50%,#c93400 100%);padding:32px 24px 28px;">
<a href="${esc(b.siteUrl)}" style="text-decoration:none;color:#ffffff;"><img src="${esc(b.logoUrl)}" width="64" height="64" alt="" style="display:block;margin:0 auto 12px;border:3px solid #ffffff;border-radius:18px;"><span style="font-size:22px;font-weight:900;font-style:italic;letter-spacing:.5px;color:#ffffff;">${esc(b.storeName.toUpperCase())}</span></a>
</td></tr>
<tr><td style="padding:32px 28px 28px;">${body}</td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;"><tr><td align="center" style="padding:20px 24px;font-size:12px;line-height:1.7;color:#6b7280;">
${social ? `<div style="margin-bottom:8px;">${social}</div>` : ""}
${b.supportEmail ? `Butuh bantuan? <a href="mailto:${esc(b.supportEmail)}" style="color:#e64500;">${esc(b.supportEmail)}</a><br>` : ""}
${esc(b.businessName || b.storeName)}${b.address ? `<br>${esc(b.address).replace(/\n/g, ", ")}` : ""}
</td></tr></table>
</td></tr></table>
</body></html>`;
}

const PERKS = [
  ["💎", "Harga khusus member", "lebih hemat di nominal yang ada harga membernya"],
  ["⚡", "Diproses otomatis 24 jam", "pesanan jalan begitu pembayaran diterima"],
  ["🧾", "Riwayat tersimpan", "cek semua transaksi kapan saja"],
];

export function verificationEmail(b: Brand, p: { name: string; code: string; minutes: number }) {
  const hi = greetingName(p.name);
  const subject = `${p.code} adalah kode verifikasi ${b.storeName} kamu`;
  const perks = PERKS.map(
    ([icon, t, d]) =>
      `<tr><td width="36" valign="top" style="padding:7px 0;font-size:20px;line-height:24px;">${icon}</td><td style="padding:7px 0;font-size:14px;line-height:1.5;color:#4b5563;"><b style="color:#111827;">${t}</b><br>${d}</td></tr>`,
  ).join("");
  const html = layout(
    b,
    `Berlaku ${p.minutes} menit. Masukkan kode ini untuk mengaktifkan akun kamu.`,
    subject,
    `<h1 style="margin:0 0 10px;font-size:24px;line-height:1.3;font-weight:800;text-align:center;">Halo ${esc(hi)}, tinggal selangkah lagi!</h1>
<p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#4b5563;text-align:center;">Masukkan kode ini di halaman pendaftaran untuk mengaktifkan akun ${esc(b.storeName)} kamu.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="#fff4ec" style="background:#fff4ec;border:2px dashed #ff8a4c;border-radius:16px;padding:22px 8px;">
<div style="font-size:12px;font-weight:700;letter-spacing:1.5px;color:#b93800;">KODE VERIFIKASI</div>
<div style="margin-top:6px;font-family:Consolas,'Courier New',monospace;font-size:40px;line-height:1.2;font-weight:800;letter-spacing:10px;padding-left:10px;color:#e64500;">${esc(p.code)}</div>
<div style="margin-top:6px;font-size:13px;color:#6b7280;">Berlaku ${p.minutes} menit</div>
</td></tr></table>
<div style="margin:28px 0 6px;font-size:15px;font-weight:800;">Yang kamu dapat sebagai member</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${perks}</table>
<div style="margin-top:22px;padding:14px 16px;background:#f9fafb;border-radius:12px;font-size:13px;line-height:1.6;color:#6b7280;"><b style="color:#374151;">Jangan bagikan kode ini ke siapa pun</b>, termasuk yang mengaku dari ${esc(b.storeName)}. Kalau kamu tidak merasa mendaftar, abaikan email ini; akun tidak akan dibuat.</div>`,
  );
  const text = `Halo ${hi},\n\nKode verifikasi ${b.storeName} kamu: ${p.code}\nBerlaku ${p.minutes} menit.\n\nJangan bagikan kode ini ke siapa pun. Kalau kamu tidak merasa mendaftar, abaikan email ini.\n\n${b.storeName}\n${b.siteUrl}`;
  return { subject, html, text };
}

import type { InputField } from "./types";

/** Isian tujuan yang umum, supaya admin tidak perlu menulis JSON. */
export const INPUT_TEMPLATES: { key: string; label: string; fields: InputField[]; hint: string }[] = [
  { key: "phone", label: "Nomor HP (pulsa, data, e-wallet)", fields: [{ key: "phone", label: "Nomor HP", placeholder: "08xxxxxxxxxx" }], hint: "Pastikan nomor sesuai operator dan masih aktif." },
  { key: "meter", label: "ID pelanggan / nomor meter (PLN)", fields: [{ key: "customerNo", label: "ID Pelanggan / No. Meter", placeholder: "Contoh: 12345678901" }], hint: "Nomor meter ada di kWh meter atau di struk token sebelumnya." },
  { key: "userId", label: "User ID", fields: [{ key: "userId", label: "User ID", placeholder: "Contoh: 123456789" }], hint: "User ID ada di halaman profil di dalam game." },
  { key: "userZone", label: "User ID + Zone ID", fields: [{ key: "userId", label: "User ID", placeholder: "Contoh: 12345678" }, { key: "zoneId", label: "Zone ID", placeholder: "Contoh: 1234" }], hint: "Contoh 12345678 (1234): 12345678 adalah User ID, 1234 adalah Zone ID." },
  { key: "none", label: "Tanpa isian (voucher)", fields: [], hint: "" },
];

/** Tebakan awal dari nama/kode brand; admin tetap bisa menggantinya. */
export function guessTemplate(brand: { code: string; name: string }): string {
  const s = `${brand.code} ${brand.name}`.toLowerCase();
  if (/\bpln|token|plt\b/.test(s)) return "meter";
  if (/mobile legends|\bmlb?b?\b/.test(s)) return "userZone";
  if (/telkomsel|tsel|\btsr|indosat|isat|\bxl|axis|three|\btri\b|smart|by\.?u|dana|ovo|gopay|shopee|linkaja|maxim|grab|pulsa|data/.test(s)) return "phone";
  if (/voucher|wifi|steam|google play/.test(s)) return "none";
  return "userId";
}

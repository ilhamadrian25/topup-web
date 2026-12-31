/** Akun media sosial toko: disimpan sebagai URL lengkap di pengaturan `socials` (diatur dari admin). */
export const SOCIALS = [
  { key: "instagram", label: "Instagram", hosts: ["instagram.com"], base: "https://www.instagram.com/", placeholder: "@topupin" },
  { key: "tiktok", label: "TikTok", hosts: ["tiktok.com"], base: "https://www.tiktok.com/@", placeholder: "@topupin" },
  { key: "facebook", label: "Facebook", hosts: ["facebook.com", "fb.com"], base: "https://www.facebook.com/", placeholder: "topupin" },
  { key: "youtube", label: "YouTube", hosts: ["youtube.com", "youtu.be"], base: "https://www.youtube.com/@", placeholder: "@topupin" },
  { key: "telegram", label: "Telegram", hosts: ["t.me", "telegram.me"], base: "https://t.me/", placeholder: "@topupin" },
  { key: "x", label: "X (Twitter)", hosts: ["x.com", "twitter.com"], base: "https://x.com/", placeholder: "@topupin" },
  // Channel WhatsApp & Discord memakai tautan undangan, bukan username.
  { key: "whatsapp", label: "Channel WhatsApp", hosts: ["whatsapp.com"], base: null, placeholder: "https://whatsapp.com/channel/…" },
  { key: "discord", label: "Discord", hosts: ["discord.gg", "discord.com"], base: null, placeholder: "https://discord.gg/…" },
] as const;

export type SocialKey = (typeof SOCIALS)[number]["key"];
export type Socials = Partial<Record<SocialKey, string>>;

/** "@nama" atau tautan → URL https. null = isian tidak cocok dengan platformnya. */
export function socialUrl(key: SocialKey, input: string): string | null {
  const s = SOCIALS.find((x) => x.key === key)!;
  const v = input.trim();
  const bare = v.replace(/^https?:\/\//i, "");
  if (/^https?:\/\//i.test(v) || s.hosts.some((h) => bare.toLowerCase().replace(/^www\./, "").startsWith(`${h}/`))) {
    let u: URL;
    try {
      u = new URL(`https://${bare}`);
    } catch {
      return null;
    }
    const ok = s.hosts.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`)) && !u.username && !u.port && u.pathname.length > 1;
    return ok ? u.toString() : null;
  }
  const name = v.replace(/^@/, "");
  return s.base && /^[A-Za-z0-9._-]{1,60}$/.test(name) ? s.base + name : null;
}

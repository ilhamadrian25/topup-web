/**
 * Pisah nama jadi [utama, aksen] untuk wordmark dua warna:
 * "Topupin" → "Topup" + "in" (tanpa spasi); "Payterra Top Up" → "Payterra" + " Top Up".
 */
function splitWordmark(name: string): [string, string] {
  const m = name.match(/^(top\s?up)(\S.*)$/i);
  if (m) return [m[1], m[2]];
  const i = name.indexOf(" ");
  return i < 0 ? [name, ""] : [name.slice(0, i), name.slice(i)];
}

/* eslint-disable @next/next/no-img-element */
export function Logo({ name, logoUrl, className = "" }: { name: string; logoUrl?: string | null; className?: string }) {
  const [first, accent] = splitWordmark(name);
  return (
    <span className={`flex items-center gap-2 ${className}`}>
      <img src={logoUrl || "/logo.png"} alt={name} width={36} height={36} className="h-9 w-9 object-contain" />
      <span className="hidden text-lg leading-none font-black tracking-tight whitespace-pre uppercase italic sm:inline">
        {first}
        {accent && <span className="text-accent">{accent}</span>}
      </span>
    </span>
  );
}

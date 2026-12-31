"use client";

import { useState } from "react";
import { INPUT_TEMPLATES } from "@/lib/input-templates";
import type { InputField } from "@/lib/types";

/** Isian tujuan pembeli: pilih template, atau buka JSON untuk kasus khusus (mis. pilihan server). */
export function InputFieldsField({ value }: { value: InputField[] }) {
  const [json, setJson] = useState(JSON.stringify(value, null, 2));
  let parsed: InputField[] | null = null;
  try {
    const j = JSON.parse(json);
    if (Array.isArray(j)) parsed = j;
  } catch {}
  const keys = parsed?.map((f) => f.key).join();
  const tpl = parsed && !parsed.some((f) => f.options) ? INPUT_TEMPLATES.find((t) => t.fields.map((f) => f.key).join() === keys) : undefined;

  return (
    <div>
      <label className="label" htmlFor="input-template">Isian tujuan pembeli</label>
      <select
        id="input-template"
        className="input"
        value={tpl?.key ?? "custom"}
        onChange={(e) => {
          const t = INPUT_TEMPLATES.find((x) => x.key === e.target.value);
          if (t) setJson(JSON.stringify(t.fields, null, 2));
        }}
      >
        {INPUT_TEMPLATES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
        <option value="custom" disabled={!!tpl}>Khusus</option>
      </select>
      <p className="mt-1 text-xs text-muted">
        {parsed ? (parsed.length ? `Pembeli mengisi: ${parsed.map((f) => f.label).join(", ")}` : "Pembeli tidak perlu mengisi apa pun") : <span className="text-danger">JSON belum valid</span>}
      </p>
      <details className="mt-2">
        <summary className="cursor-pointer text-xs font-semibold text-muted">Ubah lewat JSON</summary>
        <textarea name="inputFields" rows={6} aria-label="Isian dalam JSON" className="input mt-2 font-mono text-xs" value={json} onChange={(e) => setJson(e.target.value)} />
        <p className="mt-1 text-xs text-muted">Pilihan server: tambahkan <code>{`"options":[{"value":"asia","label":"Asia"}]`}</code>. Isian pertama = ID utama.</p>
      </details>
    </div>
  );
}

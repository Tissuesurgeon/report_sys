"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download as DownloadIcon } from "lucide-react";
import WeekPicker from "./WeekPicker";

const SHEETS = [
  { id: "summary", label: "Summary", on: true },
  { id: "faults", label: "Faults", on: true },
  { id: "grid", label: "Grid", on: true },
  { id: "register", label: "Cabin register", on: false },
];

export function Download({ from, to, fileName, disabled }: { from: string; to: string; fileName: string; disabled: boolean }) {
  const [picked, setPicked] = useState(() => new Set(SHEETS.filter((s) => s.on).map((s) => s.id)));
  const sheets = SHEETS.filter((s) => picked.has(s.id)).map((s) => s.id).join(",");
  const href = `/api/report.xlsx?from=${from}&to=${to}&sheets=${sheets}`;
  return (
    <section className="card p-4 flex flex-col gap-3 lg:sticky lg:top-4" aria-labelledby="dl-title">
      <h2 id="dl-title" className="text-[20px] font-bold">Download</h2>
      <fieldset className="flex flex-col gap-1">
        <legend className="text-sm text-mute mb-1">Sheets</legend>
        {SHEETS.map((s) => (
          <label key={s.id} className="flex items-center gap-2.5 min-h-9 cursor-pointer">
            <input type="checkbox" className="w-4 h-4 accent-[var(--lat)]" checked={picked.has(s.id)}
              onChange={(e) => { const n = new Set(picked); if (e.target.checked) n.add(s.id); else n.delete(s.id); setPicked(n); }} />
            <span>{s.label}</span>
          </label>
        ))}
      </fieldset>
      <a href={disabled || !sheets ? undefined : href} download={fileName} aria-disabled={disabled || !sheets}
        className={`btn btn-primary w-full ${disabled || !sheets ? "opacity-45 pointer-events-none" : ""}`}>
        <DownloadIcon size={16} />Download .xlsx
      </a>
      <p className="text-xs text-mute break-all">{fileName}</p>
    </section>
  );
}

export function CustomRange({ active, from, to, max }: { active: boolean; from: string; to: string; max: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(active);
  const [f, setF] = useState(from);
  const [t, setT] = useState(to);
  const go = (a: string, b: string) => router.push(`/report?period=custom&from=${a <= b ? a : b}&to=${a <= b ? b : a}`);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={`btn !min-h-9 ${active ? "!border-lat !text-lat" : ""}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>Custom weeks…</button>
      {open && (
        <div className="flex items-center gap-2 text-sm">
          <span className="text-mute">From</span>
          <WeekPicker value={f} max={max} label="From week" buttonLabel={<span className="cond">{f}</span>} onPick={(m) => { setF(m); go(m, t); }} />
          <span className="text-mute">to</span>
          <WeekPicker value={t} max={max} label="To week" buttonLabel={<span className="cond">{t}</span>} onPick={(m) => { setT(m); go(f, m); }} />
        </div>
      )}
    </div>
  );
}


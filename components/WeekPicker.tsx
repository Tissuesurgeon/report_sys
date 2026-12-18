"use client";
import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

/** Month calendar showing Mon–Fri only, so weekends can't be picked. Selecting a day selects its whole week. */
type Props = {
  value: string; // Monday ymd
  onPick: (monday: string) => void;
  max?: string; // last selectable Monday (inclusive)
  label?: string;
  buttonLabel?: React.ReactNode;
  marked?: Set<string>; // Mondays with saved data
};

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const mondayOf = (d: Date) => { const r = new Date(d); r.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return r; };

export default function WeekPicker({ value, onPick, max, label = "Pick a week", buttonLabel, marked }: Props) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => { const d = parse(value); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open]);

  // Rows = weeks overlapping this month, Mon–Fri columns.
  const rows: Date[][] = [];
  const firstWeekday = new Date(month);
  while (firstWeekday.getDay() === 0 || firstWeekday.getDay() === 6) firstWeekday.setDate(firstWeekday.getDate() + 1);
  const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  for (let mon = mondayOf(firstWeekday); mon <= lastDay; mon = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 7)) {
    rows.push([0, 1, 2, 3, 4].map((i) => new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i)));
  }
  const monthName = month.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  return (
    <div className="relative" ref={ref}>
      <button type="button" className="btn" aria-haspopup="dialog" aria-expanded={open} aria-label={label} onClick={() => setOpen((o) => !o)}>
        {buttonLabel ?? <CalendarDays size={18} />}
      </button>
      {open && (
        <div role="dialog" aria-label={label} className="absolute z-40 mt-2 right-0 tab:left-0 tab:right-auto card p-3 w-[264px]">
          <div className="flex items-center justify-between mb-2">
            <button type="button" className="btn !min-h-9 !px-2" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={16} /></button>
            <span className="cond font-bold">{monthName}</span>
            <button type="button" className="btn !min-h-9 !px-2" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={16} /></button>
          </div>
          <div className="grid grid-cols-5 gap-1 text-center text-xs text-mute cond mb-1">
            {["Mon", "Tue", "Wed", "Thu", "Fri"].map((d) => <span key={d}>{d}</span>)}
          </div>
          <div className="flex flex-col gap-1">
            {rows.map((week) => {
              const m = ymd(week[0]);
              const disabled = !!max && m > max;
              const selected = m === value;
              return (
                <div key={m} className={`grid grid-cols-5 gap-1 rounded-lg ${selected ? "bg-lat/20 outline outline-1 outline-lat" : ""}`}>
                  {week.map((d) => (
                    <button key={ymd(d)} type="button" disabled={disabled}
                      onClick={() => { onPick(m); setOpen(false); }}
                      aria-label={`Week of ${m}${marked?.has(m) ? " (saved)" : ""}`}
                      className={`h-9 rounded-md text-sm cond relative ${d.getMonth() === month.getMonth() ? "text-ink" : "text-mute/60"} ${disabled ? "opacity-30 cursor-not-allowed" : "hover:bg-card-2"}`}>
                      {d.getDate()}
                      {marked?.has(m) && d.getDay() === 1 && <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-lat" />}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

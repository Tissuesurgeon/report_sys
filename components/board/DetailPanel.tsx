"use client";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { STATUS_LABELS, VALUES, type MaybeValue, type Value } from "@/lib/keys";
import type { CommandDTO, ItemDTO, SiteDTO } from "@/lib/data";
import type { VisitDraft } from "@/lib/draft";
import { WEEKDAY_NAMES, WEEKDAY_SHORT } from "@/lib/weeks";
import { valueClass } from "./Tile";

type Props = {
  site: SiteDTO;
  command: CommandDTO | undefined;
  items: ItemDTO[];
  values: MaybeValue[];
  visit: VisitDraft;
  inspector: string | null;
  readOnly: boolean;
  todayDay: number | null;
  onSet: (itemId: string, v: MaybeValue) => void;
  onCycle: (itemId: string) => void;
  onVisitDay: (d: number | null) => void;
  onNote: (note: string) => void;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
};

const TEXT: Record<string, string> = { "1": "text-ok-text", "-1": "text-bad-text", "0": "text-rep-text" };

export default function DetailPanel(p: Props) {
  const labels = STATUS_LABELS;
  return (
    <div className="flex flex-col gap-3" data-testid="detail-panel">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="eyebrow">{p.command?.name}</div>
          <h2 className="text-[22px] font-bold leading-tight" style={{ whiteSpace: "normal" }}>{p.site.name}</h2>
          <div className="text-sm text-mute">
            Cabin {p.site.cabinNo} · {p.site.serialNo ? `serial ${p.site.serialNo}` : <span className="text-rep-text">serial missing</span>}
          </div>
          {p.inspector && <div className="text-sm text-mute">Inspected by {p.inspector}</div>}
        </div>
        <button type="button" className="tab:hidden btn !px-2" onClick={p.onClose} aria-label="Close details"><X size={18} /></button>
      </div>

      {/* Desktop: rows with a tappable pill */}
      <ul className="hidden tab:flex flex-col gap-1">
        {p.items.map((it, i) => {
          const v = p.values[i];
          return (
            <li key={it.id} className="flex items-center gap-2 min-h-[34px]">
              <span className={`sq ${valueClass(v)} w-10 h-7 text-[11px] shrink-0`}>{it.shortLabel}</span>
              <span className="text-[13px] leading-tight text-mute flex-1 min-w-0 truncate" title={it.name}>{it.name}</span>
              <button type="button" disabled={p.readOnly} onClick={() => p.onCycle(it.id)}
                aria-label={`${it.name}: ${v === null ? "not set" : labels[v]}. Change`}
                className={`pill border border-line shrink-0 ${v === null ? "text-mute" : TEXT[String(v)]}`}>
                {v === null ? "Not set" : `${labels[v]} ${v}`}
              </button>
            </li>
          );
        })}
      </ul>

      {/* Phone: three large buttons per item */}
      <ul className="tab:hidden flex flex-col gap-3">
        {p.items.map((it, i) => {
          const v = p.values[i];
          return (
            <li key={it.id}>
              <div className="text-[13px] text-mute mb-1"><b className="cond text-ink">{it.shortLabel}</b> · {it.name}</div>
              <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={it.name}>
                {VALUES.map((val: Value) => (
                  <button key={val} type="button" role="radio" aria-checked={v === val} disabled={p.readOnly}
                    onClick={() => p.onSet(it.id, v === val ? null : val)}
                    className={`sq min-h-[44px] text-[13px] px-1 ${v === val ? valueClass(val) : "border-line bg-top text-mute"}`}>
                    {labels[val]} {val}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="text-sm text-mute mb-1">Visited</legend>
        <div className="grid grid-cols-5 gap-1">
          {WEEKDAY_SHORT.map((d, i) => {
            const day = i + 1;
            const on = p.visit.visitDay === day;
            return (
              <button key={day} type="button" disabled={p.readOnly} aria-pressed={on} aria-label={WEEKDAY_NAMES[i]}
                onClick={() => p.onVisitDay(on ? null : day)}
                className={`h-9 max-tab:h-11 rounded-lg border cond font-bold ${on ? "bg-lat border-lat text-[#1a0d05]" : `border-line ${p.todayDay === day ? "text-lat" : "text-mute"}`}`}>
                {d}
              </button>
            );
          })}
        </div>
      </fieldset>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm text-mute">Note</span>
        <textarea className="input" maxLength={500} value={p.visit.note} disabled={p.readOnly}
          onChange={(e) => p.onNote(e.target.value)} placeholder="e.g. No power since Monday." />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn" onClick={p.onPrev}><ChevronLeft size={16} />Previous</button>
        <button type="button" className="btn" onClick={p.onNext}>Next<ChevronRight size={16} /></button>
      </div>
    </div>
  );
}

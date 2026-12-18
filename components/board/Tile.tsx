"use client";
import { memo } from "react";
import type { MaybeValue } from "@/lib/keys";
import { labelFor } from "@/lib/keys";
import type { ItemDTO, SiteDTO } from "@/lib/data";

export function valueClass(v: MaybeValue) {
  return `v-${v === null ? "null" : v}`;
}

type Props = {
  site: SiteDTO;
  items: ItemDTO[];
  values: MaybeValue[]; // aligned with items
  selected: boolean;
  readOnly: boolean;
  onCycle: (siteId: string, itemId: string) => void;
  onSelect: (siteId: string) => void;
};

function TileImpl({ site, items, values, selected, readOnly, onCycle, onSelect }: Props) {
  const faultCount = values.filter((v) => v === -1 || v === 0).length;
  const hasFault = faultCount > 0;
  return (
    <div
      data-testid={`tile-${site.id}`}
      className={`rounded-[10px] border p-2 flex flex-col gap-1.5 transition-colors duration-150 ${selected ? "bg-card-2 border-lat" : hasFault ? "bg-card tile-fault" : "bg-card border-line"}`}
    >
      <button type="button" onClick={() => onSelect(site.id)} className="text-left min-h-[40px] flex flex-col" aria-pressed={selected}
        aria-label={`${site.name}, cabin ${site.cabinNo}${hasFault ? ", has faults" : ""}. Show details`}>
        <span className="clamp-2 text-[13.5px] leading-[1.15] font-medium font-sans" style={{ whiteSpace: "normal" }}>{site.name}</span>
        <span className="text-[12px] text-mute cond">#{site.cabinNo}{hasFault && <span className="text-bad-text"> · {faultCount} fault{faultCount === 1 ? "" : "s"}</span>}</span>
      </button>
      <div className="grid grid-cols-3 gap-1">
        {items.map((it, i) => {
          const v = values[i];
          const label = v === null ? "not set" : `${labelFor(v)} (${v})`;
          return (
            <button key={it.id} type="button" disabled={readOnly}
              data-testid={`sq-${site.id}-${it.id}`} data-value={v === null ? "" : String(v)}
              onClick={() => onCycle(site.id, it.id)}
              title={`${it.name}: ${label}`}
              aria-label={`${site.name} ${it.name}: ${label}. Tap to change`}
              className={`sq ${valueClass(v)} h-8 max-tab:h-10 text-[11px] disabled:cursor-default`}>
              {it.shortLabel}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const Tile = memo(TileImpl, (a, b) =>
  a.site === b.site && a.items === b.items && a.selected === b.selected && a.readOnly === b.readOnly &&
  a.onCycle === b.onCycle && a.onSelect === b.onSelect &&
  a.values.length === b.values.length && a.values.every((v, i) => v === b.values[i]));

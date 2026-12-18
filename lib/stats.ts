/** Pure statistics shared by UI and export. No database access here. */
import { isFault, type MaybeValue, type Value } from "./keys";

export type Entry = { siteId: string; itemId: string; value: Value };

export type Counts = { c1: number; cm1: number; c0: number; notSet: number; set: number };

export function cellKey(siteId: string, itemId: string): string {
  return `${siteId}:${itemId}`;
}

/** Count values over the given sites × items grid. Entries for other sites/items are ignored. */
export function countGrid(entries: Entry[], siteIds: string[], itemIds: string[]): Counts {
  const sites = new Set(siteIds);
  const items = new Set(itemIds);
  const c: Counts = { c1: 0, cm1: 0, c0: 0, notSet: 0, set: 0 };
  for (const e of entries) {
    if (!sites.has(e.siteId) || !items.has(e.itemId)) continue;
    if (e.value === 1) c.c1++;
    else if (e.value === -1) c.cm1++;
    else c.c0++;
  }
  c.set = c.c1 + c.cm1 + c.c0;
  c.notSet = sites.size * items.size - c.set;
  return c;
}

/** count(1) ÷ count(set). null when nothing is set (shown as "–"). Never divides by a fixed number. */
export function pctWorking(c: Pick<Counts, "c1" | "set">): number | null {
  return c.set === 0 ? null : c.c1 / c.set;
}

export function formatPct(p: number | null): string {
  return p === null ? "–" : `${Math.round(p * 100)}%`;
}

export type ItemStat = { itemId: string; counts: Counts; pct: number | null };

export function itemStats(entries: Entry[], siteIds: string[], itemIds: string[]): { items: ItemStat[]; all: ItemStat } {
  const items = itemIds.map((itemId) => {
    const counts = countGrid(entries, siteIds, [itemId]);
    return { itemId, counts, pct: pctWorking(counts) };
  });
  const allCounts = countGrid(entries, siteIds, itemIds);
  return { items, all: { itemId: "*", counts: allCounts, pct: pctWorking(allCounts) } };
}

/** Sites (from the given list) with at least one value set. */
export function cabinsChecked(entries: Entry[], siteIds: string[]): number {
  const sites = new Set(siteIds);
  const seen = new Set<string>();
  for (const e of entries) if (sites.has(e.siteId)) seen.add(e.siteId);
  return seen.size;
}

const SEVERITY: Record<string, number> = { "-1": 3, "0": 2, "1": 1 };

/** Worst value: -1 > 0 > 1 > not set. */
export function worstValue(values: MaybeValue[]): MaybeValue {
  let worst: MaybeValue = null;
  for (const v of values) {
    if (v === null) continue;
    if (worst === null || SEVERITY[v] > SEVERITY[worst]) worst = v;
  }
  return worst;
}

export function worstBySite(entries: Entry[]): Map<string, MaybeValue> {
  const m = new Map<string, MaybeValue>();
  for (const e of entries) m.set(e.siteId, worstValue([m.get(e.siteId) ?? null, e.value]));
  return m;
}

export function sitesWithFaults(entries: Entry[], siteIds: string[]): string[] {
  const sites = new Set(siteIds);
  const out = new Set<string>();
  for (const e of entries) if (sites.has(e.siteId) && isFault(e.value)) out.add(e.siteId);
  return siteIds.filter((s) => out.has(s));
}

export type WeekEntries = { weekStart: string; entries: Entry[] };
export type FailingSite = { siteId: string; weeks: number; itemIds: string[] };

/**
 * "Keeps failing": active sites with ≥1 fault in each of the last `minWeeks`+ consecutive saved weeks,
 * counting back from the newest saved week. `itemIds` (in tile order) are the items failing in the newest week.
 */
export function keepsFailing(weeks: WeekEntries[], activeSiteIds: string[], itemOrder: string[], minWeeks = 3): FailingSite[] {
  const sorted = [...weeks].sort((a, b) => (a.weekStart < b.weekStart ? 1 : -1)); // newest first
  if (sorted.length === 0) return [];
  const faultSets = sorted.map((w) => {
    const m = new Map<string, Set<string>>();
    for (const e of w.entries) {
      if (!isFault(e.value)) continue;
      if (!m.has(e.siteId)) m.set(e.siteId, new Set());
      m.get(e.siteId)!.add(e.itemId);
    }
    return m;
  });
  const out: FailingSite[] = [];
  for (const siteId of activeSiteIds) {
    let streak = 0;
    while (streak < faultSets.length && faultSets[streak].has(siteId)) streak++;
    if (streak >= minWeeks) {
      const newest = faultSets[0].get(siteId)!;
      out.push({ siteId, weeks: streak, itemIds: itemOrder.filter((i) => newest.has(i)) });
    }
  }
  return out;
}

/** Faults (-1 or 0) in the order given by site order then item order. */
export function faultList(entries: Entry[], siteOrder: string[], itemOrder: string[]): Entry[] {
  const sIdx = new Map(siteOrder.map((s, i) => [s, i]));
  const iIdx = new Map(itemOrder.map((s, i) => [s, i]));
  return entries
    .filter((e) => isFault(e.value) && sIdx.has(e.siteId) && iIdx.has(e.itemId))
    .sort((a, b) => sIdx.get(a.siteId)! - sIdx.get(b.siteId)! || iIdx.get(a.itemId)! - iIdx.get(b.itemId)!);
}

/** True when two weeks hold exactly the same set of (site, item, value). */
export function sameValues(a: Entry[], b: Entry[]): boolean {
  if (a.length !== b.length) return false;
  const m = new Map(a.map((e) => [cellKey(e.siteId, e.itemId), e.value]));
  return b.every((e) => m.get(cellKey(e.siteId, e.itemId)) === e.value);
}

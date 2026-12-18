import "server-only";
import { format } from "date-fns";
import type { MaybeValue } from "./keys";
import { getRegister, getWeeks, type WeekDTO } from "./data";
import { cabinsChecked, countGrid, keepsFailing, pctWorking, sameValues, sitesWithFaults, worstBySite } from "./stats";
import { fromYmd, shortWeekLabel, weekRangeLabel } from "./weeks";

export type HistoryWeek = {
  weekStart: string; isoWeek: number; title: string; range: string; short: string;
  source: string;
  strip: { siteId: string; name: string; worst: MaybeValue }[];
  faultCabins: number; checked: number; inspectors: string[]; pct: number | null;
};

export type History = {
  weeks: HistoryWeek[]; // newest first
  averagePct: number | null;
  failing: { siteId: string; name: string; cabinNo: string; command: string; weeks: number; items: string[] }[];
  copiedNotice: string[];
  activeSites: number;
};

/** Imported weeks that repeat an earlier imported week exactly (data-quality note 11.2). */
export function copiedWeekNotices(weeks: WeekDTO[]): string[] {
  const imported = weeks.filter((w) => w.source === "import").sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  const groups = new Map<string, WeekDTO[]>();
  imported.forEach((w, i) => {
    const original = imported.slice(0, i).find((o) => sameValues(o.entries, w.entries));
    if (!original) return;
    // Follow chains back to the first occurrence.
    if (!groups.has(original.weekStart)) groups.set(original.weekStart, []);
    groups.get(original.weekStart)!.push(w);
  });
  const out: string[] = [];
  for (const [orig, copies] of groups) {
    const months = [...new Set(copies.map((c) => format(fromYmd(c.sourceDate ?? c.weekStart), "MMMM")))];
    const n = copies.length;
    out.push(`${n} imported ${months.join("/")} week${n === 1 ? " is" : "s are"} identical to ${format(fromYmd(orig), "d MMM")}. Check ${n === 1 ? "it" : "them"} before reporting.`);
  }
  return out;
}

export async function getHistory(): Promise<History> {
  const [{ commands, sites, items }, all] = await Promise.all([getRegister(), getWeeks()]);
  const siteIds = sites.map((s) => s.id);
  const itemIds = items.map((i) => i.id);
  const cmdName = new Map(commands.map((c) => [c.id, c.name]));

  const weeks: HistoryWeek[] = all.map((w) => {
    const ws = fromYmd(w.weekStart);
    const worst = worstBySite(w.entries.filter((e) => itemIds.includes(e.itemId)));
    const c = countGrid(w.entries, siteIds, itemIds);
    const inspectors = [...new Set(w.visits.filter((v) => siteIds.includes(v.siteId)).map((v) => v.inspectorName).filter((n): n is string => !!n))];
    return {
      weekStart: w.weekStart, isoWeek: w.isoWeek, title: `Week ${w.isoWeek}`, range: weekRangeLabel(ws), short: shortWeekLabel(ws),
      source: w.source,
      strip: sites.map((s) => ({ siteId: s.id, name: s.name, worst: worst.get(s.id) ?? null })),
      faultCabins: sitesWithFaults(w.entries.filter((e) => itemIds.includes(e.itemId)), siteIds).length,
      checked: cabinsChecked(w.entries.filter((e) => itemIds.includes(e.itemId)), siteIds),
      inspectors, pct: pctWorking(c),
    };
  }).reverse();

  const pcts = weeks.map((w) => w.pct).filter((p): p is number => p !== null);
  const failing = keepsFailing(all.map((w) => ({ weekStart: w.weekStart, entries: w.entries })), siteIds, itemIds).map((f) => {
    const s = sites.find((x) => x.id === f.siteId)!;
    return {
      siteId: s.id, name: s.name, cabinNo: s.cabinNo, command: cmdName.get(s.commandId) ?? "", weeks: f.weeks,
      items: f.itemIds.map((id) => items.find((i) => i.id === id)!.shortLabel),
    };
  });

  return {
    weeks,
    averagePct: pcts.length ? pcts.reduce((a, b) => a + b, 0) / pcts.length : null,
    failing,
    copiedNotice: copiedWeekNotices(all),
    activeSites: sites.length,
  };
}

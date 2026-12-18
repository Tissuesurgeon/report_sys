import { prisma } from "./db";
import { labelFor, type Value } from "./keys";
import { countGrid, faultList, pctWorking, type Counts, type Entry } from "./stats";
import { fromYmd, toYmd, weekStartOf, WEEKDAY_NAMES, isWeekend } from "./weeks";
import { startOfISOWeek } from "date-fns";

export type ReportSite = { id: string; name: string; cabinNo: string; serialNo: string | null; commandId: string; commandName: string; active: boolean };
export type ReportItem = { id: string; name: string; shortLabel: string };
export type ReportWeek = {
  weekStart: string; isoWeek: number;
  entries: Entry[];
  visits: Map<string, { visitDay: number | null; inspectorName: string | null; note: string | null }>;
  itemCounts: Map<string, Counts>; allCounts: Counts;
};
export type FaultRow = {
  weekStart: string; visitDay: string; command: string; site: string; cabinNo: string; serialNo: string | null;
  equipment: string; value: Value; status: string; inspector: string; note: string;
};
/** One row per cabin per week that has at least one fault (the readable Faults sheet). */
export type CabinFaultRow = {
  weekStart: string; visitDay: string; command: string; site: string; cabinNo: string; serialNo: string | null;
  notWorking: string[]; repairs: string[]; inspector: string; note: string;
};
export type ReportData = {
  from: string; to: string;
  commands: { id: string; name: string }[];
  sites: ReportSite[]; // register order; active sites plus inactive ones with data in the period
  items: ReportItem[]; // tile order
  weeks: ReportWeek[]; // oldest first
  faults: FaultRow[];
  cabinFaults: CabinFaultRow[];
};

/** Normalise any from/to dates to Mondays (weekends roll back to their week). */
export function normaliseRange(from: string, to: string): { from: string; to: string } {
  const f = fromYmd(from), t = fromYmd(to);
  const m = (d: Date) => toYmd(isWeekend(d) ? startOfISOWeek(d) : weekStartOf(d));
  const a = m(f), b = m(t);
  return a <= b ? { from: a, to: b } : { from: b, to: a };
}

export async function getReportData(fromYmd_: string, toYmd_: string): Promise<ReportData> {
  const { from, to } = normaliseRange(fromYmd_, toYmd_);
  const [commands, sitesRaw, itemsRaw, weeksRaw] = await Promise.all([
    prisma.command.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.site.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.equipmentItem.findMany({ where: { active: true }, orderBy: { tilePosition: "asc" } }),
    prisma.week.findMany({
      where: { weekStart: { gte: fromYmd(from), lte: fromYmd(to) } },
      orderBy: { weekStart: "asc" },
      include: { entries: { select: { siteId: true, itemId: true, value: true } }, visits: true },
    }),
  ]);
  const cmdIdx = new Map(commands.map((c, i) => [c.id, i]));
  const cmdName = new Map(commands.map((c) => [c.id, c.name]));
  const withData = new Set(weeksRaw.flatMap((w) => w.entries.map((e) => e.siteId)));
  const sites: ReportSite[] = sitesRaw
    .filter((s) => s.active || withData.has(s.id))
    .sort((a, b) => cmdIdx.get(a.commandId)! - cmdIdx.get(b.commandId)! || a.sortOrder - b.sortOrder)
    .map((s) => ({ id: s.id, name: s.name, cabinNo: s.cabinNo, serialNo: s.serialNo, commandId: s.commandId, commandName: cmdName.get(s.commandId) ?? "", active: s.active }));
  const items = itemsRaw.map((i) => ({ id: i.id, name: i.name, shortLabel: i.shortLabel }));
  const siteIds = sites.map((s) => s.id);
  const itemIds = items.map((i) => i.id);

  const weeks: ReportWeek[] = weeksRaw.map((w) => {
    const entries = w.entries.map((e) => ({ siteId: e.siteId, itemId: e.itemId, value: e.value as Value }));
    return {
      weekStart: toYmd(w.weekStart), isoWeek: w.isoWeek, entries,
      visits: new Map(w.visits.map((v) => [v.siteId, { visitDay: v.visitDay, inspectorName: v.inspectorName, note: v.note }])),
      itemCounts: new Map(items.map((it) => [it.id, countGrid(entries, siteIds, [it.id])])),
      allCounts: countGrid(entries, siteIds, itemIds),
    };
  });

  const siteById = new Map(sites.map((s) => [s.id, s]));
  const itemById = new Map(items.map((i) => [i.id, i]));
  const faults: FaultRow[] = weeks.flatMap((w) =>
    faultList(w.entries, siteIds, itemIds).map((e) => {
      const s = siteById.get(e.siteId)!;
      const v = w.visits.get(e.siteId);
      return {
        weekStart: w.weekStart,
        visitDay: v?.visitDay ? WEEKDAY_NAMES[v.visitDay - 1] : "",
        command: s.commandName, site: s.name, cabinNo: s.cabinNo, serialNo: s.serialNo,
        equipment: itemById.get(e.itemId)!.name, value: e.value, status: labelFor(e.value),
        inspector: v?.inspectorName ?? "—", note: v?.note ?? "",
      };
    }));

  const cabinFaults: CabinFaultRow[] = [];
  for (const f of faults) {
    const last = cabinFaults[cabinFaults.length - 1];
    const row = last && last.weekStart === f.weekStart && last.site === f.site && last.cabinNo === f.cabinNo
      ? last
      : (cabinFaults.push({ weekStart: f.weekStart, visitDay: f.visitDay, command: f.command, site: f.site, cabinNo: f.cabinNo,
          serialNo: f.serialNo, notWorking: [], repairs: [], inspector: f.inspector, note: f.note }), cabinFaults[cabinFaults.length - 1]);
    (f.value === -1 ? row.notWorking : row.repairs).push(f.equipment);
  }

  return { from, to, commands: commands.map((c) => ({ id: c.id, name: c.name })), sites, items, weeks, faults, cabinFaults };
}

export function weekPct(c: Counts) {
  return pctWorking(c);
}

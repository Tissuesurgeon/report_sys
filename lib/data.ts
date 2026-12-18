import "server-only";
import { prisma } from "./db";
import type { Value } from "./keys";
import type { Entry } from "./stats";
import { fromYmd, toYmd } from "./weeks";

export type SiteDTO = { id: string; name: string; cabinNo: string; serialNo: string | null; commandId: string; sortOrder: number; active: boolean };
export type CommandDTO = { id: string; name: string; sortOrder: number };
export type ItemDTO = { id: string; shortLabel: string; name: string; tilePosition: number; expectedQty: number | null; active: boolean };
export type VisitDTO = { siteId: string; visitDay: number | null; note: string | null; inspectorName: string | null };
export type WeekDTO = {
  weekStart: string; source: string; sourceDate: string | null; updatedAt: string; isoWeek: number;
  entries: Entry[]; visits: VisitDTO[];
};

/** Commands in order; sites in (command order, site order). */
export async function getRegister(opts: { includeInactive?: boolean } = {}) {
  const [commands, sites, items] = await Promise.all([
    prisma.command.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.site.findMany({ where: opts.includeInactive ? {} : { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.equipmentItem.findMany({ where: opts.includeInactive ? {} : { active: true }, orderBy: { tilePosition: "asc" } }),
  ]);
  const cmdOrder = new Map(commands.map((c, i) => [c.id, i]));
  const orderedSites: SiteDTO[] = sites
    .map((s) => ({ id: s.id, name: s.name, cabinNo: s.cabinNo, serialNo: s.serialNo, commandId: s.commandId, sortOrder: s.sortOrder, active: s.active }))
    .sort((a, b) => (cmdOrder.get(a.commandId)! - cmdOrder.get(b.commandId)!) || a.sortOrder - b.sortOrder);
  return {
    commands: commands.map((c): CommandDTO => ({ id: c.id, name: c.name, sortOrder: c.sortOrder })),
    sites: orderedSites,
    items: items.map((i): ItemDTO => ({ id: i.id, shortLabel: i.shortLabel, name: i.name, tilePosition: i.tilePosition, expectedQty: i.expectedQty, active: i.active })),
  };
}

type WeekRow = Awaited<ReturnType<typeof loadWeeks>>[number];

function loadWeeks(where: object) {
  return prisma.week.findMany({
    where,
    orderBy: { weekStart: "asc" },
    include: {
      entries: { select: { siteId: true, itemId: true, value: true } },
      visits: { select: { siteId: true, visitDay: true, note: true, inspectorName: true } },
    },
  });
}

function toDTO(w: WeekRow): WeekDTO {
  return {
    weekStart: toYmd(w.weekStart),
    source: w.source,
    sourceDate: w.sourceDate ? toYmd(w.sourceDate) : null,
    updatedAt: w.updatedAt.toISOString(),
    isoWeek: w.isoWeek,
    entries: w.entries.map((e) => ({ siteId: e.siteId, itemId: e.itemId, value: e.value as Value })),
    visits: w.visits,
  };
}

export async function getWeek(weekStart: string): Promise<WeekDTO | null> {
  const rows = await loadWeeks({ weekStart: fromYmd(weekStart) });
  return rows[0] ? toDTO(rows[0]) : null;
}

/** All saved weeks between from and to (inclusive Monday dates), oldest first. */
export async function getWeeks(range?: { from: string; to: string }): Promise<WeekDTO[]> {
  const where = range ? { weekStart: { gte: fromYmd(range.from), lte: fromYmd(range.to) } } : {};
  return (await loadWeeks(where)).map(toDTO);
}

export async function prevSavedWeekStart(weekStart: string): Promise<string | null> {
  const w = await prisma.week.findFirst({ where: { weekStart: { lt: fromYmd(weekStart) } }, orderBy: { weekStart: "desc" }, select: { weekStart: true } });
  return w ? toYmd(w.weekStart) : null;
}

export async function recentInspectors(limit = 10): Promise<string[]> {
  const rows = await prisma.saveEvent.findMany({ orderBy: { savedAt: "desc" }, select: { inspectorName: true }, take: 200 });
  const seen: string[] = [];
  for (const r of rows) {
    if (!seen.some((s) => s.toLowerCase() === r.inspectorName.toLowerCase())) seen.push(r.inspectorName);
    if (seen.length >= limit) break;
  }
  return seen;
}

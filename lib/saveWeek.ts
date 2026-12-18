import type { PrismaClient } from "@prisma/client";
import type { SaveWeekInput } from "./validation";
import { fromYmd, isFutureWeek, isoWeekOf, weekdayInWeek, weekEndOf } from "./weeks";

export type SaveResult =
  | { status: "ok"; updatedAt: string; cabinsChanged: number; inspectorName: string; saveId: string }
  | { status: "conflict" }
  | { status: "future" }
  | { status: "invalid"; message: string };

/**
 * One save of one week (spec 5.4), in a single transaction.
 * `weekStartYmd` must already be a validated Monday.
 */
export async function saveWeek(prisma: PrismaClient, weekStartYmd: string, input: SaveWeekInput, today: Date): Promise<SaveResult> {
  const weekStart = fromYmd(weekStartYmd);
  if (isFutureWeek(weekStart, today)) return { status: "future" };

  const siteIds = [...new Set([...input.cells.map((c) => c.siteId), ...input.visits.map((v) => v.siteId)])];
  const itemIds = [...new Set(input.cells.map((c) => c.itemId))];
  const [sites, items] = await Promise.all([
    prisma.site.count({ where: { id: { in: siteIds } } }),
    prisma.equipmentItem.count({ where: { id: { in: itemIds } } }),
  ]);
  if (sites !== siteIds.length) return { status: "invalid", message: "Unknown site in request" };
  if (items !== itemIds.length) return { status: "invalid", message: "Unknown equipment item in request" };

  const inspectorName = input.inspectorName.trim();
  const todayDay = weekdayInWeek(weekStart, today);

  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.week.findUnique({ where: { weekStart } });
      const stale = input.baseUpdatedAt === null
        ? existing !== null
        : !existing || existing.updatedAt.toISOString() !== new Date(input.baseUpdatedAt).toISOString();
      if (stale) throw new ConflictError();

      const { isoYear, isoWeek } = isoWeekOf(weekStart);
      const stamp = new Date();
      const week = await tx.week.upsert({
        where: { weekStart },
        create: { weekStart, weekEnd: weekEndOf(weekStart), isoYear, isoWeek, statusKey: "working", source: "app" },
        update: { statusKey: "working", updatedAt: stamp },
      });

      const summary = { set1: 0, setMinus1: 0, set0: 0, cleared: 0, siteIds };
      for (const c of input.cells) {
        const where = { weekId_siteId_itemId: { weekId: week.id, siteId: c.siteId, itemId: c.itemId } };
        if (c.value === null) {
          const r = await tx.statusEntry.deleteMany({ where: { weekId: week.id, siteId: c.siteId, itemId: c.itemId } });
          summary.cleared += r.count;
        } else {
          await tx.statusEntry.upsert({ where, create: { weekId: week.id, siteId: c.siteId, itemId: c.itemId, value: c.value }, update: { value: c.value } });
          if (c.value === 1) summary.set1++;
          else if (c.value === -1) summary.setMinus1++;
          else summary.set0++;
        }
      }

      const save = await tx.saveEvent.create({
        data: { weekId: week.id, inspectorName, cabinsChanged: siteIds.length, summary: JSON.stringify(summary) },
      });

      const visitBySite = new Map(input.visits.map((v) => [v.siteId, v]));
      for (const siteId of siteIds) {
        const given = visitBySite.get(siteId);
        const prev = await tx.siteVisit.findUnique({ where: { weekId_siteId: { weekId: week.id, siteId } } });
        // visitDay: explicit value wins (null clears it); otherwise keep the stored day, else today's weekday if today is in this week.
        const visitDay = given && given.visitDay !== undefined ? given.visitDay : (prev?.visitDay ?? todayDay);
        const note = given && given.note !== undefined ? given.note : (prev?.note ?? null);
        await tx.siteVisit.upsert({
          where: { weekId_siteId: { weekId: week.id, siteId } },
          create: { weekId: week.id, siteId, visitDay, note, inspectorName, lastSaveId: save.id },
          update: { visitDay, note, inspectorName, lastSaveId: save.id },
        });
      }

      const fresh = await tx.week.findUniqueOrThrow({ where: { id: week.id } });
      return { status: "ok" as const, updatedAt: fresh.updatedAt.toISOString(), cabinsChanged: siteIds.length, inspectorName, saveId: save.id };
    });
  } catch (e) {
    if (e instanceof ConflictError) return { status: "conflict" };
    throw e;
  }
}

class ConflictError extends Error {}

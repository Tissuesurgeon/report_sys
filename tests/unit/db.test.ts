import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import "@/lib/tz";
import { verifySeed } from "@/prisma/verify";
import { seed } from "@/prisma/seed";
import { saveWeek } from "@/lib/saveWeek";
import { fromYmd } from "@/lib/weeks";

const prisma = new PrismaClient();
afterAll(() => prisma.$disconnect());

describe("seed", () => {
  it("passes section 12.2 checks and is idempotent", async () => {
    expect(await verifySeed(prisma)).toEqual([]);
    await seed(prisma);
    expect(await verifySeed(prisma)).toEqual([]);
    expect(await prisma.statusEntry.count()).toBe(3150);
  });
  it("the database rejects values outside -1/0/1", async () => {
    const w = await prisma.week.findFirstOrThrow();
    await expect(prisma.statusEntry.create({ data: { weekId: w.id, siteId: "s01", itemId: "t4d", value: 2 } })).rejects.toThrow();
  });
});

describe("saveWeek", () => {
  const today = fromYmd("2026-12-23"); // Wednesday of week 52 (passed explicitly; independent of APP_NOW)
  const base = { inspectorName: "  K. Mensah ", visits: [] };

  it("creates a new week, sets inspector on touched sites, records a SaveEvent", async () => {
    const r = await saveWeek(prisma, "2026-12-21", {
      ...base, baseUpdatedAt: null,
      cells: [{ siteId: "s03", itemId: "cmp", value: -1 }, { siteId: "s03", itemId: "imsi", value: 0 }, { siteId: "s04", itemId: "t4d", value: 1 }],
      visits: [{ siteId: "s05", visitDay: 2, note: "Gate locked." }],
    }, today);
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(r.cabinsChanged).toBe(3);
    const week = await prisma.week.findUniqueOrThrow({ where: { weekStart: fromYmd("2026-12-21") }, include: { visits: true, saves: true, entries: true } });
    expect(week.entries).toHaveLength(3);
    expect(week.visits.map((v) => [v.siteId, v.inspectorName, v.visitDay]).sort()).toEqual([
      ["s03", "K. Mensah", 3], ["s04", "K. Mensah", 3], ["s05", "K. Mensah", 2],
    ]);
    expect(JSON.parse(week.saves[0].summary)).toMatchObject({ set1: 1, setMinus1: 1, set0: 1, cleared: 0 });

    // Second save: null deletes; stale base returns conflict.
    const r2 = await saveWeek(prisma, "2026-12-21", { ...base, inspectorName: "A. Owusu", baseUpdatedAt: r.updatedAt, cells: [{ siteId: "s03", itemId: "imsi", value: null }] }, today);
    expect(r2.status).toBe("ok");
    expect(await prisma.statusEntry.count({ where: { weekId: week.id } })).toBe(2);
    const v = await prisma.siteVisit.findUniqueOrThrow({ where: { weekId_siteId: { weekId: week.id, siteId: "s03" } } });
    expect(v.inspectorName).toBe("A. Owusu");
    expect(JSON.parse((await prisma.saveEvent.findFirstOrThrow({ where: { inspectorName: "A. Owusu" } })).summary).cleared).toBe(1);

    const stale = await saveWeek(prisma, "2026-12-21", { ...base, baseUpdatedAt: r.updatedAt, cells: [] }, today);
    expect(stale.status).toBe("conflict");
    const dup = await saveWeek(prisma, "2026-12-21", { ...base, baseUpdatedAt: null, cells: [] }, today);
    expect(dup.status).toBe("conflict");
  });

  it("refuses future weeks", async () => {
    const r = await saveWeek(prisma, "2026-12-28", { ...base, baseUpdatedAt: null, cells: [] }, today);
    expect(r.status).toBe("future");
  });
});

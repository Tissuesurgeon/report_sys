import "../lib/tz";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { fromYmd, isoWeekOf, weekEndOf } from "../lib/weeks";
import { verifySeed } from "./verify";

const dir = path.join(__dirname, "seed-data");
const load = <T>(f: string): T => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));

type Cmd = { id: string; name: string; sortOrder: number };
type SiteRow = { id: string; sortOrder: number; commandId: string; name: string; cabinNo: string; serialNo: string | null };
type Item = { id: string; shortLabel: string; name: string; tilePosition: number; expectedQty: number };
type WeekRow = { weekStart: string; weekEnd: string; isoWeek: number; sourceSheet: string; sourceDate: string; statusKey: string };

export async function seed(prisma: PrismaClient) {
  const commands = load<Cmd[]>("commands.json");
  const sites = load<SiteRow[]>("sites.json");
  const items = load<Item[]>("equipment.json");
  const weeks = load<WeekRow[]>("weeks.json");
  const [header, ...rows] = fs.readFileSync(path.join(dir, "statuses.csv"), "utf8").trim().split("\n");
  const itemCols = header.split(",").slice(2);

  for (const c of commands) await prisma.command.upsert({ where: { id: c.id }, create: c, update: c });
  for (const s of sites) await prisma.site.upsert({ where: { id: s.id }, create: { ...s, active: true }, update: { ...s, active: true } });
  for (const i of items) await prisma.equipmentItem.upsert({ where: { id: i.id }, create: { ...i, active: true }, update: { ...i, active: true } });

  for (const w of weeks) {
    const weekStart = fromYmd(w.weekStart);
    const { isoYear, isoWeek } = isoWeekOf(weekStart);
    if (isoWeek !== w.isoWeek) throw new Error(`ISO week mismatch for ${w.weekStart}`);
    const data = { weekEnd: weekEndOf(weekStart), isoYear, isoWeek, statusKey: "working", source: "import", sourceDate: fromYmd(w.sourceDate) };
    const week = await prisma.week.upsert({ where: { weekStart }, create: { weekStart, ...data }, update: data });

    const entries = rows.filter((r) => r.startsWith(w.weekStart + ",")).flatMap((r) => {
      const [, siteId, ...vals] = r.trim().split(",");
      return vals.map((v, i) => ({ weekId: week.id, siteId, itemId: itemCols[i], value: Number(v) }));
    });
    // Replace this imported week's content wholesale so re-running gives the same result.
    await prisma.$transaction([
      prisma.statusEntry.deleteMany({ where: { weekId: week.id } }),
      prisma.siteVisit.deleteMany({ where: { weekId: week.id } }),
      prisma.saveEvent.deleteMany({ where: { weekId: week.id } }),
      prisma.statusEntry.createMany({ data: entries }),
      prisma.siteVisit.createMany({
        data: [...new Set(entries.map((e) => e.siteId))].map((siteId) => ({ weekId: week.id, siteId, visitDay: null, inspectorName: null })),
      }),
    ]);
  }
}

async function main() {
  const prisma = new PrismaClient();
  try {
    await seed(prisma);
    const failures = await verifySeed(prisma);
    if (failures.length) {
      console.error("Seed verification FAILED:\n - " + failures.join("\n - "));
      process.exitCode = 1;
    } else {
      console.log("Seed OK: 19 commands, 50 cabins, 9 items, 7 imported weeks; section 12.2 checks pass.");
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) main();

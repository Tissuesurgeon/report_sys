import type { PrismaClient } from "@prisma/client";
import { toYmd } from "../lib/weeks";
import { countGrid, itemStats, keepsFailing, type Entry } from "../lib/stats";
import type { Value } from "../lib/keys";

const EXPECTED_TOTALS: Record<string, [number, number, number]> = {
  "2026-11-02": [408, 41, 1],
  "2026-11-09": [407, 42, 1],
  "2026-11-16": [403, 46, 1],
  "2026-11-23": [407, 42, 1],
  "2026-11-30": [408, 41, 1],
  "2026-12-07": [408, 41, 1],
  "2026-12-14": [408, 41, 1],
};

/** Section 12.2 checks against the imported weeks. Returns failure messages (empty = pass). */
export async function verifySeed(prisma: PrismaClient): Promise<string[]> {
  const fail: string[] = [];
  const check = (ok: boolean, msg: string) => { if (!ok) fail.push(msg); };

  const [commands, sites, items, weeks] = await Promise.all([
    prisma.command.count(),
    prisma.site.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.equipmentItem.findMany({ orderBy: { tilePosition: "asc" } }),
    prisma.week.findMany({ where: { source: "import" }, orderBy: { weekStart: "asc" }, include: { entries: true } }),
  ]);
  check(commands === 19, `expected 19 commands, got ${commands}`);
  check(sites.length >= 50, `expected ≥50 sites, got ${sites.length}`);
  check(items.length >= 9, `expected ≥9 items, got ${items.length}`);
  check(weeks.length === 7, `expected 7 imported weeks, got ${weeks.length}`);

  const seedSites = sites.filter((s) => /^s\d\d$/.test(s.id)).map((s) => s.id);
  const seedItems = ["t4d", "ecl", "tr1", "tr2", "cmp", "rpl", "stl", "imsi", "elec"];
  const byWeek = new Map<string, Entry[]>(
    weeks.map((w) => [toYmd(w.weekStart), w.entries.map((e) => ({ siteId: e.siteId, itemId: e.itemId, value: e.value as Value }))]),
  );

  for (const [ws, [c1, cm1, c0]] of Object.entries(EXPECTED_TOTALS)) {
    const entries = byWeek.get(ws);
    if (!entries) { fail.push(`week ${ws} missing`); continue; }
    const c = countGrid(entries, seedSites, seedItems);
    check(c.c1 === c1 && c.cm1 === cm1 && c.c0 === c0 && c.notSet === 0,
      `week ${ws}: expected ${c1}/${cm1}/${c0}, got ${c.c1}/${c.cm1}/${c.c0} (not set ${c.notSet})`);
  }

  // Faults in week of 2026-11-02
  const w1 = byWeek.get("2026-11-02") ?? [];
  const faults = w1.filter((e) => e.value !== 1).map((e) => `${e.siteId}:${e.itemId}:${e.value}`).sort();
  const expectedFaults = ["s13:stl:-1", "s44:ecl:0"];
  for (const s of ["s19", "s27", "s32", "s37", "s50"]) for (const i of seedItems.slice(1)) expectedFaults.push(`${s}:${i}:-1`);
  expectedFaults.sort();
  check(JSON.stringify(faults) === JSON.stringify(expectedFaults), `week 2026-11-02 faults differ from spec`);

  // % working, week of 2026-11-02
  const st = itemStats(w1, seedSites, seedItems);
  const pct = Object.fromEntries(st.items.map((i) => [i.itemId, Math.round((i.pct ?? -1) * 100)]));
  for (const i of seedItems) {
    const want = i === "t4d" ? 100 : i === "ecl" || i === "stl" ? 88 : 90;
    check(pct[i] === want, `week 2026-11-02 ${i}: expected ${want}%, got ${pct[i]}%`);
  }
  check(st.all.counts.c1 === 408 && st.all.counts.set === 450 && Math.round(st.all.pct! * 100) === 91, `week 2026-11-02 all-equipment % wrong`);

  // Week of 2026-11-16: five sites with all 9 at -1
  const w3 = byWeek.get("2026-11-16") ?? [];
  for (const s of ["s19", "s27", "s32", "s37", "s50"]) {
    const n = w3.filter((e) => e.siteId === s && e.value === -1).length;
    check(n === 9, `week 2026-11-16 ${s}: expected 9 × -1, got ${n}`);
  }

  // Keeps failing as of 2026-12-14 (imported weeks only)
  const kf = keepsFailing([...byWeek].map(([weekStart, entries]) => ({ weekStart, entries })), seedSites, seedItems);
  const got = kf.map((k) => `${k.siteId}:${k.weeks}`).join(",");
  const want = ["s13", "s19", "s27", "s32", "s37", "s44", "s50"].map((s) => `${s}:7`).join(",");
  check(got === want, `keeps failing: expected ${want}, got ${got}`);

  return fail;
}

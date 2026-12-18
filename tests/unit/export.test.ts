import { afterAll, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import "@/lib/tz";
import { prisma } from "@/lib/db";
import { getReportData } from "@/lib/report";
import { buildWorkbook, monthOfRange, periodInfo } from "@/lib/export";

afterAll(() => prisma.$disconnect());

async function roundTrip(from: string, to: string, sheets: ("summary" | "faults" | "grid" | "register")[] = ["summary", "faults", "grid", "register"]) {
  const data = await getReportData(from, to);
  const wb = buildWorkbook(data, { sheets, periodLabel: periodInfo(data.from, data.to).label, generatedAt: new Date(Date.UTC(2026, 11, 16)) });
  const back = new ExcelJS.Workbook();
  await back.xlsx.load(await wb.xlsx.writeBuffer());
  return back;
}
const val = (c: ExcelJS.Cell) => (c.value && typeof c.value === "object" && "result" in c.value ? c.value.result : c.value);

describe("Excel export", () => {
  it("names month and range files", () => {
    expect(monthOfRange("2026-11-02", "2026-11-30")).toBe("2026-11");
    expect(monthOfRange("2026-11-02", "2026-11-23")).toBeNull();
    expect(periodInfo("2026-11-02", "2026-11-30").fileName).toBe("Cabins Occupancy Report 2026-11.xlsx");
    expect(periodInfo("2026-11-02", "2026-11-23").fileName).toBe("Cabins Occupancy Report 2026-11-02 to 2026-11-23.xlsx");
  });

  it("builds Summary, Faults and Grid for 2026-11-02..2026-11-27", async () => {
    const wb = await roundTrip("2026-11-02", "2026-11-27");
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Summary", "Faults", "Grid", "Cabin register"]);

    const s = wb.getWorksheet("Summary")!;
    expect(String(s.getCell("A1").value)).toContain("Cabin occupancy report");
    const rowOf = (ws: ExcelJS.Worksheet, label: string, from = 1) => {
      for (let r = from; r <= ws.rowCount; r++) if (ws.getCell(r, 1).value === label) return r;
      throw new Error(`no row "${label}"`);
    };
    // Key figures
    expect(s.getCell(rowOf(s, "Weeks in this report"), 2).value).toBe(4);
    expect(s.getCell(rowOf(s, "Cabins failing 3+ weeks in a row"), 2).value).toBe(7);
    // % working matrix: one row per item, weeks across, Period last
    const head = rowOf(s, "Equipment");
    expect(s.getRow(head).values).toEqual([, "Equipment", "Wk 45 · 2–6 Nov", "Wk 46 · 9–13 Nov", "Wk 47 · 16–20 Nov", "Wk 48 · 23–27 Nov", "Period"]);
    const ecl = rowOf(s, "Eclipse Camera (Infiniti-Optics) or Axis Camera", head);
    expect(s.getCell(ecl, 2).value).toBeCloseTo(0.88, 5);
    expect(s.getCell(ecl, 2).numFmt).toBe("0%");
    expect((s.getCell(ecl, 2).fill as ExcelJS.FillPattern).fgColor?.argb).toBe("FFFFEB9C"); // 88% → amber band
    expect(s.getCell(head + 1, 2).value).toBe(1); // Terra 4D week 1
    const all = rowOf(s, "All equipment", head);
    expect(s.getCell(all, 2).value).toBeCloseTo(408 / 450, 5);
    // Weekly totals
    const wk = rowOf(s, "Week");
    expect(s.getRow(wk).values).toEqual([, "Week", "Cabins checked", "Working (1)", "Not working (-1)", "Repairs (0)", "Not set", "% working", "Week start"]);
    expect([2, 3, 4, 5, 6].map((c) => s.getCell(wk + 1, c).value)).toEqual(["50 / 50", 408, 41, 1, 0]);
    // Repeat failures
    const kf = rowOf(s, "Site");
    expect(s.getCell(kf + 1, 1).value).toBe("Pulimakom Point 2");
    expect(s.getCell(kf + 2, 5).value).toBe("All equipment"); // Pagnatik, all 9 failing in week 48
    expect(s.pageSetup.orientation).toBe("landscape");

    const f = wb.getWorksheet("Faults")!;
    expect(f.getRow(3).values).toEqual([, "Week start", "Week", "Visit day", "Operational command", "Site", "Cabin no", "Serial no",
      "Not working (-1)", "Repairs (0)", "Faults", "Inspector", "Note"]);
    expect(f.rowCount - 3).toBe(4 * 7); // one row per faulty cabin per week, 7 cabins a week
    expect(f.getCell("E4").value).toBe("Pulimakom Point 2"); // command order: pulimakom before bunkprugu
    expect(f.getCell("H4").value).toBe("Starlink Standard");
    expect((f.getCell("H4").fill as ExcelJS.FillPattern).fgColor?.argb).toBe("FFFFC7CE");
    expect(f.getCell("J4").value).toBe(1);
    expect(f.getCell("K4").value).toBe("—");
    const total = Array.from({ length: f.rowCount - 3 }, (_, k) => Number(f.getCell(k + 4, 10).value)).reduce((a, b) => a + b, 0);
    expect(total).toBe(42 + 43 + 47 + 43); // all individual faults still accounted for

    const g = wb.getWorksheet("Grid")!;
    expect(g.getCell("A1").value).toBe("Operational Command");
    expect(g.getCell("C1").value).toBe("Paga");
    expect(g.getCell("C2").value).toBe("Amuntanga Sirigu Hill");
    expect(g.getCell("C3").value).toBe("41");
    expect(g.getCell("U3").value).toBe("01"); // s19 Pagnatik, leading zero kept
    expect(g.getCell("U4").value).toBe("");
    expect(g.getCell("A5").value).toBe("Week 45");
    expect(g.getCell("B5").value).toBe("Inspected by");
    expect((g.getCell("A6").value as Date).toISOString().slice(0, 10)).toBe("2026-11-02");
    expect(g.getCell("B6").value).toBe("Terra 4D");
    expect(g.getCell("U7").value).toBe(-1); // Pagnatik ECL
    // Trailing columns after 50 sites: C..AZ, then BA..BD
    expect(g.getCell("BA4").value).toBe("Count 1");
    expect(val(g.getCell("BA7"))).toBe(44);
    expect((g.getCell("BD7").value as ExcelJS.CellFormulaValue).formula).toBe('IFERROR(BA7/(BA7+BB7+BC7),"")');
    expect(val(g.getCell("BD7"))).toBeCloseTo(0.88, 5);
    expect(g.views[0]).toMatchObject({ state: "frozen", xSplit: 2, ySplit: 4 });
    const keysRow = g.getColumn(1).values.findIndex((v) => v === "KEYS");
    expect(g.getCell(keysRow + 1, 1).value).toBe("1 = Working");
  });

  it("uses Working labels for every week, December included", async () => {
    const wb = await roundTrip("2026-11-30", "2026-12-18", ["summary", "faults"]);
    const f = wb.getWorksheet("Faults")!;
    expect(f.getCell("H3").value).toBe("Not working (-1)");
    expect(f.getCell("I3").value).toBe("Repairs (0)");
    expect(String(wb.getWorksheet("Summary")!.getCell("A2").value)).toContain("1 = Working, -1 = Not working, 0 = Repairs");
  });
});

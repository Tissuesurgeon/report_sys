import ExcelJS from "exceljs";
import { format } from "date-fns";
import { labelFor, type Value } from "./keys";
import { cabinsChecked, keepsFailing, pctWorking, type Counts } from "./stats";
import type { ReportData } from "./report";
import { fromYmd, monthLabel, shortWeekLabel } from "./weeks";

export type SheetName = "summary" | "faults" | "grid" | "register";

const FILL: Record<string, string> = { "1": "FFC6EFCE", "-1": "FFFFC7CE", "0": "FFFFEB9C" };
const HEADER_FILL = "FF1D2126";
const SECTION_FILL = "FFF2F2F2";
const MUTED = "FF6B6B6B";
const DATE_FMT = "dd mmm yyyy";
const FONT = "Calibri";

/** Excel date for a local yyyy-mm-dd (UTC midnight so the cell shows the same calendar date anywhere). */
function xlDate(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function solid(argb: string): ExcelJS.Fill {
  return { type: "pattern", pattern: "solid", fgColor: { argb } };
}

function fill(v: Value): ExcelJS.Fill {
  return solid(FILL[String(v)]);
}

/** Same bands as the app's heat grid: ≥97% green, ≥90% light green, ≥85% amber, below that red. */
function pctFill(p: number | null): ExcelJS.Fill | undefined {
  if (p === null) return undefined;
  if (p >= 0.97) return solid("FFC6EFCE");
  if (p >= 0.9) return solid("FFE2F0D9");
  if (p >= 0.85) return solid("FFFFEB9C");
  return solid("FFFFC7CE");
}

const thin: Partial<ExcelJS.Border> = { style: "thin", color: { argb: "FFD0D0D0" } };
const box: Partial<ExcelJS.Borders> = { top: thin, left: thin, bottom: thin, right: thin };

function styleHeader(row: ExcelJS.Row, from = 1, to = row.cellCount) {
  row.height = 20;
  for (let c = from; c <= to; c++) {
    const cell = row.getCell(c);
    cell.font = { name: FONT, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = solid(HEADER_FILL);
    cell.alignment = { vertical: "middle", horizontal: c === from ? "left" : "center", wrapText: true };
    cell.border = box;
  }
}

function sectionTitle(ws: ExcelJS.Worksheet, r: number, text: string, note?: string) {
  const cell = ws.getCell(r, 1);
  cell.value = text;
  cell.font = { name: FONT, bold: true, size: 13 };
  if (note) {
    ws.getCell(r + 1, 1).value = note;
    ws.getCell(r + 1, 1).font = { name: FONT, italic: true, size: 9, color: { argb: MUTED } };
  }
}

function landscape(ws: ExcelJS.Worksheet, opts: { fitPagesWide?: number; fitPagesHigh?: number; titleRows?: string; titleCols?: string } = {}) {
  ws.pageSetup = {
    orientation: "landscape",
    paperSize: 9, // A4
    fitToPage: true,
    fitToWidth: opts.fitPagesWide ?? 1,
    fitToHeight: opts.fitPagesHigh ?? 0,
    horizontalCentered: true,
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.25, footer: 0.25 },
    printTitlesRow: opts.titleRows,
    printTitlesColumn: opts.titleCols,
  };
  ws.headerFooter = { oddFooter: `&L&8Cabin occupancy report&R&8Page &P of &N` };
}

function colLetter(n: number): string {
  let s = "";
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

/** The month whose Mondays are exactly from..to, if any ("yyyy-MM"). */
export function monthOfRange(from: string, to: string): string | null {
  const f = fromYmd(from), t = fromYmd(to);
  if (f.getFullYear() !== t.getFullYear() || f.getMonth() !== t.getMonth()) return null;
  if (f.getDate() > 7) return null; // from must be the month's first Monday
  const next = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 7);
  if (next.getMonth() === t.getMonth()) return null; // to must be the month's last Monday
  return format(f, "yyyy-MM");
}

/** "November 2026" for a whole calendar month of weeks, else "2 Nov 2026 to 27 Nov 2026". */
export function periodInfo(from: string, to: string): { label: string; fileName: string } {
  const month = monthOfRange(from, to);
  if (month) return { label: monthLabel(month), fileName: `Cabins Occupancy Report ${month}.xlsx` };
  return {
    label: `${format(fromYmd(from), "d MMM yyyy")} to ${format(fromYmd(to), "d MMM yyyy")}`,
    fileName: `Cabins Occupancy Report ${from} to ${to}.xlsx`,
  };
}

/** "All equipment", "All except Terra 4D", or the list itself. */
export function describeItems(names: string[], allNames: string[]): string {
  if (names.length === 0) return "";
  if (names.length === allNames.length) return "All equipment";
  if (names.length >= allNames.length - 2 && allNames.length > 4) {
    const missing = allNames.filter((n) => !names.includes(n));
    return `All except ${missing.join(", ")}`;
  }
  return names.join(", ");
}

function sumCounts(cs: Counts[]): Counts {
  return cs.reduce((a, c) => ({ c1: a.c1 + c.c1, cm1: a.cm1 + c.cm1, c0: a.c0 + c.c0, notSet: a.notSet + c.notSet, set: a.set + c.set }),
    { c1: 0, cm1: 0, c0: 0, notSet: 0, set: 0 });
}

export function buildWorkbook(data: ReportData, opts: { sheets: SheetName[]; periodLabel: string; generatedAt: Date }): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Cabin Occupancy Manager";
  wb.created = opts.generatedAt;

  if (opts.sheets.includes("summary")) buildSummary(wb, data, opts);
  if (opts.sheets.includes("faults")) buildFaults(wb, data);
  if (opts.sheets.includes("grid")) buildGrid(wb, data);
  if (opts.sheets.includes("register")) buildRegister(wb, data);

  if (wb.worksheets.length === 0) wb.addWorksheet("Summary");
  return wb;
}

/** A one-page management summary: key figures, % working matrix, weekly totals, repeat failures. */
function buildSummary(wb: ExcelJS.Workbook, data: ReportData, opts: { periodLabel: string; generatedAt: Date }) {
  const ws = wb.addWorksheet("Summary", { views: [{ showGridLines: false }], properties: { defaultRowHeight: 18 } });
  const nW = data.weeks.length;
  const activeIds = data.sites.filter((s) => s.active).map((s) => s.id);
  const siteIds = data.sites.map((s) => s.id);
  const itemIds = data.items.map((i) => i.id);
  const lastCol = Math.max(8, nW + 2);

  ws.getColumn(1).width = 44;
  for (let c = 2; c <= lastCol; c++) ws.getColumn(c).width = 14;

  ws.getCell("A1").value = `Cabin occupancy report: ${opts.periodLabel}`;
  ws.getCell("A1").font = { name: FONT, bold: true, size: 18 };
  ws.getCell("A2").value = `Northern border project · generated ${format(opts.generatedAt, "d MMM yyyy, HH:mm")} · status key: 1 = ${labelFor(1)}, -1 = ${labelFor(-1)}, 0 = ${labelFor(0)}`;
  ws.getCell("A2").font = { name: FONT, size: 10, color: { argb: MUTED } };

  // Key figures
  const period = sumCounts(data.weeks.map((w) => w.allCounts));
  const latest = data.weeks[nW - 1];
  const failing = keepsFailing(data.weeks.map((w) => ({ weekStart: w.weekStart, entries: w.entries })), activeIds, itemIds);
  const latestFaultCabins = latest ? data.cabinFaults.filter((f) => f.weekStart === latest.weekStart).length : 0;
  let r = 4;
  sectionTitle(ws, r, "Key figures");
  r += 1;
  const figures: [string, ExcelJS.CellValue, string?][] = [
    ["Weeks in this report", nW],
    ["Active cabins", activeIds.length],
    ["Equipment working, whole period", pctWorking(period) ?? "–", "0%"],
    [`${labelFor(-1)} (-1), all weeks`, period.cm1],
    [`${labelFor(0)} (0), all weeks`, period.c0],
    [latest ? `Cabins with faults, latest week (${shortWeekLabel(fromYmd(latest.weekStart))})` : "Cabins with faults, latest week", latestFaultCabins],
    ["Cabins failing 3+ weeks in a row", failing.length],
  ];
  for (const [label, value, fmt] of figures) {
    const row = ws.getRow(r);
    row.getCell(1).value = label;
    row.getCell(1).font = { name: FONT };
    row.getCell(2).value = value;
    row.getCell(2).font = { name: FONT, bold: true, size: 12 };
    row.getCell(2).alignment = { horizontal: "right" };
    if (fmt) row.getCell(2).numFmt = fmt;
    for (const c of [1, 2]) row.getCell(c).border = { bottom: thin };
    r++;
  }

  // % working matrix: equipment × weeks
  r += 1;
  sectionTitle(ws, r, "% working by equipment", "Working ÷ values recorded. Green ≥ 97% · light green ≥ 90% · amber ≥ 85% · red below 85%.");
  r += 2;
  const head = ws.getRow(r);
  head.getCell(1).value = "Equipment";
  data.weeks.forEach((w, i) => { head.getCell(2 + i).value = shortWeekLabel(fromYmd(w.weekStart)); });
  head.getCell(2 + nW).value = "Period";
  styleHeader(head, 1, 2 + nW);
  head.height = 32;
  r++;
  const pctRow = (label: string, perWeek: (number | null)[], total: number | null, bold = false) => {
    const row = ws.getRow(r);
    row.getCell(1).value = label;
    row.getCell(1).font = { name: FONT, bold };
    row.getCell(1).border = box;
    [...perWeek, total].forEach((p, i) => {
      const cell = row.getCell(2 + i);
      cell.value = p ?? "–";
      cell.numFmt = "0%";
      cell.alignment = { horizontal: "center" };
      cell.font = { name: FONT, bold: bold || i === perWeek.length };
      cell.border = box;
      const f = pctFill(p);
      if (f) cell.fill = f;
    });
    r++;
  };
  for (const it of data.items) {
    const per = data.weeks.map((w) => pctWorking(w.itemCounts.get(it.id)!));
    pctRow(it.name, per, pctWorking(sumCounts(data.weeks.map((w) => w.itemCounts.get(it.id)!))));
  }
  pctRow("All equipment", data.weeks.map((w) => pctWorking(w.allCounts)), pctWorking(period), true);

  // Weekly totals
  r += 1;
  sectionTitle(ws, r, "Weekly totals");
  r += 1;
  const th = ws.getRow(r);
  th.values = ["Week", "Cabins checked", `${labelFor(1)} (1)`, `${labelFor(-1)} (-1)`, `${labelFor(0)} (0)`, "Not set", "% working", "Week start"];
  styleHeader(th, 1, 8);
  r++;
  for (const w of data.weeks) {
    const c = w.allCounts;
    const row = ws.getRow(r);
    row.values = [
      `Week ${w.isoWeek}`, `${cabinsChecked(w.entries.filter((e) => itemIds.includes(e.itemId)), siteIds)} / ${siteIds.length}`,
      c.c1, c.cm1, c.c0, c.notSet, pctWorking(c) ?? "–", xlDate(w.weekStart),
    ];
    for (let i = 1; i <= 8; i++) {
      const cell = row.getCell(i);
      cell.font = { name: FONT };
      cell.border = box;
      if (i > 1) cell.alignment = { horizontal: "center" };
    }
    if (c.cm1) row.getCell(4).fill = fill(-1);
    if (c.c0) row.getCell(5).fill = fill(0);
    row.getCell(7).numFmt = "0%";
    row.getCell(8).numFmt = DATE_FMT;
    r++;
  }

  // Repeat failures
  r += 1;
  sectionTitle(ws, r, "Cabins that keep failing", "Faults in each of the last 3 or more weeks of this period, up to the latest week.");
  r += 2;
  if (failing.length === 0) {
    ws.getCell(r, 1).value = "None. No cabin has faults three weeks running.";
    ws.getCell(r, 1).font = { name: FONT, italic: true };
    r++;
  } else {
    const fh = ws.getRow(r);
    fh.values = ["Site", "Cabin no", "Command", "Weeks", "Failing in the latest week"];
    styleHeader(fh, 1, 5);
    ws.mergeCells(r, 5, r, lastCol);
    r++;
    const siteById = new Map(data.sites.map((s) => [s.id, s]));
    const itemName = new Map(data.items.map((i) => [i.id, i.name]));
    const allNames = data.items.map((i) => i.name);
    for (const f of failing) {
      const s = siteById.get(f.siteId)!;
      const row = ws.getRow(r);
      row.values = [s.name, s.cabinNo, s.commandName, f.weeks, describeItems(f.itemIds.map((id) => itemName.get(id)!), allNames)];
      ws.mergeCells(r, 5, r, lastCol);
      for (let i = 1; i <= 5; i++) { row.getCell(i).font = { name: FONT }; row.getCell(i).border = box; }
      row.getCell(2).alignment = { horizontal: "center" };
      row.getCell(4).alignment = { horizontal: "center" };
      row.getCell(4).font = { name: FONT, bold: true, color: { argb: "FF9C0006" } };
      r++;
    }
  }

  landscape(ws, { fitPagesHigh: 1 });
}

/** One row per cabin per week with faults: which items are not working and which are in repairs. */
function buildFaults(wb: ExcelJS.Workbook, data: ReportData) {
  const ws = wb.addWorksheet("Faults", { views: [{ state: "frozen", ySplit: 3, showGridLines: false }] });
  const allNames = data.items.map((i) => i.name);
  ws.getCell("A1").value = "Faults by cabin";
  ws.getCell("A1").font = { name: FONT, bold: true, size: 14 };
  ws.getCell("A2").value = `${data.cabinFaults.length} cabin-weeks with at least one fault. ${labelFor(-1)} = -1, ${labelFor(0)} = 0.`;
  ws.getCell("A2").font = { name: FONT, size: 10, color: { argb: MUTED } };

  const headers = ["Week start", "Week", "Visit day", "Operational command", "Site", "Cabin no", "Serial no", `${labelFor(-1)} (-1)`, `${labelFor(0)} (0)`, "Faults", "Inspector", "Note"];
  const header = ws.getRow(3);
  header.values = headers;
  styleHeader(header, 1, headers.length);
  header.height = 22;

  const isoByWeek = new Map(data.weeks.map((w) => [w.weekStart, w.isoWeek]));
  let prevWeek = "";
  data.cabinFaults.forEach((f, i) => {
    const r = i + 4;
    const row = ws.getRow(r);
    row.values = [
      xlDate(f.weekStart), isoByWeek.get(f.weekStart) ?? "", f.visitDay, f.command, f.site, f.cabinNo, f.serialNo ?? "",
      describeItems(f.notWorking, allNames), describeItems(f.repairs, allNames), f.notWorking.length + f.repairs.length,
      f.inspector, f.note,
    ];
    for (let c = 1; c <= headers.length; c++) {
      const cell = row.getCell(c);
      cell.font = { name: FONT };
      cell.border = box;
      cell.alignment = { vertical: "top", wrapText: c === 8 || c === 9 || c === 12, horizontal: [2, 6, 10].includes(c) ? "center" : "left" };
    }
    row.getCell(1).numFmt = DATE_FMT;
    if (f.notWorking.length) row.getCell(8).fill = fill(-1);
    if (f.repairs.length) row.getCell(9).fill = fill(0);
    row.getCell(10).font = { name: FONT, bold: true };
    // A medium rule where a new week starts makes the weeks easy to tell apart.
    if (prevWeek && prevWeek !== f.weekStart) {
      for (let c = 1; c <= headers.length; c++) ws.getCell(r - 1, c).border = { ...box, bottom: { style: "medium" } };
    }
    prevWeek = f.weekStart;
  });
  if (data.cabinFaults.length === 0) {
    ws.getCell(4, 1).value = "No faults recorded in this period.";
    ws.getCell(4, 1).font = { name: FONT, italic: true };
  }

  ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: Math.max(3, data.cabinFaults.length + 3), column: headers.length } };
  [12, 7, 11, 20, 24, 9, 10, 34, 34, 8, 16, 30].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  ws.getColumn(6).numFmt = "@";
  ws.getColumn(7).numFmt = "@";
  landscape(ws, { titleRows: "3:3" });
}

/** The original workbook layout: sites as columns, one block of item rows per week. */
function buildGrid(wb: ExcelJS.Workbook, data: ReportData) {
  const ws = wb.addWorksheet("Grid", { views: [{ state: "frozen", xSplit: 2, ySplit: 4 }] });
  const first = 3; // column C
  const last = first + data.sites.length - 1;
  const cCount1 = last + 1, cCountM1 = last + 2, cCount0 = last + 3, cPct = last + 4;
  const L = (n: number) => colLetter(n);

  ws.getCell(1, 1).value = "Operational Command";
  ws.getCell(2, 1).value = "Site Name";
  ws.getCell(3, 1).value = "Cabin No";
  ws.getCell(4, 1).value = "Serial No";
  // Command names merged across their (contiguous) site columns.
  let i = 0;
  while (i < data.sites.length) {
    let j = i;
    while (j + 1 < data.sites.length && data.sites[j + 1].commandId === data.sites[i].commandId) j++;
    ws.getCell(1, first + i).value = data.sites[i].commandName;
    if (j > i) ws.mergeCells(1, first + i, 1, first + j);
    i = j + 1;
  }
  data.sites.forEach((s, k) => {
    ws.getCell(2, first + k).value = s.name;
    ws.getCell(3, first + k).value = s.cabinNo;
    ws.getCell(4, first + k).value = s.serialNo ?? "";
  });
  ["Count 1", "Count -1", "Count 0", "% working"].forEach((h, k) => { ws.getCell(4, cCount1 + k).value = h; });
  for (let r = 1; r <= 4; r++) styleHeader(ws.getRow(r), 1, cPct);
  for (let r = 1; r <= 4; r++) for (let c = first; c <= cPct; c++) ws.getCell(r, c).alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  ws.getRow(1).height = 30;
  ws.getRow(2).height = 44;

  let r = 5;
  for (const w of data.weeks) {
    const insp = ws.getRow(r);
    insp.getCell(1).value = `Week ${w.isoWeek}`;
    insp.getCell(1).font = { name: FONT, bold: true };
    insp.getCell(2).value = "Inspected by";
    insp.getCell(2).font = { name: FONT, italic: true };
    data.sites.forEach((s, k) => {
      const cell = insp.getCell(first + k);
      cell.value = w.visits.get(s.id)?.inspectorName ?? "";
      cell.alignment = { horizontal: "center" };
      cell.font = { name: FONT, size: 9, color: { argb: MUTED } };
    });
    for (let c = 1; c <= cPct; c++) insp.getCell(c).fill = solid(SECTION_FILL);
    r++;
    const values = new Map(w.entries.map((e) => [`${e.siteId}:${e.itemId}`, e.value]));
    data.items.forEach((it, idx) => {
      const row = ws.getRow(r);
      if (idx === 0) { row.getCell(1).value = xlDate(w.weekStart); row.getCell(1).numFmt = DATE_FMT; }
      row.getCell(2).value = it.name;
      let c1 = 0, cm1 = 0, c0 = 0;
      data.sites.forEach((s, k) => {
        const v = values.get(`${s.id}:${it.id}`);
        const cell = row.getCell(first + k);
        cell.border = box;
        cell.alignment = { horizontal: "center" };
        if (v === undefined) return;
        cell.value = v;
        cell.fill = fill(v);
        if (v === 1) c1++; else if (v === -1) cm1++; else c0++;
      });
      const range = `${L(first)}${r}:${L(last)}${r}`;
      row.getCell(cCount1).value = { formula: `COUNTIF(${range},1)`, result: c1 };
      row.getCell(cCountM1).value = { formula: `COUNTIF(${range},-1)`, result: cm1 };
      row.getCell(cCount0).value = { formula: `COUNTIF(${range},0)`, result: c0 };
      const a = `${L(cCount1)}${r}`, b = `${L(cCountM1)}${r}`, c = `${L(cCount0)}${r}`;
      const set = c1 + cm1 + c0;
      row.getCell(cPct).value = { formula: `IFERROR(${a}/(${a}+${b}+${c}),"")`, result: set ? c1 / set : "" };
      row.getCell(cPct).numFmt = "0%";
      const pf = pctFill(set ? c1 / set : null);
      if (pf) row.getCell(cPct).fill = pf;
      for (let k = cCount1; k <= cPct; k++) { row.getCell(k).alignment = { horizontal: "center" }; row.getCell(k).border = box; }
      r++;
    });
    for (let c = 1; c <= cPct; c++) {
      const cell = ws.getCell(r - 1, c);
      cell.border = { ...(cell.border ?? {}), bottom: { style: "medium" } };
    }
  }

  r += 1;
  ws.getCell(r, 1).value = "KEYS";
  ws.getCell(r, 1).font = { name: FONT, bold: true };
  r++;
  for (const v of [1, -1, 0] as Value[]) {
    ws.getCell(r, 1).value = `${v} = ${labelFor(v)}`;
    ws.getCell(r, 1).fill = fill(v);
    r++;
  }

  ws.getColumn(1).width = 13;
  ws.getColumn(2).width = 44;
  for (let c = first; c <= last; c++) ws.getColumn(c).width = 11;
  for (let c = cCount1; c <= cPct; c++) ws.getColumn(c).width = 10;
  landscape(ws, { fitPagesWide: 3, titleRows: "1:4", titleCols: "A:B" });
}

function buildRegister(wb: ExcelJS.Workbook, data: ReportData) {
  const ws = wb.addWorksheet("Cabin register", { views: [{ state: "frozen", ySplit: 1 }] });
  const header = ws.getRow(1);
  header.values = ["Command", "Site", "Cabin no", "Serial no", "Active"];
  styleHeader(header, 1, 5);
  data.sites.forEach((s, i) => {
    const row = ws.getRow(i + 2);
    row.values = [s.commandName, s.name, s.cabinNo, s.serialNo ?? "", s.active ? "Yes" : "No"];
    for (let c = 1; c <= 5; c++) { row.getCell(c).border = box; row.getCell(c).font = { name: FONT }; }
  });
  ws.getColumn(3).numFmt = "@";
  ws.getColumn(4).numFmt = "@";
  [20, 28, 10, 12, 8].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  ws.pageSetup = { orientation: "portrait", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "1:1" };
}

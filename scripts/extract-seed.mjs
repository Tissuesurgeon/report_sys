// One-off: extract section 10 seed tables from plan.md into prisma/seed-data/
import fs from "node:fs";
const md = fs.readFileSync("plan.md", "utf8");
const section = (start, end) => md.slice(md.indexOf(start), md.indexOf(end));
const rows = (txt) => txt.split("\n").filter((l) => /^\| [a-z0-9-]+ \|/.test(l) && !l.startsWith("| id ") && !l.startsWith("| week_start"))
  .map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
const commands = rows(section("### 10.1", "### 10.2")).map(([id, name, so]) => ({ id, name, sortOrder: +so }));
const sites = rows(section("### 10.2", "### 10.3")).map(([id, so, commandId, name, cabinNo, serialNo]) =>
  ({ id, sortOrder: +so, commandId, name, cabinNo, serialNo: serialNo || null }));
const equipment = rows(section("### 10.3", "### 10.4")).map(([id, shortLabel, name, tp, q]) =>
  ({ id, shortLabel, name, tilePosition: +tp, expectedQty: +q }));
const weeks = section("### 10.4", "### 10.5").split("\n").filter((l) => /^\| 2026-/.test(l))
  .map((l) => l.split("|").slice(1, -1).map((c) => c.trim()))
  .map(([weekStart, weekEnd, isoWeek, sourceSheet, sourceDate, statusKey]) => ({ weekStart, weekEnd, isoWeek: +isoWeek, sourceSheet, sourceDate, statusKey }));
const csv = md.slice(md.indexOf("```csv\n") + 7); const statuses = csv.slice(0, csv.indexOf("```"));
const out = "prisma/seed-data/";
fs.writeFileSync(out + "commands.json", JSON.stringify(commands, null, 2) + "\n");
fs.writeFileSync(out + "sites.json", JSON.stringify(sites, null, 2) + "\n");
fs.writeFileSync(out + "equipment.json", JSON.stringify(equipment, null, 2) + "\n");
fs.writeFileSync(out + "weeks.json", JSON.stringify(weeks, null, 2) + "\n");
fs.writeFileSync(out + "statuses.csv", statuses);
console.log(commands.length, sites.length, equipment.length, weeks.length, statuses.trim().split("\n").length - 1);

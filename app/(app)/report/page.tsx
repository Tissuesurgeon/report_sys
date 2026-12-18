import Link from "next/link";
import { addDays } from "date-fns";
import "@/lib/tz";
import PageHeader from "@/components/PageHeader";
import { CustomRange, Download } from "@/components/ReportControls";
import { now } from "@/lib/clock";
import { prisma } from "@/lib/db";
import { periodInfo } from "@/lib/export";
import { getReportData } from "@/lib/report";
import { formatPct, pctWorking } from "@/lib/stats";
import { currentWeekStart, fromYmd, monthLabel, shortWeekLabel, toYmd, weekMonth } from "@/lib/weeks";

export const dynamic = "force-dynamic";

function monthRange(ym: string): { from: string; to: string } {
  const first = fromYmd(ym + "-01");
  let d = first;
  while (d.getDay() !== 1) d = addDays(d, 1);
  const from = toYmd(d);
  while (addDays(d, 7).getMonth() === first.getMonth()) d = addDays(d, 7);
  return { from, to: toYmd(d) };
}

function tone(p: number | null): string {
  if (p === null) return "bg-top text-mute";
  if (p >= 0.97) return "bg-ok text-[#06170f]";
  if (p >= 0.9) return "bg-ok/45 text-ok-text";
  if (p >= 0.85) return "bg-rep text-rep-ink";
  return "bg-bad text-white";
}

export default async function ReportPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const today = now();
  const current = toYmd(currentWeekStart(today));
  const weekRows = await prisma.week.findMany({ select: { weekStart: true }, orderBy: { weekStart: "desc" } });
  const months = [...new Set(weekRows.map((w) => weekMonth(w.weekStart)))];

  const last4 = { from: toYmd(addDays(fromYmd(current), -21)), to: current };
  let period = sp.period ?? (months[0] ? `m:${months[0]}` : "last4");
  let range: { from: string; to: string };
  if (period.startsWith("m:") && /^\d{4}-\d{2}$/.test(period.slice(2))) range = monthRange(period.slice(2));
  else if (period === "custom" && sp.from && sp.to) range = { from: sp.from, to: sp.to };
  else { period = "last4"; range = last4; }

  let data;
  try {
    data = await getReportData(range.from, range.to);
  } catch {
    data = await getReportData(last4.from, last4.to);
    period = "last4";
  }
  const { label, fileName } = periodInfo(data.from, data.to);
  const chip = (active: boolean) => `btn !min-h-9 ${active ? "!border-lat !text-lat" : ""}`;

  return (
    <>
      <PageHeader title="Report" subtitle={label} />
      <main className="mx-auto max-w-[1600px] px-4 tab:px-6 py-5 flex flex-col gap-5">
        <nav aria-label="Period" className="flex flex-wrap gap-2">
          {months.map((m) => (
            <Link key={m} href={`/report?period=m:${m}`} className={chip(period === `m:${m}`)} aria-current={period === `m:${m}` ? "true" : undefined}>{monthLabel(m)}</Link>
          ))}
          <Link href="/report?period=last4" className={chip(period === "last4")} aria-current={period === "last4" ? "true" : undefined}>Last 4 weeks</Link>
          <CustomRange active={period === "custom"} from={data.from} to={data.to} max={current} />
        </nav>

        <section className="card p-4 overflow-x-auto" aria-labelledby="heat-title">
          <h2 id="heat-title" className="text-[20px] font-bold mb-3">% working by equipment</h2>
          {data.weeks.length === 0 ? (
            <p className="text-mute">No weeks saved in this period.</p>
          ) : (
            <table className="border-separate border-spacing-1 text-sm">
              <thead>
                <tr>
                  <th className="text-left text-mute font-medium pr-3">Equipment</th>
                  {data.weeks.map((w) => (
                    <th key={w.weekStart} scope="col" className="cond text-mute font-medium px-1">{shortWeekLabel(fromYmd(w.weekStart))}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.items.map((it) => (
                  <tr key={it.id}>
                    <th scope="row" className="text-left font-normal pr-3 whitespace-nowrap"><b className="cond mr-2">{it.shortLabel}</b><span className="text-mute">{it.name}</span></th>
                    {data.weeks.map((w) => {
                      const p = pctWorking(w.itemCounts.get(it.id)!);
                      return <td key={w.weekStart} className={`cond text-center font-bold rounded-md min-w-[86px] h-9 ${tone(p)} ${w.weekStart === current ? "opacity-50" : ""}`}>{formatPct(p)}</td>;
                    })}
                  </tr>
                ))}
                <tr>
                  <th scope="row" className="text-left pr-3 cond font-bold">All equipment</th>
                  {data.weeks.map((w) => {
                    const p = pctWorking(w.allCounts);
                    return <td key={w.weekStart} className={`cond text-center font-bold rounded-md h-9 ${tone(p)} ${w.weekStart === current ? "opacity-50" : ""}`}>{formatPct(p)}</td>;
                  })}
                </tr>
              </tbody>
            </table>
          )}
          <p className="text-xs text-mute mt-3">≥97% solid green · ≥90% dark green · ≥85% amber · below that red. The week in progress is faded.</p>
        </section>

        <div className="grid gap-5 lg:grid-cols-[1fr_300px] items-start">
          <section className="card p-4 overflow-x-auto" aria-labelledby="faults-title">
            <h2 id="faults-title" className="text-[20px] font-bold mb-3">Faults <span className="text-mute font-medium">{data.faults.length}</span></h2>
            {data.faults.length === 0 ? <p className="text-mute">No faults in this period.</p> : (
              <table className="w-full text-sm">
                <thead className="text-left text-mute cond">
                  <tr>{["Week", "Day", "Command", "Site", "Cabin", "Equipment", "Status", "Inspector", "Note"].map((h) => <th key={h} className="font-medium py-1.5 pr-3">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.faults.slice(0, 500).map((f, i) => (
                    <tr key={i}>
                      <td className="py-1.5 pr-3 cond whitespace-nowrap">{shortWeekLabel(fromYmd(f.weekStart)).split(" · ")[0]}</td>
                      <td className="pr-3">{f.visitDay.slice(0, 3) || "—"}</td>
                      <td className="pr-3">{f.command}</td>
                      <td className="pr-3">{f.site}</td>
                      <td className="pr-3 cond">{f.cabinNo}</td>
                      <td className="pr-3 text-mute">{f.equipment}</td>
                      <td className="pr-3 whitespace-nowrap"><span className={`pill ${f.value === -1 ? "text-bad-text" : "text-rep-text"}`}>{f.status} {f.value}</span></td>
                      <td className="pr-3">{f.inspector}</td>
                      <td className="text-mute">{f.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {data.faults.length > 500 && <p className="text-sm text-mute mt-2">Showing 500 of {data.faults.length}. The download has them all.</p>}
          </section>
          <Download from={data.from} to={data.to} fileName={fileName} disabled={data.weeks.length === 0} />
        </div>
      </main>
    </>
  );
}

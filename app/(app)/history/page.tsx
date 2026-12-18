import Link from "next/link";
import "@/lib/tz";
import PageHeader from "@/components/PageHeader";
import CopiedNotice from "@/components/CopiedNotice";
import { getHistory } from "@/lib/history";
import { formatPct } from "@/lib/stats";

export const dynamic = "force-dynamic";

const STRIP: Record<string, string> = { "1": "sq v-1", "-1": "sq v--1", "0": "sq v-0", null: "sq v-null" };

export default async function HistoryPage() {
  const h = await getHistory();
  return (
    <>
      <PageHeader title="History" subtitle={`${h.weeks.length} week${h.weeks.length === 1 ? "" : "s"} on file`}
        aside={<div className="text-right"><div className="cond text-[24px] font-bold leading-none">{formatPct(h.averagePct)}</div><div className="text-xs text-mute cond">avg working</div></div>} />
      <main className="mx-auto max-w-[1600px] px-4 tab:px-6 py-5 grid gap-5 lg:grid-cols-[1fr_320px] items-start">
        <div className="flex flex-col gap-3 min-w-0">
          <CopiedNotice lines={h.copiedNotice} />
          {h.weeks.length > 0 && (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-mute">
              <span>Each square is one cabin, in register order, showing its worst status that week:</span>
              <span className="inline-flex items-center gap-1.5"><i className="sq v--1 w-3 h-3 !rounded-[3px]" />-1</span>
              <span className="inline-flex items-center gap-1.5"><i className="sq v-0 w-3 h-3 !rounded-[3px]" />0</span>
              <span className="inline-flex items-center gap-1.5"><i className="sq v-1 w-3 h-3 !rounded-[3px]" />1</span>
              <span className="inline-flex items-center gap-1.5"><i className="sq v-null w-3 h-3 !rounded-[3px]" />not set</span>
            </p>
          )}
          {h.weeks.length === 0 && <div className="card p-6 text-mute">No weeks saved yet. Record one on the <Link href="/" className="text-lat underline">Board</Link>.</div>}
          {h.weeks.map((w) => (
            <article key={w.weekStart} className="card p-4 flex flex-col gap-3" data-testid={`week-${w.weekStart}`}>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="text-[20px] font-bold">{w.title}</h2>
                <span className="text-mute cond text-[16px]">{w.range}</span>
                {w.source === "import" && <span className="pill border border-line text-mute">Imported</span>}
                <span className="ml-auto cond text-[22px] font-bold" title="% working, all equipment">{formatPct(w.pct)}</span>
              </div>
              <div className="flex flex-wrap gap-[3px]" role="img" aria-label={`${w.faultCabins} cabins with faults out of ${h.activeSites}`}>
                {w.strip.map((s) => (
                  <span key={s.siteId} title={`${s.name}: ${s.worst === null ? "not set" : s.worst}`}
                    className={`${STRIP[String(s.worst)]} w-[14px] h-[14px] !rounded-[3px]`} />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className={w.faultCabins ? "text-bad-text" : "text-mute"}>{w.faultCabins} cabin{w.faultCabins === 1 ? "" : "s"} with faults</span>
                <span className="text-mute">·</span>
                <span className="text-mute" data-testid="inspectors">{w.inspectors.length ? w.inspectors.join(", ") : "—"}</span>
                <span className="text-mute">·</span>
                <span className="text-mute">{w.checked}/{h.activeSites} checked</span>
                <Link href={`/week/${w.weekStart}`} className="btn ml-auto">Open</Link>
              </div>
            </article>
          ))}
        </div>
        <aside className="card p-4 lg:sticky lg:top-4" aria-labelledby="failing-title">
          <h2 id="failing-title" className="text-[20px] font-bold">Keeps failing</h2>
          <p className="text-sm text-mute mb-3">Faults in each of the last 3+ weeks on file.</p>
          {h.failing.length === 0 && <p className="text-mute text-sm">Nothing repeating. Good.</p>}
          <ul className="flex flex-col divide-y divide-line">
            {h.failing.map((f) => (
              <li key={f.siteId} className="py-2.5 flex flex-col gap-1">
                <div className="flex items-baseline gap-2">
                  <span className="font-medium">{f.name}</span>
                  <span className="text-mute text-sm cond">#{f.cabinNo}</span>
                  <span className="ml-auto cond text-bad-text font-bold">{f.weeks} wks</span>
                </div>
                <div className="text-xs text-mute">{f.command} · {f.items.join(" ")}</div>
              </li>
            ))}
          </ul>
        </aside>
      </main>
    </>
  );
}

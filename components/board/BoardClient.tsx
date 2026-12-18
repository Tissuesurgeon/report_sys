"use client";
import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, ClipboardCopy, Eraser, MoreVertical, PaintBucket, Trash2 } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import WeekPicker from "@/components/WeekPicker";
import Toast, { type ToastMsg } from "@/components/Toast";
import { ConfirmDialog } from "@/components/Modal";
import { STATUS_LABELS, type MaybeValue } from "@/lib/keys";
import type { CommandDTO, ItemDTO, SiteDTO, WeekDTO } from "@/lib/data";
import { curEntries, draftChanges, draftReducer, getValue, getVisit, initDraft, isDirty } from "@/lib/draft";
import { cabinsChecked, countGrid, type Entry } from "@/lib/stats";
import { confirmLeave, setUnsaved } from "@/lib/unsaved";
import { WEEKDAY_NAMES, WEEKDAY_SHORT } from "@/lib/weeks";
import { Tile } from "./Tile";
import DetailPanel from "./DetailPanel";
import SaveDialog from "./SaveDialog";

type Props = {
  weekStart: string;
  isoWeek: number;
  rangeLabel: string;
  prevWeek: string;
  nextWeek: string;
  currentWeek: string;
  todayYmd: string;
  todayDay: number | null;
  readOnly: boolean;
  prevSavedWeek: string | null;
  commands: CommandDTO[];
  sites: SiteDTO[];
  items: ItemDTO[];
  week: WeekDTO | null;
};

type Confirm = null | "clear" | "delete";

function fromWeek(week: WeekDTO | null) {
  return initDraft(week?.entries ?? [], week?.visits ?? []);
}

export default function BoardClient(p: Props) {
  const router = useRouter();
  const [draft, dispatch] = useReducer(draftReducer, p.week, fromWeek);
  const [baseUpdatedAt, setBaseUpdatedAt] = useState<string | null>(p.week?.updatedAt ?? null);
  const [selected, setSelected] = useState<string | null>(p.sites[0]?.id ?? null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [saving, setSaving] = useState<null | { busy: boolean; error: string | null }>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const notify = useCallback((text: string, tone: "ok" | "bad" = "ok") => setToast({ id: Date.now(), text, tone }), []);

  // When the server sends a newer version (after save/refresh) and nothing is pending, adopt it.
  const dirty = isDirty(draft);
  useEffect(() => {
    if ((p.week?.updatedAt ?? null) !== baseUpdatedAt && !dirty) {
      dispatch({ type: "rebase", init: fromWeek(p.week) });
      setBaseUpdatedAt(p.week?.updatedAt ?? null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.week]);

  // Leave-page warning.
  useEffect(() => {
    setUnsaved(dirty);
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);
  useEffect(() => () => setUnsaved(false), []);

  const siteIds = useMemo(() => p.sites.map((s) => s.id), [p.sites]);
  const itemIds = useMemo(() => p.items.map((i) => i.id), [p.items]);
  const entries = useMemo(() => curEntries(draft), [draft]);
  const counts = useMemo(() => countGrid(entries, siteIds, itemIds), [entries, siteIds, itemIds]);
  const checked = useMemo(() => cabinsChecked(entries.filter((e) => itemIds.includes(e.itemId)), siteIds), [entries, siteIds, itemIds]);
  const labels = STATUS_LABELS;
  const inspectorBySite = useMemo(() => new Map((p.week?.visits ?? []).map((v) => [v.siteId, v.inspectorName])), [p.week]);

  const dayCounts = useMemo(() => {
    const c = [0, 0, 0, 0, 0];
    for (const id of siteIds) { const d = getVisit(draft, id).visitDay; if (d) c[d - 1]++; }
    return c;
  }, [draft, siteIds]);

  const sitesByCommand = useMemo(() => p.commands
    .map((c) => ({ command: c, sites: p.sites.filter((s) => s.commandId === c.id) }))
    .filter((g) => g.sites.length > 0), [p.commands, p.sites]);

  const onCycle = useCallback((siteId: string, itemId: string) => { if (!p.readOnly) dispatch({ type: "cycle", siteId, itemId }); }, [p.readOnly]);
  const onSelect = useCallback((siteId: string) => { setSelected(siteId); setSheetOpen(true); }, []);

  const selIdx = selected ? siteIds.indexOf(selected) : -1;
  const selSite = selIdx >= 0 ? p.sites[selIdx] : null;
  const step = (d: number) => { if (siteIds.length) setSelected(siteIds[(selIdx + d + siteIds.length) % siteIds.length]); };

  function navigate(href: string) {
    if (confirmLeave()) router.push(href);
  }

  async function copyLastWeek() {
    if (!p.prevSavedWeek) { notify("No earlier week to copy from.", "bad"); return; }
    const r = await fetch(`/api/weeks/${p.prevSavedWeek}`);
    if (!r.ok) { notify("Couldn't load last week.", "bad"); return; }
    const w: WeekDTO = await r.json();
    const keep = w.entries.filter((e: Entry) => siteIds.includes(e.siteId) && itemIds.includes(e.itemId));
    dispatch({ type: "replaceValues", entries: keep });
    notify(`Copied ${keep.length} values from week of ${p.prevSavedWeek}. Not saved yet.`);
  }

  async function doDelete() {
    setConfirm(null);
    const r = await fetch(`/api/weeks/${p.weekStart}`, { method: "DELETE" });
    if (!r.ok) { notify("Couldn't delete this week.", "bad"); return; }
    setUnsaved(false);
    dispatch({ type: "rebase", init: fromWeek(null) });
    setBaseUpdatedAt(null);
    notify("Week deleted.");
    router.refresh();
  }

  const changes = useMemo(() => draftChanges(draft), [draft]);
  async function doSave(inspectorName: string) {
    setSaving({ busy: true, error: null });
    try {
      const r = await fetch(`/api/weeks/${p.weekStart}/save`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ inspectorName, baseUpdatedAt, cells: changes.cells, visits: changes.visits }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setSaving({ busy: false, error: r.status === 409 ? "This week changed in another tab. Reload to see the latest." : (j.error ?? "Save failed. Try again.") });
        return;
      }
      // Adopt the draft as the new saved state, then let the server re-render with fresh data.
      dispatch({ type: "rebase", init: { ...draft, base: { ...draft.cur }, baseVisits: { ...draft.visits } } });
      setBaseUpdatedAt(j.updatedAt);
      setUnsaved(false);
      setSaving(null);
      notify(`Week saved: ${j.cabinsChanged} cabin${j.cabinsChanged === 1 ? "" : "s"} by ${j.inspectorName}`);
      router.refresh();
    } catch {
      setSaving({ busy: false, error: "Can't reach the server. Your changes are still here; try again." });
    }
  }

  const total = p.sites.length;
  const ring = total ? checked / total : 0;
  const isCurrent = p.weekStart === p.currentWeek;

  return (
    <>
      <PageHeader
        title={`Week ${p.isoWeek}`}
        subtitle={p.rangeLabel}
        aside={<span className="tab:hidden cond text-[20px] font-bold"><span className="text-lat">{checked}</span>/{total}</span>}
      >
        <div className="mx-auto max-w-[1600px] px-4 tab:px-6 pb-3 flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="flex items-center gap-1.5">
            <button type="button" className="btn !px-2.5" aria-label="Previous week" onClick={() => navigate(`/week/${p.prevWeek}`)}><ChevronLeft size={18} /></button>
            <WeekPicker value={p.weekStart} onPick={(m) => navigate(`/week/${m}`)} label="Pick a week" />
            <button type="button" className="btn !px-2.5" aria-label="Next week" onClick={() => navigate(`/week/${p.nextWeek}`)}><ChevronRight size={18} /></button>
            {!isCurrent && <button type="button" className="btn" onClick={() => navigate(`/week/${p.currentWeek}`)}>This week</button>}
          </div>

          <div className="hidden tab:flex items-center gap-2.5" aria-label={`${checked} of ${total} cabins checked`}>
            <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden>
              <circle cx="20" cy="20" r="16" fill="none" stroke="var(--line)" strokeWidth="5" />
              <circle cx="20" cy="20" r="16" fill="none" stroke="var(--lat)" strokeWidth="5" strokeLinecap="round"
                strokeDasharray={`${ring * 100.53} 100.53`} transform="rotate(-90 20 20)" />
            </svg>
            <span className="cond text-[17px]"><b className="text-[22px]">{checked}/{total}</b> <span className="text-mute">cabins checked</span></span>
          </div>

          <div className="hidden tab:flex gap-1" aria-label="Cabins visited per day">
            {WEEKDAY_SHORT.map((d, i) => {
              const today = p.todayDay === i + 1;
              return (
                <div key={i} title={`${WEEKDAY_NAMES[i]}: ${dayCounts[i]} cabins visited`}
                  className={`flex flex-col items-center justify-center w-10 h-11 rounded-lg border cond ${today ? "border-lat text-lat" : "border-line text-mute"}`}>
                  <span className="text-[12px] leading-none">{d}</span>
                  <span className={`text-[16px] font-bold leading-tight ${today ? "text-lat" : "text-ink"}`}>{dayCounts[i]}</span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-x-3 gap-y-1 cond text-[15px]" data-testid="counts">
            <span className="text-ok-text">{labels[1]} {counts.c1}</span>
            <span className="text-bad-text">{labels[-1]} {counts.cm1}</span>
            <span className="text-rep-text">{labels[0]} {counts.c0}</span>
            <span className="text-mute">Not set {counts.notSet}</span>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <div className="relative">
              <button type="button" className="btn !px-2" aria-label="More actions" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}><MoreVertical size={18} /></button>
              {menuOpen && (
                <div role="menu" className="absolute right-0 mt-2 z-40 card p-1 w-52" onMouseLeave={() => setMenuOpen(false)}>
                  <button role="menuitem" type="button" disabled={!p.week} className="btn btn-danger w-full !justify-start border-0"
                    onClick={() => { setMenuOpen(false); setConfirm("delete"); }}>
                    <Trash2 size={16} />Delete this week
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </PageHeader>

      <main className="mx-auto max-w-[1600px] px-4 tab:px-6 py-4 pb-28 flex gap-5 items-start">
        <div className="flex-1 min-w-0 flex flex-col gap-4">
          {p.readOnly && <div className="card px-4 py-3 text-mute">This is a future week. It&apos;s read-only until it starts.</div>}
          {p.week?.source === "import" && <div className="text-sm text-mute">Imported from the spreadsheet. Inspector shown as “—”.</div>}

          {!p.readOnly && (
            <div className="flex gap-2 max-tab:overflow-x-auto max-tab:-mx-4 max-tab:px-4 tab:flex-wrap" role="toolbar" aria-label="Board tools">
              <button type="button" className="btn" onClick={copyLastWeek} disabled={!p.prevSavedWeek}><ClipboardCopy size={16} />Copy last week</button>
              <button type="button" className="btn" onClick={() => dispatch({ type: "fillBlanks", siteIds, itemIds })}><PaintBucket size={16} />Fill blanks with 1</button>
              <button type="button" className="btn" onClick={() => setConfirm("clear")} disabled={!dirty}><Eraser size={16} />Clear week draft</button>
            </div>
          )}

          {p.sites.length === 0 && (
            <div className="card p-6 text-mute">No active cabins. Add cabins on the <Link className="text-lat underline" href="/sites">Sites</Link> page.</div>
          )}

          <div className="flex flex-wrap gap-3 items-start">
            {sitesByCommand.map(({ command, sites }) => {
              const faults = sites.filter((s) => itemIds.some((it) => { const v = getValue(draft, s.id, it); return v === -1 || v === 0; })).length;
              return (
                <section key={command.id} className="card p-3 flex-auto max-tab:w-full" aria-labelledby={`cmd-${command.id}`}>
                  <div className="flex items-baseline justify-between gap-4 mb-2.5 px-0.5">
                    <h2 id={`cmd-${command.id}`} className="text-[18px] font-bold">{command.name}</h2>
                    <span className={`cond text-[14px] ${faults ? "text-bad-text" : "text-mute"}`}>{faults ? `${faults} with faults` : "all clear"}</span>
                  </div>
                  <div className="grid gap-2 grid-cols-2 tab:grid-cols-[repeat(var(--n),124px)]"
                    style={{ ["--n" as string]: Math.min(sites.length, 4) }}>
                    {sites.map((s) => (
                      <Tile key={s.id} site={s} items={p.items} values={p.items.map((it) => getValue(draft, s.id, it.id))}
                        selected={selected === s.id} readOnly={p.readOnly} onCycle={onCycle} onSelect={onSelect} />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </div>

        {selSite && (
          <aside
            aria-label="Cabin details"
            className={`tab:block tab:w-[260px] tab:shrink-0 tab:sticky tab:top-4 tab:card tab:p-4 tab:max-h-[calc(100dvh-120px)] tab:overflow-auto
              ${sheetOpen ? "anim-sheet max-tab:fixed max-tab:inset-x-0 max-tab:bottom-0 max-tab:z-40 max-tab:max-h-[85dvh] max-tab:overflow-auto max-tab:bg-card max-tab:border-t max-tab:border-line max-tab:rounded-t-[14px] max-tab:p-4 max-tab:pb-8" : "max-tab:hidden"}`}>
            <DetailPanel
              site={selSite}
              command={p.commands.find((c) => c.id === selSite.commandId)}
              items={p.items}
              values={p.items.map((it) => getValue(draft, selSite.id, it.id))}
              visit={getVisit(draft, selSite.id)}
              inspector={p.week?.source === "import" ? "—" : (inspectorBySite.get(selSite.id) ?? null)}
              readOnly={p.readOnly}
              todayDay={p.todayDay}
              onSet={(itemId: string, v: MaybeValue) => dispatch({ type: "set", siteId: selSite.id, itemId, value: v })}
              onCycle={(itemId: string) => onCycle(selSite.id, itemId)}
              onVisitDay={(d) => dispatch({ type: "visitDay", siteId: selSite.id, visitDay: d })}
              onNote={(note) => dispatch({ type: "note", siteId: selSite.id, note })}
              onPrev={() => step(-1)}
              onNext={() => step(1)}
              onClose={() => setSheetOpen(false)}
            />
          </aside>
        )}
        {sheetOpen && <div className="anim-fade tab:hidden fixed inset-0 z-30" style={{ background: "rgba(0,0,0,.6)" }} onClick={() => setSheetOpen(false)} aria-hidden />}
      </main>

      <footer className="fixed inset-x-0 bottom-[56px] tab:bottom-0 z-20 bg-top border-t border-line">
        <div className="mx-auto max-w-[1600px] px-4 tab:px-6 h-[60px] flex items-center gap-4">
          <div className="hidden tab:flex gap-4 cond text-[15px] text-mute">
            <span><i className="sq v-1 inline-block w-3.5 h-3.5 !rounded-[3px] mr-1.5 align-[-2px]" />{labels[1]} 1</span>
            <span><i className="sq v--1 inline-block w-3.5 h-3.5 !rounded-[3px] mr-1.5 align-[-2px]" />{labels[-1]} -1</span>
            <span><i className="sq v-0 inline-block w-3.5 h-3.5 !rounded-[3px] mr-1.5 align-[-2px]" />{labels[0]} 0</span>
          </div>
          <span className={`cond text-[15px] ml-auto ${dirty ? "text-rep-text" : "text-mute"}`} aria-live="polite">
            {dirty ? `Unsaved · ${changes.sitesTouched.length} cabin${changes.sitesTouched.length === 1 ? "" : "s"}` : "All saved"}
          </span>
          <button type="button" className="btn btn-primary" disabled={p.readOnly || !dirty} onClick={() => setSaving({ busy: false, error: null })}>Save week</button>
        </div>
      </footer>

      {saving && (
        <SaveDialog
          weekLabel={`Week ${p.isoWeek} · ${p.rangeLabel}`}
          todayName={p.todayDay ? WEEKDAY_NAMES[p.todayDay - 1] : null}
          cabinsChanged={changes.sitesTouched.length}
          newMinus1={changes.cells.filter((c) => c.value === -1).length}
          new0={changes.cells.filter((c) => c.value === 0).length}
          keyLabels={{ minus1: labels[-1], zero: labels[0] }}
          busy={saving.busy}
          serverError={saving.error}
          onCancel={() => setSaving(null)}
          onSave={doSave}
        />
      )}
      {confirm === "clear" && (
        <ConfirmDialog title="Clear week draft?" body="This discards every unsaved change on this week and goes back to what was last saved."
          confirmLabel="Clear draft" danger onClose={() => setConfirm(null)} onConfirm={() => { dispatch({ type: "reset" }); setConfirm(null); }} />
      )}
      {confirm === "delete" && (
        <ConfirmDialog title="Delete this week?" body={<>All statuses, visits and notes for Week {p.isoWeek} ({p.rangeLabel}) will be removed. This can&apos;t be undone.</>}
          confirmLabel="Delete week" danger onClose={() => setConfirm(null)} onConfirm={doDelete} />
      )}
      <Toast toast={toast} onDone={() => setToast(null)} />
    </>
  );
}

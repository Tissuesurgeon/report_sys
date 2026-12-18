/** Board draft state: pure reducer, shared by the Board UI and unit tests. */
import { cycleValue, type MaybeValue, type Value } from "./keys";
import { cellKey, type Entry } from "./stats";

export type VisitDraft = { visitDay: number | null; note: string };
export type DraftState = {
  base: Record<string, Value>;
  cur: Record<string, Value>;
  baseVisits: Record<string, VisitDraft>;
  visits: Record<string, VisitDraft>;
};

export type DraftAction =
  | { type: "cycle"; siteId: string; itemId: string }
  | { type: "set"; siteId: string; itemId: string; value: MaybeValue }
  | { type: "replaceValues"; entries: Entry[] }
  | { type: "fillBlanks"; siteIds: string[]; itemIds: string[] }
  | { type: "reset" }
  | { type: "visitDay"; siteId: string; visitDay: number | null }
  | { type: "note"; siteId: string; note: string }
  | { type: "rebase"; init: DraftState };

const EMPTY_VISIT: VisitDraft = { visitDay: null, note: "" };

export function initDraft(entries: Entry[], visits: { siteId: string; visitDay: number | null; note: string | null }[]): DraftState {
  const base: Record<string, Value> = {};
  for (const e of entries) base[cellKey(e.siteId, e.itemId)] = e.value;
  const baseVisits: Record<string, VisitDraft> = {};
  for (const v of visits) baseVisits[v.siteId] = { visitDay: v.visitDay, note: v.note ?? "" };
  return { base, cur: { ...base }, baseVisits, visits: { ...baseVisits } };
}

function withValue(cur: Record<string, Value>, k: string, v: MaybeValue) {
  const next = { ...cur };
  if (v === null) delete next[k];
  else next[k] = v;
  return next;
}

export function draftReducer(s: DraftState, a: DraftAction): DraftState {
  switch (a.type) {
    case "cycle": {
      const k = cellKey(a.siteId, a.itemId);
      return { ...s, cur: withValue(s.cur, k, cycleValue(s.cur[k] ?? null)) };
    }
    case "set":
      return { ...s, cur: withValue(s.cur, cellKey(a.siteId, a.itemId), a.value) };
    case "replaceValues": {
      const cur: Record<string, Value> = {};
      for (const e of a.entries) cur[cellKey(e.siteId, e.itemId)] = e.value;
      return { ...s, cur };
    }
    case "fillBlanks": {
      const cur = { ...s.cur };
      for (const site of a.siteIds) for (const item of a.itemIds) {
        const k = cellKey(site, item);
        if (cur[k] === undefined) cur[k] = 1;
      }
      return { ...s, cur };
    }
    case "reset":
      return { ...s, cur: { ...s.base }, visits: { ...s.baseVisits } };
    case "visitDay":
      return { ...s, visits: { ...s.visits, [a.siteId]: { ...(s.visits[a.siteId] ?? EMPTY_VISIT), visitDay: a.visitDay } } };
    case "note":
      return { ...s, visits: { ...s.visits, [a.siteId]: { ...(s.visits[a.siteId] ?? EMPTY_VISIT), note: a.note.slice(0, 500) } } };
    case "rebase":
      return a.init;
  }
}

export function getValue(s: DraftState, siteId: string, itemId: string): MaybeValue {
  return s.cur[cellKey(siteId, itemId)] ?? null;
}

export function getVisit(s: DraftState, siteId: string): VisitDraft {
  return s.visits[siteId] ?? EMPTY_VISIT;
}

export type DraftChanges = {
  cells: { siteId: string; itemId: string; value: MaybeValue }[];
  visits: { siteId: string; visitDay: number | null; note: string | null }[];
  sitesTouched: string[];
};

export function draftChanges(s: DraftState): DraftChanges {
  const keys = new Set([...Object.keys(s.base), ...Object.keys(s.cur)]);
  const cells: DraftChanges["cells"] = [];
  for (const k of keys) {
    const before = s.base[k] ?? null;
    const after = s.cur[k] ?? null;
    if (before !== after) {
      const [siteId, itemId] = k.split(":");
      cells.push({ siteId, itemId, value: after });
    }
  }
  const visits: DraftChanges["visits"] = [];
  for (const siteId of new Set([...Object.keys(s.baseVisits), ...Object.keys(s.visits)])) {
    const b = s.baseVisits[siteId] ?? EMPTY_VISIT;
    const c = s.visits[siteId] ?? EMPTY_VISIT;
    if (b.visitDay !== c.visitDay || b.note !== c.note) visits.push({ siteId, visitDay: c.visitDay, note: c.note.trim() || null });
  }
  const sitesTouched = [...new Set([...cells.map((c) => c.siteId), ...visits.map((v) => v.siteId)])];
  return { cells, visits, sitesTouched };
}

export function isDirty(s: DraftState): boolean {
  const c = draftChanges(s);
  return c.cells.length > 0 || c.visits.length > 0;
}

export function curEntries(s: DraftState): Entry[] {
  return Object.entries(s.cur).map(([k, value]) => {
    const [siteId, itemId] = k.split(":");
    return { siteId, itemId, value };
  });
}

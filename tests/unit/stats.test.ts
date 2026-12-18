import { describe, expect, it } from "vitest";
import { cycleValue } from "@/lib/keys";
import { cabinsChecked, countGrid, formatPct, keepsFailing, pctWorking, worstValue, type Entry } from "@/lib/stats";
import { draftChanges, draftReducer, initDraft, isDirty } from "@/lib/draft";

describe("value cycle", () => {
  it("null → 1 → -1 → 0 → null", () => {
    expect(cycleValue(null)).toBe(1);
    expect(cycleValue(1)).toBe(-1);
    expect(cycleValue(-1)).toBe(0);
    expect(cycleValue(0)).toBeNull();
  });
});

describe("stats", () => {
  const e = (siteId: string, itemId: string, value: 1 | -1 | 0): Entry => ({ siteId, itemId, value });
  it("% working ignores not-set and returns null when nothing set", () => {
    const c = countGrid([e("a", "x", 1), e("b", "x", -1)], ["a", "b", "c"], ["x"]);
    expect(c).toMatchObject({ c1: 1, cm1: 1, c0: 0, set: 2, notSet: 1 });
    expect(pctWorking(c)).toBe(0.5);
    expect(pctWorking(countGrid([], ["a"], ["x"]))).toBeNull();
    expect(formatPct(null)).toBe("–");
  });
  it("ignores sites outside the given list (inactive)", () => {
    expect(countGrid([e("gone", "x", -1)], ["a"], ["x"]).set).toBe(0);
    expect(cabinsChecked([e("a", "x", 1), e("gone", "x", 1)], ["a", "b"])).toBe(1);
  });
  it("worst value: -1 > 0 > 1 > not set", () => {
    expect(worstValue([1, 0, -1])).toBe(-1);
    expect(worstValue([1, 0])).toBe(0);
    expect(worstValue([null, 1])).toBe(1);
    expect(worstValue([])).toBeNull();
  });
  it("keeps failing needs 3+ consecutive weeks up to the newest", () => {
    const w = (ws: string, entries: Entry[]) => ({ weekStart: ws, entries });
    const weeks = [
      w("2026-11-02", [e("a", "x", -1), e("b", "x", 0)]),
      w("2026-11-09", [e("a", "x", -1), e("b", "x", 0)]),
      w("2026-11-16", [e("a", "x", 0), e("b", "x", 1)]),
      w("2026-11-23", [e("a", "y", -1), e("b", "x", 0)]),
    ];
    expect(keepsFailing(weeks, ["a", "b"], ["x", "y"])).toEqual([{ siteId: "a", weeks: 4, itemIds: ["y"] }]);
  });
});

describe("draft", () => {
  it("tracks changes against the saved base", () => {
    let s = initDraft([{ siteId: "s1", itemId: "x", value: 1 }], []);
    expect(isDirty(s)).toBe(false);
    s = draftReducer(s, { type: "cycle", siteId: "s1", itemId: "x" }); // 1 → -1
    s = draftReducer(s, { type: "cycle", siteId: "s2", itemId: "x" }); // null → 1
    s = draftReducer(s, { type: "note", siteId: "s3", note: "No power" });
    const c = draftChanges(s);
    expect(c.cells).toEqual(expect.arrayContaining([{ siteId: "s1", itemId: "x", value: -1 }, { siteId: "s2", itemId: "x", value: 1 }]));
    expect(c.sitesTouched.sort()).toEqual(["s1", "s2", "s3"]);
    s = draftReducer(s, { type: "reset" });
    expect(isDirty(s)).toBe(false);
  });
  it("copy replaces values; clearing a saved value sends null", () => {
    let s = initDraft([{ siteId: "s1", itemId: "x", value: 1 }], []);
    s = draftReducer(s, { type: "replaceValues", entries: [{ siteId: "s2", itemId: "x", value: 0 }] });
    expect(draftChanges(s).cells).toEqual(expect.arrayContaining([{ siteId: "s1", itemId: "x", value: null }, { siteId: "s2", itemId: "x", value: 0 }]));
  });
  it("fill blanks sets only unset cells to 1", () => {
    let s = initDraft([{ siteId: "s1", itemId: "x", value: -1 }], []);
    s = draftReducer(s, { type: "fillBlanks", siteIds: ["s1", "s2"], itemIds: ["x"] });
    expect(s.cur).toEqual({ "s1:x": -1, "s2:x": 1 });
  });
});

import { registerWarnings, warningSummary } from "@/lib/warnings";
describe("register warnings", () => {
  it("flags missing serials and shared cabin/serial against the first site", () => {
    const s = (id: string, name: string, cabinNo: string, serialNo: string | null, active = true) => ({ id, name, cabinNo, serialNo, active });
    const w = registerWarnings([
      s("s19", "Pagnatik", "01", null),
      s("s48", "Namoo Border Post", "40", "230092"),
      s("s49", "Vuvuu", "40", "230092"),
      s("s50", "Tagayili", "40", "230092"),
      s("x", "Old", "40", "230092", false),
    ]);
    expect(w.get("s19")?.map((x) => x.text)).toEqual(["no serial"]);
    expect(w.get("s49")?.map((x) => x.text)).toEqual(["same cabin & serial as Namoo Border Post"]);
    expect(w.get("s48")?.map((x) => x.text)).toEqual(["cabin & serial shared"]);
    expect(w.has("x")).toBe(false);
    expect(warningSummary(w)).toEqual(["1 cabin has no serial number", "3 cabins share a cabin number", "3 cabins share a serial number"]);
  });
});

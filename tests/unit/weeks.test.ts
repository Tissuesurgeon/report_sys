import { describe, expect, it } from "vitest";
import { fromYmd, isFutureWeek, isoWeekOf, parseWeekParam, shortWeekLabel, toYmd, weekMonth, weekRangeLabel, weekStartOf, WeekendError, weekdayInWeek } from "@/lib/weeks";

describe("weeks", () => {
  it("weekStartOf maps a weekday to its Monday", () => {
    expect(toYmd(weekStartOf(fromYmd("2026-11-03")))).toBe("2026-11-02");
    expect(toYmd(weekStartOf(fromYmd("2026-12-18")))).toBe("2026-12-14");
  });
  it("rejects weekends", () => {
    expect(() => weekStartOf(fromYmd("2026-12-20"))).toThrow(WeekendError);
    expect(() => parseWeekParam("2026-12-19")).toThrow(WeekendError);
  });
  it("ISO weeks", () => {
    expect(isoWeekOf(fromYmd("2026-12-21")).isoWeek).toBe(52);
    expect(isoWeekOf(fromYmd("2026-12-28")).isoWeek).toBe(53);
  });
  it("weekMonth uses the Monday", () => {
    expect(weekMonth(fromYmd("2026-11-30"))).toBe("2026-11");
  });
  it("labels", () => {
    expect(weekRangeLabel(fromYmd("2026-12-21"))).toBe("21 – 25 Dec 2026");
    expect(weekRangeLabel(fromYmd("2026-11-30"))).toBe("30 Nov – 4 Dec 2026");
    expect(shortWeekLabel(fromYmd("2026-12-21"))).toBe("Wk 52 · 21–25 Dec");
  });
  it("future weeks and weekday in week", () => {
    const today = fromYmd("2026-12-16");
    expect(isFutureWeek(fromYmd("2026-12-21"), today)).toBe(true);
    expect(isFutureWeek(fromYmd("2026-12-14"), today)).toBe(false);
    expect(weekdayInWeek(fromYmd("2026-12-14"), today)).toBe(3);
    expect(weekdayInWeek(fromYmd("2026-12-07"), today)).toBeNull();
  });
  it("rejects malformed dates", () => {
    expect(() => parseWeekParam("2026-02-30")).toThrow();
    expect(() => parseWeekParam("nope")).toThrow();
  });
});

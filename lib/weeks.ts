import { addDays, format, getISOWeek, getISOWeekYear, isValid, startOfISOWeek } from "date-fns";

/** Week ids in URLs and API: "yyyy-mm-dd" of the Monday. All math in local time (Africa/Accra, UTC+0). */
export type Ymd = string;

export class WeekendError extends Error {
  constructor(d: Date) {
    super(`${format(d, "yyyy-MM-dd")} is a weekend; weeks run Monday–Friday`);
  }
}

export function toYmd(d: Date): Ymd {
  return format(d, "yyyy-MM-dd");
}

export function fromYmd(s: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error(`Bad date: ${s}`);
  const [y, m, d] = s.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  if (!isValid(date) || date.getMonth() !== m - 1 || date.getDate() !== d) throw new Error(`Bad date: ${s}`);
  return date;
}

export function isWeekend(d: Date): boolean {
  const day = d.getDay();
  return day === 0 || day === 6;
}

/** The Monday of a weekday's week. Weekends are rejected (D3). */
export function weekStartOf(d: Date): Date {
  if (isWeekend(d)) throw new WeekendError(d);
  return startOfISOWeek(d);
}

/** The week the admin is "in" today. On a weekend this is the week that just ended. */
export function currentWeekStart(today: Date): Date {
  return startOfISOWeek(today);
}

export function weekEndOf(weekStart: Date): Date {
  return addDays(weekStart, 4);
}

export function isoWeekOf(d: Date): { isoYear: number; isoWeek: number } {
  return { isoYear: getISOWeekYear(d), isoWeek: getISOWeek(d) };
}

/** A week belongs to the month of its Monday. Returns "yyyy-MM". */
export function weekMonth(weekStart: Date): string {
  return format(weekStart, "yyyy-MM");
}

export function monthLabel(ym: string): string {
  return format(fromYmd(ym + "-01"), "MMMM yyyy");
}

/** "21 – 25 Dec 2026" or "30 Nov – 4 Dec 2026" */
export function weekRangeLabel(weekStart: Date): string {
  const end = weekEndOf(weekStart);
  if (weekStart.getMonth() === end.getMonth()) return `${format(weekStart, "d")} – ${format(end, "d MMM yyyy")}`;
  if (weekStart.getFullYear() === end.getFullYear()) return `${format(weekStart, "d MMM")} – ${format(end, "d MMM yyyy")}`;
  return `${format(weekStart, "d MMM yyyy")} – ${format(end, "d MMM yyyy")}`;
}

export function weekTitle(weekStart: Date): string {
  return `Week ${getISOWeek(weekStart)}`;
}

/** "Wk 52 · 21–25 Dec" */
export function shortWeekLabel(weekStart: Date): string {
  const end = weekEndOf(weekStart);
  const range = weekStart.getMonth() === end.getMonth()
    ? `${format(weekStart, "d")}–${format(end, "d MMM")}`
    : `${format(weekStart, "d MMM")}–${format(end, "d MMM")}`;
  return `Wk ${getISOWeek(weekStart)} · ${range}`;
}

/** Parse a URL/API week param. Must be a valid date; any weekday maps to its Monday; weekends throw WeekendError. */
export function parseWeekParam(s: string): Date {
  return weekStartOf(fromYmd(s));
}

export function isFutureWeek(weekStart: Date, today: Date): boolean {
  return weekStart.getTime() > currentWeekStart(today).getTime();
}

/** 1=Mon..5=Fri if `day` falls inside the week, else null. */
export function weekdayInWeek(weekStart: Date, day: Date): number | null {
  const diff = Math.round((new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime() - weekStart.getTime()) / 86400000);
  return diff >= 0 && diff <= 4 ? diff + 1 : null;
}

export const WEEKDAY_SHORT = ["M", "T", "W", "T", "F"] as const;
export const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"] as const;

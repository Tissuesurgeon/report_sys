import "./tz";
import { NextResponse } from "next/server";
import { parseWeekParam, toYmd, WeekendError } from "./weeks";

/** Parse a {start} route param into a Monday ymd, or a 400 response. */
export function weekParam(start: string): { ok: true; ymd: string } | { ok: false; res: NextResponse } {
  try {
    return { ok: true, ymd: toYmd(parseWeekParam(start)) };
  } catch (e) {
    const msg = e instanceof WeekendError ? e.message : "Week must be a date (yyyy-mm-dd)";
    return { ok: false, res: NextResponse.json({ error: msg }, { status: 400 }) };
  }
}

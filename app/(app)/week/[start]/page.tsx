import { redirect } from "next/navigation";
import "@/lib/tz";
import { now } from "@/lib/clock";
import { getRegister, getWeek, prevSavedWeekStart } from "@/lib/data";
import { addDays } from "date-fns";
import { currentWeekStart, fromYmd, isFutureWeek, isWeekend, isoWeekOf, toYmd, weekdayInWeek, weekRangeLabel, weekStartOf } from "@/lib/weeks";
import BoardClient from "@/components/board/BoardClient";

export const dynamic = "force-dynamic";

export default async function WeekPage({ params }: { params: Promise<{ start: string }> }) {
  const { start } = await params;
  let date: Date;
  try {
    date = fromYmd(start);
  } catch {
    redirect("/");
  }
  // Weekends can't be selected: send them to the week that just ended. Other weekdays go to their Monday.
  const monday = isWeekend(date) ? currentWeekStart(date) : weekStartOf(date);
  if (toYmd(monday) !== start) redirect(`/week/${toYmd(monday)}`);

  const today = now();
  const [register, week, prevSaved] = await Promise.all([getRegister(), getWeek(start), prevSavedWeekStart(start)]);

  return (
    <BoardClient
      key={start}
      weekStart={start}
      isoWeek={isoWeekOf(monday).isoWeek}
      rangeLabel={weekRangeLabel(monday)}
      prevWeek={toYmd(addDays(monday, -7))}
      nextWeek={toYmd(addDays(monday, 7))}
      currentWeek={toYmd(currentWeekStart(today))}
      todayYmd={toYmd(today)}
      todayDay={weekdayInWeek(monday, today)}
      readOnly={isFutureWeek(monday, today)}
      prevSavedWeek={prevSaved}
      commands={register.commands}
      sites={register.sites}
      items={register.items}
      week={week}
    />
  );
}

import { redirect } from "next/navigation";
import "@/lib/tz";
import { now } from "@/lib/clock";
import { currentWeekStart, toYmd } from "@/lib/weeks";

export const dynamic = "force-dynamic";

export default function Home() {
  redirect(`/week/${toYmd(currentWeekStart(now()))}`);
}

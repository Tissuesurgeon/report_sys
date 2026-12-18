import { NextResponse } from "next/server";
import { weekParam } from "@/lib/api";
import { getWeek } from "@/lib/data";
import { prisma } from "@/lib/db";
import { fromYmd } from "@/lib/weeks";

export async function GET(_req: Request, ctx: { params: Promise<{ start: string }> }) {
  const w = weekParam((await ctx.params).start);
  if (!w.ok) return w.res;
  const week = await getWeek(w.ymd);
  if (!week) return NextResponse.json({ error: "No data saved for this week" }, { status: 404 });
  return NextResponse.json(week);
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ start: string }> }) {
  const w = weekParam((await ctx.params).start);
  if (!w.ok) return w.res;
  const r = await prisma.week.deleteMany({ where: { weekStart: fromYmd(w.ymd) } });
  if (r.count === 0) return NextResponse.json({ error: "No data saved for this week" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

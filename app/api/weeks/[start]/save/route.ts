import { NextResponse } from "next/server";
import { weekParam } from "@/lib/api";
import { now } from "@/lib/clock";
import { prisma } from "@/lib/db";
import { parseBody } from "@/lib/http";
import { saveWeek } from "@/lib/saveWeek";
import { saveWeekSchema } from "@/lib/validation";

export async function POST(req: Request, ctx: { params: Promise<{ start: string }> }) {
  const w = weekParam((await ctx.params).start);
  if (!w.ok) return w.res;
  const body = await parseBody(req, saveWeekSchema);
  if (!body.ok) return body.res;
  const r = await saveWeek(prisma, w.ymd, body.data, now());
  switch (r.status) {
    case "ok": return NextResponse.json(r);
    case "conflict": return NextResponse.json({ error: "This week changed in another tab. Reload to see the latest." }, { status: 409 });
    case "future": return NextResponse.json({ error: "Future weeks can't be saved." }, { status: 400 });
    case "invalid": return NextResponse.json({ error: r.message }, { status: 400 });
  }
}

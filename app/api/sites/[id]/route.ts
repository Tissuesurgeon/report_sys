import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseBody } from "@/lib/http";
import { sitePatchSchema } from "@/lib/validation";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await parseBody(req, sitePatchSchema);
  if (!body.ok) return body.res;
  const site = await prisma.site.findUnique({ where: { id } });
  if (!site) return NextResponse.json({ error: "Site not found" }, { status: 404 });
  const d = body.data;
  const data: Record<string, unknown> = {};
  if (d.name !== undefined) data.name = d.name;
  if (d.cabinNo !== undefined) data.cabinNo = d.cabinNo;
  if (d.serialNo !== undefined) data.serialNo = d.serialNo?.trim() || null;
  if (d.active !== undefined) data.active = d.active;
  if (d.sortOrder !== undefined) data.sortOrder = d.sortOrder;
  if (d.commandId !== undefined && d.commandId !== site.commandId) {
    if (!(await prisma.command.findUnique({ where: { id: d.commandId } }))) return NextResponse.json({ error: "Unknown command" }, { status: 400 });
    data.commandId = d.commandId;
    const max = await prisma.site.aggregate({ _max: { sortOrder: true } });
    data.sortOrder = (max._max.sortOrder ?? 0) + 1; // moves to the end of its new command
  }
  const updated = await prisma.site.update({ where: { id }, data });
  return NextResponse.json(updated);
}

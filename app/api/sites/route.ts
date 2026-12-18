import { NextResponse } from "next/server";
import { getRegister } from "@/lib/data";
import { prisma } from "@/lib/db";
import { parseBody } from "@/lib/http";
import { orderSchema, siteCreateSchema } from "@/lib/validation";

export async function GET() {
  return NextResponse.json(await getRegister({ includeInactive: true }));
}

export async function POST(req: Request) {
  const body = await parseBody(req, siteCreateSchema);
  if (!body.ok) return body.res;
  const { commandId, name, cabinNo, serialNo } = body.data;
  if (!(await prisma.command.findUnique({ where: { id: commandId } }))) return NextResponse.json({ error: "Unknown command" }, { status: 400 });
  const max = await prisma.site.aggregate({ _max: { sortOrder: true } });
  const site = await prisma.site.create({
    data: { id: `site_${crypto.randomUUID().slice(0, 8)}`, commandId, name, cabinNo, serialNo: serialNo?.trim() || null, sortOrder: (max._max.sortOrder ?? 0) + 1 },
  });
  return NextResponse.json(site, { status: 201 });
}

/** Reorder: body {order: siteIds[]}; sortOrder becomes the position in the list. */
export async function PATCH(req: Request) {
  const body = await parseBody(req, orderSchema);
  if (!body.ok) return body.res;
  const ids = body.data.order;
  if ((await prisma.site.count({ where: { id: { in: ids } } })) !== new Set(ids).size) return NextResponse.json({ error: "Unknown site in order" }, { status: 400 });
  if ((await prisma.site.count()) !== ids.length) return NextResponse.json({ error: "Order must list every site" }, { status: 400 });
  await prisma.$transaction(ids.map((id, i) => prisma.site.update({ where: { id }, data: { sortOrder: i + 1 } })));
  return NextResponse.json({ ok: true });
}

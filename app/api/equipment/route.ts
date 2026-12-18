import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseBody } from "@/lib/http";
import { uniqueSlug } from "@/lib/slug";
import { equipmentCreateSchema, equipmentPatchSchema } from "@/lib/validation";

export async function GET() {
  return NextResponse.json(await prisma.equipmentItem.findMany({ orderBy: { tilePosition: "asc" } }));
}

export async function POST(req: Request) {
  const body = await parseBody(req, equipmentCreateSchema);
  if (!body.ok) return body.res;
  const all = await prisma.equipmentItem.findMany();
  const item = await prisma.equipmentItem.create({
    data: {
      id: uniqueSlug(body.data.shortLabel, new Set(all.map((i) => i.id))),
      name: body.data.name, shortLabel: body.data.shortLabel.toUpperCase(),
      tilePosition: Math.max(0, ...all.map((i) => i.tilePosition)) + 1,
    },
  });
  return NextResponse.json(item, { status: 201 });
}

/** {order: ids[]} sets tilePosition (also the export row order); {id, name?, shortLabel?, active?} edits one item. */
export async function PATCH(req: Request) {
  const body = await parseBody(req, equipmentPatchSchema);
  if (!body.ok) return body.res;
  if ("order" in body.data) {
    const ids = body.data.order;
    if ((await prisma.equipmentItem.count()) !== ids.length || (await prisma.equipmentItem.count({ where: { id: { in: ids } } })) !== new Set(ids).size)
      return NextResponse.json({ error: "Order must list every item once" }, { status: 400 });
    await prisma.$transaction(ids.map((id, i) => prisma.equipmentItem.update({ where: { id }, data: { tilePosition: i + 1 } })));
    return NextResponse.json({ ok: true });
  }
  const { id, ...rest } = body.data;
  if (rest.shortLabel) rest.shortLabel = rest.shortLabel.toUpperCase();
  const r = await prisma.equipmentItem.updateMany({ where: { id }, data: rest });
  if (!r.count) return NextResponse.json({ error: "Item not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

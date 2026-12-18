import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseBody } from "@/lib/http";
import { uniqueSlug } from "@/lib/slug";
import { commandCreateSchema, commandPatchSchema } from "@/lib/validation";

export async function GET() {
  return NextResponse.json(await prisma.command.findMany({ orderBy: { sortOrder: "asc" } }));
}

export async function POST(req: Request) {
  const body = await parseBody(req, commandCreateSchema);
  if (!body.ok) return body.res;
  const all = await prisma.command.findMany();
  if (all.some((c) => c.name.toLowerCase() === body.data.name.toLowerCase())) return NextResponse.json({ error: "A command with that name exists" }, { status: 409 });
  const cmd = await prisma.command.create({
    data: { id: uniqueSlug(body.data.name, new Set(all.map((c) => c.id))), name: body.data.name, sortOrder: Math.max(0, ...all.map((c) => c.sortOrder)) + 1 },
  });
  return NextResponse.json(cmd, { status: 201 });
}

/** {order: ids[]} reorders; {id, name} renames. */
export async function PATCH(req: Request) {
  const body = await parseBody(req, commandPatchSchema);
  if (!body.ok) return body.res;
  if ("order" in body.data) {
    const ids = body.data.order;
    if ((await prisma.command.count()) !== ids.length || (await prisma.command.count({ where: { id: { in: ids } } })) !== new Set(ids).size)
      return NextResponse.json({ error: "Order must list every command once" }, { status: 400 });
    await prisma.$transaction(ids.map((id, i) => prisma.command.update({ where: { id }, data: { sortOrder: i + 1 } })));
    return NextResponse.json({ ok: true });
  }
  const { id, name } = body.data;
  const clash = await prisma.command.findFirst({ where: { name, NOT: { id } } });
  if (clash) return NextResponse.json({ error: "A command with that name exists" }, { status: 409 });
  const r = await prisma.command.updateMany({ where: { id }, data: { name } });
  if (!r.count) return NextResponse.json({ error: "Command not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

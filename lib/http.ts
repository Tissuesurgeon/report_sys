import { NextResponse } from "next/server";
import type { ZodSchema } from "zod";

export function badRequest(message: string, details?: unknown) {
  return NextResponse.json({ error: message, details }, { status: 400 });
}

export async function parseBody<T>(req: Request, schema: ZodSchema<T>): Promise<{ ok: true; data: T } | { ok: false; res: NextResponse }> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { ok: false, res: badRequest("Body must be JSON") };
  }
  const r = schema.safeParse(raw);
  if (!r.success) return { ok: false, res: badRequest("Invalid request", r.error.flatten()) };
  return { ok: true, data: r.data };
}

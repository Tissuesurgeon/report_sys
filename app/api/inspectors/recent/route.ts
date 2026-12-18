import { NextResponse } from "next/server";
import { recentInspectors } from "@/lib/data";

export async function GET() {
  return NextResponse.json({ names: await recentInspectors(10) });
}

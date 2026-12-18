import "@/lib/tz";
import { NextResponse } from "next/server";
import { now } from "@/lib/clock";
import { buildWorkbook, periodInfo } from "@/lib/export";
import { getReportData } from "@/lib/report";
import { reportQuerySchema } from "@/lib/validation";
import { badRequest } from "@/lib/http";

export async function GET(req: Request) {
  const q = reportQuerySchema.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success) return badRequest("Invalid report query", q.error.flatten());
  let data;
  try {
    data = await getReportData(q.data.from, q.data.to);
  } catch {
    return badRequest("from and to must be valid dates (yyyy-mm-dd)");
  }
  const { label, fileName } = periodInfo(data.from, data.to);
  const wb = buildWorkbook(data, { sheets: q.data.sheets.length ? q.data.sheets : ["summary"], periodLabel: label, generatedAt: now() });
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf as ArrayBuffer, {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "cache-control": "no-store",
    },
  });
}

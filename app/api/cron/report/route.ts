import { NextRequest, NextResponse } from "next/server";
import { buildReport, sendReport } from "@/lib/report";
import { logRun } from "@/lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    if (req.nextUrl.searchParams.get("preview") === "1") {
      return new NextResponse((await buildReport()).text, { headers: { "content-type": "text/plain" } });
    }
    const text = await sendReport();
    await logRun("report", true, "sent");
    return NextResponse.json({ ok: true, preview: text.slice(0, 400) });
  } catch (e) {
    await logRun("report", false, (e as Error).message).catch(() => {});
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}

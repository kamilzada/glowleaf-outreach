import { NextResponse } from "next/server";
import { tick } from "../../../lib/engine";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * Polls the Gmail inbox for creator replies, then runs reminders / no-response timers.
 * Call it every minute (cron-job.org, GitHub Actions, or the open dashboard does it).
 * Optional ?advance=<minutes> pretends time has moved forward (for demos and tests).
 */
async function run(req: Request) {
  const adv = Number(new URL(req.url).searchParams.get("advance") || 0);
  try {
    return NextResponse.json({ ok: true, ...(await tick(Number.isFinite(adv) && adv > 0 ? adv : 0)) });
  } catch (e) {
    return NextResponse.json({ ok: false, message: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
export const GET = run;
export const POST = run;

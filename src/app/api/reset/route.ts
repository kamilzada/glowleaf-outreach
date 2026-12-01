import { NextResponse } from "next/server";
import { resetAll } from "../../../lib/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Clears all data. In production it needs the RESET_KEY env var and a matching x-reset-key header. */
export async function POST(req: Request) {
  const key = process.env.RESET_KEY;
  if (process.env.NODE_ENV === "production") {
    if (!key || req.headers.get("x-reset-key") !== key)
      return NextResponse.json({ ok: false, message: "Reset is disabled" }, { status: 403 });
  }
  await resetAll();
  return NextResponse.json({ ok: true });
}

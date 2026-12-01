import { NextResponse } from "next/server";
import { processReply } from "../../../lib/engine";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * POST /api/reply  {"invite_id":"INV-001","text":"Yes, happy to do it","from":"optional creator email"}
 * Simulates (or relays) a creator's email reply. Real replies arrive through the Gmail inbox poll.
 */
export async function POST(req: Request) {
  let body: { invite_id?: string; text?: string; from?: string } | null = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Body must be JSON: {invite_id, text}" }, { status: 400 });
  }
  const inviteId = String(body?.invite_id ?? "").trim();
  const text = typeof body?.text === "string" ? body.text : "";
  if (!inviteId) return NextResponse.json({ ok: false, message: "invite_id is required" }, { status: 400 });
  if (!text.trim()) return NextResponse.json({ ok: false, message: "text is required" }, { status: 400 });
  try {
    const r = await processReply({ inviteId, text, from: body?.from });
    return NextResponse.json(r, { status: r.status === "not_found" ? 404 : r.ok ? 200 : 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, message: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

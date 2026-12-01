import { NextResponse } from "next/server";
import { parseRosterFile, parseRosterJson, type ParseResult } from "../../../lib/parse";
import { startCampaign } from "../../../lib/engine";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * POST /api/upload
 *  - multipart/form-data with an .xlsx in field "file"
 *  - or application/json {creators:[...], invitations:[...]}
 *  - or the raw .xlsx bytes as the request body
 */
export async function POST(req: Request) {
  try {
    const ct = req.headers.get("content-type") || "";
    let parsed: ParseResult;
    if (ct.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = (form.get("file") ?? Array.from(form.values()).find((v) => typeof v !== "string")) as File | null;
      if (!file || typeof file === "string" || file.size === 0)
        return NextResponse.json({ ok: false, errors: ["No file uploaded. Attach an .xlsx file in the field named \"file\"."] }, { status: 400 });
      parsed = await parseRosterFile(Buffer.from(await file.arrayBuffer()));
    } else if (ct.includes("application/json")) {
      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return NextResponse.json({ ok: false, errors: ["Request body is not valid JSON."] }, { status: 400 });
      }
      parsed = await parseRosterJson(body);
    } else {
      const buf = Buffer.from(await req.arrayBuffer());
      if (buf.length === 0)
        return NextResponse.json({ ok: false, errors: ["Empty request. Upload an .xlsx file."] }, { status: 400 });
      parsed = await parseRosterFile(buf);
    }
    const result = await startCampaign(parsed);
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, errors: [`Unexpected error: ${e instanceof Error ? e.message : String(e)}`] }, { status: 500 });
  }
}

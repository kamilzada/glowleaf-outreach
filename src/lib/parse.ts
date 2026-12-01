import ExcelJS from "exceljs";
import type { Creator, InvitationRow, ParsedRoster } from "./types";

export type ParseResult =
  | { ok: true; roster: ParsedRoster }
  | { ok: false; errors: string[]; managerEmails: string[] };

const EMAIL_RE = /^[^\s@<>()[\]\\,;:]+@[^\s@<>()[\]\\,;:]+\.[^\s@<>()[\]\\,;:]{2,}$/;
export const isEmail = (s: string) => EMAIL_RE.test(s);

const CREATOR_COLS = ["creator_id", "name", "email", "niche", "standard_fee", "max_fee"];
const INVITE_COLS = ["invite_id", "creator_id", "campaign", "deliverables", "post_deadline", "manager_email"];

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const o = v as unknown as Record<string, unknown>;
    if (Array.isArray(o.richText)) return (o.richText as Array<{ text: string }>).map((r) => r.text).join("").trim();
    if ("result" in o && o.result !== undefined) return cellText(o.result as ExcelJS.CellValue);
    if (typeof o.text === "string") return o.text.trim();
    if (typeof o.hyperlink === "string") return o.hyperlink.replace(/^mailto:/i, "").trim();
    return "";
  }
  return String(v).trim();
}

function sheetRows(ws: ExcelJS.Worksheet) {
  const headerRow = ws.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, col) => {
    headers[col] = cellText(cell.value).toLowerCase().replace(/\s+/g, "_");
  });
  const rows: Array<{ rowNum: number; data: Record<string, string> }> = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const data: Record<string, string> = {};
    let any = false;
    headers.forEach((h, col) => {
      if (!h) return;
      const t = cellText(row.getCell(col).value);
      data[h] = t;
      if (t) any = true;
    });
    if (any) rows.push({ rowNum: r, data });
  }
  return { headers: headers.filter(Boolean), rows };
}

function toFee(s: string): number | null {
  if (!s) return null;
  const n = Number(s.replace(/[,₹\s]|rs\.?|inr/gi, ""));
  return Number.isFinite(n) ? n : null;
}

export async function parseRosterFile(buf: Buffer): Promise<ParseResult> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
  } catch {
    return { ok: false, errors: ["The uploaded file is not a valid .xlsx Excel workbook."], managerEmails: [] };
  }
  const find = (name: string) => wb.worksheets.find((w) => w.name.trim().toLowerCase() === name);
  const cws = find("creators");
  const iws = find("invitations");
  const errors: string[] = [];
  if (!cws) errors.push('Missing sheet: "Creators".');
  if (!iws) errors.push('Missing sheet: "Invitations".');

  const cRows = cws ? sheetRows(cws) : null;
  const iRows = iws ? sheetRows(iws) : null;

  const managerEmails = new Set<string>();
  if (iRows) for (const r of iRows.rows) if (isEmail(r.data.manager_email || "")) managerEmails.add(r.data.manager_email);

  if (cRows) {
    const missing = CREATOR_COLS.filter((c) => !cRows.headers.includes(c));
    if (missing.length) errors.push(`Creators sheet is missing column(s): ${missing.join(", ")}.`);
  }
  if (iRows) {
    const missing = INVITE_COLS.filter((c) => !iRows.headers.includes(c));
    if (missing.length) errors.push(`Invitations sheet is missing column(s): ${missing.join(", ")}.`);
  }
  if (errors.length) return { ok: false, errors, managerEmails: [...managerEmails] };

  const creators: Creator[] = [];
  const byId = new Map<string, Creator>();
  if (cRows!.rows.length === 0) errors.push("The Creators sheet has no creators.");
  for (const { rowNum, data } of cRows!.rows) {
    const id = data.creator_id;
    const where = `Creators row ${rowNum}${id ? ` (${id})` : ""}`;
    if (!id) {
      errors.push(`${where}: creator_id is missing.`);
      continue;
    }
    if (byId.has(id)) errors.push(`${where}: duplicate creator_id.`);
    if (!data.name) errors.push(`${where}: name is missing.`);
    if (!data.email) errors.push(`${where}: creator has no email address.`);
    else if (!isEmail(data.email)) errors.push(`${where}: "${data.email}" is not a valid email address.`);
    const std = toFee(data.standard_fee);
    const max = toFee(data.max_fee);
    if (std === null || std <= 0) errors.push(`${where}: standard_fee must be a positive number.`);
    if (max === null || max <= 0) errors.push(`${where}: max_fee must be a positive number.`);
    if (std !== null && max !== null && std > 0 && max > 0 && max < std)
      errors.push(`${where}: max_fee (${max}) is lower than standard_fee (${std}).`);
    const c: Creator = {
      creator_id: id,
      name: data.name,
      email: data.email,
      niche: data.niche || "",
      standard_fee: std ?? 0,
      max_fee: max ?? 0,
    };
    byId.set(id, c);
    creators.push(c);
  }

  const invitations: InvitationRow[] = [];
  const seen = new Set<string>();
  if (iRows!.rows.length === 0) errors.push("The Invitations sheet has no invitations.");
  for (const { rowNum, data } of iRows!.rows) {
    const id = data.invite_id;
    const where = `Invitations row ${rowNum}${id ? ` (${id})` : ""}`;
    if (!id) {
      errors.push(`${where}: invite_id is missing.`);
      continue;
    }
    if (seen.has(id)) errors.push(`${where}: duplicate invite_id.`);
    seen.add(id);
    if (!data.creator_id) errors.push(`${where}: creator_id is missing.`);
    else if (!byId.has(data.creator_id))
      errors.push(`${where}: creator "${data.creator_id}" is not on the Creators list.`);
    if (!data.campaign) errors.push(`${where}: campaign is missing.`);
    if (!data.manager_email) errors.push(`${where}: no manager email.`);
    else if (!isEmail(data.manager_email)) errors.push(`${where}: manager email "${data.manager_email}" is not valid.`);
    invitations.push({
      invite_id: id,
      creator_id: data.creator_id,
      campaign: data.campaign,
      deliverables: data.deliverables || "",
      post_deadline: data.post_deadline || "",
      manager_email: data.manager_email,
    });
  }

  if (errors.length) return { ok: false, errors, managerEmails: [...managerEmails] };
  return { ok: true, roster: { creators, invitations } };
}

/** Same validation for JSON input ({creators:[...], invitations:[...]}), handy for scripts. */
export async function parseRosterJson(body: unknown): Promise<ParseResult> {
  const b = body as { creators?: unknown; invitations?: unknown } | null;
  const wb = new ExcelJS.Workbook();
  const errors: string[] = [];
  if (!b || typeof b !== "object") return { ok: false, errors: ["Request body must be JSON."], managerEmails: [] };
  if (!Array.isArray(b.creators)) errors.push('Missing sheet: "Creators".');
  if (!Array.isArray(b.invitations)) errors.push('Missing sheet: "Invitations".');
  if (errors.length) return { ok: false, errors, managerEmails: [] };
  const mk = (name: string, cols: string[], rows: Array<Record<string, unknown>>) => {
    const ws = wb.addWorksheet(name);
    ws.addRow(cols);
    for (const r of rows) ws.addRow(cols.map((c) => (r[c] === undefined || r[c] === null ? "" : (r[c] as ExcelJS.CellValue))));
  };
  mk("Creators", CREATOR_COLS, b.creators as Array<Record<string, unknown>>);
  mk("Invitations", INVITE_COLS, b.invitations as Array<Record<string, unknown>>);
  const buf = Buffer.from(await wb.xlsx.writeBuffer());
  return parseRosterFile(buf);
}

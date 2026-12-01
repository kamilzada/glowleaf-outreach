import { cfg } from "./config";
import { classifyReply } from "./classify";
import { decide } from "./rules";
import { pollInbox, sendMail, type InboundMail } from "./mail";
import { getStore } from "./store";
import * as T from "./templates";
import type { ParseResult } from "./parse";
import {
  isTerminal,
  type Batch,
  type Decision,
  type Invitation,
  type OutboxItem,
  type ParsedRoster,
} from "./types";

const bkey = (id: string) => `batch:${id}`;
const SYS_KEY = "sysmail";
const MIN = 60_000;

// ---------- helpers ----------

function queue(batch: Batch, to: string, mail: { subject: string; body: string }, kind: string, now: number) {
  batch.outbox.push({
    id: `${batch.id}-${batch.outbox.length + 1}`,
    to,
    subject: mail.subject,
    body: mail.body,
    kind,
    status: "pending",
    createdAt: now,
  });
}

function log(inv: Invitation, kind: "system" | "out" | "in", text: string, now: number) {
  inv.log.push({ at: now, kind, text });
}

/** Queue an email to the creator, unless they asked not to be emailed. */
function emailCreator(batch: Batch, inv: Invitation, mail: { subject: string; body: string }, kind: string, now: number) {
  if (inv.optOut) return;
  queue(batch, inv.creatorEmail, mail, kind, now);
  log(inv, "out", `${kind}: ${mail.subject}`, now);
}

export function summaryLines(batch: Batch): string[] {
  return batch.invitations.map(
    (i) => `${i.inviteId} | ${i.state} | ${i.state === "CONFIRMED" && i.agreedFee !== null ? i.agreedFee : "-"}`,
  );
}

/** When every invitation has reached a final state, queue the one summary email (once). */
function finalize(batch: Batch, now: number) {
  if (batch.summarySent) return;
  if (!batch.invitations.every((i) => isTerminal(i.state))) return;
  const managers = Array.from(new Set(batch.invitations.map((i) => i.managerEmail)));
  const mail = T.summary(summaryLines(batch));
  for (const m of managers) queue(batch, m, mail, "summary", now);
  batch.summarySent = true;
}

async function allBatches(): Promise<Batch[]> {
  const store = getStore();
  const keys = await store.keys("batch:");
  const out: Batch[] = [];
  for (const k of keys) {
    const b = await store.get<Batch>(k);
    if (b) out.push(b);
  }
  return out.sort((a, b) => a.createdAt - b.createdAt);
}

// ---------- outbox flushing ----------

export async function flushOutbox(batchId: string): Promise<void> {
  const store = getStore();
  let claimed: OutboxItem[] = [];
  await store.update<Batch>(bkey(batchId), (cur) => {
    claimed = [];
    if (!cur) throw new Error("batch not found");
    const now = Date.now();
    for (const o of cur.outbox) {
      const stale = o.status === "sending" && now - (o.claimedAt || 0) > 5 * MIN;
      const retry = o.status === "failed" && (o.attempts || 0) < 3;
      if (o.status === "pending" || stale || retry) {
        o.status = "sending";
        o.claimedAt = now;
        o.attempts = (o.attempts || 0) + 1;
        claimed.push({ ...o });
      }
    }
    return cur;
  });
  if (!claimed.length) return;
  const results = new Map<string, { status: OutboxItem["status"]; error?: string }>();
  for (const item of claimed) {
    try {
      results.set(item.id, { status: await sendMail(item.to, item.subject, item.body) });
    } catch (e) {
      results.set(item.id, { status: "failed", error: e instanceof Error ? e.message : String(e) });
    }
  }
  await store.update<Batch>(bkey(batchId), (cur) => {
    if (!cur) throw new Error("batch not found");
    for (const o of cur.outbox) {
      const r = results.get(o.id);
      if (r) {
        o.status = r.status;
        o.error = r.error;
      }
    }
    return cur;
  });
}

export async function flushAll(): Promise<void> {
  for (const b of await allBatches()) {
    if (b.outbox.some((o) => o.status !== "sent" && o.status !== "logged")) await flushOutbox(b.id);
  }
}

// ---------- upload ----------

export interface UploadResult {
  ok: boolean;
  errors?: string[];
  batchId?: string;
  invitations?: Array<{ invite_id: string; creator: string; status: string }>;
  managerNotified?: boolean;
}

async function recordSysMail(to: string, mail: { subject: string; body: string }, status: string) {
  await getStore().update<OutboxItem[]>(SYS_KEY, (cur) => {
    const list = cur ?? [];
    list.push({ id: `sys-${Date.now()}-${list.length}`, to, subject: mail.subject, body: mail.body, kind: "system", status: status as OutboxItem["status"], createdAt: Date.now() });
    return list.slice(-30);
  });
}

export async function startCampaign(parsed: ParseResult): Promise<UploadResult> {
  if (!parsed.ok) {
    // Invalid roster: tell the manager clearly, send NOTHING to creators.
    let notified = false;
    const mail = T.uploadRejected(parsed.errors);
    for (const m of parsed.managerEmails) {
      try {
        const st = await sendMail(m, mail.subject, mail.body);
        await recordSysMail(m, mail, st);
        notified = true;
      } catch (e) {
        await recordSysMail(m, mail, "failed");
      }
    }
    return { ok: false, errors: parsed.errors, managerNotified: notified };
  }
  const now = Date.now();
  const roster: ParsedRoster = parsed.roster;
  const byId = new Map(roster.creators.map((c) => [c.creator_id, c]));
  const batch: Batch = {
    id: `${now.toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    createdAt: now,
    invitations: [],
    outbox: [],
    summarySent: false,
    seenMessageIds: [],
  };
  for (const row of roster.invitations) {
    const c = byId.get(row.creator_id)!;
    const inv: Invitation = {
      inviteId: row.invite_id,
      creatorId: c.creator_id,
      creatorName: c.name,
      creatorEmail: c.email,
      campaign: row.campaign,
      deliverables: row.deliverables,
      postDeadline: row.post_deadline,
      managerEmail: row.manager_email,
      standardFee: c.standard_fee,
      maxFee: c.max_fee,
      state: "AWAITING",
      offeredFee: c.standard_fee,
      countered: false,
      clarified: false,
      reminded: false,
      optOut: false,
      agreedFee: null,
      escalationReason: null,
      lastContactAt: now,
      remindedAt: null,
      log: [],
    };
    log(inv, "system", `Invitation created at the standard fee ${c.standard_fee}`, now);
    emailCreator(batch, inv, T.invite(inv), "invite", now);
    batch.invitations.push(inv);
  }
  await getStore().update<Batch>(bkey(batch.id), () => batch);
  await flushOutbox(batch.id);
  return {
    ok: true,
    batchId: batch.id,
    invitations: batch.invitations.map((i) => ({ invite_id: i.inviteId, creator: i.creatorName, status: i.state })),
  };
}

// ---------- replies ----------

function applyDecision(batch: Batch, inv: Invitation, d: Decision, replyText: string, now: number) {
  inv.state = d.state;
  inv.offeredFee = d.offeredFee;
  inv.countered = d.countered;
  inv.clarified = d.clarified;
  inv.optOut = d.optOut;
  inv.agreedFee = d.agreedFee;
  inv.escalationReason = d.escalationReason;
  log(inv, "system", d.note, now);
  for (const kind of d.emails) {
    const mail =
      kind === "counter" ? T.counter(inv)
      : kind === "confirm" ? T.confirm(inv, d.agreedFee ?? inv.offeredFee)
      : kind === "polite_no" ? T.politeNo(inv)
      : kind === "clarify" ? T.clarify(inv)
      : T.ackEscalation(inv);
    emailCreator(batch, inv, mail, kind, now);
    if (kind === "counter" || kind === "clarify") inv.lastContactAt = now;
  }
  if (d.managerEscalation) {
    queue(batch, inv.managerEmail, T.escalationToManager(inv, d.escalationReason || "needs decision", replyText), "escalation", now);
    log(inv, "out", `escalation sent to ${inv.managerEmail}`, now);
  }
  finalize(batch, now);
}

async function findLatest(inviteId: string): Promise<{ batch: Batch; inv: Invitation } | null> {
  const batches = await allBatches();
  for (let i = batches.length - 1; i >= 0; i--) {
    const inv = batches[i].invitations.find((x) => x.inviteId.toLowerCase() === inviteId.toLowerCase());
    if (inv) return { batch: batches[i], inv };
  }
  return null;
}

export interface ReplyResult {
  ok: boolean;
  status: "processed" | "ignored" | "not_found";
  message: string;
  invite_id?: string;
  state?: string;
  agreed_fee?: number | null;
  intent?: string;
  classifier?: string;
}

export async function processReply(p: {
  inviteId: string;
  text: string;
  from?: string;
  messageId?: string;
}): Promise<ReplyResult> {
  const found = await findLatest(p.inviteId);
  if (!found) return { ok: false, status: "not_found", message: `Unknown invite_id "${p.inviteId}"` };
  const { batch, inv } = found;
  if (p.from && p.from.trim().toLowerCase() !== inv.creatorEmail.toLowerCase())
    return { ok: false, status: "ignored", invite_id: inv.inviteId, message: "Sender does not match the creator on file" };
  if (isTerminal(inv.state))
    return { ok: true, status: "ignored", invite_id: inv.inviteId, state: inv.state, message: `Invitation already ${inv.state}; reply ignored` };

  const cls = await classifyReply(p.text, { offeredFee: inv.offeredFee, standardFee: inv.standardFee });
  const now = Date.now();
  let result: Invitation | null = null;
  let skipped = false;
  await getStore().update<Batch>(bkey(batch.id), (cur) => {
    skipped = false;
    result = null;
    if (!cur) throw new Error("batch not found");
    const live = cur.invitations.find((x) => x.inviteId === inv.inviteId)!;
    if ((p.messageId && cur.seenMessageIds.includes(p.messageId)) || isTerminal(live.state)) {
      skipped = true;
      result = live;
      return cur;
    }
    if (p.messageId) cur.seenMessageIds.push(p.messageId);
    log(live, "in", p.text.slice(0, 500), now);
    const d = decide(live, cls);
    applyDecision(cur, live, d, p.text, now);
    result = live;
    return cur;
  });
  await flushOutbox(batch.id);
  const r = result as Invitation | null;
  return {
    ok: true,
    status: skipped ? "ignored" : "processed",
    invite_id: inv.inviteId,
    state: r?.state,
    agreed_fee: r?.agreedFee ?? null,
    intent: cls.intent,
    classifier: cls.source,
    message: skipped ? "Duplicate or already-final; ignored" : "Reply processed",
  };
}

// ---------- timers (reminder, no-response) ----------

export async function runTimers(now = Date.now()): Promise<number> {
  const remindMs = cfg.reminderMin * MIN;
  const graceMs = cfg.graceMin * MIN;
  let changed = 0;
  for (const b of await allBatches()) {
    const due = b.invitations.some(
      (i) =>
        i.state === "AWAITING" &&
        (i.reminded ? now - Math.max(i.remindedAt || 0, i.lastContactAt) >= graceMs : now - i.lastContactAt >= remindMs),
    );
    if (!due) continue;
    await getStore().update<Batch>(bkey(b.id), (cur) => {
      if (!cur) throw new Error("batch not found");
      changed = 0;
      for (const i of cur.invitations) {
        if (i.state !== "AWAITING") continue;
        if (!i.reminded && now - i.lastContactAt >= remindMs) {
          i.reminded = true;
          i.remindedAt = now;
          emailCreator(cur, i, T.reminder(i), "reminder", now);
          changed++;
        } else if (i.reminded && now - Math.max(i.remindedAt || 0, i.lastContactAt) >= graceMs) {
          i.state = "NO_RESPONSE";
          log(i, "system", "No response after one reminder. Marked NO_RESPONSE; no further contact", now);
          changed++;
        }
      }
      finalize(cur, now);
      return cur;
    });
    await flushOutbox(b.id);
  }
  return changed;
}

// ---------- inbox polling ----------

async function handleInbound(m: InboundMail): Promise<boolean> {
  const batches = await allBatches();
  const known = new Map<string, Invitation>();
  for (const b of batches) for (const i of b.invitations) known.set(i.inviteId.toLowerCase(), i);
  let inviteId: string | null = null;
  for (const mm of m.subject.matchAll(/\[([^\]]+)\]/g)) {
    if (known.has(mm[1].trim().toLowerCase())) {
      inviteId = known.get(mm[1].trim().toLowerCase())!.inviteId;
      break;
    }
  }
  if (!inviteId) {
    // No tag in the subject: match by sender if it points at exactly one open invitation.
    const open = batches.flatMap((b) => b.invitations).filter((i) => i.state === "AWAITING" && i.creatorEmail.toLowerCase() === m.from);
    if (open.length === 1) inviteId = open[0].inviteId;
  }
  if (!inviteId) return true; // not for us (newsletters, bounces...): mark read
  const r = await processReply({ inviteId, text: m.text, from: m.from, messageId: m.messageId });
  return r.status !== "not_found";
}

export async function tick(advanceMin = 0) {
  const open = (await allBatches()).flatMap((b) => b.invitations).filter((i) => i.state === "AWAITING");
  const mail = await pollInbox(handleInbound, open.map((i) => i.creatorEmail));
  const timers = await runTimers(Date.now() + advanceMin * MIN);
  await flushAll();
  return { inboxProcessed: mail.processed, inboxError: mail.error, timerChanges: timers, mailEnabled: cfg.mailEnabled };
}

// ---------- views ----------

export async function getState() {
  const batches = await allBatches();
  const sys = (await getStore().get<OutboxItem[]>(SYS_KEY)) ?? [];
  return {
    mailEnabled: cfg.mailEnabled,
    geminiEnabled: !!cfg.geminiKey,
    reminderAfterMin: cfg.reminderMin,
    graceMin: cfg.graceMin,
    batches: batches.map((b) => ({
      id: b.id,
      createdAt: b.createdAt,
      summarySent: b.summarySent,
      summaryLines: summaryLines(b),
      complete: b.invitations.every((i) => isTerminal(i.state)),
      invitations: b.invitations,
      outbox: b.outbox.map((o) => ({ ...o })),
    })),
    systemMail: sys,
  };
}

export async function resetAll() {
  await getStore().clear();
}

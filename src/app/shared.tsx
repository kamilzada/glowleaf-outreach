import type { ReactNode } from "react";

export type Log = { at: number; kind: string; text: string };
export type Inv = {
  inviteId: string; creatorId: string; creatorName: string; creatorEmail: string; campaign: string; deliverables: string;
  postDeadline: string; managerEmail: string; state: string; standardFee: number; maxFee: number; offeredFee: number;
  agreedFee: number | null; countered: boolean; clarified: boolean; reminded: boolean; optOut: boolean;
  escalationReason: string | null; lastContactAt: number; remindedAt: number | null; log: Log[];
};
export type Out = { id: string; to: string; subject: string; body: string; status: string; kind: string; createdAt?: number };
export type Batch = { id: string; createdAt: number; complete: boolean; summaryLines: string[]; invitations: Inv[]; outbox: Out[] };
export type State = {
  mailEnabled: boolean; geminiEnabled: boolean; reminderAfterMin: number; graceMin: number;
  batches: Batch[]; systemMail: Out[];
};
export type Row = Inv & { batchId: string; batchAt: number };

export const LABEL: Record<string, string> = {
  AWAITING: "Awaiting reply", CONFIRMED: "Confirmed", DECLINED: "Declined", NO_RESPONSE: "No response", ESCALATED: "Escalated",
};
export const ORDER = ["CONFIRMED", "AWAITING", "ESCALATED", "DECLINED", "NO_RESPONSE"];
export const SORTS: Record<string, string> = { invite: "Invite ID", creator: "Creator", activity: "Latest activity" };

export const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
export const num = (n: number) => Math.round(n).toLocaleString("en-IN");
export const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
export const day = (t: number) => new Date(t).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export const lastAt = (i: Inv) => (i.log.length ? i.log[i.log.length - 1].at : i.lastContactAt);
export const lastNote = (i: Inv) => {
  for (let k = i.log.length - 1; k >= 0; k--) if (i.log[k].kind === "system") return i.log[k].text;
  return "";
};
export const hasReply = (i: Inv) => i.log.some((l) => l.kind === "in");

export const LANES = [
  { id: "outreach", name: "Outreach", note: "Invited, no reply yet" },
  { id: "negotiating", name: "Negotiating", note: "A fee or a clarification is in play" },
  { id: "decision", name: "Needs your decision", note: "Terms only the manager can approve" },
  { id: "locked", name: "Deal locked", note: "A clear yes to a specific fee" },
  { id: "closed", name: "Closed", note: "Declined or no response" },
];
export const laneOf = (i: Inv) =>
  i.state === "CONFIRMED" ? "locked"
  : i.state === "ESCALATED" ? "decision"
  : i.state === "DECLINED" || i.state === "NO_RESPONSE" ? "closed"
  : i.countered || i.clarified ? "negotiating"
  : "outreach";

export function applyView(rows: Row[], status: string, q: string, sort: string) {
  const needle = q.trim().toLowerCase();
  const out = rows.filter(
    (i) =>
      (status === "ALL" || i.state === status) &&
      (!needle || `${i.inviteId} ${i.creatorName} ${i.creatorEmail} ${i.campaign}`.toLowerCase().includes(needle)),
  );
  out.sort((a, b) =>
    sort === "creator" ? a.creatorName.localeCompare(b.creatorName)
    : sort === "activity" ? lastAt(b) - lastAt(a)
    : a.inviteId.localeCompare(b.inviteId, undefined, { numeric: true }),
  );
  return out;
}

/** The next thing the system will do for an open invitation. */
export function nextAction(i: Inv, reminderMin: number, graceMin: number) {
  if (i.state !== "AWAITING") return null;
  if (!i.reminded) return { kind: "reminder" as const, at: i.lastContactAt + reminderMin * 60000 };
  return { kind: "close" as const, at: Math.max(i.remindedAt ?? 0, i.lastContactAt) + graceMin * 60000 };
}

export function dateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function deadlineKey(s: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(s || "");
  if (m) return m[1];
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : dateKey(d);
}
export function rel(ms: number) {
  const m = Math.round(ms / 60000);
  if (m <= 0) return "due now";
  if (m < 60) return `in ${m} min`;
  const h = Math.floor(m / 60);
  return `in ${h} h ${m % 60} min`;
}

export function Status({ s }: { s: string }) {
  return <span className={`st st--${s.toLowerCase()}`}>{LABEL[s] ?? s}</span>;
}

const P: Record<string, ReactNode> = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  board: <><rect x="3" y="4" width="5" height="16" rx="1.5" /><rect x="10" y="4" width="5" height="10" rx="1.5" /><rect x="17" y="4" width="4" height="13" rx="1.5" /></>,
  list: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.6 3.4-5.5 6.5-5.5s5.9 1.9 6.5 5.5" /><circle cx="17.5" cy="9" r="2.5" /><path d="M17.5 14c2.4.2 4 1.8 4.5 4.5" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  wallet: <><path d="M3 7a2 2 0 0 1 2-2h13v4" /><rect x="3" y="7" width="18" height="13" rx="2" /><circle cx="16.5" cy="13.5" r="1.2" /></>,
  pulse: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></>,
  bell: <><path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7" /><path d="M10 20a2 2 0 0 0 4 0" /></>,
  upload: <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />,
  refresh: <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />,
  leaf: <path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15M5 19l8-8" />,
  send: <path d="M22 3 2 11l7 3 3 7zM22 3 9 14" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  shield: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>,
  left: <path d="m15 6-6 6 6 6" />,
  right: <path d="m9 6 6 6-6 6" />,
  alert: <><path d="M12 3 2 20h20z" /><path d="M12 10v4M12 17h.01" /></>,
  check: <path d="m5 12 5 5 9-10" />,
  inbox: <><path d="M3 13h5l1 3h6l1-3h5" /><path d="M5 5h14l2 8v6H3v-6z" /></>,
};
export function Icon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[name]}
    </svg>
  );
}

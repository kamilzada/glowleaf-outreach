export type FinalStatus = "CONFIRMED" | "DECLINED" | "NO_RESPONSE" | "ESCALATED";
export type InviteState = "AWAITING" | FinalStatus;

export const TERMINAL: InviteState[] = ["CONFIRMED", "DECLINED", "NO_RESPONSE", "ESCALATED"];
export const isTerminal = (s: InviteState) => TERMINAL.includes(s);

export interface Creator {
  creator_id: string;
  name: string;
  email: string;
  niche: string;
  standard_fee: number;
  max_fee: number;
}

export interface InvitationRow {
  invite_id: string;
  creator_id: string;
  campaign: string;
  deliverables: string;
  post_deadline: string;
  manager_email: string;
}

export interface ParsedRoster {
  creators: Creator[];
  invitations: InvitationRow[];
}

export interface LogEntry {
  at: number;
  kind: "system" | "out" | "in";
  text: string;
}

export interface Invitation {
  inviteId: string;
  creatorId: string;
  creatorName: string;
  creatorEmail: string;
  campaign: string;
  deliverables: string;
  postDeadline: string;
  managerEmail: string;
  standardFee: number;
  maxFee: number;
  state: InviteState;
  offeredFee: number;
  countered: boolean;
  clarified: boolean;
  reminded: boolean;
  optOut: boolean;
  agreedFee: number | null;
  escalationReason: string | null;
  lastContactAt: number;
  remindedAt: number | null;
  log: LogEntry[];
}

export interface OutboxItem {
  id: string;
  to: string;
  subject: string;
  body: string;
  kind: string;
  status: "pending" | "sending" | "sent" | "logged" | "failed";
  createdAt: number;
  attempts?: number;
  claimedAt?: number;
  error?: string;
}

export interface Batch {
  id: string;
  createdAt: number;
  invitations: Invitation[];
  outbox: OutboxItem[];
  summarySent: boolean;
  seenMessageIds: string[];
}

export type Intent = "ACCEPT" | "COUNTER" | "DECLINE" | "OPT_OUT" | "UNCLEAR";
export interface Classification {
  intent: Intent;
  askedFee: number | null;
  extraTerms: string[]; // e.g. "exclusivity", "ad_reuse", "other"
  source: "gemini" | "fallback";
}

export type EmailKind =
  | "counter"
  | "confirm"
  | "polite_no"
  | "clarify"
  | "ack_escalation";

export interface Decision {
  state: InviteState;
  offeredFee: number;
  countered: boolean;
  clarified: boolean;
  optOut: boolean;
  agreedFee: number | null;
  escalationReason: string | null;
  emails: EmailKind[];
  managerEscalation: boolean;
  note: string;
}

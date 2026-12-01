import nodemailer, { type Transporter } from "nodemailer";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { cfg } from "./config";
import { stripQuoted } from "./quote";

let transporter: Transporter | null = null;

export async function sendMail(to: string, subject: string, text: string): Promise<"sent" | "logged"> {
  if (!cfg.mailEnabled) return "logged"; // dry-run: visible in the dashboard outbox
  transporter ??= nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: cfg.gmailUser, pass: cfg.gmailPass },
  });
  await transporter.sendMail({
    from: `"${cfg.fromName}" <${cfg.gmailUser}>`,
    to,
    subject,
    text,
  });
  return "sent";
}

export interface InboundMail {
  messageId: string;
  from: string;
  subject: string;
  text: string;
}

/** Fetch unread mail from the Gmail inbox. `handle` returns true once the message is dealt with (then it is marked read). */
export async function pollInbox(
  handle: (m: InboundMail) => Promise<boolean>,
  senders: string[],
): Promise<{ processed: number; error?: string }> {
  // Only ever look at unread mail FROM creators with an open invitation.
  // Everything else in the inbox (the owner's own mail) is never read, touched or marked as seen.
  if (!cfg.mailEnabled || senders.length === 0) return { processed: 0 };
  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: cfg.gmailUser, pass: cfg.gmailPass },
    logger: false,
  });
  let processed = 0;
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      const found = new Set<number>();
      for (const sender of Array.from(new Set(senders.map((x) => x.toLowerCase())))) {
        for (const u of (await client.search({ seen: false, from: sender }, { uid: true })) || []) found.add(u);
      }
      for (const uid of Array.from(found).sort((a, b) => a - b)) {
        const msg = await client.fetchOne(String(uid), { source: true }, { uid: true });
        if (!msg || !msg.source) continue;
        const parsed = await simpleParser(msg.source);
        const from = parsed.from?.value?.[0]?.address?.toLowerCase() || "";
        const done = await handle({
          messageId: parsed.messageId || `uid-${uid}`,
          from,
          subject: parsed.subject || "",
          text: stripQuoted(parsed.text || ""),
        });
        if (done) {
          await client.messageFlagsAdd(String(uid), ["\\Seen"], { uid: true });
          processed++;
        }
      }
    } finally {
      lock.release();
    }
    await client.logout();
    return { processed };
  } catch (e) {
    try {
      await client.logout();
    } catch {}
    return { processed, error: e instanceof Error ? e.message : String(e) };
  }
}

import nodemailer from "nodemailer";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { db } from "./db";
import { ALLOWED_SENDER, REPORT_TO, env } from "./env";
import { classifyEmail } from "./llm";

export async function sendMail(subject: string, text: string, html: string) {
  const t = nodemailer.createTransport({
    service: "gmail",
    auth: { user: env("MAIL_USER"), pass: env("MAIL_APP_PASSWORD") },
  });
  await t.sendMail({ from: env("MAIL_USER"), to: REPORT_TO(), subject, text, html });
  await db().from("emails").insert({
    direction: "out",
    from_addr: env("MAIL_USER"),
    subject,
    body: text.slice(0, 8000),
    kind: "report",
  });
}

const CHANGE_KEYS = new Set([
  "max_position_pct", "min_cash_pct", "max_hold_days", "blocked_symbols", "unblock_symbols",
  "paused", "min_trades_target", "risk_mode", "target_position_pct", "stop_loss_pct",
  "take_profit_pct", "max_open_positions", "notes",
]);

/** Read unseen mail, classify, and store condition changes. Only the allowed sender can change conditions. */
export async function processInbox(): Promise<{ read: number; applied: string[] }> {
  const applied: string[] = [];
  let read = 0;
  const imap = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: env("MAIL_USER"), pass: env("MAIL_APP_PASSWORD") },
    logger: false,
  });
  await imap.connect();
  const lock = await imap.getMailboxLock("INBOX");
  try {
    // Only look at the authorised sender, last 3 days. Never touch other mail or any read/unread flags.
    const found = (await imap.search({ from: ALLOWED_SENDER(), since: new Date(Date.now() - 3 * 86400000) })) || [];
    const uids = found.slice(-30);
    for (const uid of uids) {
      const msg = await imap.fetchOne(String(uid), { source: true });
      if (!msg || !msg.source) continue;
      const mail = await simpleParser(msg.source);
      const from = (mail.from?.value?.[0]?.address || "").toLowerCase();
      const subject = mail.subject || "(no subject)";
      const body = (mail.text || "").trim();
      const messageId = mail.messageId || `uid-${uid}-${Date.now()}`;
      // IMAP "from" matching is a substring match (it also catches squad_1+x@...). Only the exact sender counts.
      if (from !== ALLOWED_SENDER()) continue;
      read++;

      const { data: dup } = await db().from("emails").select("id").eq("message_id", messageId).maybeSingle();
      if (dup) continue;

      let kind: "condition_change" | "other" = "other";
      let result = "ignored: not from the authorised sender";
      let overrides: Record<string, unknown> = {};
      if (from === ALLOWED_SENDER()) {
        const v = await classifyEmail(subject, body);
        kind = v.kind;
        overrides = v.overrides;
        result = v.kind === "condition_change" ? `applied: ${v.summary}` : `no change: ${v.summary}`;
      }
      const { data: row } = await db()
        .from("emails")
        .insert({ message_id: messageId, direction: "in", from_addr: from, subject, body: body.slice(0, 8000), kind, result })
        .select("id")
        .single();

      if (kind === "condition_change") {
        for (const [key, value] of Object.entries(overrides)) {
          if (!CHANGE_KEYS.has(key)) continue;
          // a new value for the same key replaces the old one; blocked_symbols accumulate
          if (key !== "blocked_symbols" && key !== "notes") {
            await db().from("conditions").update({ active: false }).eq("key", key).eq("active", true);
          }
          await db().from("conditions").insert({ key, value, source_email_id: row?.id, active: true });
          applied.push(`${key}=${JSON.stringify(value)}`);
        }
      }
    }
  } finally {
    lock.release();
    await imap.logout();
  }
  return { read, applied };
}

import nodemailer from "nodemailer";

const host = process.env.SMTP_HOST;
const port = Number(process.env.SMTP_PORT || 587);
const user = process.env.SMTP_USER;
const pass = process.env.SMTP_PASS;
const from = process.env.SMTP_FROM || "CampusSync <no-reply@campussync.local>";

const isConfigured = Boolean(host && user && pass);

const transporter = isConfigured
  ? nodemailer.createTransport({
      host,
      port,
      secure: port === 465, // true for 465, false for 587 (STARTTLS)
      auth: { user: user!, pass: pass! },
    })
  : null;

export function mailerConfigured(): boolean {
  return isConfigured;
}

/**
 * Phase 7 §4 — a generic one-off email used by the channel registry
 * (lib/channels.ts). No-ops gracefully when SMTP is not configured.
 */
export async function sendGenericEmail(
  to: string | null | undefined,
  subject: string,
  text: string,
  html?: string
): Promise<void> {
  if (!transporter || !to) {
    console.warn(`[mailer] generic email skipped (SMTP not configured or no recipient): ${subject}`);
    return;
  }
  try {
    await transporter.sendMail({ from, to, subject, text, html: html ?? `<pre>${escapeHtml(text)}</pre>` });
    console.log(`[mailer] email sent to ${to}`);
  } catch (err) {
    console.error(`[mailer] failed to send to ${to}:`, err);
  }
}

export interface NoticeEmailData {
  id: string;
  title: string;
  content: string;
  priority: string;
  deadline: Date | string | null;
}

/**
 * Send a "new notice" alert to a unit's email address.
 * No-ops gracefully (with a log line) when SMTP is not configured, so the
 * notice-creation flow never fails just because email is unavailable.
 */
export async function sendNoticeAlert(
  unitEmail: string | null | undefined,
  notice: NoticeEmailData
): Promise<void> {
  if (!transporter || !unitEmail) {
    console.warn(
      `[mailer] SMTP not configured or no recipient — skipping alert for "${notice.title}"`
    );
    return;
  }

  const appUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";
  const deadlineStr = notice.deadline
    ? new Date(notice.deadline).toLocaleString()
    : "No deadline";
  const link = `${appUrl}/notices/${notice.id}`;

  try {
    await transporter.sendMail({
      from,
      to: unitEmail,
      subject: `[CampusSync] New ${notice.priority} notice: ${notice.title}`,
      text:
        `A new notice requires your unit's attention.\n\n` +
        `${notice.title}\n` +
        `Priority: ${notice.priority}\n` +
        `Deadline: ${deadlineStr}\n\n` +
        `${notice.content}\n\n` +
        `View & acknowledge: ${link}\n`,
      html: `
        <div style="font-family:system-ui,Segoe UI,Arial,sans-serif;max-width:560px;margin:auto">
          <h2 style="margin:0 0 4px">CampusSync</h2>
          <p style="color:#64748b;margin:0 0 16px">A new notice requires your unit's attention.</p>
          <div style="border:1px solid #e2e8f0;border-radius:12px;padding:20px">
            <h3 style="margin:0 0 8px">${escapeHtml(notice.title)}</h3>
            <p style="margin:0 0 4px"><strong>Priority:</strong> ${escapeHtml(notice.priority)}</p>
            <p style="margin:0 0 12px"><strong>Deadline:</strong> ${escapeHtml(deadlineStr)}</p>
            <p style="white-space:pre-wrap;color:#334155;margin:0 0 16px">${escapeHtml(notice.content)}</p>
            <a href="${link}" style="display:inline-block;background:#0f172a;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">View &amp; Acknowledge</a>
          </div>
        </div>
      `,
    });
    console.log(`[mailer] alert sent to ${unitEmail}`);
  } catch (err) {
    console.error(`[mailer] failed to send to ${unitEmail}:`, err);
  }
}

/**
 * Send an accountability reminder to a unit about notices it hasn't
 * acknowledged. No-ops gracefully when SMTP is not configured.
 */
export async function sendReminderEmail(
  unitEmail: string | null | undefined,
  unitName: string,
  ignoredTitles: string[]
): Promise<void> {
  if (!transporter || !unitEmail) {
    console.warn(
      `[mailer] reminder for ${unitName} skipped (SMTP not configured or no email). ` +
        `Pending: ${ignoredTitles.join(", ")}`
    );
    return;
  }

  const appUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";
  const listText = ignoredTitles.map((t) => `  • ${t}`).join("\n");
  const listHtml = ignoredTitles
    .map((t) => `<li>${escapeHtml(t)}</li>`)
    .join("");

  try {
    await transporter.sendMail({
      from,
      to: unitEmail,
      subject: `[CampusSync] Action required: ${ignoredTitles.length} unacknowledged notice(s)`,
      text:
        `Dear ${unitName},\n\n` +
        `The following notices are still awaiting your acknowledgement and readiness update:\n\n` +
        `${listText}\n\n` +
        `Please log in and respond at the earliest: ${appUrl}/dashboard\n`,
      html: `
        <div style="font-family:system-ui,Segoe UI,Arial,sans-serif;max-width:560px;margin:auto">
          <h2 style="margin:0 0 4px">CampusSync — Reminder</h2>
          <p style="color:#64748b;margin:0 0 16px">Dear ${escapeHtml(unitName)}, the following notices are awaiting your acknowledgement &amp; readiness:</p>
          <ul style="color:#334155">${listHtml}</ul>
          <a href="${appUrl}/dashboard" style="display:inline-block;background:#0f172a;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Open dashboard</a>
        </div>
      `,
    });
    console.log(`[mailer] reminder sent to ${unitName} (${unitEmail})`);
  } catch (err) {
    console.error(`[mailer] failed to send reminder to ${unitEmail}:`, err);
  }
}

/**
 * Escalate a unit's unanswered items up the accountability chain to a
 * LEADERSHIP recipient (Part 1 §3: escalation walks the parent tree).
 * Generalised for Part 2: `itemNoun` switches the copy between unanswered
 * notices and SLA-breached requests — same machinery, pointed at tickets.
 * No-ops gracefully when SMTP is not configured.
 */
export async function sendEscalationEmail(
  recipientEmail: string | null | undefined,
  recipientName: string,
  unitName: string,
  pathDescription: string,
  ignoredTitles: string[],
  itemNoun = "unanswered notice(s)"
): Promise<void> {
  if (!transporter || !recipientEmail) {
    console.warn(
      `[mailer] escalation about ${unitName} to ${recipientName} skipped ` +
        `(SMTP not configured or no email). Pending: ${ignoredTitles.join(", ")}`
    );
    return;
  }

  const appUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";
  const listText = ignoredTitles.map((t) => `  • ${t}`).join("\n");
  const listHtml = ignoredTitles
    .map((t) => `<li>${escapeHtml(t)}</li>`)
    .join("");

  try {
    await transporter.sendMail({
      from,
      to: recipientEmail,
      subject: `[CampusSync] Escalation: ${unitName} — ${ignoredTitles.length} ${itemNoun}`,
      text:
        `Dear ${recipientName},\n\n` +
        `${unitName} has ${itemNoun} needing your attention. ` +
        `This has been escalated to you via the accountability chain (${pathDescription}).\n\n` +
        `${listText}\n\n` +
        `Review on the dashboard: ${appUrl}/admin/notice-health\n`,
      html: `
        <div style="font-family:system-ui,Segoe UI,Arial,sans-serif;max-width:560px;margin:auto">
          <h2 style="margin:0 0 4px">CampusSync — Escalation</h2>
          <p style="color:#64748b;margin:0 0 8px">Dear ${escapeHtml(recipientName)}, <strong>${escapeHtml(unitName)}</strong> has unanswered notices. Escalated via: ${escapeHtml(pathDescription)}.</p>
          <ul style="color:#334155">${listHtml}</ul>
          <a href="${appUrl}/admin/notice-health" style="display:inline-block;background:#0f172a;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Open Notice Health</a>
        </div>
      `,
    });
    console.log(`[mailer] escalation sent to ${recipientName} (${recipientEmail})`);
  } catch (err) {
    console.error(`[mailer] failed to send escalation to ${recipientEmail}:`, err);
  }
}

export interface DigestSummary {
  activeNotices: number;
  overdue: number;
  pendingAcknowledgments: number;
  unitsNotReady: number;
  openHardships: number;
  unresponsive: { name: string; count: number }[];
}

/**
 * Email a periodic operations digest to the principal. No-ops gracefully when
 * SMTP or the recipient is not configured.
 */
export async function sendDigestEmail(
  to: string | null | undefined,
  summary: DigestSummary
): Promise<void> {
  if (!transporter || !to) {
    console.warn(
      `[mailer] digest skipped (SMTP or PRINCIPAL_EMAIL not set). ` +
        `active=${summary.activeNotices} overdue=${summary.overdue} ` +
        `unresponsive=${summary.unresponsive.length}`
    );
    return;
  }

  const appUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";
  const unresList =
    summary.unresponsive.length > 0
      ? summary.unresponsive
          .map((u) => `  • ${u.name} (${u.count} ignored)`)
          .join("\n")
      : "  None";
  const unresHtml =
    summary.unresponsive.length > 0
      ? summary.unresponsive
          .map((u) => `<li>${escapeHtml(u.name)} — ${u.count} ignored</li>`)
          .join("")
      : "<li>None</li>";

  try {
    await transporter.sendMail({
      from,
      to,
      subject: `[CampusSync] Weekly digest — ${summary.overdue} overdue, ${summary.unresponsive.length} unresponsive unit(s)`,
      text:
        `CampusSync weekly digest\n\n` +
        `Active notices: ${summary.activeNotices}\n` +
        `Overdue: ${summary.overdue}\n` +
        `Pending acknowledgements: ${summary.pendingAcknowledgments}\n` +
        `Units not ready: ${summary.unitsNotReady}\n` +
        `Open student hardships: ${summary.openHardships}\n\n` +
        `Unresponsive units:\n${unresList}\n\n` +
        `Open the dashboard: ${appUrl}/admin/notice-health\n`,
      html: `
        <div style="font-family:system-ui,Segoe UI,Arial,sans-serif;max-width:560px;margin:auto">
          <h2 style="margin:0 0 4px">CampusSync — Weekly Digest</h2>
          <ul style="color:#334155;line-height:1.8">
            <li><strong>Active notices:</strong> ${summary.activeNotices}</li>
            <li><strong>Overdue:</strong> ${summary.overdue}</li>
            <li><strong>Pending acknowledgements:</strong> ${summary.pendingAcknowledgments}</li>
            <li><strong>Units not ready:</strong> ${summary.unitsNotReady}</li>
            <li><strong>Open student hardships:</strong> ${summary.openHardships}</li>
          </ul>
          <p style="margin:8px 0 4px;font-weight:600">Unresponsive units</p>
          <ul style="color:#334155">${unresHtml}</ul>
          <a href="${appUrl}/admin/notice-health" style="display:inline-block;background:#0f172a;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Open Notice Health</a>
        </div>
      `,
    });
    console.log(`[mailer] digest sent to ${to}`);
  } catch (err) {
    console.error(`[mailer] failed to send digest to ${to}:`, err);
  }
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

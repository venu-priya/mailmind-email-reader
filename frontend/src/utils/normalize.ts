import type { EmailDetail, EmailSource, EmailSummaryItem, PriorityLabel, RiskLevel } from "../types/mail";

const VALID_PRIORITIES: PriorityLabel[] = ["Urgent", "Important", "FYI", "Promotions"];
const VALID_RISKS: RiskLevel[] = ["Safe", "Low", "Medium", "High", "Critical"];

/**
 * Safely normalize any demo or real Gmail email payload so no component
 * ever crashes on undefined/missing fields.
 */
export function normalizeEmailSummary(raw: Partial<EmailSummaryItem>, fallbackSource: EmailSource): EmailSummaryItem {
  const priorityLabel = raw.priority?.label && VALID_PRIORITIES.includes(raw.priority.label)
    ? raw.priority.label
    : "FYI";
  const phishingLevel = raw.phishing_level && VALID_RISKS.includes(raw.phishing_level)
    ? raw.phishing_level
    : "Safe";

  return {
    id: raw.id || `unknown-${Math.random().toString(36).slice(2, 9)}`,
    thread_id: raw.thread_id || raw.id || "thread-unknown",
    thread_count: typeof raw.thread_count === "number" && raw.thread_count > 0 ? raw.thread_count : 1,
    source: raw.source || fallbackSource,
    category: raw.category || "Inbox",
    sender_name: raw.sender_name || raw.sender_email || "Unknown Sender",
    sender_email: raw.sender_email || "unknown@sender",
    recipient_email: raw.recipient_email || "you",
    subject: raw.subject || "(No Subject)",
    received_at: raw.received_at || new Date().toISOString(),
    snippet: raw.snippet || (raw.body_text || "").slice(0, 160) || "No preview available.",
    body_text: raw.body_text || raw.snippet || "",
    is_read: Boolean(raw.is_read),
    is_starred: Boolean(raw.is_starred),
    has_attachments: Boolean(raw.has_attachments),
    priority: {
      label: priorityLabel,
      reason: raw.priority?.reason || "Reviewed by MailMind.",
      confidence: typeof raw.priority?.confidence === "number" ? raw.priority.confidence : 0.7,
      provider: raw.priority?.provider || "fallback",
    },
    phishing_score: typeof raw.phishing_score === "number" ? raw.phishing_score : 0,
    phishing_level: phishingLevel,
    has_action_items: Boolean(raw.has_action_items),
  };
}

export function normalizeEmailDetail(raw: Partial<EmailDetail>, fallbackSource: EmailSource): EmailDetail {
  const base = normalizeEmailSummary(raw, fallbackSource);
  const bodyText = raw.body_text || base.body_text || base.snippet || "";
  const bodyHtmlSafe = raw.body_html_safe || (bodyText ? `<p>${bodyText.replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br/>")}</p>` : "<p>No message content.</p>");
  return {
    ...base,
    body_html_safe: bodyHtmlSafe,
    body_text: bodyText,
    reply_to: raw.reply_to ?? null,
    spf_status: raw.spf_status ?? null,
    thread_messages: Array.isArray(raw.thread_messages) ? raw.thread_messages : [],
  };
}

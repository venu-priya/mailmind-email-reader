export type PriorityLabel = "Urgent" | "Important" | "FYI" | "Promotions";
export type EmailSource = "demo" | "gmail";
export type RiskLevel = "Safe" | "Low" | "Medium" | "High" | "Critical";
export type ActionKind = "deadline" | "meeting" | "task";
export type ActionStatus = "todo" | "done";
export type AIProvider = "gemini" | "fallback" | "cache";
export type TranslateLang = "te" | "hi";
export type WorkspaceView = "inbox" | "actions" | "ask";

export interface PriorityInfo {
  label: PriorityLabel;
  reason: string;
  confidence: number;
  provider: AIProvider;
}

export interface EmailSummaryItem {
  id: string;
  thread_id: string;
  thread_count: number;
  source: EmailSource;
  category: string;
  sender_name: string;
  sender_email: string;
  recipient_email: string;
  subject: string;
  received_at: string;
  snippet: string;
  body_text?: string;
  is_read: boolean;
  is_starred: boolean;
  has_attachments: boolean;
  priority: PriorityInfo;
  phishing_score: number;
  phishing_level: RiskLevel;
  has_action_items: boolean;
}

export interface ThreadMessage {
  id: string;
  sender_name: string;
  sender_email: string;
  subject: string;
  received_at: string;
  snippet: string;
  body_html_safe: string;
  body_text: string;
  is_current: boolean;
}

export interface EmailDetail extends EmailSummaryItem {
  body_html_safe: string;
  body_text: string;
  reply_to?: string | null;
  spf_status?: string | null;
  thread_messages: ThreadMessage[];
}

export interface BulletSummaryResponse {
  scope: "email" | "thread";
  target_id: string;
  bullets: string[];
  key_takeaway: string;
  provider: AIProvider;
  cached: boolean;
}

export interface PhishingFlag {
  excerpt: string;
  category: string;
  explanation: string;
  severity: "low" | "medium" | "high";
}

export interface SuspiciousUrl {
  url: string;
  flags: string[];
}

export interface PhishingReport {
  risk_score: number;
  risk_level: RiskLevel;
  is_suspicious: boolean;
  summary: string;
  plain_explanation: string;
  flags: PhishingFlag[];
  suspicious_urls: SuspiciousUrl[];
  prompt_injection_detected: boolean;
  recommended_action: string;
  provider: AIProvider;
}

export interface ActionItem {
  id: string;
  email_id: string;
  email_subject: string;
  sender_name: string;
  kind: ActionKind;
  title: string;
  due_date?: string | null;
  due_label?: string | null;
  priority: "high" | "medium" | "low";
  status: ActionStatus;
  source_quote?: string | null;
  notes?: string | null;
  created_at: string;
}

export interface SmartReplyOption {
  tone: "Professional" | "Friendly" | "Concise";
  subject: string;
  body: string;
}

export interface SmartRepliesResponse {
  email_id: string;
  replies: SmartReplyOption[];
  safety_note: string;
  provider: AIProvider;
  cached: boolean;
}

export interface ExplainSimpleResponse {
  email_id: string;
  simple_title: string;
  plain_summary: string;
  key_points: string[];
  jargon_explained: { term: string; meaning: string }[];
  provider: AIProvider;
  cached: boolean;
}

export interface TranslateResponse {
  email_id: string;
  target_language: TranslateLang;
  language_name: string;
  translated_subject: string;
  translated_body: string;
  translated_bullets: string[];
  provider: AIProvider;
  cached: boolean;
}

export interface BriefMeSection {
  heading: string;
  text: string;
  email_ids: string[];
}

export interface BriefMeResponse {
  title: string;
  estimated_seconds: number;
  generated_at: string;
  spoken_script: string;
  sections: BriefMeSection[];
  stats: Record<string, number>;
  provider: AIProvider;
  cached: boolean;
}

export interface CitationRef {
  email_id: string;
  subject: string;
  sender_name: string;
  received_at: string;
  priority: PriorityLabel;
  snippet: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: CitationRef[];
  provider?: AIProvider | null;
  created_at: string;
}

export interface ChatAskResponse {
  answer: ChatMessage;
  suggested_questions: string[];
}

export interface AuthStatusResponse {
  logged_in?: boolean;
  google_oauth_configured: boolean;
  gmail_connected: boolean;
  email?: string | null;
  connected_email?: string | null;
  scope: string;
  gemini_configured: boolean;
  gemini_model: string;
  force_demo_fallback: boolean;
  setup_hint?: string | null;
}


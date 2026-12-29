import type {
  ActionItem,
  ActionKind,
  ActionStatus,
  AuthStatusResponse,
  BriefMeResponse,
  BulletSummaryResponse,
  ChatAskResponse,
  ChatMessage,
  EmailDetail,
  EmailSource,
  EmailSummaryItem,
  ExplainSimpleResponse,
  PhishingReport,
  SmartRepliesResponse,
  TranslateLang,
  TranslateResponse,
} from "../types/mail";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "https://mailmind-email-reader.onrender.com").replace(/\/$/, "");
const AUTH_BASE = API_BASE || "https://mailmind-email-reader.onrender.com";

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    ...init,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) detail = String(body.detail);
    } catch {
      // ignore non-json errors
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const mailApi = {
  getEmails(params: {
    source: EmailSource;
    priority?: string;
    category?: string;
    q?: string;
    suspiciousOnly?: boolean;
    unreadOnly?: boolean;
    refresh?: boolean;
  }): Promise<EmailSummaryItem[]> {
    const sp = new URLSearchParams({ source: params.source });
    if (params.priority && params.priority !== "All") sp.set("priority", params.priority);
    if (params.category && params.category !== "All") sp.set("category", params.category);
    if (params.q?.trim()) sp.set("q", params.q.trim());
    if (params.suspiciousOnly) sp.set("suspicious_only", "true");
    if (params.unreadOnly) sp.set("unread_only", "true");
    if (params.refresh) sp.set("refresh", "true");
    return apiFetch(`/api/emails?${sp.toString()}`);
  },

  getEmail(emailId: string): Promise<EmailDetail> {
    return apiFetch(`/api/emails/${encodeURIComponent(emailId)}`);
  },

  markRead(emailId: string, isRead = true) {
    return apiFetch<{ id: string; is_read: boolean }>(
      `/api/emails/${encodeURIComponent(emailId)}/read?is_read=${isRead}`,
      { method: "PATCH" }
    );
  },

  toggleStar(emailId: string, isStarred: boolean) {
    return apiFetch<{ id: string; is_starred: boolean }>(
      `/api/emails/${encodeURIComponent(emailId)}/star?is_starred=${isStarred}`,
      { method: "PATCH" }
    );
  },

  getSummary(emailId: string, scope: "email" | "thread"): Promise<BulletSummaryResponse> {
    return apiFetch(`/api/ai/summary/${encodeURIComponent(emailId)}?scope=${scope}`);
  },

  getPhishing(emailId: string): Promise<PhishingReport> {
    return apiFetch(`/api/ai/phishing/${encodeURIComponent(emailId)}`);
  },

  getSmartReplies(emailId: string): Promise<SmartRepliesResponse> {
    return apiFetch(`/api/ai/replies/${encodeURIComponent(emailId)}`);
  },

  getExplainSimple(emailId: string): Promise<ExplainSimpleResponse> {
    return apiFetch(`/api/ai/explain/${encodeURIComponent(emailId)}`);
  },

  getTranslation(emailId: string, lang: TranslateLang): Promise<TranslateResponse> {
    return apiFetch(`/api/ai/translate/${encodeURIComponent(emailId)}?lang=${lang}`);
  },

  getBriefMe(source: EmailSource): Promise<BriefMeResponse> {
    return apiFetch(`/api/ai/brief-me?source=${source}`);
  },

  getActions(params?: {
    source?: EmailSource;
    kind?: string;
    status?: string;
    emailId?: string;
  }): Promise<ActionItem[]> {
    const sp = new URLSearchParams();
    if (params?.source) sp.set("source", params.source);
    if (params?.kind && params.kind !== "all") sp.set("kind", params.kind);
    if (params?.status && params.status !== "all") sp.set("status", params.status);
    if (params?.emailId) sp.set("email_id", params.emailId);
    const qs = sp.toString();
    return apiFetch(`/api/actions${qs ? `?${qs}` : ""}`);
  },

  extractAllActions(source: EmailSource): Promise<ActionItem[]> {
    return apiFetch(`/api/actions/extract-all?source=${encodeURIComponent(source)}`, {
      method: "POST",
    });
  },

  extractActions(emailId: string) {
    return apiFetch<{ email_id: string; items: ActionItem[]; provider: string; cached: boolean }>(
      `/api/actions/extract/${encodeURIComponent(emailId)}`,
      { method: "POST" }
    );
  },

  createAction(payload: {
    email_id: string;
    kind: ActionKind;
    title: string;
    due_date?: string;
    priority?: "high" | "medium" | "low";
    notes?: string;
  }): Promise<ActionItem> {
    return apiFetch(`/api/actions`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateAction(
    actionId: string,
    payload: { status?: ActionStatus; title?: string; notes?: string }
  ): Promise<ActionItem> {
    return apiFetch(`/api/actions/${encodeURIComponent(actionId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  deleteAction(actionId: string) {
    return apiFetch<{ deleted: boolean }>(`/api/actions/${encodeURIComponent(actionId)}`, {
      method: "DELETE",
    });
  },

  getChatHistory(source: EmailSource): Promise<ChatMessage[]> {
    return apiFetch(`/api/chat/history?source=${source}`);
  },

  clearChatHistory(source: EmailSource) {
    return apiFetch<{ cleared: boolean }>(`/api/chat/history?source=${source}`, {
      method: "DELETE",
    });
  },

  askInbox(question: string, source: EmailSource): Promise<ChatAskResponse> {
    return apiFetch(`/api/chat/ask`, {
      method: "POST",
      body: JSON.stringify({ question, source }),
    });
  },

  getAuthStatus(): Promise<AuthStatusResponse> {
    return apiFetch(`/auth/me`);
  },

  getGoogleAuthStartUrl(): string {
    return `${AUTH_BASE}/auth/google`;
  },

  getGoogleLoginUrl(): Promise<{ auth_url: string }> {
    return apiFetch(`/api/auth/google/login`);
  },

  syncGmail(): Promise<{ synced: number }> {
    return apiFetch(`/api/auth/google/sync`, { method: "POST" });
  },

  logoutGmail() {
    return apiFetch<{ logged_in?: boolean; connected: boolean }>(`/auth/logout`, {
      method: "POST",
    });
  },
};


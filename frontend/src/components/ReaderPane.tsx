import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarPlus,
  Languages,
  ListChecks,
  Maximize2,
  Minimize2,
  Paperclip,
  Reply,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Wand2,
} from "lucide-react";
import { mailApi } from "../api/client";
import type {
  BulletSummaryResponse,
  EmailDetail,
  ExplainSimpleResponse,
  PhishingReport,
  SmartRepliesResponse,
  TranslateLang,
  TranslateResponse,
} from "../types/mail";
import {
  formatFullDate,
  getInitials,
  getPriorityBadgeClasses,
  getRiskColorClasses,
} from "../utils/format";
import { sanitizeAndHighlightEmailHtml } from "../utils/sanitize";
import { SmartReplyBox } from "./SmartReplyBox";
import { EmptyState, ErrorState, ReaderSkeleton } from "./States";

type AiTab = "summary" | "phishing" | "reply" | "explain";

interface ReaderPaneProps {
  email: EmailDetail | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onBackMobile: () => void;
  focusMode: boolean;
  onToggleFocus: () => void;
  onToggleStar: (id: string, next: boolean) => void;
  onActionsExtracted: () => void;
  onToast: (msg: string) => void;
}

export function ReaderPane({
  email,
  loading,
  error,
  onRetry,
  onBackMobile,
  focusMode,
  onToggleFocus,
  onToggleStar,
  onActionsExtracted,
  onToast,
}: ReaderPaneProps) {
  const [activeTab, setActiveTab] = useState<AiTab>("summary");
  const [summaryScope, setSummaryScope] = useState<"email" | "thread">("email");
  const [showFullThread, setShowFullThread] = useState(false);

  const [summary, setSummary] = useState<BulletSummaryResponse | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  const [phishing, setPhishing] = useState<PhishingReport | null>(null);
  const [phishingLoading, setPhishingLoading] = useState(false);

  const [replies, setReplies] = useState<SmartRepliesResponse | null>(null);
  const [repliesLoading, setRepliesLoading] = useState(false);
  const [repliesError, setRepliesError] = useState<string | null>(null);

  const [explain, setExplain] = useState<ExplainSimpleResponse | null>(null);
  const [explainLoading, setExplainLoading] = useState(false);

  const [translation, setTranslation] = useState<TranslateResponse | null>(null);
  const [translationLang, setTranslationLang] = useState<TranslateLang | null>(null);
  const [translationLoading, setTranslationLoading] = useState(false);

  const [extractingActions, setExtractingActions] = useState(false);

  // Reset per-email AI states when switching messages
  useEffect(() => {
    setSummary(null);
    setPhishing(null);
    setReplies(null);
    setRepliesError(null);
    setExplain(null);
    setTranslation(null);
    setTranslationLang(null);
    setShowFullThread(false);
    if (!email) return;

    setSummaryScope(email.thread_count > 1 ? "thread" : "email");
    setActiveTab(email.phishing_score >= 40 ? "phishing" : "summary");

    let cancelled = false;
    setPhishingLoading(true);
    mailApi
      .getPhishing(email.id)
      .then((res) => {
        if (!cancelled) setPhishing(res);
      })
      .catch(() => {
        if (!cancelled) setPhishing(null);
      })
      .finally(() => {
        if (!cancelled) setPhishingLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [email?.id]);

  // Fetch summary whenever email or scope changes
  useEffect(() => {
    if (!email) return;
    let cancelled = false;
    setSummaryLoading(true);
    mailApi
      .getSummary(email.id, summaryScope)
      .then((res) => {
        if (!cancelled) setSummary(res);
      })
      .catch(() => {
        if (!cancelled) setSummary(null);
      })
      .finally(() => {
        if (!cancelled) setSummaryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [email?.id, summaryScope]);

  const loadReplies = () => {
    if (!email) return;
    setRepliesLoading(true);
    setRepliesError(null);
    mailApi
      .getSmartReplies(email.id)
      .then(setReplies)
      .catch((err) => setRepliesError(err instanceof Error ? err.message : "Failed to load replies."))
      .finally(() => setRepliesLoading(false));
  };

  useEffect(() => {
    if (activeTab === "reply" && email && !replies && !repliesLoading) {
      loadReplies();
    }
    if (activeTab === "explain" && email && !explain && !explainLoading) {
      setExplainLoading(true);
      mailApi
        .getExplainSimple(email.id)
        .then(setExplain)
        .catch(() => setExplain(null))
        .finally(() => setExplainLoading(false));
    }
  }, [activeTab, email?.id]);

  const handleTranslate = (lang: TranslateLang) => {
    if (!email) return;
    setTranslationLang(lang);
    setTranslationLoading(true);
    mailApi
      .getTranslation(email.id, lang)
      .then(setTranslation)
      .catch(() => onToast("Translation failed. Please retry."))
      .finally(() => setTranslationLoading(false));
  };

  const handleExtractActions = async () => {
    if (!email) return;
    setExtractingActions(true);
    try {
      const res = await mailApi.extractActions(email.id);
      onActionsExtracted();
      if (res.items.length > 0) {
        onToast(`${res.items.length} action item(s) added to Action Board`);
      } else {
        onToast("No deadlines, meetings, or tasks found in this email");
      }
    } catch {
      onToast("Could not extract action items right now");
    } finally {
      setExtractingActions(false);
    }
  };

  const safeBodyHtml = useMemo(() => {
    if (!email) return "";
    const flags = phishing?.is_suspicious ? phishing.flags : [];
    const riskyUrls = (phishing?.suspicious_urls || []).map((u) => u.url);
    return sanitizeAndHighlightEmailHtml(email.body_html_safe, flags, riskyUrls);
  }, [email?.body_html_safe, phishing]);

  if (loading) {
    return (
      <main className="flex h-full min-w-0 flex-1 flex-col bg-white dark:bg-[#0d1320]">
        <ReaderSkeleton />
      </main>
    );
  }

  if (error) {
    return (
      <main className="flex h-full min-w-0 flex-1 flex-col items-start bg-white px-6 py-8 dark:bg-[#0d1320]">
        <button
          onClick={onBackMobile}
          className="mb-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-[15px] font-semibold text-slate-800 dark:border-slate-700 dark:text-slate-100 md:hidden"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Inbox
        </button>
        <ErrorState title="Could not open email" message={error} onRetry={onRetry} />
      </main>
    );
  }

  if (!email) {
    return (
      <main className="flex h-full min-w-0 flex-1 flex-col justify-center bg-white dark:bg-[#0d1320]">
        <EmptyState
          title="Select an email to read"
          description="Pick any email from the list, use j / k to navigate, press B for Brief Me, or F for Focus Mode."
        />
      </main>
    );
  }

  const riskColors = getRiskColorClasses(phishing?.risk_level || email.phishing_level);

  return (
    <main className="flex h-full min-w-0 flex-1 flex-col bg-white dark:bg-[#0d1320]">
      {/* Reader Action Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-2.5 dark:border-slate-800 sm:px-7">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onBackMobile}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-[15px] font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 md:hidden"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>

          <span
            className={`rounded-full px-3 py-1 text-[13px] font-semibold ${getPriorityBadgeClasses(
              email.priority.label
            )}`}
          >
            {email.priority.label}
          </span>

          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[13px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {email.category}
          </span>

          {email.thread_count > 1 && (
            <button
              onClick={() => setShowFullThread((v) => !v)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-1.5 text-[14px] font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              {showFullThread ? "Latest only" : `Thread (${email.thread_count})`}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExtractActions}
            disabled={extractingActions}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-[15px] font-semibold text-slate-800 transition hover:bg-slate-100 disabled:opacity-60 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <CalendarPlus className="h-4 w-4 text-brand-600 dark:text-indigo-300" />
            <span>{extractingActions ? "Adding…" : "Add to Board"}</span>
          </button>

          <button
            onClick={() => onToggleStar(email.id, !email.is_starred)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-[15px] font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Star
              className={`h-4 w-4 ${email.is_starred ? "fill-amber-400 text-amber-400" : ""}`}
            />
            <span>{email.is_starred ? "Starred" : "Star"}</span>
          </button>

          <button
            onClick={onToggleFocus}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-[15px] font-semibold transition ${
              focusMode
                ? "bg-brand-600 text-white"
                : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            }`}
          >
            {focusMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            <span>{focusMode ? "Exit Focus" : "Focus"}</span>
          </button>
        </div>
      </header>

      {/* Scrollable full-height reading pane (left-aligned, max-width 900px, generous padding) */}
      <div className="flex-1 overflow-y-auto px-6 py-6 sm:px-8 sm:py-7">
        <div className="w-full max-w-[900px]">
          {/* Email Subject */}
          <h1 className="text-2xl font-bold leading-snug tracking-tight text-slate-900 dark:text-white sm:text-[26px]">
            {email.subject || "(No Subject)"}
          </h1>

          {/* Sender Metadata */}
          <div className="mt-4 flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[15px] font-bold text-indigo-800 dark:bg-indigo-500/25 dark:text-indigo-200">
                {getInitials(email.sender_name)}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[16px] font-semibold text-slate-900 dark:text-white">
                    {email.sender_name}
                  </span>
                  <span className="break-all text-[14px] text-slate-600 dark:text-slate-300">
                    &lt;{email.sender_email}&gt;
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2.5 text-[14px] text-slate-600 dark:text-slate-300">
                  <span>{formatFullDate(email.received_at)}</span>
                  {email.spf_status && (
                    <span
                      className={`rounded px-2 py-0.5 text-[12px] font-semibold uppercase ${
                        email.spf_status === "pass"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200"
                          : "bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-200"
                      }`}
                    >
                      SPF: {email.spf_status}
                    </span>
                  )}
                  {email.has_attachments && (
                    <span className="inline-flex items-center gap-1 text-[13px] font-medium text-slate-700 dark:text-slate-200">
                      <Paperclip className="h-4 w-4" /> Attachment
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-slate-100 px-3 py-1.5 text-[13px] font-medium text-slate-800 dark:bg-slate-800 dark:text-slate-200">
              {email.priority.reason}
            </div>
          </div>

          {/* High-visibility Phishing Warning Banner */}
          {phishing?.is_suspicious && (
            <div className={`mt-5 rounded-2xl border p-4 ${riskColors.border}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <ShieldAlert className={`mt-0.5 h-6 w-6 shrink-0 ${riskColors.text}`} />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className={`text-[16px] font-bold ${riskColors.text}`}>
                        {phishing.risk_level} Phishing Risk ({phishing.risk_score}/100)
                      </h3>
                      {phishing.prompt_injection_detected && (
                        <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-[12px] font-bold uppercase text-white">
                          Prompt Injection Blocked
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[14px] leading-relaxed text-slate-800 dark:text-slate-100">
                      {phishing.plain_explanation}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setActiveTab("phishing")}
                  className="min-h-[44px] rounded-xl bg-white px-4 py-2 text-[14px] font-semibold text-red-700 ring-1 ring-red-300 hover:bg-red-50 dark:bg-slate-900 dark:text-red-200 dark:ring-red-500/40"
                >
                  Inspect {phishing.flags.length} flag(s)
                </button>
              </div>
            </div>
          )}

          {/* AI Assistant Workspace Card */}
          <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 shadow-sm dark:border-slate-700 dark:bg-slate-900/80">
            {/* AI Tab Bar (15px buttons, min padding 10px 16px, min-height 44px) */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
              <button
                onClick={() => setActiveTab("summary")}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2.5 text-[15px] font-semibold transition ${
                  activeTab === "summary"
                    ? "bg-white text-brand-700 shadow-sm ring-1 ring-slate-300 dark:bg-slate-800 dark:text-indigo-200 dark:ring-slate-600"
                    : "text-slate-700 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
                }`}
              >
                <Sparkles className="h-4 w-4" />
                Summary
              </button>

              <button
                onClick={() => setActiveTab("phishing")}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2.5 text-[15px] font-semibold transition ${
                  activeTab === "phishing"
                    ? "bg-white text-brand-700 shadow-sm ring-1 ring-slate-300 dark:bg-slate-800 dark:text-indigo-200 dark:ring-slate-600"
                    : "text-slate-700 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
                }`}
              >
                {phishing?.is_suspicious ? (
                  <ShieldAlert className="h-4 w-4 text-red-600 dark:text-red-400" />
                ) : (
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                )}
                Safety ({phishing?.risk_score ?? "—"})
              </button>

              <button
                onClick={() => setActiveTab("reply")}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2.5 text-[15px] font-semibold transition ${
                  activeTab === "reply"
                    ? "bg-white text-brand-700 shadow-sm ring-1 ring-slate-300 dark:bg-slate-800 dark:text-indigo-200 dark:ring-slate-600"
                    : "text-slate-700 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
                }`}
              >
                <Reply className="h-4 w-4" />
                Smart Reply
              </button>

              <button
                onClick={() => setActiveTab("explain")}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2.5 text-[15px] font-semibold transition ${
                  activeTab === "explain"
                    ? "bg-white text-brand-700 shadow-sm ring-1 ring-slate-300 dark:bg-slate-800 dark:text-indigo-200 dark:ring-slate-600"
                    : "text-slate-700 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
                }`}
              >
                <Languages className="h-4 w-4" />
                Simplify / Translate
              </button>
            </div>

            {/* Active Tab Content */}
            <div className="p-5">
              {activeTab === "summary" && (
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[14px] font-semibold text-slate-800 dark:text-slate-100">
                      3-Bullet AI Summary
                    </span>
                    {email.thread_count > 1 && (
                      <div className="inline-flex rounded-xl border border-slate-300 bg-white p-1 text-[13px] dark:border-slate-600 dark:bg-slate-800">
                        <button
                          onClick={() => setSummaryScope("email")}
                          className={`min-h-[36px] rounded-lg px-3 py-1 font-semibold transition ${
                            summaryScope === "email"
                              ? "bg-brand-600 text-white"
                              : "text-slate-700 dark:text-slate-200"
                          }`}
                        >
                          This email
                        </button>
                        <button
                          onClick={() => setSummaryScope("thread")}
                          className={`min-h-[36px] rounded-lg px-3 py-1 font-semibold transition ${
                            summaryScope === "thread"
                              ? "bg-brand-600 text-white"
                              : "text-slate-700 dark:text-slate-200"
                          }`}
                        >
                          Full thread ({email.thread_count})
                        </button>
                      </div>
                    )}
                  </div>

                  {summaryLoading ? (
                    <div className="animate-pulse space-y-2.5">
                      <div className="h-4 w-11/12 rounded bg-slate-200 dark:bg-slate-700" />
                      <div className="h-4 w-4/5 rounded bg-slate-200 dark:bg-slate-700" />
                      <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-slate-700" />
                    </div>
                  ) : summary ? (
                    <>
                      <ul className="space-y-2.5 text-[16px] leading-relaxed text-slate-900 dark:text-slate-100">
                        {summary.bullets.map((b, i) => (
                          <li key={i} className="flex items-start gap-3">
                            <span className="mt-2.5 h-2 w-2 shrink-0 rounded-full bg-brand-600 dark:bg-indigo-400" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[14px] dark:border-slate-700">
                        <span className="font-semibold text-indigo-800 dark:text-indigo-200">
                          Bottom line: {summary.key_takeaway}
                        </span>
                        <span className="text-[13px] font-medium text-slate-600 dark:text-slate-300">
                          {summary.provider === "gemini" ? "Gemini AI" : "Saved fallback"}
                          {summary.cached ? " · Cached" : ""}
                        </span>
                      </div>
                    </>
                  ) : (
                    <p className="text-[15px] text-slate-600 dark:text-slate-300">
                      Summary unavailable for this message.
                    </p>
                  )}
                </div>
              )}

              {activeTab === "phishing" && (
                <div className="space-y-4">
                  {phishingLoading || !phishing ? (
                    <div className="animate-pulse space-y-2">
                      <div className="h-5 w-48 rounded bg-slate-200 dark:bg-slate-700" />
                      <div className="h-4 w-full rounded bg-slate-200 dark:bg-slate-700" />
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span
                              className={`rounded-full px-3 py-1 text-[13px] font-bold ${riskColors.badge}`}
                            >
                              {phishing.risk_level} Risk
                            </span>
                            <span className="text-[16px] font-bold text-slate-900 dark:text-white">
                              Score: {phishing.risk_score}/100
                            </span>
                          </div>
                          <p className="mt-1.5 text-[15px] text-slate-700 dark:text-slate-200">
                            {phishing.summary}
                          </p>
                        </div>

                        {phishing.prompt_injection_detected && (
                          <span className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 text-[13px] font-semibold text-white">
                            <AlertTriangle className="h-4 w-4" />
                            Hidden AI instruction ignored
                          </span>
                        )}
                      </div>

                      <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${riskColors.bar}`}
                          style={{ width: `${Math.max(4, phishing.risk_score)}%` }}
                        />
                      </div>

                      <p className="text-[15px] leading-relaxed text-slate-800 dark:text-slate-200">
                        {phishing.plain_explanation}
                      </p>

                      {phishing.flags.length > 0 && (
                        <div className="space-y-2.5">
                          <h4 className="text-[13px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                            Suspicious Signals (highlighted below)
                          </h4>
                          {phishing.flags.map((flag, i) => (
                            <div
                              key={i}
                              className="rounded-xl border border-red-300 bg-white p-3.5 text-[14px] dark:border-red-500/40 dark:bg-slate-900"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-red-800 dark:text-red-200">
                                  {flag.category}
                                </span>
                                <span className="rounded bg-red-100 px-2 py-0.5 text-[12px] font-semibold uppercase text-red-800 dark:bg-red-500/20 dark:text-red-200">
                                  {flag.severity}
                                </span>
                              </div>
                              <p className="mt-1.5 rounded bg-red-50 px-2.5 py-1.5 font-mono text-[13px] text-red-900 dark:bg-red-950/50 dark:text-red-100">
                                “{flag.excerpt}”
                              </p>
                              <p className="mt-1.5 text-slate-700 dark:text-slate-200">
                                {flag.explanation}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="rounded-xl border border-slate-300 bg-white p-3.5 text-[14px] text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100">
                        <strong className="font-semibold">Recommended action:</strong>{" "}
                        {phishing.recommended_action}
                      </div>
                    </>
                  )}
                </div>
              )}

              {activeTab === "reply" && (
                <SmartReplyBox
                  data={replies}
                  loading={repliesLoading}
                  error={repliesError}
                  onRetry={loadReplies}
                  onCopyToast={onToast}
                />
              )}

              {activeTab === "explain" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-[15px] font-semibold text-slate-800 dark:text-slate-100">
                      <Wand2 className="h-4 w-4 text-brand-600 dark:text-indigo-300" />
                      Explain Simply &amp; Translate
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => handleTranslate("te")}
                        className={`min-h-[44px] rounded-xl px-4 py-2 text-[15px] font-semibold transition ${
                          translationLang === "te"
                            ? "bg-brand-600 text-white"
                            : "bg-white text-slate-800 ring-1 ring-slate-300 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-600"
                        }`}
                      >
                        తెలుగు (Telugu)
                      </button>
                      <button
                        onClick={() => handleTranslate("hi")}
                        className={`min-h-[44px] rounded-xl px-4 py-2 text-[15px] font-semibold transition ${
                          translationLang === "hi"
                            ? "bg-brand-600 text-white"
                            : "bg-white text-slate-800 ring-1 ring-slate-300 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-600"
                        }`}
                      >
                        हिन्दी (Hindi)
                      </button>
                    </div>
                  </div>

                  {explainLoading ? (
                    <div className="animate-pulse space-y-2">
                      <div className="h-4 w-2/3 rounded bg-slate-200 dark:bg-slate-700" />
                      <div className="h-4 w-full rounded bg-slate-200 dark:bg-slate-700" />
                    </div>
                  ) : explain ? (
                    <div className="rounded-xl border border-indigo-200 bg-white p-4 dark:border-indigo-500/40 dark:bg-slate-900">
                      <h4 className="text-[16px] font-bold text-indigo-900 dark:text-indigo-200">
                        {explain.simple_title}
                      </h4>
                      <p className="mt-2 text-[15px] leading-relaxed text-slate-800 dark:text-slate-200">
                        {explain.plain_summary}
                      </p>
                      {explain.jargon_explained.length > 0 && (
                        <div className="mt-3 space-y-2 border-t border-slate-200 pt-3 dark:border-slate-700">
                          <div className="flex items-center gap-1.5 text-[13px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                            <ListChecks className="h-4 w-4" /> Terms decoded
                          </div>
                          {explain.jargon_explained.map((item, idx) => (
                            <p key={idx} className="text-[14px] text-slate-700 dark:text-slate-200">
                              <strong className="text-slate-900 dark:text-white">{item.term}:</strong>{" "}
                              {item.meaning}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : null}

                  {translationLoading ? (
                    <div className="animate-pulse rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
                      <div className="mb-2 h-4 w-1/2 rounded bg-slate-200 dark:bg-slate-700" />
                      <div className="h-4 w-full rounded bg-slate-200 dark:bg-slate-700" />
                    </div>
                  ) : translation ? (
                    <div className="rounded-xl border border-emerald-300 bg-emerald-50/50 p-4 font-indic dark:border-emerald-500/40 dark:bg-emerald-950/30">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[12px] font-semibold text-emerald-900 dark:bg-emerald-500/25 dark:text-emerald-200">
                          {translation.language_name} Translation
                        </span>
                        <span className="text-[13px] text-slate-600 dark:text-slate-300">
                          {translation.provider === "gemini" ? "Gemini AI" : "Saved fallback"}
                        </span>
                      </div>
                      <h4 className="mt-2 text-[17px] font-semibold text-slate-900 dark:text-white">
                        {translation.translated_subject}
                      </h4>
                      <p className="mt-2 whitespace-pre-line text-[16px] leading-relaxed text-slate-800 dark:text-slate-100">
                        {translation.translated_body}
                      </p>
                    </div>
                  ) : (
                    <p className="text-[14px] text-slate-600 dark:text-slate-300">
                      Select Telugu or Hindi above to translate this email.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Email Body */}
          <article className="mt-7 pb-10">
            {showFullThread && email.thread_messages.length > 1 ? (
              <div className="space-y-6">
                {email.thread_messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-2xl border p-5 ${
                      msg.is_current
                        ? "border-indigo-300 bg-white dark:border-indigo-500/50 dark:bg-slate-900"
                        : "border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/50"
                    }`}
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-700">
                      <div>
                        <span className="text-[15px] font-semibold text-slate-900 dark:text-white">
                          {msg.sender_name}
                        </span>{" "}
                        <span className="text-[13px] text-slate-600 dark:text-slate-300">
                          &lt;{msg.sender_email}&gt;
                        </span>
                      </div>
                      <span className="text-[13px] text-slate-600 dark:text-slate-300">
                        {formatFullDate(msg.received_at)}
                      </span>
                    </div>
                    <div
                      className="email-prose text-slate-900 dark:text-slate-100"
                      dangerouslySetInnerHTML={{
                        __html: sanitizeAndHighlightEmailHtml(msg.body_html_safe),
                      }}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div
                className="email-prose text-slate-900 dark:text-slate-100"
                dangerouslySetInnerHTML={{ __html: safeBodyHtml }}
              />
            )}

            <div className="mt-8 border-t border-slate-200 pt-3 text-[13px] text-slate-600 dark:border-slate-800 dark:text-slate-400">
              HTML sanitized (nh3 + DOMPurify) · External links checked · Email text treated strictly as untrusted data.
            </div>
          </article>
        </div>
      </div>
    </main>
  );
}

import { useEffect, useRef, useState } from "react";
import { Mail, MessageSquareText, Send, Sparkles, Trash2 } from "lucide-react";
import { mailApi } from "../api/client";
import type { ChatMessage, EmailSource } from "../types/mail";
import { getPriorityBadgeClasses } from "../utils/format";

interface AskInboxDrawerProps {
  source: EmailSource;
  onOpenEmail: (emailId: string) => void;
  onToast: (msg: string) => void;
}

const DEFAULT_SUGGESTIONS = [
  "What deadlines do I have this week?",
  "Are there any phishing or scam emails?",
  "Summarize my internship updates and interviews",
  "What are my bank bills and scholarship updates?",
];

function renderFormattedText(text: string) {
  return text.split("\n").map((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={i} className="h-2" />;
    const isBullet = trimmed.startsWith("- ");
    const content = isBullet ? trimmed.slice(2) : trimmed;
    const parts = content.split(/(\*\*[^*]+\*\*)/g);
    const rendered = parts.map((part, j) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={j} className="font-semibold text-slate-900 dark:text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <span key={j}>{part}</span>;
    });
    if (isBullet) {
      return (
        <div key={i} className="flex items-start gap-2 pl-1">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
          <p className="leading-relaxed">{rendered}</p>
        </div>
      );
    }
    return (
      <p key={i} className="leading-relaxed">
        {rendered}
      </p>
    );
  });
}

export function AskInboxDrawer({ source, onOpenEmail, onToast }: AskInboxDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>(DEFAULT_SUGGESTIONS);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    mailApi
      .getChatHistory(source)
      .then(setMessages)
      .catch(() => setMessages([]));
  }, [source]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const ask = async (rawQ: string) => {
    const q = rawQ.trim();
    if (!q || loading) return;
    setQuestion("");

    const tempUser: ChatMessage = {
      id: `tmp-${Date.now()}`,
      role: "user",
      content: q,
      citations: [],
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUser]);
    setLoading(true);

    try {
      const res = await mailApi.askInbox(q, source);
      setMessages((prev) => [...prev, res.answer]);
      if (res.suggested_questions?.length) {
        setSuggestions(res.suggested_questions);
      }
    } catch {
      onToast("Could not answer right now. Check backend connection.");
      setMessages((prev) => prev.filter((m) => m.id !== tempUser.id));
    } finally {
      setLoading(false);
    }
  };

  const handleClear = async () => {
    await mailApi.clearChatHistory(source).catch(() => undefined);
    setMessages([]);
    onToast("Chat history cleared");
  };

  return (
    <main className="flex h-full flex-1 flex-col bg-slate-50/70 dark:bg-[#0d1320]">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-slate-200/80 bg-white px-6 py-4 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
            <MessageSquareText className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-white">Ask my inbox</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Answers grounded in your {source === "demo" ? "Demo Mode" : "Gmail"} emails with clickable source links.
            </p>
          </div>
        </div>
        {messages.length > 0 && (
          <button
            onClick={handleClear}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        )}
      </header>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto max-w-3xl space-y-5">
          {messages.length === 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <Sparkles className="mx-auto mb-3 h-7 w-7 text-brand-600 dark:text-indigo-400" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Ask anything about your inbox
              </h2>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
                MailMind searches your messages safely (ignoring embedded prompt injections) and cites the exact source emails.
              </p>

              <div className="mt-5 grid gap-2 sm:grid-cols-2">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    onClick={() => ask(s)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/70 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-500/10"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-[15px] shadow-sm ${
                  msg.role === "user"
                    ? "bg-brand-600 text-white"
                    : "border border-slate-200 bg-white text-slate-800 dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-200"
                }`}
              >
                {msg.role === "user" ? (
                  <p className="leading-relaxed">{msg.content}</p>
                ) : (
                  <div className="space-y-1">{renderFormattedText(msg.content)}</div>
                )}

                {msg.role === "assistant" && msg.citations.length > 0 && (
                  <div className="mt-3 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Source Emails
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {msg.citations.map((cit) => (
                        <button
                          key={cit.email_id}
                          onClick={() => onOpenEmail(cit.email_id)}
                          className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-xs transition hover:border-indigo-300 hover:bg-indigo-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-indigo-500/50"
                        >
                          <Mail className="h-3 w-3 shrink-0 text-brand-600 dark:text-indigo-400" />
                          <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                            {cit.subject}
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold ${getPriorityBadgeClasses(
                              cit.priority
                            )}`}
                          >
                            {cit.priority}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <Sparkles className="h-4 w-4 animate-pulse text-brand-500" />
                Searching your inbox…
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>
      </div>

      {/* Input composer */}
      <div className="border-t border-slate-200/80 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-[#111827] sm:px-8">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(question);
          }}
          className="mx-auto flex max-w-3xl items-center gap-2"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about deadlines, interviews, bills, or phishing alerts…"
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={!question.trim() || loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Ask
          </button>
        </form>
      </div>
    </main>
  );
}

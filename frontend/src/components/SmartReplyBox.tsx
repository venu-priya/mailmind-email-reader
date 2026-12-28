import { useEffect, useState } from "react";
import { Check, Copy, Lock, Sparkles } from "lucide-react";
import type { SmartRepliesResponse } from "../types/mail";

interface SmartReplyBoxProps {
  data: SmartRepliesResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onCopyToast: (msg: string) => void;
}

export function SmartReplyBox({
  data,
  loading,
  error,
  onRetry,
  onCopyToast,
}: SmartReplyBoxProps) {
  const [activeToneIdx, setActiveToneIdx] = useState(0);
  const [draftBody, setDraftBody] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setActiveToneIdx(0);
    if (data?.replies?.[0]) {
      setDraftBody(data.replies[0].body);
    }
  }, [data]);

  const handleSelectTone = (idx: number) => {
    setActiveToneIdx(idx);
    if (data?.replies?.[idx]) {
      setDraftBody(data.replies[idx].body);
    }
    setCopied(false);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draftBody);
      setCopied(true);
      onCopyToast("Reply draft copied to clipboard (not sent)");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onCopyToast("Select the draft text and press Ctrl+C to copy");
    }
  };

  if (loading) {
    return (
      <div className="animate-pulse space-y-3 py-2">
        <div className="flex gap-2">
          <div className="h-8 w-28 rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="h-8 w-24 rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="h-8 w-24 rounded-lg bg-slate-200 dark:bg-slate-800" />
        </div>
        <div className="h-32 w-full rounded-xl bg-slate-100 dark:bg-slate-800/60" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-300">
        {error || "Smart replies unavailable."}{" "}
        <button onClick={onRetry} className="font-semibold underline">
          Retry
        </button>
      </div>
    );
  }

  const current = data.replies[activeToneIdx];

  return (
    <div className="space-y-3">
      {/* Tone selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800/70">
          {data.replies.map((reply, idx) => (
            <button
              key={reply.tone}
              onClick={() => handleSelectTone(idx)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeToneIdx === idx
                  ? "bg-white text-brand-700 shadow-sm dark:bg-slate-900 dark:text-indigo-300"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              {reply.tone}
            </button>
          ))}
        </div>

        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
          <Lock className="h-3 w-3" />
          Never sends automatically
        </span>
      </div>

      {/* Subject preview */}
      {current?.subject && (
        <div className="text-xs text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-slate-700 dark:text-slate-300">Subject:</span>{" "}
          {current.subject}
        </div>
      )}

      {/* Editable reply textarea */}
      <textarea
        value={draftBody}
        onChange={(e) => setDraftBody(e.target.value)}
        rows={6}
        className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-[15px] leading-relaxed text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        aria-label="Editable smart reply draft"
      />

      {/* Footer actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <Sparkles className="h-3.5 w-3.5 text-brand-500" />
          Drafted via {data.provider === "gemini" ? "Gemini AI" : data.cached ? "cache" : "saved demo fallback"} · Edit freely before copying
        </span>

        <button
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied!" : "Copy Draft"}
        </button>
      </div>
    </div>
  );
}


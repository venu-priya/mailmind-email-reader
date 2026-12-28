import { useEffect, useState } from "react";
import { Headphones, Pause, Play, Square, Volume2, X } from "lucide-react";
import { mailApi } from "../api/client";
import { useSpeech } from "../hooks/useSpeech";
import type { BriefMeResponse, EmailSource } from "../types/mail";

interface BriefMeModalProps {
  open: boolean;
  source: EmailSource;
  resetToken: number;
  onClose: () => void;
  onOpenEmail: (emailId: string) => void;
}

const RATES = [0.9, 1.0, 1.15, 1.25];

export function BriefMeModal({ open, source, resetToken, onClose, onOpenEmail }: BriefMeModalProps) {
  const [data, setData] = useState<BriefMeResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const speech = useSpeech();

  // Clear cached briefing immediately whenever source changes or session resets
  useEffect(() => {
    speech.stop();
    setData(null);
    setError(null);
  }, [source, resetToken]);

  useEffect(() => {
    if (!open) {
      speech.stop();
      return;
    }
    let cancelled = false;
    setData(null);
    setLoading(true);
    setError(null);
    mailApi
      .getBriefMe(source)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to generate briefing.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, source, resetToken]);

  if (!open) return null;

  const sourceLabel = source === "demo" ? "Source: Demo emails" : "Source: Your Gmail";

  const handlePlayPause = () => {
    if (!data) return;
    if (speech.status === "playing") {
      speech.pause();
    } else if (speech.status === "paused") {
      speech.resume();
    } else {
      speech.speak(data.spoken_script);
    }
  };

  const handleRateChange = (nextRate: number) => {
    speech.setRate(nextRate);
    if (speech.status === "playing" && data) {
      speech.speak(data.spoken_script, nextRate);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Brief Me spoken inbox summary"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-300 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111827]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Hero Header */}
        <div className="bg-gradient-to-br from-indigo-600 via-violet-600 to-indigo-700 px-6 py-5 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
                <Headphones className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold">Brief Me — Audio Summary</h2>
                <p className="text-[13px] font-medium text-indigo-100">{sourceLabel}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              aria-label="Close Brief Me"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-white hover:bg-white/20"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Player Controls */}
          {data && (
            <div className="mt-4 rounded-2xl bg-white/15 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={handlePlayPause}
                    disabled={!speech.supported}
                    className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full bg-white text-indigo-700 shadow-lg transition hover:scale-105 disabled:opacity-50"
                    aria-label={speech.status === "playing" ? "Pause briefing" : "Play briefing"}
                  >
                    {speech.status === "playing" ? (
                      <Pause className="h-5 w-5 fill-current" />
                    ) : (
                      <Play className="ml-0.5 h-5 w-5 fill-current" />
                    )}
                  </button>
                  <button
                    onClick={speech.stop}
                    disabled={speech.status === "idle"}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-white/20 text-white transition hover:bg-white/30 disabled:opacity-40"
                    aria-label="Stop briefing"
                  >
                    <Square className="h-4 w-4 fill-current" />
                  </button>

                  <div className="ml-1 flex h-6 items-end gap-1" aria-hidden="true">
                    {[1, 2, 3, 4, 5].map((bar) => (
                      <span
                        key={bar}
                        className={`w-1 rounded-full bg-white/90 ${
                          speech.status === "playing" ? `h-full animate-wave-${bar}` : "h-2 opacity-60"
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
                  <Volume2 className="mr-1 h-4 w-4 text-indigo-100" />
                  {RATES.map((r) => (
                    <button
                      key={r}
                      onClick={() => handleRateChange(r)}
                      className={`min-h-[36px] rounded-lg px-2.5 py-1 font-semibold transition ${
                        speech.rate === r ? "bg-white text-indigo-700" : "text-white hover:bg-white/20"
                      }`}
                    >
                      {r}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-white/25">
                <div
                  className="h-full rounded-full bg-white transition-all duration-300"
                  style={{ width: `${speech.progress}%` }}
                />
              </div>

              {!speech.supported && (
                <p className="mt-2 text-[13px] text-amber-200">
                  Browser speech synthesis is unavailable — read the full briefing below.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Briefing Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {loading ? (
            <div className="space-y-3">
              <p className="text-[15px] font-medium text-slate-600 dark:text-slate-300">
                Preparing briefing from {source === "demo" ? "demo emails" : "your Gmail inbox"}…
              </p>
              <div className="h-20 w-full animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
              <div className="h-20 w-full animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
            </div>
          ) : error ? (
            <p className="text-[15px] text-rose-700 dark:text-rose-300">{error}</p>
          ) : data ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                {[
                  { label: "Total", value: data.stats.total ?? 0, tone: "text-slate-900 dark:text-white" },
                  { label: "Urgent", value: data.stats.urgent ?? 0, tone: "text-rose-600 dark:text-rose-300" },
                  { label: "Important", value: data.stats.important ?? 0, tone: "text-amber-700 dark:text-amber-300" },
                  { label: "FYI", value: data.stats.fyi ?? 0, tone: "text-sky-700 dark:text-sky-300" },
                  { label: "Risk", value: data.stats.suspicious ?? 0, tone: "text-red-700 dark:text-red-300" },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-center dark:border-slate-700 dark:bg-slate-900"
                  >
                    <div className={`text-xl font-bold ${stat.tone}`}>{stat.value}</div>
                    <div className="text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                      {stat.label}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-3">
                {data.sections.map((sec, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <h3 className="text-[16px] font-bold text-slate-900 dark:text-white">
                      {sec.heading}
                    </h3>
                    <p className="mt-1.5 whitespace-pre-line text-[15px] leading-relaxed text-slate-800 dark:text-slate-200">
                      {sec.text}
                    </p>
                    {sec.email_ids.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {sec.email_ids.map((eid) => (
                          <button
                            key={eid}
                            onClick={() => {
                              onOpenEmail(eid);
                              onClose();
                            }}
                            className="min-h-[38px] rounded-lg bg-white px-3 py-1.5 text-[13px] font-semibold text-brand-700 ring-1 ring-slate-300 hover:bg-indigo-50 dark:bg-slate-800 dark:text-indigo-200 dark:ring-slate-600"
                          >
                            Open email
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <details className="rounded-xl border border-slate-200 px-4 py-3 text-[14px] text-slate-700 dark:border-slate-700 dark:text-slate-200">
                <summary className="cursor-pointer font-semibold text-slate-900 dark:text-white">
                  Full spoken transcript ({data.estimated_seconds}s · {data.provider === "gemini" ? "Gemini AI" : "Rule summary"})
                </summary>
                <p className="mt-2.5 leading-relaxed">{data.spoken_script}</p>
              </details>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

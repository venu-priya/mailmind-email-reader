import { useState } from "react";
import { CheckCircle2, Lock, LogOut, Mail, RefreshCw, ShieldCheck, X } from "lucide-react";
import { mailApi } from "../api/client";
import type { AuthStatusResponse } from "../types/mail";

interface GmailModalProps {
  open: boolean;
  authStatus: AuthStatusResponse | null;
  onClose: () => void;
  onRefreshStatus: () => void;
  onSwitchedToGmail: () => void;
  onToast: (msg: string) => void;
}

export function GmailModal({
  open,
  authStatus,
  onClose,
  onRefreshStatus,
  onSwitchedToGmail,
  onToast,
}: GmailModalProps) {
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleConnect = () => {
    setBusy(true);
    window.location.href = mailApi.getGoogleAuthStartUrl();
  };

  const handleSync = async () => {
    setBusy(true);
    try {
      const res = await mailApi.syncGmail();
      onToast(`Synced ${res.synced} Gmail message(s) (read-only)`);
      onSwitchedToGmail();
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Sync failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await mailApi.logoutGmail();
      onRefreshStatus();
      onToast("Disconnected Gmail & switched back to Demo Mode");
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Gmail and AI Settings"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#111827]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
              <Mail className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Gmail &amp; AI Configuration
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Strictly read-only OAuth · API keys stay in <code>.env</code>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Status cards */}
        <div className="space-y-3">
          {/* Gemini status */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900 dark:text-white">Gemini API</span>
              <span
                className={`rounded-full px-2 py-0.5 font-semibold ${
                  authStatus?.gemini_configured
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                    : "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                }`}
              >
                {authStatus?.gemini_configured ? `Live (${authStatus.gemini_model})` : "Saved Fallback Mode"}
              </span>
            </div>
            <p className="mt-1 text-slate-500 dark:text-slate-400">
              {authStatus?.gemini_configured
                ? "New analyses call Gemini and cache results in SQLite. Falls back automatically if rate-limited."
                : "No GEMINI_API_KEY detected in backend/.env — using precomputed demo AI outputs seamlessly."}
            </p>
          </div>

          {/* Gmail OAuth section */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Google OAuth (Read-Only)
              </span>
              <span className="rounded-full bg-slate-200 px-2 py-0.5 font-mono text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                gmail.readonly
              </span>
            </div>

            {authStatus?.gmail_connected ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Connected as <strong>{authStatus.connected_email}</strong></span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={handleSync}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
                    Sync Latest 30
                  </button>
                  <button
                    onClick={handleLogout}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:bg-slate-800 dark:text-rose-400"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Disconnect
                  </button>
                </div>
              </div>
            ) : authStatus?.google_oauth_configured ? (
              <div className="space-y-3">
                <p className="leading-relaxed text-slate-600 dark:text-slate-300">
                  Sign in with Google to analyze your real Gmail inbox. MailMind only requests{" "}
                  <strong>read-only access</strong> and never sends, modifies, or deletes emails.
                </p>
                <button
                  onClick={handleConnect}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-50"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Continue with Google (Read-Only)
                </button>
              </div>
            ) : (
              <div className="space-y-2 text-slate-600 dark:text-slate-300">
                <p>{authStatus?.setup_hint || "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env to connect Gmail."}</p>
                <pre className="overflow-x-auto rounded-xl bg-slate-900 p-3 font-mono text-[11px] text-slate-100">
{`GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
GOOGLE_REDIRECT_URI=http://localhost:8000/auth/callback`}
                </pre>
                <p className="text-[11px] text-slate-500">
                  Demo Mode includes 25 realistic emails (college, internship, bank, spam &amp; phishing) and works instantly with zero login.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}


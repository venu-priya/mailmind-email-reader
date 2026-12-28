import {
  CheckSquare,
  Headphones,
  Inbox,
  Keyboard,
  LogOut,
  Mail,
  MessageSquareText,
  Moon,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
} from "lucide-react";
import type { AuthStatusResponse, EmailSource, WorkspaceView } from "../types/mail";
import { getCategoryDotColor } from "../utils/format";

interface SidebarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  source: EmailSource;
  onChangeSource: (src: EmailSource) => void;
  priorityFilter: string;
  onSelectPriority: (p: string) => void;
  categoryFilter: string;
  onSelectCategory: (c: string) => void;
  suspiciousOnly: boolean;
  onToggleSuspicious: () => void;
  counts: {
    all: number;
    urgent: number;
    important: number;
    fyi: number;
    promotions: number;
    suspicious: number;
    openActions: number;
  };
  authStatus: AuthStatusResponse | null;
  onOpenBriefMe: () => void;
  onOpenGmailModal: () => void;
  onConnectGmail: () => void;
  onDisconnectGmail: () => void;
  onOpenShortcuts: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

const PRIORITIES = [
  { key: "All", label: "All Mail" },
  { key: "Urgent", label: "Urgent" },
  { key: "Important", label: "Important" },
  { key: "FYI", label: "FYI" },
  { key: "Promotions", label: "Promotions" },
];

const CATEGORIES = ["College", "Internship", "Bank", "Promotions", "Phishing"];

export function Sidebar({
  activeView,
  onSelectView,
  source,
  onChangeSource,
  priorityFilter,
  onSelectPriority,
  categoryFilter,
  onSelectCategory,
  suspiciousOnly,
  onToggleSuspicious,
  counts,
  authStatus,
  onOpenBriefMe,
  onOpenGmailModal,
  onConnectGmail,
  onDisconnectGmail,
  onOpenShortcuts,
  darkMode,
  onToggleDarkMode,
}: SidebarProps) {
  const getPriorityCount = (key: string) => {
    switch (key) {
      case "Urgent":
        return counts.urgent;
      case "Important":
        return counts.important;
      case "FYI":
        return counts.fyi;
      case "Promotions":
        return counts.promotions;
      default:
        return counts.all;
    }
  };

  return (
    <aside className="flex h-full w-full flex-col border-r border-slate-200 bg-slate-50 px-3 py-3.5 dark:border-slate-800 dark:bg-[#0f1623] lg:w-[260px] lg:shrink-0">
      {/* Mode switcher: Demo Mode toggle vs Gmail */}
      <div className="mb-3 space-y-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="grid grid-cols-2 gap-1 text-[14px] font-semibold">
          <button
            onClick={() => onChangeSource("demo")}
            className={`min-h-[44px] rounded-lg px-2.5 py-2 transition ${
              source === "demo"
                ? "bg-brand-600 text-white shadow-sm"
                : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            Demo Mode
          </button>
          <button
            onClick={() => onChangeSource("gmail")}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 transition ${
              source === "gmail"
                ? "bg-brand-600 text-white shadow-sm"
                : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            <Mail className="h-4 w-4 shrink-0" />
            Gmail
          </button>
        </div>

        {source === "gmail" && !authStatus?.gmail_connected && (
          <button
            onClick={onConnectGmail}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-[14px] font-semibold text-white transition hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            <Mail className="h-4 w-4" />
            Connect Gmail
          </button>
        )}

        {authStatus?.gmail_connected && (
          <div className="space-y-1.5 rounded-lg bg-emerald-50 p-2 dark:bg-emerald-500/15">
            <p className="truncate text-[13px] font-medium text-emerald-900 dark:text-emerald-200">
              {authStatus.connected_email || authStatus.email || "Gmail Connected"}
            </p>
            <button
              onClick={onDisconnectGmail}
              className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-[13px] font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-500/40 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-500/20"
            >
              <LogOut className="h-4 w-4" />
              Disconnect Gmail
            </button>
          </div>
        )}
      </div>

      {/* Standout Brief Me CTA */}
      <button
        onClick={onOpenBriefMe}
        className="mb-3.5 flex min-h-[46px] w-full items-center justify-between rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-2.5 text-left text-[15px] font-semibold text-white shadow-sm transition hover:from-indigo-500 hover:to-violet-500"
      >
        <span className="flex items-center gap-2">
          <Headphones className="h-5 w-5 shrink-0" />
          Brief Me
        </span>
        <span className="rounded bg-white/25 px-1.5 py-0.5 text-[12px] font-semibold">B</span>
      </button>

      {/* Primary Workspace Views */}
      <nav className="mb-4 space-y-1" aria-label="Workspace views">
        <button
          onClick={() => onSelectView("inbox")}
          className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-[15px] font-medium transition ${
            activeView === "inbox"
              ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200"
              : "text-slate-800 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Inbox className="h-5 w-5 shrink-0" />
            Inbox
          </span>
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[13px] font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
            {counts.all}
          </span>
        </button>

        <button
          onClick={() => onSelectView("actions")}
          className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-[15px] font-medium transition ${
            activeView === "actions"
              ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200"
              : "text-slate-800 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
          }`}
        >
          <span className="flex items-center gap-2.5">
            <CheckSquare className="h-5 w-5 shrink-0" />
            Action Board
          </span>
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[13px] font-semibold text-amber-900 dark:bg-amber-500/25 dark:text-amber-200">
            {counts.openActions}
          </span>
        </button>

        <button
          onClick={() => onSelectView("ask")}
          className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-[15px] font-medium transition ${
            activeView === "ask"
              ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200"
              : "text-slate-800 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
          }`}
        >
          <span className="flex items-center gap-2.5">
            <MessageSquareText className="h-5 w-5 shrink-0" />
            Ask my inbox
          </span>
          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[12px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            A
          </span>
        </button>
      </nav>

      {/* Scrollable Priority Inbox Filters */}
      <div className="flex-1 overflow-y-auto pr-1">
        <div className="mb-1.5 px-3 text-[13px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
          Priority Inbox
        </div>
        <div className="mb-4 space-y-1">
          {PRIORITIES.map((item) => {
            const active =
              activeView === "inbox" &&
              !suspiciousOnly &&
              categoryFilter === "All" &&
              priorityFilter === item.key;
            return (
              <button
                key={item.key}
                onClick={() => {
                  onSelectView("inbox");
                  onSelectPriority(item.key);
                  onSelectCategory("All");
                  if (suspiciousOnly) onToggleSuspicious();
                }}
                className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-[15px] transition ${
                  active
                    ? "bg-white font-semibold text-slate-900 shadow-sm ring-1 ring-slate-300 dark:bg-slate-800 dark:text-white dark:ring-slate-600"
                    : "text-slate-700 hover:bg-slate-200/60 dark:text-slate-200 dark:hover:bg-slate-800/80"
                }`}
              >
                <span>{item.label}</span>
                <span className="text-[13px] font-semibold text-slate-600 dark:text-slate-300">
                  {getPriorityCount(item.key)}
                </span>
              </button>
            );
          })}

          <button
            onClick={() => {
              onSelectView("inbox");
              onSelectPriority("All");
              onSelectCategory("All");
              if (!suspiciousOnly) onToggleSuspicious();
            }}
            className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-[15px] transition ${
              activeView === "inbox" && suspiciousOnly
                ? "bg-red-100 font-semibold text-red-900 ring-1 ring-red-300 dark:bg-red-500/20 dark:text-red-200 dark:ring-red-500/40"
                : "text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-500/15"
            }`}
          >
            <span className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Phishing &amp; Risk
            </span>
            <span className="rounded-full bg-red-100 px-2 py-0.5 text-[13px] font-semibold text-red-800 dark:bg-red-500/25 dark:text-red-200">
              {counts.suspicious}
            </span>
          </button>
        </div>

        {/* Demo Topics */}
        {source === "demo" && (
          <>
            <div className="mb-1.5 px-3 text-[13px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Topics
            </div>
            <div className="space-y-1">
              {CATEGORIES.map((cat) => {
                const active = activeView === "inbox" && categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    onClick={() => {
                      onSelectView("inbox");
                      onSelectPriority("All");
                      if (suspiciousOnly) onToggleSuspicious();
                      onSelectCategory(active ? "All" : cat);
                    }}
                    className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[15px] transition ${
                      active
                        ? "bg-white font-semibold text-slate-900 shadow-sm ring-1 ring-slate-300 dark:bg-slate-800 dark:text-white dark:ring-slate-600"
                        : "text-slate-700 hover:bg-slate-200/60 dark:text-slate-200 dark:hover:bg-slate-800/80"
                    }`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${getCategoryDotColor(cat)}`} />
                    <span>{cat}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Footer status & controls */}
      <div className="mt-3 space-y-1 border-t border-slate-200 pt-2.5 dark:border-slate-800">
        <button
          onClick={onOpenGmailModal}
          className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-[14px] text-slate-700 transition hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <span className="flex items-center gap-2">
            <Settings className="h-4 w-4 shrink-0" />
            <span>{authStatus?.gemini_configured ? "Gemini Live" : "Fallback AI"}</span>
          </span>
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              authStatus?.gemini_configured ? "bg-emerald-500" : "bg-amber-400"
            }`}
          />
        </button>

        <button
          onClick={onToggleDarkMode}
          className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-[14px] text-slate-700 transition hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <span className="flex items-center gap-2">
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            <span>{darkMode ? "Light Mode" : "Dark Mode"}</span>
          </span>
          <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[12px] text-slate-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200">
            D
          </kbd>
        </button>

        <button
          onClick={onOpenShortcuts}
          className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-[14px] text-slate-700 transition hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <span className="flex items-center gap-2">
            <Keyboard className="h-4 w-4" />
            Shortcuts
          </span>
          <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[12px] text-slate-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200">
            ?
          </kbd>
        </button>
      </div>
    </aside>
  );
}

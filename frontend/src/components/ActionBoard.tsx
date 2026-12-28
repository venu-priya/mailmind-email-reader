import { useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Circle,
  ExternalLink,
  ListTodo,
  Plus,
  RefreshCw,
  Trash2,
  Users,
} from "lucide-react";
import type { ActionItem, ActionKind, EmailSource, EmailSummaryItem } from "../types/mail";
import { EmptyState, ErrorState } from "./States";

interface ActionBoardProps {
  source: EmailSource;
  actions: ActionItem[];
  emails: EmailSummaryItem[];
  loading: boolean;
  error: string | null;
  extracting: boolean;
  onRefreshScan: () => void;
  onToggleStatus: (item: ActionItem) => void;
  onDelete: (id: string) => void;
  onCreate: (payload: {
    email_id: string;
    kind: ActionKind;
    title: string;
    due_date?: string;
    priority: "high" | "medium" | "low";
  }) => Promise<void>;
  onOpenSourceEmail: (emailId: string) => void;
}

const KIND_META: Record<ActionKind, { label: string; icon: typeof CalendarClock; accent: string }> = {
  deadline: {
    label: "Deadlines & Bills",
    icon: CalendarClock,
    accent: "text-rose-600 dark:text-rose-400",
  },
  meeting: {
    label: "Meetings & Events",
    icon: Users,
    accent: "text-indigo-600 dark:text-indigo-400",
  },
  task: {
    label: "Tasks & Alerts",
    icon: ListTodo,
    accent: "text-emerald-600 dark:text-emerald-400",
  },
};

export function ActionBoard({
  source,
  actions,
  emails,
  loading,
  error,
  extracting,
  onRefreshScan,
  onToggleStatus,
  onDelete,
  onCreate,
  onOpenSourceEmail,
}: ActionBoardProps) {
  const [statusFilter, setStatusFilter] = useState<"all" | "todo" | "done">("all");
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<ActionKind>("task");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<"high" | "medium" | "low">("medium");
  const [emailId, setEmailId] = useState(emails[0]?.id || "");

  // Ensure displayed actions strictly belong to currentEmails
  const currentIds = new Set(emails.map((e) => e.id));
  const scopedActions = actions.filter((a) => currentIds.has(a.email_id));
  const filtered = scopedActions.filter((a) => statusFilter === "all" || a.status === statusFilter);
  const todoCount = scopedActions.filter((a) => a.status === "todo").length;
  const doneCount = scopedActions.filter((a) => a.status === "done").length;
  const sourceText = source === "demo" ? "Source: Demo emails" : "Source: Your Gmail";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmailId = currentIds.has(emailId) ? emailId : emails[0]?.id;
    if (!title.trim() || !targetEmailId) return;
    await onCreate({
      email_id: targetEmailId,
      kind,
      title: title.trim(),
      due_date: dueDate.trim() || undefined,
      priority,
    });
    setTitle("");
    setDueDate("");
    setShowAdd(false);
  };

  return (
    <main className="flex h-full flex-1 flex-col overflow-y-auto bg-slate-50 px-5 py-6 dark:bg-[#0d1320] sm:px-8">
      <div className="w-full max-w-[1280px]">
        {/* Header */}
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Action Board
              </h1>
              <span className="rounded-full bg-indigo-100 px-3 py-1 text-[13px] font-semibold text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200">
                {sourceText}
              </span>
            </div>
            <p className="mt-1.5 text-[15px] text-slate-600 dark:text-slate-300">
              Deadlines, bills, security alerts, meetings, and tasks extracted only from your current inbox.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-300 bg-white p-1 text-[14px] font-semibold dark:border-slate-700 dark:bg-slate-900">
              <button
                onClick={() => setStatusFilter("all")}
                className={`min-h-[40px] rounded-lg px-3.5 py-2 transition ${
                  statusFilter === "all"
                    ? "bg-brand-600 text-white"
                    : "text-slate-700 dark:text-slate-200"
                }`}
              >
                All ({scopedActions.length})
              </button>
              <button
                onClick={() => setStatusFilter("todo")}
                className={`min-h-[40px] rounded-lg px-3.5 py-2 transition ${
                  statusFilter === "todo"
                    ? "bg-brand-600 text-white"
                    : "text-slate-700 dark:text-slate-200"
                }`}
              >
                To Do ({todoCount})
              </button>
              <button
                onClick={() => setStatusFilter("done")}
                className={`min-h-[40px] rounded-lg px-3.5 py-2 transition ${
                  statusFilter === "done"
                    ? "bg-brand-600 text-white"
                    : "text-slate-700 dark:text-slate-200"
                }`}
              >
                Done ({doneCount})
              </button>
            </div>

            <button
              onClick={onRefreshScan}
              disabled={extracting || emails.length === 0}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-[15px] font-semibold text-slate-800 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <RefreshCw className={`h-4 w-4 ${extracting ? "animate-spin" : ""}`} />
              {extracting ? "Scanning…" : "Scan Emails"}
            </button>

            <button
              onClick={() => setShowAdd((v) => !v)}
              disabled={emails.length === 0}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-[15px] font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              New Item
            </button>
          </div>
        </div>

        {/* Add item form */}
        {showAdd && (
          <form
            onSubmit={handleSubmit}
            className="mb-6 grid gap-3 rounded-2xl border border-slate-300 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900 md:grid-cols-12"
          >
            <input
              type="text"
              required
              placeholder="e.g., Pay electricity bill or reply to recruiter"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-[15px] text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white md:col-span-5"
            />
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as ActionKind)}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-[15px] dark:border-slate-600 dark:bg-slate-800 dark:text-white md:col-span-2"
            >
              <option value="deadline">Deadline</option>
              <option value="meeting">Meeting</option>
              <option value="task">Task</option>
            </select>
            <input
              type="text"
              placeholder="When? (e.g. Tomorrow)"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-[15px] dark:border-slate-600 dark:bg-slate-800 dark:text-white md:col-span-2"
            />
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as "high" | "medium" | "low")}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-[15px] dark:border-slate-600 dark:bg-slate-800 dark:text-white md:col-span-2"
            >
              <option value="high">High priority</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-brand-600 px-4 py-2 text-[15px] font-semibold text-white hover:bg-brand-700 md:col-span-1"
            >
              Add
            </button>
          </form>
        )}

        {error ? (
          <ErrorState
            title="Could not load Action Board"
            message={error}
            onRetry={onRefreshScan}
          />
        ) : loading || extracting ? (
          <div className="space-y-3">
            <p className="text-[15px] font-medium text-slate-600 dark:text-slate-300">
              {extracting
                ? `Scanning ${source === "demo" ? "demo emails" : "your Gmail inbox"} for deadlines, bills, alerts, and meetings…`
                : "Loading action items…"}
            </p>
            <div className="grid gap-4 md:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800"
                />
              ))}
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No action items found in your recent emails"
            description={`${sourceText}. Click "Scan Emails" to analyze your current inbox for deadlines, bills, security alerts, or meetings.`}
            actionLabel={emails.length > 0 ? "Scan Emails Now" : undefined}
            onAction={emails.length > 0 ? onRefreshScan : undefined}
          />
        ) : (
          <div className="grid gap-5 lg:grid-cols-3">
            {(["deadline", "meeting", "task"] as ActionKind[]).map((colKind) => {
              const meta = KIND_META[colKind];
              const Icon = meta.icon;
              const colItems = filtered.filter((a) => a.kind === colKind);
              return (
                <section
                  key={colKind}
                  className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/70"
                >
                  <div className="mb-3.5 flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-[16px] font-bold text-slate-900 dark:text-white">
                      <Icon className={`h-5 w-5 ${meta.accent}`} />
                      {meta.label}
                    </h2>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[13px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {colItems.length}
                    </span>
                  </div>

                  {colItems.length === 0 ? (
                    <p className="py-8 text-center text-[14px] text-slate-500 dark:text-slate-400">
                      No items in this column.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {colItems.map((item) => {
                        const done = item.status === "done";
                        return (
                          <div
                            key={item.id}
                            className={`rounded-xl border p-4 transition ${
                              done
                                ? "border-slate-200 bg-slate-50 opacity-75 dark:border-slate-800 dark:bg-slate-900/40"
                                : "border-slate-200 bg-white hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-800/80 dark:hover:border-indigo-500"
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <button
                                onClick={() => onToggleStatus(item)}
                                aria-label={done ? "Mark as to do" : "Mark as done"}
                                className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:text-brand-600 dark:text-slate-300 dark:hover:text-indigo-400"
                              >
                                {done ? (
                                  <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                                ) : (
                                  <Circle className="h-6 w-6" />
                                )}
                              </button>
                              <div className="min-w-0 flex-1">
                                <h3
                                  className={`text-[15px] font-semibold leading-snug ${
                                    done
                                      ? "line-through text-slate-500 dark:text-slate-400"
                                      : "text-slate-900 dark:text-white"
                                  }`}
                                >
                                  {item.title}
                                </h3>

                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                  {(item.due_label || item.due_date) && (
                                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[12px] font-semibold text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200">
                                      {item.due_label || item.due_date}
                                    </span>
                                  )}
                                  <span
                                    className={`rounded-md px-2 py-0.5 text-[12px] font-semibold uppercase ${
                                      item.priority === "high"
                                        ? "bg-rose-100 text-rose-800 dark:bg-rose-500/25 dark:text-rose-200"
                                        : item.priority === "medium"
                                          ? "bg-amber-100 text-amber-800 dark:bg-amber-500/25 dark:text-amber-200"
                                          : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                                    }`}
                                  >
                                    {item.priority}
                                  </span>
                                </div>

                                {item.notes && (
                                  <p className="mt-2 text-[14px] leading-relaxed text-slate-600 dark:text-slate-300">
                                    {item.notes}
                                  </p>
                                )}

                                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 dark:border-slate-700">
                                  <button
                                    onClick={() => onOpenSourceEmail(item.email_id)}
                                    className="inline-flex min-h-[38px] min-w-0 items-center gap-1.5 truncate text-[13px] font-semibold text-brand-600 hover:underline dark:text-indigo-300"
                                  >
                                    <ExternalLink className="h-4 w-4 shrink-0" />
                                    <span className="truncate">
                                      Open: {item.sender_name || item.email_subject || "email"}
                                    </span>
                                  </button>
                                  <button
                                    onClick={() => onDelete(item.id)}
                                    title="Delete item"
                                    aria-label="Delete action item"
                                    className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 dark:text-slate-300 dark:hover:bg-rose-500/20"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}

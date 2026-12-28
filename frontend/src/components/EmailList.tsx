import { type RefObject } from "react";
import { Paperclip, Search, ShieldAlert, Star, X } from "lucide-react";
import type { EmailSummaryItem } from "../types/mail";
import { formatRelativeDate, getPriorityBadgeClasses } from "../utils/format";
import { EmailListSkeleton, EmptyState, ErrorState } from "./States";

interface EmailListProps {
  emails: EmailSummaryItem[];
  selectedId: string | null;
  onSelectEmail: (id: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchInputRef: RefObject<HTMLInputElement>;
  unreadOnly: boolean;
  onToggleUnread: () => void;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  heading: string;
  sourceLabel: string;
  onResetFilters: () => void;
}

export function EmailList({
  emails,
  selectedId,
  onSelectEmail,
  searchQuery,
  onSearchChange,
  searchInputRef,
  unreadOnly,
  onToggleUnread,
  loading,
  error,
  onRetry,
  heading,
  sourceLabel,
  onResetFilters,
}: EmailListProps) {
  return (
    <section className="flex h-full w-full flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827] md:w-[380px] md:shrink-0 xl:w-[420px]">
      {/* List header & search */}
      <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <h2 className="truncate text-[17px] font-bold text-slate-900 dark:text-white">
                {heading}
              </h2>
              <span className="text-[14px] font-semibold text-slate-600 dark:text-slate-300">
                ({emails.length})
              </span>
            </div>
            <p className="text-[13px] text-slate-600 dark:text-slate-300">{sourceLabel}</p>
          </div>
          <button
            onClick={onToggleUnread}
            className={`min-h-[40px] shrink-0 rounded-xl px-3.5 py-2 text-[14px] font-semibold transition ${
              unreadOnly
                ? "bg-brand-600 text-white"
                : "bg-slate-100 text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            }`}
          >
            Unread only
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search emails, senders…"
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-10 text-[15px] text-slate-900 placeholder:text-slate-500 focus:border-brand-500 focus:bg-white focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-400 dark:focus:bg-slate-900"
          />
          {searchQuery && (
            <button
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable email rows */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <EmailListSkeleton />
        ) : error ? (
          <div className="px-4">
            <ErrorState title="Unable to load emails" message={error} onRetry={onRetry} />
          </div>
        ) : emails.length === 0 ? (
          <EmptyState
            title="No matching emails"
            description="Try clearing your search or switching priority filters to see more messages."
            actionLabel="Reset filters"
            onAction={onResetFilters}
          />
        ) : (
          <ul className="divide-y divide-slate-200/80 dark:divide-slate-800">
            {emails.map((email) => {
              const isSelected = email.id === selectedId;
              const isRisky = email.phishing_score >= 40;
              return (
                <li key={email.id}>
                  <button
                    onClick={() => onSelectEmail(email.id)}
                    className={`group relative flex min-h-[76px] w-full flex-col justify-center px-4 py-3 text-left transition ${
                      isSelected
                        ? "bg-indigo-50 dark:bg-indigo-500/20"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/70"
                    }`}
                  >
                    {isSelected && (
                      <span className="absolute inset-y-0 left-0 w-1.5 rounded-r bg-brand-600 dark:bg-indigo-400" />
                    )}

                    {/* Row 1: Sender (16px semibold) + Date */}
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {!email.is_read && (
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full bg-brand-600 dark:bg-indigo-400"
                            aria-label="Unread"
                          />
                        )}
                        <span className="truncate text-[16px] font-semibold text-slate-900 dark:text-white">
                          {email.sender_name || "Unknown Sender"}
                        </span>
                        {email.thread_count > 1 && (
                          <span className="shrink-0 rounded bg-slate-200 px-1.5 py-0.5 text-[12px] font-semibold text-slate-800 dark:bg-slate-700 dark:text-slate-100">
                            {email.thread_count}
                          </span>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5 text-[13px] font-medium text-slate-600 dark:text-slate-300">
                        {email.is_starred && (
                          <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                        )}
                        {email.has_attachments && <Paperclip className="h-4 w-4" />}
                        <span>{formatRelativeDate(email.received_at)}</span>
                      </div>
                    </div>

                    {/* Row 2: Subject (15-16px) */}
                    <p
                      className={`mb-1 truncate text-[15px] leading-snug ${
                        !email.is_read
                          ? "font-semibold text-slate-900 dark:text-slate-50"
                          : "font-medium text-slate-700 dark:text-slate-200"
                      }`}
                    >
                      {email.subject || "(No Subject)"}
                    </p>

                    {/* Row 3: Snippet (14px) */}
                    <p className="mb-2 line-clamp-1 text-[14px] leading-snug text-slate-600 dark:text-slate-300">
                      {email.snippet || "No preview text."}
                    </p>

                    {/* Row 4: Badges (min 12px) */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${getPriorityBadgeClasses(
                          email.priority.label
                        )}`}
                      >
                        {email.priority.label}
                      </span>

                      {isRisky && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[12px] font-semibold text-red-800 dark:bg-red-500/25 dark:text-red-200">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          Risk {email.phishing_score}
                        </span>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

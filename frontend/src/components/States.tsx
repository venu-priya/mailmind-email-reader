import { AlertCircle, CheckCircle2, Inbox, RefreshCw } from "lucide-react";

export function EmailListSkeleton() {
  return (
    <div className="divide-y divide-slate-200/70 dark:divide-slate-800/80" aria-label="Loading emails">
      {Array.from({ length: 7 }).map((_, i) => (
        <div key={i} className="min-h-[76px] animate-pulse px-4 py-3.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="h-4 w-32 rounded bg-slate-200 dark:bg-slate-700" />
            <div className="h-3.5 w-14 rounded bg-slate-200 dark:bg-slate-700" />
          </div>
          <div className="mb-2 h-4 w-4/5 rounded bg-slate-200 dark:bg-slate-700" />
          <div className="mb-2 h-3.5 w-full rounded bg-slate-100 dark:bg-slate-800" />
          <div className="h-6 w-36 rounded-full bg-slate-100 dark:bg-slate-800" />
        </div>
      ))}
    </div>
  );
}

export function ReaderSkeleton() {
  return (
    <div className="w-full max-w-[900px] animate-pulse px-6 py-7 sm:px-8">
      <div className="mb-3 h-8 w-3/4 rounded bg-slate-200 dark:bg-slate-700" />
      <div className="mb-6 flex items-center gap-3">
        <div className="h-11 w-11 rounded-full bg-slate-200 dark:bg-slate-700" />
        <div className="space-y-2">
          <div className="h-4 w-48 rounded bg-slate-200 dark:bg-slate-700" />
          <div className="h-3.5 w-36 rounded bg-slate-100 dark:bg-slate-800" />
        </div>
      </div>
      <div className="mb-6 h-32 w-full rounded-xl bg-slate-100 dark:bg-slate-800/70" />
      <div className="space-y-3">
        <div className="h-4 w-full rounded bg-slate-100 dark:bg-slate-800" />
        <div className="h-4 w-11/12 rounded bg-slate-100 dark:bg-slate-800" />
        <div className="h-4 w-4/5 rounded bg-slate-100 dark:bg-slate-800" />
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
        <Inbox className="h-7 w-7" />
      </div>
      <h3 className="text-[17px] font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
      <p className="mt-1.5 max-w-md text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="mt-5 min-h-[44px] rounded-xl bg-brand-600 px-5 py-2.5 text-[15px] font-semibold text-white shadow-sm transition hover:bg-brand-700"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorState({
  title = "Could not load data",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="my-8 max-w-lg rounded-2xl border border-rose-300 bg-rose-50/90 p-5 text-center dark:border-rose-500/40 dark:bg-rose-950/35">
      <AlertCircle className="mx-auto mb-2.5 h-7 w-7 text-rose-600 dark:text-rose-400" />
      <h3 className="text-[16px] font-semibold text-rose-900 dark:text-rose-100">{title}</h3>
      <p className="mt-1.5 text-[14px] leading-relaxed text-rose-800 dark:text-rose-200">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-[15px] font-semibold text-white transition hover:bg-rose-700"
        >
          <RefreshCw className="h-4 w-4" />
          Retry
        </button>
      )}
    </div>
  );
}

export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="status"
      className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-[15px] font-medium text-white shadow-xl dark:border-slate-300 dark:bg-white dark:text-slate-900"
    >
      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400 dark:text-emerald-600" />
      <span>{message}</span>
    </div>
  );
}

import { Keyboard, X } from "lucide-react";

const SHORTCUTS = [
  { keys: ["j"], desc: "Next email" },
  { keys: ["k"], desc: "Previous email" },
  { keys: ["/"], desc: "Focus search bar" },
  { keys: ["f"], desc: "Toggle Focus Mode" },
  { keys: ["d"], desc: "Toggle Light / Dark mode" },
  { keys: ["b"], desc: "Open Brief Me (60s audio summary)" },
  { keys: ["a"], desc: "Open Ask my inbox" },
  { keys: ["t"], desc: "Open Action Board" },
  { keys: ["i"], desc: "Jump back to Inbox" },
  { keys: ["Esc"], desc: "Close modal / exit Focus Mode" },
  { keys: ["?"], desc: "Show this shortcuts guide" },
];

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#111827]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Keyboard className="h-5 w-5 text-brand-600 dark:text-indigo-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Keyboard Shortcuts
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {SHORTCUTS.map((s) => (
            <li key={s.desc} className="flex items-center justify-between py-2 text-sm">
              <span className="text-slate-600 dark:text-slate-300">{s.desc}</span>
              <span className="flex gap-1">
                {s.keys.map((k) => (
                  <kbd
                    key={k}
                    className="rounded-md border border-slate-300 bg-slate-50 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {k}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}


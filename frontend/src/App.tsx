import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Lock, Mail, Menu, ShieldCheck, Sparkles, X } from "lucide-react";
import { mailApi } from "./api/client";
import { ActionBoard } from "./components/ActionBoard";
import { AskInboxDrawer } from "./components/AskInboxDrawer";
import { BriefMeModal } from "./components/BriefMeModal";
import { EmailList } from "./components/EmailList";
import { GmailModal } from "./components/GmailModal";
import { ReaderPane } from "./components/ReaderPane";
import { ShortcutsModal } from "./components/ShortcutsModal";
import { Sidebar } from "./components/Sidebar";
import { Toast } from "./components/States";
import { useKeyboard } from "./hooks/useKeyboard";
import { useTheme, type TextScaleStep } from "./hooks/useTheme";
import { normalizeEmailDetail, normalizeEmailSummary } from "./utils/normalize";
import type {
  ActionItem,
  ActionKind,
  AuthStatusResponse,
  EmailDetail,
  EmailSource,
  EmailSummaryItem,
  WorkspaceView,
} from "./types/mail";

const TEXT_STEPS: { key: TextScaleStep; label: string; title: string }[] = [
  { key: "sm", label: "A-", title: "Standard text size (16px)" },
  { key: "md", label: "A", title: "Medium text size (17px)" },
  { key: "lg", label: "A+", title: "Large text size (18.5px)" },
];

export default function App() {
  const theme = useTheme();

  // Single source of truth: demoEmails vs realEmails strictly separated
  const [source, setSource] = useState<EmailSource>("demo");
  const [activeView, setActiveView] = useState<WorkspaceView>("inbox");
  const [resetToken, setResetToken] = useState(0);

  const [demoEmails, setDemoEmails] = useState<EmailSummaryItem[]>([]);
  const [realEmails, setRealEmails] = useState<EmailSummaryItem[]>([]);
  const [emailsLoading, setEmailsLoading] = useState(true);
  const [emailsError, setEmailsError] = useState<string | null>(null);

  const currentEmails = source === "demo" ? demoEmails : realEmails;

  const [priorityFilter, setPriorityFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [suspiciousOnly, setSuspiciousOnly] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<EmailDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [actions, setActions] = useState<ActionItem[]>([]);
  const [actionsLoading, setActionsLoading] = useState(false);
  const [actionsExtracting, setActionsExtracting] = useState(false);
  const [actionsError, setActionsError] = useState<string | null>(null);

  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);

  const [focusMode, setFocusMode] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileShowReader, setMobileShowReader] = useState(false);

  const [briefMeOpen, setBriefMeOpen] = useState(false);
  const [gmailModalOpen, setGmailModalOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  // Reset all derived state cleanly when switching Demo <-> Gmail / Connect / Disconnect
  const resetWorkspaceState = useCallback(() => {
    setSelectedId(null);
    setSelectedDetail(null);
    setDetailError(null);
    setActions([]);
    setActionsError(null);
    setPriorityFilter("All");
    setCategoryFilter("All");
    setSuspiciousOnly(false);
    setUnreadOnly(false);
    setSearchQuery("");
    setMobileShowReader(false);
    setResetToken((t) => t + 1);
  }, []);

  const fetchAuthStatus = useCallback(async () => {
    try {
      const status = await mailApi.getAuthStatus();
      setAuthStatus(status);
      return status;
    } catch {
      setAuthStatus(null);
      return null;
    }
  }, []);

  const handleChangeSource = useCallback(
    (nextSource: EmailSource) => {
      if (nextSource === source) return;
      resetWorkspaceState();
      setSource(nextSource);
    },
    [source, resetWorkspaceState]
  );

  const handleConnectGmail = useCallback(() => {
    resetWorkspaceState();
    window.location.href = mailApi.getGoogleAuthStartUrl();
  }, [resetWorkspaceState]);

  const handleDisconnectGmail = useCallback(async () => {
    try {
      await mailApi.logoutGmail();
      setRealEmails([]);
      resetWorkspaceState();
      await fetchAuthStatus();
      setSource("demo");
      showToast("Disconnected Gmail & returned to Demo Mode");
    } catch {
      showToast("Could not disconnect Gmail right now");
    }
  }, [fetchAuthStatus, resetWorkspaceState, showToast]);

  const fetchActions = useCallback(
    async (src: EmailSource, autoScanIfEmpty = false) => {
      setActionsLoading(true);
      setActionsError(null);
      try {
        const list = await mailApi.getActions({ source: src });
        setActions(list);
        if (autoScanIfEmpty && list.length === 0 && src === "gmail") {
          setActionsExtracting(true);
          const extracted = await mailApi.extractAllActions("gmail");
          setActions(extracted);
        }
      } catch (err) {
        setActions([]);
        setActionsError(err instanceof Error ? err.message : "Could not load action items.");
      } finally {
        setActionsLoading(false);
        setActionsExtracting(false);
      }
    },
    []
  );

  const handleScanActions = useCallback(async () => {
    setActionsExtracting(true);
    setActionsError(null);
    try {
      const updated = await mailApi.extractAllActions(source);
      setActions(updated);
      showToast(`Found ${updated.length} action item(s) in ${source === "demo" ? "Demo emails" : "your Gmail"}`);
    } catch (err) {
      setActionsError(err instanceof Error ? err.message : "Failed to scan emails.");
    } finally {
      setActionsExtracting(false);
    }
  }, [source, showToast]);

  const fetchEmails = useCallback(
    async (src: EmailSource) => {
      if (src === "gmail" && !authStatus?.gmail_connected) {
        setRealEmails([]);
        setEmailsError(null);
        setEmailsLoading(false);
        return;
      }
      setEmailsLoading(true);
      setEmailsError(null);
      try {
        const rawList = await mailApi.getEmails({ source: src });
        const normalized = rawList.map((e) => normalizeEmailSummary(e, src));
        if (src === "demo") {
          setDemoEmails(normalized);
        } else {
          setRealEmails(normalized);
        }
        setSelectedId((prev) => {
          if (prev && normalized.some((e) => e.id === prev)) return prev;
          return normalized[0]?.id ?? null;
        });
        await fetchActions(src, src === "gmail");
      } catch (err) {
        if (src === "gmail") setRealEmails([]);
        setEmailsError(
          err instanceof Error
            ? `${err.message}. Check that the FastAPI backend is running on port 8000.`
            : "Could not load emails."
        );
      } finally {
        setEmailsLoading(false);
      }
    },
    [authStatus?.gmail_connected, fetchActions]
  );

  const fetchEmailDetail = useCallback(
    async (id: string, src: EmailSource) => {
      setDetailLoading(true);
      setDetailError(null);
      try {
        const raw = await mailApi.getEmail(id);
        const detail = normalizeEmailDetail(raw, src);
        setSelectedDetail(detail);
        if (!detail.is_read) {
          mailApi.markRead(id, true).catch(() => undefined);
          if (src === "demo") {
            setDemoEmails((prev) => prev.map((item) => (item.id === id ? { ...item, is_read: true } : item)));
          } else {
            setRealEmails((prev) => prev.map((item) => (item.id === id ? { ...item, is_read: true } : item)));
          }
        }
      } catch (err) {
        setDetailError(err instanceof Error ? err.message : "Failed to load email.");
      } finally {
        setDetailLoading(false);
      }
    },
    []
  );

  // Handle OAuth redirect callback flags
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gmailParam = params.get("gmail");
    if (gmailParam === "connected") {
      resetWorkspaceState();
      fetchAuthStatus().then((status) => {
        if (status?.gmail_connected) {
          setSource("gmail");
          showToast("Gmail connected (read-only) & inbox synced!");
        }
      });
      window.history.replaceState({}, "", window.location.pathname);
    } else if (gmailParam === "error") {
      const reason = params.get("reason");
      showToast(
        reason
          ? `Gmail sign-in failed (${reason}). Staying in Demo Mode.`
          : "Gmail sign-in failed. Staying in Demo Mode."
      );
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [fetchAuthStatus, resetWorkspaceState, showToast]);

  useEffect(() => {
    fetchAuthStatus();
  }, [fetchAuthStatus]);

  useEffect(() => {
    fetchEmails(source);
  }, [source, fetchEmails]);

  useEffect(() => {
    if (selectedId && activeView === "inbox") {
      fetchEmailDetail(selectedId, source);
    }
  }, [selectedId, activeView, source, fetchEmailDetail]);

  // Sidebar counts derived strictly from currentEmails (matching filtered lists!)
  const scopedActionsCount = useMemo(() => {
    const ids = new Set(currentEmails.map((e) => e.id));
    return actions.filter((a) => a.status === "todo" && ids.has(a.email_id)).length;
  }, [actions, currentEmails]);

  const counts = useMemo(() => {
    return {
      all: currentEmails.length,
      urgent: currentEmails.filter((e) => e.priority.label === "Urgent").length,
      important: currentEmails.filter((e) => e.priority.label === "Important").length,
      fyi: currentEmails.filter((e) => e.priority.label === "FYI").length,
      promotions: currentEmails.filter((e) => e.priority.label === "Promotions").length,
      suspicious: currentEmails.filter((e) => e.phishing_score >= 40).length,
      openActions: scopedActionsCount,
    };
  }, [currentEmails, scopedActionsCount]);

  const filteredEmails = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return currentEmails.filter((e) => {
      if (priorityFilter !== "All" && e.priority.label !== priorityFilter) return false;
      if (categoryFilter !== "All" && e.category !== categoryFilter) return false;
      if (suspiciousOnly && e.phishing_score < 40) return false;
      if (unreadOnly && e.is_read) return false;
      if (q) {
        const hay = `${e.subject} ${e.sender_name} ${e.sender_email} ${e.snippet} ${e.priority.reason} ${e.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [currentEmails, priorityFilter, categoryFilter, suspiciousOnly, unreadOnly, searchQuery]);

  const listHeading = suspiciousOnly
    ? "Phishing & Risk"
    : categoryFilter !== "All"
      ? categoryFilter
      : priorityFilter !== "All"
        ? priorityFilter
        : "All Mail";

  const sourceLabel = source === "demo" ? "Source: Demo emails" : "Source: Your Gmail";

  const handleSelectEmail = (id: string) => {
    setSelectedId(id);
    setActiveView("inbox");
    setMobileShowReader(true);
    setDrawerOpen(false);
  };

  const handleResetFilters = () => {
    setPriorityFilter("All");
    setCategoryFilter("All");
    setSuspiciousOnly(false);
    setUnreadOnly(false);
    setSearchQuery("");
  };

  const handleToggleStar = async (id: string, next: boolean) => {
    const updater = (prev: EmailSummaryItem[]) =>
      prev.map((e) => (e.id === id ? { ...e, is_starred: next } : e));
    if (source === "demo") setDemoEmails(updater);
    else setRealEmails(updater);
    setSelectedDetail((prev) => (prev && prev.id === id ? { ...prev, is_starred: next } : prev));
    try {
      await mailApi.toggleStar(id, next);
    } catch {
      showToast("Could not update star");
    }
  };

  const handleToggleActionStatus = async (item: ActionItem) => {
    const nextStatus = item.status === "done" ? "todo" : "done";
    setActions((prev) => prev.map((a) => (a.id === item.id ? { ...a, status: nextStatus } : a)));
    try {
      await mailApi.updateAction(item.id, { status: nextStatus });
    } catch {
      fetchActions(source, false);
      showToast("Could not update task");
    }
  };

  const handleDeleteAction = async (id: string) => {
    setActions((prev) => prev.filter((a) => a.id !== id));
    try {
      await mailApi.deleteAction(id);
      showToast("Action item deleted");
    } catch {
      fetchActions(source, false);
    }
  };

  const handleCreateAction = async (payload: {
    email_id: string;
    kind: ActionKind;
    title: string;
    due_date?: string;
    priority: "high" | "medium" | "low";
  }) => {
    try {
      const created = await mailApi.createAction(payload);
      setActions((prev) => [created, ...prev]);
      showToast("Added to Action Board");
    } catch {
      showToast("Failed to add action item");
    }
  };

  const stepSelection = (delta: number) => {
    if (activeView !== "inbox" || filteredEmails.length === 0) return;
    const idx = filteredEmails.findIndex((e) => e.id === selectedId);
    const nextIdx = idx === -1 ? 0 : Math.max(0, Math.min(filteredEmails.length - 1, idx + delta));
    setSelectedId(filteredEmails[nextIdx].id);
  };

  useKeyboard({
    onNext: () => stepSelection(1),
    onPrev: () => stepSelection(-1),
    onSearch: () => {
      setActiveView("inbox");
      setFocusMode(false);
      setTimeout(() => searchInputRef.current?.focus(), 0);
    },
    onFocusMode: () => setFocusMode((f) => !f),
    onDarkMode: theme.toggleDarkMode,
    onBriefMe: () => setBriefMeOpen(true),
    onAskInbox: () => {
      setFocusMode(false);
      setActiveView("ask");
    },
    onActions: () => {
      setFocusMode(false);
      setActiveView("actions");
    },
    onInbox: () => setActiveView("inbox"),
    onHelp: () => setShortcutsOpen(true),
    onEscape: () => {
      if (briefMeOpen) return setBriefMeOpen(false);
      if (gmailModalOpen) return setGmailModalOpen(false);
      if (shortcutsOpen) return setShortcutsOpen(false);
      if (drawerOpen) return setDrawerOpen(false);
      if (focusMode) setFocusMode(false);
    },
  });

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#0b0f17] dark:text-slate-100">
      {/* Global Accessible Top Bar (Text Size A- / A / A+, Hamburger <1024px, Source Indicator) */}
      <header className="flex min-h-[58px] shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-800 dark:bg-[#0f1623]">
        <div className="flex min-w-0 items-center gap-3">
          {/* Hamburger below 1024px */}
          <button
            onClick={() => setDrawerOpen((v) => !v)}
            aria-label="Open navigation menu"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-[15px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 lg:hidden"
          >
            {drawerOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            <span className="hidden sm:inline">Menu</span>
          </button>

          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[17px] font-bold leading-tight text-slate-900 dark:text-white">
                MailMind
              </div>
              <div className="hidden text-[12px] font-medium text-slate-600 dark:text-slate-300 sm:block">
                {sourceLabel}
              </div>
            </div>
          </div>
        </div>

        {/* Right Controls: 3-step Text Size (A- / A / A+) */}
        <div className="flex items-center gap-2">
          <div
            className="inline-flex items-center rounded-xl border border-slate-300 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-900"
            role="group"
            aria-label="Text size control"
          >
            <span className="hidden px-2 text-[13px] font-semibold text-slate-600 dark:text-slate-300 md:inline">
              Text
            </span>
            {TEXT_STEPS.map((step) => {
              const active = theme.textScale === step.key;
              return (
                <button
                  key={step.key}
                  onClick={() => theme.setTextScale(step.key)}
                  title={step.title}
                  aria-pressed={active}
                  className={`min-h-[38px] min-w-[40px] rounded-lg px-2.5 py-1 text-[14px] font-bold transition ${
                    active
                      ? "bg-brand-600 text-white shadow-sm"
                      : "text-slate-700 hover:bg-slate-200 dark:text-slate-200 dark:hover:bg-slate-800"
                  }`}
                >
                  {step.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Full-Height 3-Column Body */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Sidebar (>= 1024px, 260px wide) */}
        {!focusMode && (
          <div className="hidden h-full lg:flex">
            <Sidebar
              activeView={activeView}
              onSelectView={(v) => setActiveView(v)}
              source={source}
              onChangeSource={handleChangeSource}
              priorityFilter={priorityFilter}
              onSelectPriority={setPriorityFilter}
              categoryFilter={categoryFilter}
              onSelectCategory={setCategoryFilter}
              suspiciousOnly={suspiciousOnly}
              onToggleSuspicious={() => setSuspiciousOnly((s) => !s)}
              counts={counts}
              authStatus={authStatus}
              onOpenBriefMe={() => setBriefMeOpen(true)}
              onOpenGmailModal={() => setGmailModalOpen(true)}
              onConnectGmail={handleConnectGmail}
              onDisconnectGmail={handleDisconnectGmail}
              onOpenShortcuts={() => setShortcutsOpen(true)}
              darkMode={theme.darkMode}
              onToggleDarkMode={theme.toggleDarkMode}
            />
          </div>
        )}

        {/* Hamburger Drawer (< 1024px) */}
        {drawerOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div className="h-full w-[280px] max-w-[85vw] shadow-2xl">
              <Sidebar
                activeView={activeView}
                onSelectView={(v) => {
                  setActiveView(v);
                  setDrawerOpen(false);
                }}
                source={source}
                onChangeSource={(src) => {
                  handleChangeSource(src);
                  setDrawerOpen(false);
                }}
                priorityFilter={priorityFilter}
                onSelectPriority={(p) => {
                  setPriorityFilter(p);
                  setMobileShowReader(false);
                  setDrawerOpen(false);
                }}
                categoryFilter={categoryFilter}
                onSelectCategory={(c) => {
                  setCategoryFilter(c);
                  setMobileShowReader(false);
                  setDrawerOpen(false);
                }}
                suspiciousOnly={suspiciousOnly}
                onToggleSuspicious={() => {
                  setSuspiciousOnly((s) => !s);
                  setMobileShowReader(false);
                  setDrawerOpen(false);
                }}
                counts={counts}
                authStatus={authStatus}
                onOpenBriefMe={() => {
                  setDrawerOpen(false);
                  setBriefMeOpen(true);
                }}
                onOpenGmailModal={() => {
                  setDrawerOpen(false);
                  setGmailModalOpen(true);
                }}
                onConnectGmail={() => {
                  setDrawerOpen(false);
                  handleConnectGmail();
                }}
                onDisconnectGmail={() => {
                  setDrawerOpen(false);
                  handleDisconnectGmail();
                }}
                onOpenShortcuts={() => {
                  setDrawerOpen(false);
                  setShortcutsOpen(true);
                }}
                darkMode={theme.darkMode}
                onToggleDarkMode={theme.toggleDarkMode}
              />
            </div>
            <button
              className="flex-1 bg-slate-950/60"
              aria-label="Close navigation menu"
              onClick={() => setDrawerOpen(false)}
            />
          </div>
        )}

        {/* Connect Gmail prompt when Demo Mode is OFF & logged out */}
        {activeView === "inbox" && source === "gmail" && !authStatus?.gmail_connected ? (
          <main className="flex h-full flex-1 items-center justify-center bg-slate-50 px-6 dark:bg-[#0d1320]">
            <div className="w-full max-w-md rounded-3xl border border-slate-300 bg-white p-8 text-center shadow-sm dark:border-slate-700 dark:bg-[#111827]">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-200">
                <Mail className="h-7 w-7" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                Connect your Gmail
              </h2>
              <p className="mt-2 text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">
                Demo Mode is off. Sign in with Google to read, classify, and summarize your latest 30 inbox emails.
              </p>

              <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3.5 py-1.5 text-[13px] font-semibold text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200">
                <ShieldCheck className="h-4 w-4" />
                Read-only access (gmail.readonly)
              </div>

              <div className="mt-6 flex flex-col gap-3">
                <button
                  onClick={handleConnectGmail}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-[16px] font-semibold text-white shadow-sm transition hover:bg-brand-700"
                >
                  <Lock className="h-5 w-5" />
                  Connect Gmail
                </button>
                <button
                  onClick={() => handleChangeSource("demo")}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-[15px] font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                >
                  Switch back to Demo Mode
                </button>
              </div>
            </div>
          </main>
        ) : activeView === "inbox" ? (
          <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
            {/* Middle Column: Email List */}
            {!focusMode && (
              <div className={`${mobileShowReader ? "hidden md:flex" : "flex"} h-full w-full md:w-auto`}>
                <EmailList
                  emails={filteredEmails}
                  selectedId={selectedId}
                  onSelectEmail={handleSelectEmail}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  searchInputRef={searchInputRef}
                  unreadOnly={unreadOnly}
                  onToggleUnread={() => setUnreadOnly((u) => !u)}
                  loading={emailsLoading}
                  error={emailsError}
                  onRetry={() => fetchEmails(source)}
                  heading={listHeading}
                  sourceLabel={sourceLabel}
                  onResetFilters={handleResetFilters}
                />
              </div>
            )}

            {/* Right Column: Reading Pane */}
            <div className={`${!mobileShowReader ? "hidden md:flex" : "flex"} h-full min-w-0 flex-1`}>
              <ReaderPane
                key={`${source}-${resetToken}`}
                email={selectedDetail}
                loading={detailLoading}
                error={detailError}
                onRetry={() => selectedId && fetchEmailDetail(selectedId, source)}
                onBackMobile={() => setMobileShowReader(false)}
                focusMode={focusMode}
                onToggleFocus={() => setFocusMode((f) => !f)}
                onToggleStar={handleToggleStar}
                onActionsExtracted={() => fetchActions(source, false)}
                onToast={showToast}
              />
            </div>
          </div>
        ) : null}

        {activeView === "actions" && (
          <ActionBoard
            source={source}
            actions={actions}
            emails={currentEmails}
            loading={actionsLoading}
            error={actionsError}
            extracting={actionsExtracting}
            onRefreshScan={handleScanActions}
            onToggleStatus={handleToggleActionStatus}
            onDelete={handleDeleteAction}
            onCreate={handleCreateAction}
            onOpenSourceEmail={handleSelectEmail}
          />
        )}

        {activeView === "ask" && (
          <AskInboxDrawer
            source={source}
            onOpenEmail={handleSelectEmail}
            onToast={showToast}
          />
        )}
      </div>

      {/* Modals & Toasts */}
      <BriefMeModal
        open={briefMeOpen}
        source={source}
        resetToken={resetToken}
        onClose={() => setBriefMeOpen(false)}
        onOpenEmail={handleSelectEmail}
      />

      <GmailModal
        open={gmailModalOpen}
        authStatus={authStatus}
        onClose={() => setGmailModalOpen(false)}
        onRefreshStatus={fetchAuthStatus}
        onSwitchedToGmail={() => {
          resetWorkspaceState();
          setSource("gmail");
          fetchAuthStatus();
        }}
        onToast={showToast}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      <Toast message={toast} />
    </div>
  );
}

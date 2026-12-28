import { useEffect } from "react";

interface ShortcutHandlers {
  onNext?: () => void;
  onPrev?: () => void;
  onSearch?: () => void;
  onFocusMode?: () => void;
  onDarkMode?: () => void;
  onBriefMe?: () => void;
  onAskInbox?: () => void;
  onActions?: () => void;
  onInbox?: () => void;
  onEscape?: () => void;
  onHelp?: () => void;
}

export function useKeyboard(handlers: ShortcutHandlers) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        handlers.onEscape?.();
        return;
      }

      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      switch (e.key) {
        case "j":
          e.preventDefault();
          handlers.onNext?.();
          break;
        case "k":
          e.preventDefault();
          handlers.onPrev?.();
          break;
        case "/":
          e.preventDefault();
          handlers.onSearch?.();
          break;
        case "f":
          e.preventDefault();
          handlers.onFocusMode?.();
          break;
        case "d":
          e.preventDefault();
          handlers.onDarkMode?.();
          break;
        case "b":
          e.preventDefault();
          handlers.onBriefMe?.();
          break;
        case "a":
          e.preventDefault();
          handlers.onAskInbox?.();
          break;
        case "t":
          e.preventDefault();
          handlers.onActions?.();
          break;
        case "i":
          e.preventDefault();
          handlers.onInbox?.();
          break;
        case "?":
          e.preventDefault();
          handlers.onHelp?.();
          break;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handlers]);
}


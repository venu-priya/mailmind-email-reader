import { useEffect, useState } from "react";

export type TextScaleStep = "sm" | "md" | "lg";

const SCALE_CONFIG: Record<TextScaleStep, { rootPx: number; readerPx: number; label: string }> = {
  sm: { rootPx: 16, readerPx: 16, label: "A-" },
  md: { rootPx: 17, readerPx: 17, label: "A" },
  lg: { rootPx: 18.5, readerPx: 19, label: "A+" },
};

const ORDER: TextScaleStep[] = ["sm", "md", "lg"];

export function useTheme() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem("mailmind-theme");
    if (saved) return saved === "dark";
    return true; // Preserve current dark theme default
  });

  const [textScale, setTextScale] = useState<TextScaleStep>(() => {
    const saved = localStorage.getItem("mailmind-text-scale") as TextScaleStep | null;
    if (saved && saved in SCALE_CONFIG) return saved;
    return "md";
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
      localStorage.setItem("mailmind-theme", "dark");
    } else {
      root.classList.remove("dark");
      localStorage.setItem("mailmind-theme", "light");
    }
  }, [darkMode]);

  useEffect(() => {
    const cfg = SCALE_CONFIG[textScale];
    document.documentElement.style.setProperty("--app-font-size", `${cfg.rootPx}px`);
    document.documentElement.style.setProperty("--reader-font-size", `${cfg.readerPx}px`);
    document.documentElement.style.fontSize = `${cfg.rootPx}px`;
    localStorage.setItem("mailmind-text-scale", textScale);
  }, [textScale]);

  const idx = ORDER.indexOf(textScale);

  return {
    darkMode,
    toggleDarkMode: () => setDarkMode((d) => !d),
    textScale,
    setTextScale,
    fontSize: SCALE_CONFIG[textScale].readerPx,
    increaseFont: () => setTextScale(ORDER[Math.min(ORDER.length - 1, idx + 1)]),
    decreaseFont: () => setTextScale(ORDER[Math.max(0, idx - 1)]),
    canIncrease: idx < ORDER.length - 1,
    canDecrease: idx > 0,
  };
}

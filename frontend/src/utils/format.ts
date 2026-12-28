import type { PriorityLabel, RiskLevel } from "../types/mail";

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  if (diffDays === 1) return "Yesterday";
  if (diffDays > 1 && diffDays < 7) {
    return date.toLocaleDateString([], { weekday: "short" });
  }
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function formatFullDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function getInitials(name: string): string {
  const cleaned = (name || "?")
    .replace(/\([^)]*\)/g, "")
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function getPriorityBadgeClasses(label: PriorityLabel): string {
  switch (label) {
    case "Urgent":
      return "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30";
    case "Important":
      return "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30";
    case "FYI":
      return "bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30";
    case "Promotions":
    default:
      return "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700";
  }
}

export function getRiskColorClasses(level: RiskLevel): {
  badge: string;
  bar: string;
  border: string;
  text: string;
} {
  switch (level) {
    case "Critical":
    case "High":
      return {
        badge:
          "bg-red-100 text-red-800 ring-1 ring-red-300 dark:bg-red-500/20 dark:text-red-200 dark:ring-red-500/40",
        bar: "bg-red-600 dark:bg-red-500",
        border: "border-red-300 bg-red-50/90 dark:border-red-500/40 dark:bg-red-950/30",
        text: "text-red-700 dark:text-red-300",
      };
    case "Medium":
      return {
        badge:
          "bg-amber-100 text-amber-800 ring-1 ring-amber-300 dark:bg-amber-500/20 dark:text-amber-200 dark:ring-amber-500/40",
        bar: "bg-amber-500",
        border: "border-amber-300 bg-amber-50/90 dark:border-amber-500/40 dark:bg-amber-950/30",
        text: "text-amber-700 dark:text-amber-300",
      };
    case "Low":
      return {
        badge:
          "bg-sky-100 text-sky-800 ring-1 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30",
        bar: "bg-sky-500",
        border: "border-sky-200 bg-sky-50/60 dark:border-sky-500/30 dark:bg-sky-950/20",
        text: "text-sky-700 dark:text-sky-300",
      };
    default:
      return {
        badge:
          "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30",
        bar: "bg-emerald-500",
        border: "border-emerald-200 bg-emerald-50/60 dark:border-emerald-500/30 dark:bg-emerald-950/20",
        text: "text-emerald-700 dark:text-emerald-300",
      };
  }
}

export function getCategoryDotColor(category: string): string {
  switch (category.toLowerCase()) {
    case "college":
      return "bg-indigo-500";
    case "internship":
      return "bg-emerald-500";
    case "bank":
      return "bg-amber-500";
    case "phishing":
      return "bg-red-600";
    case "spam":
      return "bg-orange-500";
    case "promotions":
      return "bg-slate-400";
    default:
      return "bg-brand-500";
  }
}


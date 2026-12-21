import { LANGUAGE_COLORS, LANGUAGE_COLOR_FALLBACK, LANGUAGE_COLOR_UNKNOWN } from "@/design/theme";
const countFormat = new Intl.NumberFormat("en-US");

export function formatCount(value: number): string {
  if (value >= 999_950) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (value >= 10_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return countFormat.format(value);
}

const relativeCache = new Map<string, { bucket: number; label: string }>();

export function formatRelativeTime(iso: string, now = new Date()): string {
  const bucket = Math.floor(now.getTime() / 60_000);
  const cached = relativeCache.get(iso);
  if (cached && cached.bucket === bucket) return cached.label;
  const label = relativeLabel(iso, now);
  if (relativeCache.size >= 512) relativeCache.clear();
  relativeCache.set(iso, { bucket, label });
  return label;
}

function relativeLabel(iso: string, now: Date): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const seconds = Math.max(0, Math.floor((now.getTime() - then) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

export function languageColor(language: string | null): string {
  if (!language) return LANGUAGE_COLOR_UNKNOWN;
  return LANGUAGE_COLORS[language] ?? LANGUAGE_COLOR_FALLBACK;
}

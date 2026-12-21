const countFormat = new Intl.NumberFormat("en-US");

export function formatCount(value: number): string {
  // 999,950 and up rounds to 1000.0k, which reads as a bug; use M.
  if (value >= 999_950) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (value >= 10_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return countFormat.format(value);
}

/**
 * Relative labels cached per timestamp and minute bucket. Rows call
 * this on mount while scrolling, and the same timestamps recur
 * across lists; the label only changes when the minute rolls over.
 */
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

// Real language colors, softened slightly for dark surfaces.
const LANGUAGE_COLORS: Record<string, string> = {
  TypeScript: "#3178C6",
  JavaScript: "#E8D44D",
  Rust: "#DEA584",
  Go: "#00ADD8",
  Python: "#5B9BD5",
  Swift: "#F05138",
  Kotlin: "#A97BFF",
  Java: "#B07219",
  "C++": "#F34B7D",
  C: "#9B9B9B",
  "C#": "#6FAE5A",
  Shell: "#89E051",
  HTML: "#E34C26",
  CSS: "#8A6FD6",
  Ruby: "#CC342D",
  PHP: "#777BB4",
  Dart: "#00B4AB",
  Vue: "#41B883",
  Lua: "#5B7FB8",
  Haskell: "#8A6FB8",
  Scala: "#C22D40",
  Elixir: "#7A5EA8",
  Zig: "#EC915C",
};

export function languageColor(language: string | null): string {
  if (!language) return "#7E8A9E";
  return LANGUAGE_COLORS[language] ?? "#A6B2C4";
}

import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import {
  Ban, CircleCheck, CircleX, Clock, LoaderCircle, SkipForward, TriangleAlert,
} from "lucide-react-native";

import { ButtonStatusIcon } from "@/design/components";
import { describeError } from "@/github/errors";
import { runStatusColor } from "@/design/semantic";
import { colors, fonts, mono } from "@/design/theme";

/** Shared pieces for repository sub-screens. Not a route. */

export function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export function repoBase(owner: string, name: string): string {
  return `/repo/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
}

export function githubRepoUrl(owner: string, name: string, suffix = ""): string {
  return `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}${suffix}`;
}

export function RepoCaption({ owner, name, suffix }: { owner: string; name: string; suffix?: string }) {
  return (
    <View style={{ paddingHorizontal: 20 }}>
      <Text style={{ ...mono, fontSize: 12.5, color: colors.muted }} numberOfLines={1}>
        {owner} / {name}
        {suffix ? ` · ${suffix}` : ""}
      </Text>
    </View>
  );
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** Lowercase file extension without the dot, or "" for dotfiles and bare names. */
export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

export const IMAGE_EXTENSIONS = new Set([
  "png", "jpg", "jpeg", "gif", "webp", "bmp", "ico", "avif", "tiff",
]);

/** Plain status label for a workflow run, job, or step. No pill. */
export function statusLabel(status: string, conclusion: string | null): string {
  if (status === "completed") {
    switch (conclusion) {
      case "success": return "Success";
      case "failure": return "Failed";
      case "cancelled": return "Cancelled";
      case "skipped": return "Skipped";
      case "timed_out": return "Timed out";
      case "action_required": return "Action required";
      case "neutral": return "Neutral";
      case "stale": return "Stale";
      case "startup_failure": return "Startup failure";
      default: return "Completed";
    }
  }
  switch (status) {
    case "in_progress": return "Running";
    case "queued": return "Queued";
    case "waiting": return "Waiting";
    case "pending": return "Pending";
    case "requested": return "Requested";
    default: return status.replace(/_/g, " ");
  }
}

export function isRunActive(status: string): boolean {
  return ["in_progress", "queued", "waiting", "pending", "requested"].includes(status);
}

/** Bare 20px status icon. Shape and label carry meaning, not hue. */
export function StatusIcon({ status, conclusion, size = 20 }: {
  status: string;
  conclusion: string | null;
  size?: number;
}) {
  const label = statusLabel(status, conclusion);
  const color = runStatusColor(status, conclusion);
  let icon: ReactNode;
  if (status === "in_progress") {
    icon = (
      <View>
        <LoaderCircle size={size} color={color} />
        <View style={{
          position: "absolute", right: -1, top: -1, width: 6, height: 6,
          borderRadius: 3, backgroundColor: color,
        }} />
      </View>
    );
  } else if (status !== "completed") {
    icon = <Clock size={size} color={color} />;
  } else if (conclusion === "success") {
    icon = <CircleCheck size={size} color={color} />;
  } else if (conclusion === "cancelled") {
    icon = <Ban size={size} color={color} />;
  } else if (conclusion === "skipped" || conclusion === "neutral") {
    icon = <SkipForward size={size} color={color} />;
  } else {
    icon = <CircleX size={size} color={color} />;
  }
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{ width: size, height: size, alignItems: "center", justifyContent: "center", flexShrink: 0 }}
    >
      {icon}
    </View>
  );
}

/** Inline section error: icon, plain text, retry. Keeps other sections alive. */
export function SectionError({ error, onRetry, note }: {
  error: unknown;
  onRetry: () => void;
  note?: string;
}) {
  const described = describeError(error);
  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <TriangleAlert size={20} color={colors.secondary} />
        <Text style={{ marginLeft: 12, flex: 1, fontFamily: fonts.bodySemi, fontSize: 15, color: colors.text }}>
          {described.title}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retry"
          onPress={onRetry}
          style={({ pressed }) => ({
            minHeight: 44, paddingHorizontal: 12, justifyContent: "center",
            opacity: pressed ? 0.55 : 1,
          })}
        >
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 14.5, color: colors.text }}>Retry</Text>
        </Pressable>
      </View>
      <Text style={{ marginTop: 6, marginLeft: 32, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted }}>
        {note ?? described.body}
      </Text>
    </View>
  );
}

export function SectionEmpty({ text }: { text: string }) {
  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 16 }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 14.5, color: colors.muted }}>{text}</Text>
    </View>
  );
}

export function SectionLoading() {
  return (
    <View accessibilityLabel="Loading" style={{ paddingVertical: 20, alignItems: "center" }}>
      <ActivityIndicator color={colors.secondary} />
    </View>
  );
}

/** Secondary action button. Glass fill, radius 12, 44px target.
 * Filled variant is the white primary. */
export function ActionButton({
  label, icon, onPress, disabled = false, loading = false, success = false, filled = false,
}: {
  label: string;
  icon?: ReactNode;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  success?: boolean;
  filled?: boolean;
}) {
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 48, paddingHorizontal: 20, borderRadius: 999,
        flexDirection: "row", alignItems: "center", justifyContent: "center",
        backgroundColor: filled
          ? (inactive ? colors.washStrong : colors.accent)
          : (pressed ? colors.glassPressed : colors.glassStrong),
        borderWidth: 1,
        borderColor: filled && !inactive ? colors.accent : colors.glassBorder,
        opacity: inactive && !loading ? 0.55 : 1,
      })}
    >
      {icon || loading || success ? (
        <View style={{ width: 18, height: 18, alignItems: "center", justifyContent: "center" }}>
          {loading || success ? (
            <ButtonStatusIcon
              loading={loading}
              success={success}
              size={18}
              color={filled ? colors.onAccent : colors.text}
            />
          ) : (
            icon
          )}
        </View>
      ) : null}
      <Text
        numberOfLines={1}
        style={{
          marginLeft: icon || loading || success ? 8 : 0,
          fontFamily: fonts.bodySemi, fontSize: 15, letterSpacing: -0.2,
          color: filled ? (inactive && !loading ? colors.faint : colors.onAccent) : colors.text,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

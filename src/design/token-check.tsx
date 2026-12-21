import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import {
  CircleCheck, Copy, ExternalLink, RefreshCw, TriangleAlert, XCircle,
  type LucideIcon,
} from "lucide-react-native";

import { Group, PrimaryButton, Separator } from "@/design/components";
import { Rise, haptic } from "@/design/motion";
import { colors, fonts, mono } from "@/design/theme";
import type { CapabilityReport, CapabilityStatus } from "@/github/capabilities";
import { useThemeScheme } from "@/lib/theme";

export const TOKEN_SETTINGS_URL = "https://github.com/settings/personal-access-tokens";

const STATUS_META: Record<
  CapabilityStatus,
  { label: string; icon: LucideIcon; color: () => string; soft: () => string }
> = {
  ready: {
    label: "Ready", icon: CircleCheck,
    color: () => colors.open, soft: () => colors.openSoft,
  },
  limited: {
    label: "Limited", icon: TriangleAlert,
    color: () => colors.pending, soft: () => colors.pendingSoft,
  },
  blocked: {
    label: "Blocked", icon: XCircle,
    color: () => colors.closed, soft: () => colors.closedSoft,
  },
};

function formatCheckedAt(raw: string): string {
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-GB", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  });
}

export function CapabilityReportView({
  report,
  checking,
  onRecheck,
  compact = false,
}: {
  report: CapabilityReport;
  checking: boolean;
  onRecheck: () => void;
  compact?: boolean;
}) {
  useThemeScheme();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const incomplete = report.results.filter((entry) => entry.status !== "ready");
  const headline =
    report.score >= 100
      ? "All features ready"
      : report.score >= 70
        ? "Most features ready"
        : "Key needs attention";
  const scoreColor =
    report.score >= 100 ? colors.open : report.score >= 70 ? colors.pending : colors.closed;

  async function copyFixes() {
    const text = [
      "Heracles key fixes",
      ...report.missingChecklist.map((fix) => `- ${fix}`),
    ].join("\n");
    try {
      await Clipboard.setStringAsync(text);
      setCopied(true);
      haptic();
    } catch {
      setCopied(false);
    }
  }

  return (
    <View>
      <Rise index={0} style={{ marginHorizontal: 16, marginTop: compact ? 14 : 6 }}>
        <View
          accessible
          accessibilityLabel={`${headline}. ${report.readyCount} of ${report.totalCount} features ready, score ${report.score} percent.`}
          style={{
            borderRadius: 20, padding: 18,
            backgroundColor: colors.panel,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            <View
              style={{
                width: 72, height: 72, borderRadius: 36,
                alignItems: "center", justifyContent: "center",
                backgroundColor: colors.raised,
                borderWidth: 2, borderColor: scoreColor,
              }}
            >
              <Text style={{ ...mono, fontSize: 20, color: colors.text }}>
                {report.score}%
              </Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: fonts.bodySemi, fontSize: 18, letterSpacing: -0.3, color: colors.text }}>
                {headline}
              </Text>
              <Text style={{ marginTop: 4, fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.muted }}>
                {report.readyCount} of {report.totalCount} features ready
                {report.login ? ` for @${report.login}` : ""}.
              </Text>
              <Text style={{ marginTop: 4, fontFamily: fonts.body, fontSize: 12.5, color: colors.faint }}>
                Checked {formatCheckedAt(report.checkedAt)}
                {report.scopes.length > 0 ? ` · scopes: ${report.scopes.join(", ")}` : ""}
              </Text>
            </View>
          </View>
          <View
            style={{
              marginTop: 16, height: 6, borderRadius: 3,
              backgroundColor: colors.raised, overflow: "hidden",
            }}
          >
            <View style={{ width: `${report.score}%`, height: 6, borderRadius: 3, backgroundColor: scoreColor }} />
          </View>
        </View>
      </Rise>

      <Group index={1} header="Features">
        {report.results.map((entry, index) => {
          const meta = STATUS_META[entry.status];
          const Icon = meta.icon;
          return (
            <View key={entry.id}>
              {index > 0 ? <Separator inset={16} /> : null}
              <View
                accessible
                accessibilityLabel={`${entry.label}: ${meta.label}. ${entry.reason}${entry.fix ? ` Fix: ${entry.fix}.` : ""}`}
                style={{ paddingHorizontal: 16, paddingVertical: 13 }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
                  <Icon size={19} color={meta.color()} />
                  <Text style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 15.5, color: colors.text }}>
                    {entry.label}
                  </Text>
                  <View
                    style={{
                      borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4,
                      backgroundColor: meta.soft(),
                    }}
                  >
                    <Text style={{ fontFamily: fonts.bodySemi, fontSize: 12, color: meta.color() }}>
                      {meta.label}
                    </Text>
                  </View>
                </View>
                <Text style={{ marginTop: 6, marginLeft: 30, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18, color: colors.muted }}>
                  {entry.reason}
                </Text>
                {entry.fix ? (
                  <Text style={{ marginTop: 5, marginLeft: 30, fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 18, color: colors.secondary }}>
                    Fix: {entry.fix}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </Group>

      {incomplete.length > 0 ? (
        <Group index={2} header="Fix checklist">
          {report.missingChecklist.map((fix, index) => (
            <View key={fix}>
              {index > 0 ? <Separator inset={16} /> : null}
              <View style={{ flexDirection: "row", gap: 11, paddingHorizontal: 16, paddingVertical: 12 }}>
                <Text style={{ ...mono, fontSize: 13, color: colors.faint, marginTop: 1 }}>
                  {index + 1}
                </Text>
                <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.text }}>
                  {fix}
                </Text>
              </View>
            </View>
          ))}
          <Separator inset={16} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Copy the fix checklist"
            onPress={() => void copyFixes()}
            style={({ pressed }) => ({ backgroundColor: pressed ? colors.glassPressed : "transparent" })}
          >
            <View style={{ minHeight: 52, flexDirection: "row", alignItems: "center", paddingHorizontal: 16, gap: 12 }}>
              {copied
                ? <CircleCheck size={18} color={colors.open} />
                : <Copy size={18} color={colors.text} />}
              <Text style={{ flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15.5, color: colors.text }}>
                {copied ? "Checklist copied" : "Copy fix checklist"}
              </Text>
            </View>
          </Pressable>
        </Group>
      ) : null}

      <Rise index={3} style={{ marginHorizontal: 16, marginTop: 24, gap: 10 }}>
        <PrimaryButton
          label={checking ? "Checking" : "Re-check key"}
          onPress={onRecheck}
          loading={checking}
          disabled={checking}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open token settings on GitHub"
          accessibilityHint="Opens GitHub in your browser"
          onPress={() => void Linking.openURL(TOKEN_SETTINGS_URL)}
          style={({ pressed }) => ({
            minHeight: 50, borderRadius: 999,
            flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9,
            backgroundColor: pressed ? colors.glassPressed : colors.glassStrong,
            borderWidth: 1, borderColor: colors.glassBorder,
          })}
        >
          <ExternalLink size={17} color={colors.text} />
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15.5, color: colors.text }}>
            Open token settings
          </Text>
        </Pressable>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, marginTop: 2 }}>
          <RefreshCw size={13} color={colors.faint} />
          <Text style={{ fontFamily: fonts.body, fontSize: 12.5, lineHeight: 17, color: colors.faint }}>
            Checks are safe. Nothing is created, followed, or starred.
          </Text>
        </View>
      </Rise>
    </View>
  );
}

export function CapabilityCheckingView() {
  useThemeScheme();
  return (
    <View style={{ alignItems: "center", paddingHorizontal: 32, paddingVertical: 56 }}>
      <ActivityIndicator color={colors.accent} size="large" />
      <Text style={{ marginTop: 18, fontFamily: fonts.bodySemi, fontSize: 17, color: colors.text }}>
        Checking your key
      </Text>
      <Text style={{ marginTop: 6, textAlign: "center", fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted }}>
        Asking GitHub what this key can do, feature by feature.
      </Text>
    </View>
  );
}

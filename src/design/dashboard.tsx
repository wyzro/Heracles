import { memo, useRef, type ComponentRef, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import {
  ChevronRight, CircleDot, GitPullRequest, GitPullRequestDraft,
  MessageSquare, Star, type LucideIcon,
} from "lucide-react-native";

import { Separator } from "@/design/components";
import { Shimmer } from "@/design/motion";
import { colors, fonts, groupHeader, mono, radius } from "@/design/theme";
import type { GitHubRepository } from "@/github/types";
import type {
  ContributionCalendar, InvolvedItem, RecentActivity,
} from "@/lib/dashboard-data";
import { formatCount, formatRelativeTime, languageColor } from "@/lib/format";
import { useThemeScheme } from "@/lib/theme";

export function SectionHeader({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View
      style={{
        marginHorizontal: 20, marginTop: 28, marginBottom: 9,
        flexDirection: "row", alignItems: "center", justifyContent: "space-between",
      }}
    >
      <Text style={[groupHeader, { color: colors.muted }, { color: colors.muted }]}>{title}</Text>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel}, ${title}`}
          hitSlop={8}
          onPress={onAction}
          style={({ pressed }) => ({
            flexDirection: "row", alignItems: "center",
            minHeight: 28, opacity: pressed ? 0.55 : 1,
          })}
        >
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 13, color: colors.secondary }}>
            {actionLabel}
          </Text>
          <ChevronRight size={14} color={colors.faint} style={{ marginLeft: 1 }} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function SectionPanel({ children }: { children: ReactNode }) {
  const scheme = useThemeScheme();
  return (
    <View
      style={{
        marginHorizontal: 16,
        backgroundColor: colors.panel,
        borderRadius: radius.group,
        overflow: "hidden",
        shadowColor: colors.shadow,
        shadowOpacity: scheme === "light" ? 0.055 : 0,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 4 },
      }}
    >
      {children}
    </View>
  );
}

export const SectionSkeleton = memo(function SectionSkeleton({
  rows = 3,
}: {
  rows?: number;
}) {
  useThemeScheme();
  return (
    <SectionPanel>
      <View accessibilityLabel="Loading">
        {Array.from({ length: rows }, (_, index) => (
          <View key={index}>
            {index > 0 ? <Separator inset={48} /> : null}
            <View
              style={{
                flexDirection: "row", alignItems: "center",
                paddingHorizontal: 16, minHeight: 58,
              }}
            >
              <Shimmer width={20} height={20} radius={5} />
              <View style={{ marginLeft: 12, flex: 1 }}>
                <Shimmer width={index % 2 ? "46%" : "58%"} height={13} radius={6} />
                <Shimmer
                  width={index % 2 ? "64%" : "52%"}
                  height={11}
                  radius={6}
                  style={{ marginTop: 7 }}
                />
              </View>
            </View>
          </View>
        ))}
      </View>
    </SectionPanel>
  );
});

export const SectionEmpty = memo(function SectionEmpty({
  icon: Icon,
  text,
  onRetry,
}: {
  icon: LucideIcon;
  text: string;
  onRetry?: () => void;
}) {
  useThemeScheme();
  return (
    <SectionPanel>
      <Pressable
        accessibilityRole={onRetry ? "button" : undefined}
        accessibilityLabel={onRetry ? `${text}. Retry` : text}
        disabled={!onRetry}
        onPress={onRetry}
        style={({ pressed }) => ({
          flexDirection: "row", alignItems: "center",
          paddingHorizontal: 16, minHeight: 52,
          opacity: pressed ? 0.55 : 1,
        })}
      >
        <Icon size={17} color={colors.faint} />
        <Text
          style={{
            marginLeft: 11, flex: 1,
            fontFamily: fonts.body, fontSize: 14, color: colors.muted,
          }}
        >
          {text}
        </Text>
        {onRetry ? (
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 13.5, color: colors.secondary }}>
            Retry
          </Text>
        ) : null}
      </Pressable>
    </SectionPanel>
  );
});

export const RepoMiniRow = memo(function RepoMiniRow({
  repo,
}: {
  repo: GitHubRepository;
}) {
  useThemeScheme();
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open repository ${repo.fullName}, ${formatCount(repo.stars)} stars`}
      onPress={() =>
        router.push(
          `/repo/${encodeURIComponent(repo.ownerLogin)}/${encodeURIComponent(repo.name)}` as Href,
        )
      }
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.glassPressed : "transparent",
      })}
    >
      <View
        style={{
          flexDirection: "row", alignItems: "center",
          paddingHorizontal: 16, paddingVertical: 11, minHeight: 58,
        }}
      >
        <View style={{ flex: 1, minWidth: 0, paddingRight: 10 }}>
          <Text numberOfLines={1} style={{ fontSize: 15, lineHeight: 20 }}>
            <Text style={{ fontFamily: fonts.body, color: colors.muted }}>
              {repo.ownerLogin}
              {" / "}
            </Text>
            <Text style={{ fontFamily: fonts.bodySemi, color: colors.text }}>{repo.name}</Text>
            {repo.isPrivate ? (
              <Text style={{ fontFamily: fonts.body, fontSize: 12.5, color: colors.closed }}>
                {"  Private"}
              </Text>
            ) : null}
          </Text>
          {repo.description ? (
            <Text
              numberOfLines={1}
              style={{
                marginTop: 2, fontFamily: fonts.body, fontSize: 13,
                lineHeight: 17, color: colors.muted,
              }}
            >
              {repo.description}
            </Text>
          ) : null}
          <View style={{ marginTop: 5, flexDirection: "row", alignItems: "center" }}>
            {repo.language ? (
              <View style={{ flexDirection: "row", alignItems: "center", marginRight: 14 }}>
                <View
                  style={{
                    width: 8, height: 8, borderRadius: 4,
                    backgroundColor: languageColor(repo.language),
                  }}
                />
                <Text style={{ ...mono, marginLeft: 6, fontSize: 12, color: colors.muted }}>
                  {repo.language}
                </Text>
              </View>
            ) : null}
            <Text style={{ ...mono, fontSize: 12, color: colors.faint }}>
              {formatRelativeTime(repo.updatedAt)}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", flexShrink: 0 }}>
          <Star size={13} color={colors.star} />
          <Text style={{ ...mono, marginLeft: 5, fontSize: 12.5, color: colors.secondary }}>
            {formatCount(repo.stars)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
});

export const InvolvedRow = memo(function InvolvedRow({
  item,
}: {
  item: InvolvedItem;
}) {
  useThemeScheme();
  const router = useRouter();
  const [owner = "", name = ""] = item.repoFullName.split("/");
  const Icon = item.isPullRequest
    ? item.draft ? GitPullRequestDraft : GitPullRequest
    : CircleDot;
  const iconColor = item.draft ? colors.draft : colors.open;
  const kind = item.isPullRequest ? "pulls" : "issues";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.draft ? "Draft " : ""}${item.isPullRequest ? "Pull request" : "Issue"} ${item.number} in ${item.repoFullName}: ${item.title}`}
      onPress={() =>
        router.push(
          `/repo/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/${kind}/${item.number}` as Href,
        )
      }
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.glassPressed : "transparent",
      })}
    >
      <View
        style={{
          flexDirection: "row", paddingHorizontal: 16,
          paddingVertical: 11, minHeight: 58,
        }}
      >
        <View style={{ width: 20, alignItems: "center", paddingTop: 2 }}>
          <Icon size={17} color={iconColor} />
        </View>
        <View style={{ flex: 1, marginLeft: 12, minWidth: 0, paddingRight: 8 }}>
          <Text
            numberOfLines={2}
            style={{
              fontFamily: fonts.bodySemi, fontSize: 14.5,
              lineHeight: 19, color: colors.text,
            }}
          >
            {item.title}
          </Text>
          <Text
            numberOfLines={1}
            style={{ ...mono, marginTop: 3, fontSize: 12, color: colors.muted }}
          >
            {`${item.repoFullName} #${item.number}`}
            {item.draft ? "  Draft" : ""}
          </Text>
        </View>
        <View style={{ alignItems: "flex-end", flexShrink: 0 }}>
          <Text style={{ ...mono, fontSize: 12, color: colors.faint }}>
            {formatRelativeTime(item.updatedAt)}
          </Text>
          {item.comments > 0 ? (
            <View style={{ marginTop: 6, flexDirection: "row", alignItems: "center" }}>
              <MessageSquare size={12} color={colors.faint} />
              <Text style={{ ...mono, marginLeft: 4, fontSize: 12, color: colors.muted }}>
                {formatCount(item.comments)}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
});

const CELL = 10;
const CELL_GAP = 3;

export const ContributionGraph = memo(function ContributionGraph({
  calendar,
}: {
  calendar: ContributionCalendar;
}) {
  useThemeScheme();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrolledRef = useRef(false);
  const monthLabels: { index: number; label: string }[] = [];
  let previousMonth = "";
  calendar.weeks.forEach((week, index) => {
    const first = week[0];
    if (!first) return;
    const month = new Date(`${first.date}T00:00:00`).toLocaleDateString("en-US", {
      month: "short",
    });
    if (month !== previousMonth) {
      previousMonth = month;
      const last = monthLabels[monthLabels.length - 1];
      if (!last || index - last.index >= 3) monthLabels.push({ index, label: month });
    }
  });
  const graphWidth = calendar.weeks.length * (CELL + CELL_GAP) - CELL_GAP;
  return (
    <View style={{ marginHorizontal: 20 }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 14, color: colors.muted }}>
        <Text style={{ fontFamily: fonts.bodySemi, color: colors.text }}>
          {formatCount(calendar.total)}
        </Text>
        {" contributions in the last year"}
      </Text>
      <View
        style={{
          marginTop: 10, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 10,
          borderWidth: 1, borderColor: colors.separator, borderRadius: 6,
        }}
      >
        <View style={{ flexDirection: "row" }}>
          <View style={{ width: 26, paddingTop: 18, gap: CELL_GAP }}>
            {["", "Mon", "", "Wed", "", "Fri", ""].map((label, index) => (
              <Text
                key={index}
                style={{
                  height: CELL, fontFamily: fonts.body, fontSize: 9,
                  lineHeight: CELL, color: colors.faint,
                }}
              >
                {label}
              </Text>
            ))}
          </View>
          <ScrollView
            ref={scrollRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            onContentSizeChange={() => {
              if (!scrolledRef.current) {
                scrolledRef.current = true;
                scrollRef.current?.scrollToEnd({ animated: false });
              }
            }}
            style={{ flex: 1 }}
            accessibilityLabel={`${calendar.total} contributions in the last year`}
          >
            <View style={{ width: graphWidth }}>
              <View style={{ height: 16, position: "relative" }}>
                {monthLabels.map(({ index, label }) => (
                  <Text
                    key={`${label}-${index}`}
                    numberOfLines={1}
                    style={{
                      position: "absolute", left: index * (CELL + CELL_GAP), top: 0,
                      width: 30, fontFamily: fonts.body, fontSize: 10,
                      color: colors.faint,
                    }}
                  >
                    {label}
                  </Text>
                ))}
              </View>
              <View style={{ flexDirection: "row", gap: CELL_GAP }}>
                {calendar.weeks.map((week, weekIndex) => (
                  <View key={weekIndex} style={{ gap: CELL_GAP }}>
                    {week.map((day) => (
                      <View
                        key={day.date}
                        style={{
                          width: CELL, height: CELL, borderRadius: 2,
                          backgroundColor: colors.graphLevels[day.level],
                        }}
                      />
                    ))}
                  </View>
                ))}
              </View>
            </View>
          </ScrollView>
        </View>
        <View
          style={{
            marginTop: 8, flexDirection: "row",
            alignItems: "center", justifyContent: "flex-end",
          }}
        >
          <Text style={{ fontFamily: fonts.body, fontSize: 11, color: colors.faint }}>Less</Text>
          {colors.graphLevels.map((color) => (
            <View
              key={color}
              style={{
                width: CELL, height: CELL, borderRadius: 2,
                marginLeft: CELL_GAP, backgroundColor: color,
              }}
            />
          ))}
          <Text style={{ marginLeft: 6, fontFamily: fonts.body, fontSize: 11, color: colors.faint }}>
            More
          </Text>
        </View>
      </View>
    </View>
  );
});

export const RecentActivitySummary = memo(function RecentActivitySummary({
  activity,
}: {
  activity: RecentActivity;
}) {
  useThemeScheme();
  const cells: { label: string; value: number; color: string }[] = [
    { label: "Pushes", value: activity.pushes, color: colors.open },
    { label: "Pull requests", value: activity.pullRequests, color: colors.merged },
    { label: "Issues", value: activity.issues, color: colors.info },
    { label: "Reviews", value: activity.reviews, color: colors.pending },
  ];
  return (
    <View style={{ marginHorizontal: 20 }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 14, color: colors.muted }}>
        <Text style={{ fontFamily: fonts.bodySemi, color: colors.text }}>
          {formatCount(activity.total)}
        </Text>
        {" recent public events"}
      </Text>
      <View
        style={{
          marginTop: 10, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 12,
          borderWidth: 1, borderColor: colors.separator, borderRadius: 6,
        }}
      >
        <View style={{ marginTop: 14, flexDirection: "row" }}>
          {cells.map((cell) => (
            <View key={cell.label} style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <View
                  style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: cell.color }}
                />
                <Text
                  style={{
                    ...mono, marginLeft: 6, fontSize: 15,
                    fontFamily: fonts.monoBold, color: colors.text,
                  }}
                >
                  {formatCount(cell.value)}
                </Text>
              </View>
              <Text
                numberOfLines={1}
                style={{ marginTop: 4, fontFamily: fonts.body, fontSize: 11.5, color: colors.muted }}
              >
                {cell.label}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
});


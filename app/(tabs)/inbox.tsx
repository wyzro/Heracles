import { memo, useCallback, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import {
  AtSign, Bell, CheckCheck, ChevronRight, CircleDot, Eye, GitBranch,
  GitPullRequest, KeyRound, MessageSquare, ShieldCheck, Tag, UserCheck,
} from "lucide-react-native";

import {
  EmptyState, ErrorState, GlassSurface, Group, IconSquare, ListRow,
  PreviewBanner, PrimaryButton, ScreenScaffold, Separator, SkeletonRows,
} from "@/design/components";
import {
  loadNextPage, paginationProps, VirtualList, type GroupPosition,
} from "@/design/list";
import { Rise } from "@/design/motion";
import { haptic } from "@/design/motion";
import { colors, fonts, fragment as fragmentStyle, groupHeader, mono, rowTitle } from "@/design/theme";
import { describeError } from "@/github/errors";
import type { NotificationItem } from "@/github/types";
import { formatRelativeTime } from "@/lib/format";
import {
  useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications,
} from "@/lib/queries";
import { useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

const REASON_LABELS: Record<string, string> = {
  mention: "Mention",
  team_mention: "Team mention",
  review_requested: "Review",
  assign: "Assigned",
  author: "Author",
  comment: "Comment",
  ci_activity: "CI",
  invitation: "Invitation",
  manual: "Subscribed",
  security_alert: "Security",
  state_change: "State",
  subscribed: "Subscribed",
  approval_requested: "Approval",
};

function reasonLabel(reason: string): string {
  const known = REASON_LABELS[reason];
  if (known) return known;
  const words = reason.replace(/_/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Update";
}

function ReasonIcon({ reason, unread }: { reason: string; unread: boolean }) {
  const color = !unread ? colors.muted
    : reason === "security_alert" ? colors.closed
    : reason === "mention" || reason === "team_mention" ? colors.info
    : reason === "review_requested" || reason === "approval_requested" ? colors.pending
    : reason === "assign" ? colors.open
    : colors.accentText;
  const size = 13;
  switch (reason) {
    case "mention":
    case "team_mention":
      return <AtSign size={size} color={color} />;
    case "review_requested":
    case "approval_requested":
      return <Eye size={size} color={color} />;
    case "assign":
      return <UserCheck size={size} color={color} />;
    case "comment":
    case "author":
      return <MessageSquare size={size} color={color} />;
    case "security_alert":
      return <ShieldCheck size={size} color={color} />;
    default:
      return <Bell size={size} color={color} />;
  }
}

function SubjectIcon({ subjectType, unread }: { subjectType: string; unread: boolean }) {
  const color = !unread ? colors.muted
    : subjectType === "Issue" ? colors.open
    : subjectType === "PullRequest" ? colors.merged
    : subjectType === "Release" ? colors.info
    : colors.accentText;
  const size = 16;
  switch (subjectType) {
    case "Issue":
      return <CircleDot size={size} color={color} />;
    case "PullRequest":
      return <GitPullRequest size={size} color={color} />;
    case "Release":
      return <Tag size={size} color={color} />;
    case "Discussion":
      return <MessageSquare size={size} color={color} />;
    case "Commit":
      return <GitBranch size={size} color={color} />;
    default:
      return <Bell size={size} color={color} />;
  }
}

/**
 * Resolve a notification subject API URL to an in-app route. Issues and
 * pull requests open their detail screens, releases open the release
 * list, and anything else falls back to the repository.
 */
function notificationHref(item: NotificationItem): Href {
  const owner = encodeURIComponent(item.repoOwnerLogin);
  const name = encodeURIComponent(item.repoName);
  const url = item.subjectUrl ?? "";
  const issueMatch = url.match(/\/issues\/(\d+)(?:[/?#]|$)/);
  if (issueMatch) return `/repo/${owner}/${name}/issues/${issueMatch[1]}` as Href;
  const pullMatch = url.match(/\/pulls\/(\d+)(?:[/?#]|$)/);
  if (pullMatch) return `/repo/${owner}/${name}/pulls/${pullMatch[1]}` as Href;
  if (/\/releases(?:\/|[/?#]|$)/.test(url) || item.subjectType === "Release") {
    return `/repo/${owner}/${name}/releases` as Href;
  }
  return `/repo/${owner}/${name}` as Href;
}

const NotificationRow = memo(function NotificationRow({
  item,
  onPressItem,
}: {
  item: NotificationItem;
  onPressItem: (item: NotificationItem) => void;
}) {
  useThemeScheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.unread ? "Unread. " : ""}${item.title}. ${reasonLabel(item.reason)} in ${item.repoFullName}, ${formatRelativeTime(item.updatedAt)}`}
      onPress={() => onPressItem(item)}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.glassPressed : "transparent",
      })}
    >
      <View
        style={{
          minHeight: 68, flexDirection: "row", alignItems: "center",
          paddingHorizontal: 16, paddingVertical: 12,
        }}
      >
        <View
          style={{
            width: 8, height: 8, borderRadius: 4, marginRight: 10,
            backgroundColor: item.unread ? colors.info : "transparent",
          }}
        />
        <IconSquare
          size={36}
          tint={item.unread ? colors.wash : colors.wash}
        >
          <SubjectIcon subjectType={item.subjectType} unread={item.unread} />
        </IconSquare>
        <View style={{ flex: 1, marginLeft: 12, paddingRight: 8 }}>
          <Text
            style={[rowTitle, item.unread ? null : { color: colors.secondary }]}
            numberOfLines={2}
          >
            {item.title}
          </Text>
          <View style={{ marginTop: 3, flexDirection: "row", alignItems: "center" }}>
            <ReasonIcon reason={item.reason} unread={item.unread} />
            <Text style={{ ...mono, marginLeft: 6, fontSize: 12, color: colors.muted, flexShrink: 1 }} numberOfLines={1}>
              {item.repoFullName}
            </Text>
            <Text style={{ ...mono, marginLeft: 8, fontSize: 12, color: colors.faint, flexShrink: 0 }} numberOfLines={1}>
              {formatRelativeTime(item.updatedAt)}
            </Text>
          </View>
        </View>
        <ChevronRight size={16} color={colors.faint} />
      </View>
    </Pressable>
  );
});

type InboxItem =
  | { kind: "header"; key: string; repoFullName: string; first: boolean }
  | { kind: "row"; key: string; item: NotificationItem; position: GroupPosition };

function MissingTokenState() {
  const router = useRouter();
  return (
    <>
      <Rise index={0} style={{ alignItems: "center", paddingHorizontal: 36, paddingTop: 28 }}>
        <GlassSurface cornerRadius={14} intensity={45} style={{ width: 72, height: 72 }}>
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <Bell size={30} color={colors.bronze} />
          </View>
        </GlassSurface>
        <Text
          style={{
            marginTop: 20, fontFamily: fonts.bodyBold, fontSize: 21,
            letterSpacing: -0.3, color: colors.text, textAlign: "center",
          }}
        >
          The inbox needs one more key
        </Text>
        <Text
          style={[
            fragmentStyle,
            { marginTop: 8, fontSize: 16, lineHeight: 22, textAlign: "center" },
          ]}
        >
          Notifications need a classic token.
        </Text>
      </Rise>

      <Group index={1}
        header="How it works"
        style={{ marginTop: 26 }}
      >
        <ListRow
          icon={
            <IconSquare tint={colors.washStrong}>
              <KeyRound size={16} color={colors.bronze} />
            </IconSquare>
          }
          title="Create a classic token"
          subtitle="Developer settings, Tokens (classic)."
        />
        <Separator inset={58} />
        <ListRow
          icon={
            <IconSquare tint={colors.washStrong}>
              <ShieldCheck size={16} color={colors.accentText} />
            </IconSquare>
          }
          title="Grant only notifications"
          subtitle="One scope only."
        />
        <Separator inset={58} />
        <ListRow
          icon={
            <IconSquare tint={colors.wash}>
              <Bell size={16} color={colors.secondary} />
            </IconSquare>
          }
          title="Paste it in Settings"
          subtitle="Checked against your account first."
        />
      </Group>

      <Rise index={2} style={{ paddingHorizontal: 16, marginTop: 26 }}>
        <PrimaryButton
          label="Open Settings"
          onPress={() => router.push("/settings" as Href)}
        />
      </Rise>
    </>
  );
}

export default function Inbox() {
  useThemeScheme();
  const router = useRouter();
  const { state, isPreview } = useSession();
  const notifications = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const [actionError, setActionError] = useState<string | null>(null);

  const missingToken =
    state.status === "signed-in" && !state.hasNotificationsToken;

  const items = useMemo(() => {
    const seen = new Set<string>();
    const result: NotificationItem[] = [];
    for (const page of notifications.data?.pages ?? []) {
      for (const item of page.items) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        result.push(item);
      }
    }
    return result;
  }, [notifications.data]);

  const unreadCount = items.filter((item) => item.unread).length;

  // Sections flatten into one virtualized list: a header item per
  // repository, then its rows marked with their group position so
  // the panel styling stays identical.
  const listItems = useMemo<InboxItem[]>(() => {
    const byRepo = new Map<string, NotificationItem[]>();
    for (const item of items) {
      const group = byRepo.get(item.repoFullName);
      if (group) group.push(item);
      else byRepo.set(item.repoFullName, [item]);
    }
    const flattened: InboxItem[] = [];
    let firstGroup = true;
    for (const [repoFullName, groupItems] of byRepo.entries()) {
      flattened.push({
        kind: "header",
        key: `header-${repoFullName}`,
        repoFullName,
        first: firstGroup,
      });
      firstGroup = false;
      groupItems.forEach((item, index) => {
        flattened.push({
          kind: "row",
          key: item.id,
          item,
          position:
            groupItems.length === 1 ? "single"
            : index === 0 ? "first"
            : index === groupItems.length - 1 ? "last"
            : "middle",
        });
      });
    }
    return flattened;
  }, [items]);

  const handlePress = useCallback(
    (item: NotificationItem) => {
      if (item.unread) {
        markRead.mutate(item.id, {
          onError: (error) => {
            const described = describeError(error);
            setActionError(`${described.title}. ${described.body}`);
          },
        });
      }
      router.push(notificationHref(item));
    },
    [markRead, router],
  );

  function handleMarkAllRead() {
    if (markAllRead.isPending || unreadCount === 0) return;
    haptic();
    setActionError(null);
    markAllRead.mutate(undefined, {
      onError: (error) => {
        const described = describeError(error);
        setActionError(`${described.title}. ${described.body}`);
      },
    });
  }

  const renderItem = useCallback(
    ({ item: entry }: { item: InboxItem }) => {
      if (entry.kind === "header") {
        return (
          <Text
            style={[
              groupHeader,
              {
                marginHorizontal: 20,
                marginTop: entry.first && !actionError ? 0 : 22,
                marginBottom: 8,
              },
            ]}
            numberOfLines={1}
          >
            {entry.repoFullName}
          </Text>
        );
      }
      return <NotificationRow item={entry.item} onPressItem={handlePress} />;
    },
    [actionError, handlePress],
  );

  const showRows = !missingToken && !notifications.isPending && items.length > 0;

  return (
    <ScreenScaffold
      title="Inbox"
      header={
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center" }}>
          <Text
            style={{
              flex: 1, fontFamily: fonts.bodyBold, fontSize: 19,
              letterSpacing: -0.3, color: colors.text,
            }}
          >
            Inbox
          </Text>
          {!missingToken && unreadCount > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mark all notifications as read"
              hitSlop={4}
              onPress={handleMarkAllRead}
              style={({ pressed }) => ({
                width: 44, height: 44, borderRadius: 22,
                alignItems: "center", justifyContent: "center",
                backgroundColor: pressed ? colors.wash : "transparent",
              })}
            >
              <CheckCheck size={20} color={colors.accentText} />
            </Pressable>
          ) : null}
        </View>
      }
      refreshing={notifications.isRefetching && !notifications.isFetchingNextPage}
      onRefresh={missingToken ? undefined : () => void notifications.refetch()}
      virtualized
    >
      <VirtualList
        data={showRows ? listItems : []}
        renderItem={renderItem}
        keyExtractor={(entry) => entry.key}
        separatorInset={88}
        groupPosition={(entry) => (entry.kind === "row" ? entry.position : null)}
        extraData={actionError}
        onEndReached={() => loadNextPage(notifications)}
        pagination={paginationProps(
          notifications,
          `${items.length} notifications loaded`,
        )}
        header={
          <>
            {isPreview ? <PreviewBanner /> : null}
            {showRows && actionError ? (
              <Group index={1} style={{ marginTop: 0 }}>
                <View style={{ padding: 16, backgroundColor: colors.dangerSoft }}>
                  <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.text }}>
                    {actionError}
                  </Text>
                </View>
              </Group>
            ) : null}
          </>
        }
        empty={
          missingToken ? (
            <MissingTokenState />
          ) : notifications.isPending ? (
            <SkeletonRows variant="notification" />
          ) : notifications.isError && items.length === 0 ? (
            <ErrorState error={notifications.error} onRetry={() => void notifications.refetch()} />
          ) : (
            <EmptyState
              title="All quiet"
            />
          )
        }
      />
    </ScreenScaffold>
  );
}

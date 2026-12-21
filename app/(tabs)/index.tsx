import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import {
  Bell, BookMarked, ChevronRight, CircleDot, GitBranch, GitFork, GitPullRequest, Globe,
  MessageSquare, Package, ShieldCheck, Star, Tag, Trash2, UserPlus, X, type LucideIcon,
} from "lucide-react-native";

import {
  Avatar, EmptyState, ErrorState, ScreenScaffold, Separator, SkeletonRows,
} from "@/design/components";
import {
  ContributionGraph, InvolvedRow, RepoMiniRow, SectionEmpty, SectionHeader,
  SectionPanel, SectionSkeleton,
} from "@/design/dashboard";
import { loadNextPage, paginationProps, VirtualList } from "@/design/list";
import { Rise } from "@/design/motion";
import { colors, fonts, mono } from "@/design/theme";
import type { FeedEvent } from "@/github/types";
import { topRepositories, useInvolved, useProfileGraph } from "@/lib/dashboard-data";
import { formatRelativeTime } from "@/lib/format";
import { flattenPages, useFeed, useOwnRepositories, useUnreadCount } from "@/lib/queries";
import { useCurrentUser, useSession } from "@/lib/session";
import { checkCapabilities, type CapabilityReport } from "@/github/capabilities";
import {
  cacheReport, isReportStale, loadCachedReport, reportIsIncomplete,
} from "@/lib/capability-cache";
import { useThemeScheme } from "@/lib/theme";

function eventIcon(event: FeedEvent): LucideIcon {
  switch (event.type) {
    case "WatchEvent": return Star;
    case "ForkEvent": return GitFork;
    case "PushEvent": return GitBranch;
    case "PullRequestEvent":
    case "PullRequestReviewEvent":
    case "PullRequestReviewCommentEvent": return GitPullRequest;
    case "IssuesEvent": return CircleDot;
    case "IssueCommentEvent":
    case "CommitCommentEvent":
    case "DiscussionEvent": return MessageSquare;
    case "ReleaseEvent": return Package;
    case "CreateEvent": return event.refType === "tag" ? Tag : GitBranch;
    case "DeleteEvent": return Trash2;
    case "MemberEvent": return UserPlus;
    case "PublicEvent": return Globe;
    default: return GitBranch;
  }
}

function eventVerb(event: FeedEvent): string {
  const action = event.action ?? "";
  switch (event.type) {
    case "WatchEvent": return "starred";
    case "ForkEvent": return "forked";
    case "PushEvent": return event.ref ? `pushed to ${event.ref} in` : "pushed to";
    case "PullRequestEvent":
      return `${action || "updated"} pull request${event.number ? ` #${event.number}` : ""} in`;
    case "PullRequestReviewEvent":
      return `reviewed pull request${event.number ? ` #${event.number}` : ""} in`;
    case "PullRequestReviewCommentEvent":
      return `commented on pull request${event.number ? ` #${event.number}` : ""} in`;
    case "IssuesEvent":
      return `${action || "updated"} issue${event.number ? ` #${event.number}` : ""} in`;
    case "IssueCommentEvent":
      return `commented on ${event.isPullRequest ? "pull request" : "issue"}${event.number ? ` #${event.number}` : ""} in`;
    case "CommitCommentEvent": return "commented on a commit in";
    case "DiscussionEvent":
      return `${action || "updated"} a discussion in`;
    case "ReleaseEvent":
      return `published ${event.releaseTag ?? "a release"} in`;
    case "CreateEvent":
      if (event.refType === "repository") return "created";
      return `created ${event.refType ?? "ref"} ${event.ref ?? ""} in`.trim();
    case "DeleteEvent":
      return `deleted ${event.refType ?? "ref"} ${event.ref ?? ""} in`.trim();
    case "MemberEvent":
      return `added ${event.targetLogin ?? "a collaborator"} to`;
    case "PublicEvent": return "made public";
    case "GollumEvent": return "updated the wiki in";
    default: return "was active in";
  }
}

function eventColor(event: FeedEvent): string {
  switch (event.type) {
    case "WatchEvent": return colors.star;
    case "ForkEvent": return colors.info;
    case "PushEvent": return colors.open;
    case "PullRequestEvent":
    case "PullRequestReviewEvent":
    case "PullRequestReviewCommentEvent":
      return event.action === "merged" ? colors.merged
        : event.action === "closed" ? colors.closed : colors.open;
    case "IssuesEvent":
    case "IssueCommentEvent":
      return event.action === "closed" ? colors.merged : colors.open;
    case "ReleaseEvent": return colors.info;
    case "DeleteEvent": return colors.closed;
    case "CreateEvent": return colors.open;
    case "MemberEvent": return colors.pending;
    default: return colors.faint;
  }
}

function eventHref(event: FeedEvent): Href {
  const owner = encodeURIComponent(event.repoOwnerLogin);
  const name = encodeURIComponent(event.repoName);
  const repo = `/repo/${owner}/${name}`;
  switch (event.type) {
    case "PushEvent":
    case "CommitCommentEvent":
      return (event.headSha ? `${repo}/commit/${encodeURIComponent(event.headSha)}` : repo) as Href;
    case "PullRequestEvent":
    case "PullRequestReviewEvent":
    case "PullRequestReviewCommentEvent":
      return (event.number ? `${repo}/pulls/${event.number}` : repo) as Href;
    case "IssuesEvent":
      return (event.number ? `${repo}/issues/${event.number}` : repo) as Href;
    case "IssueCommentEvent":
      return (event.number
        ? `${repo}/${event.isPullRequest ? "pulls" : "issues"}/${event.number}`
        : repo) as Href;
    case "ReleaseEvent":
      return (event.releaseId ? `${repo}/releases/${event.releaseId}` : `${repo}/releases`) as Href;
    case "ForkEvent": {
      if (!event.forkFullName) return repo as Href;
      const [forkOwner = "", forkName = ""] = event.forkFullName.split("/");
      return `/repo/${encodeURIComponent(forkOwner)}/${encodeURIComponent(forkName)}` as Href;
    }
    case "CreateEvent":
    case "DeleteEvent":
      if (event.refType === "branch") return `${repo}/branches` as Href;
      if (event.refType === "tag") return `${repo}/tags` as Href;
      return repo as Href;
    case "DiscussionEvent":
      return `${repo}/discussions` as Href;
    case "MemberEvent":
      return (event.targetLogin
        ? `/user/${encodeURIComponent(event.targetLogin)}`
        : repo) as Href;
    default:
      return repo as Href;
  }
}

const FeedRow = memo(function FeedRow({ event }: { event: FeedEvent }) {
  useThemeScheme();
  const router = useRouter();
  const Icon = eventIcon(event);
  const detail = event.title ?? event.detail;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${event.actorLogin} ${eventVerb(event)} ${event.repoFullName}, ${formatRelativeTime(event.createdAt)}`}
      onPress={() => router.push(eventHref(event))}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.glassPressed : "transparent",
      })}
    >
      <View style={{ flexDirection: "row", paddingHorizontal: 20, paddingVertical: 15 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open profile of ${event.actorLogin}`}
          hitSlop={6}
          onPress={() => router.push(`/user/${encodeURIComponent(event.actorLogin)}` as Href)}
        >
          <Avatar uri={event.actorAvatarUrl} login={event.actorLogin} size={42} />
        </Pressable>
        <View style={{ flex: 1, marginLeft: 12, minWidth: 0 }}>
          <Text style={{ fontFamily: fonts.body, fontSize: 14.5, lineHeight: 20, color: colors.muted }}>
            <Text style={{ fontFamily: fonts.bodySemi, color: colors.text }}>{event.actorLogin}</Text>
            {` ${eventVerb(event)} `}
            <Text style={{ fontFamily: fonts.bodySemi, color: colors.secondary }}>{event.repoFullName}</Text>
          </Text>
          {detail ? (
            <Text
              numberOfLines={2}
              style={{
                marginTop: 5, fontFamily: fonts.bodyMedium, fontSize: 14,
                lineHeight: 19, color: colors.secondary,
              }}
            >
              {detail}
            </Text>
          ) : null}
          {event.title && event.detail && event.detail !== event.title ? (
            <Text
              numberOfLines={2}
              style={{ marginTop: 3, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18, color: colors.muted }}
            >
              {event.detail}
            </Text>
          ) : null}
          <View style={{ marginTop: 7, flexDirection: "row", alignItems: "center" }}>
            <Icon size={13} color={eventColor(event)} />
            <Text style={{ ...mono, marginLeft: 6, fontSize: 12, color: colors.faint }}>
              {formatRelativeTime(event.createdAt)}
            </Text>
            {event.headSha && event.type === "PushEvent" ? (
              <Text style={{ ...mono, marginLeft: 10, fontSize: 12, color: colors.faint }}>
                {event.headSha.slice(0, 7)}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    </Pressable>
  );
});

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default function Home() {
  useThemeScheme();
  const router = useRouter();
  const unread = useUnreadCount();
  const user = useCurrentUser();
  const graph = useProfileGraph(user.login);
  const { client, notificationsClient, primaryTokenKind, notificationsTokenKind, isPreview } =
    useSession();
  const [capability, setCapability] = useState<CapabilityReport | null>(null);
  const [capabilityDismissed, setCapabilityDismissed] = useState(false);
  const capabilityStarted = useRef(false);

  useEffect(() => {
    if (isPreview || !client || capabilityStarted.current) return;
    capabilityStarted.current = true;
    let cancelled = false;
    void (async () => {
      const cached = await loadCachedReport();
      if (cancelled) return;
      if (cached) setCapability(cached);
      if (!isReportStale(cached)) return;
      try {
        const next = await checkCapabilities({
          primary: client,
          primaryKind: primaryTokenKind,
          notifications: notificationsClient,
          notificationsKind: notificationsTokenKind,
        });
        if (cancelled) return;
        setCapability(next);
        await cacheReport(next);
      } catch {
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client, notificationsClient, primaryTokenKind, notificationsTokenKind, isPreview]);

  const feed = useFeed();
  const repositories = useOwnRepositories();
  const pullRequests = useInvolved("pr");
  const issues = useInvolved("issue");

  const events = useMemo(() => flattenPages(feed.data), [feed.data]);
  const topRepos = useMemo(
    () => topRepositories(flattenPages(repositories.data), 5),
    [repositories.data],
  );
  const renderEvent = useCallback(
    ({ item }: { item: FeedEvent }) => <FeedRow event={item} />,
    [],
  );
  const showRows = !feed.isPending && events.length > 0;
  const refreshing =
    (feed.isRefetching && !feed.isFetchingNextPage) ||
    repositories.isRefetching || pullRequests.isRefetching || issues.isRefetching;

  const refresh = useCallback(() => {
    void feed.refetch();
    void repositories.refetch();
    void pullRequests.refetch();
    void issues.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed.refetch, repositories.refetch, pullRequests.refetch, issues.refetch]);

  const openOnGitHub = useCallback(
    (kind: "pulls" | "issues") => {
      const query = encodeURIComponent(
        `is:${kind === "pulls" ? "pr" : "issue"} is:open involves:${user.login}`,
      );
      void Linking.openURL(`https://github.com/${kind}?q=${query}`);
    },
    [user.login],
  );

  const displayName = (user.name ?? user.login).split(" ")[0] ?? user.login;

  const dashboard = (
    <View>
      <Rise index={0} style={{ paddingHorizontal: 20, paddingTop: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open your profile"
            hitSlop={6}
            onPress={() => router.navigate("/(tabs)/profile" as Href)}
          >
            <Avatar uri={user.avatarUrl} login={user.login} size={46} />
          </Pressable>
          <View style={{ marginLeft: 13, flex: 1, minWidth: 0 }}>
            <Text
              numberOfLines={1}
              style={{
                fontFamily: fonts.bodyBold, fontSize: 20,
                letterSpacing: -0.3, color: colors.text,
              }}
            >
              {`${greeting()}, ${displayName}`}
            </Text>
            <Text
              numberOfLines={1}
              style={{ ...mono, marginTop: 2, fontSize: 13, color: colors.muted }}
            >
              @{user.login}
            </Text>
          </View>
        </View>
      </Rise>

      {!capabilityDismissed && reportIsIncomplete(capability) && capability ? (
        <Rise index={1} style={{ marginHorizontal: 16, marginTop: 18 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Your key unlocks ${capability.readyCount} of ${capability.totalCount} features. Open the token check.`}
            onPress={() => router.push("/token-check" as Href)}
            style={({ pressed }) => ({
              borderRadius: 20, padding: 16,
              flexDirection: "row", alignItems: "center", gap: 12,
              backgroundColor: pressed ? colors.glassPressed : colors.pendingSoft,
            })}
          >
            <ShieldCheck size={22} color={colors.pending} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15.5, color: colors.text }}>
                Your key unlocks {capability.readyCount} of {capability.totalCount} features
              </Text>
              <Text style={{ marginTop: 3, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18, color: colors.muted }}>
                A permission is probably unticked. Tap to see the exact fix.
              </Text>
            </View>
            <ChevronRight size={18} color={colors.faint} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss key check banner"
              hitSlop={8}
              onPress={() => setCapabilityDismissed(true)}
              style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}
            >
              <X size={17} color={colors.muted} />
            </Pressable>
          </Pressable>
        </Rise>
      ) : null}

      <SectionHeader
        title="Top repositories"
        actionLabel="View all"
        onAction={() => router.navigate("/(tabs)/repositories" as Href)}
      />
      {repositories.isPending ? (
        <SectionSkeleton rows={3} />
      ) : repositories.isError && topRepos.length === 0 ? (
        <SectionEmpty
          icon={BookMarked}
          text="Could not load repositories."
          onRetry={() => void repositories.refetch()}
        />
      ) : topRepos.length === 0 ? (
        <SectionEmpty icon={BookMarked} text="No repositories yet." />
      ) : (
        <SectionPanel>
          {topRepos.map((repo, index) => (
            <View key={repo.id}>
              {index > 0 ? <Separator inset={16} /> : null}
              <RepoMiniRow repo={repo} />
            </View>
          ))}
        </SectionPanel>
      )}

      {graph.data?.pinned && graph.data.pinned.length > 0 ? (
        <>
          <SectionHeader title="Pinned" />
          <SectionPanel>
            {graph.data.pinned.map((repo, index) => (
              <View key={repo.id}>
                {index > 0 ? <Separator inset={16} /> : null}
                <RepoMiniRow repo={repo} />
              </View>
            ))}
          </SectionPanel>
        </>
      ) : null}

      <SectionHeader title="Contributions" />
      {graph.isPending ? (
        <SectionSkeleton rows={3} />
      ) : graph.data?.calendar ? (
        <ContributionGraph calendar={graph.data.calendar} />
      ) : (
        <SectionEmpty icon={ShieldCheck} text="Contribution data is unavailable with this key." />
      )}

      <SectionHeader
        title="Pull requests"
        actionLabel="View all"
        onAction={() => router.navigate({ pathname: "/(tabs)/search", params: { q: "is:pr is:open involves:@me", kind: "issues" } } as Href)}
      />
      {pullRequests.isPending ? (
        <SectionSkeleton rows={2} />
      ) : pullRequests.isError ? (
        <SectionEmpty
          icon={GitPullRequest}
          text="Could not load pull requests."
          onRetry={() => void pullRequests.refetch()}
        />
      ) : pullRequests.data.items.length === 0 ? (
        <SectionEmpty icon={GitPullRequest} text="No open pull requests involve you." />
      ) : (
        <SectionPanel>
          {pullRequests.data.items.slice(0, 5).map((item, index) => (
            <View key={item.id}>
              {index > 0 ? <Separator inset={48} /> : null}
              <InvolvedRow item={item} />
            </View>
          ))}
        </SectionPanel>
      )}

      <SectionHeader
        title="Issues"
        actionLabel="View all"
        onAction={() => router.navigate({ pathname: "/(tabs)/search", params: { q: "is:issue is:open involves:@me", kind: "issues" } } as Href)}
      />
      {issues.isPending ? (
        <SectionSkeleton rows={2} />
      ) : issues.isError ? (
        <SectionEmpty
          icon={CircleDot}
          text="Could not load issues."
          onRetry={() => void issues.refetch()}
        />
      ) : issues.data.items.length === 0 ? (
        <SectionEmpty icon={CircleDot} text="No open issues involve you." />
      ) : (
        <SectionPanel>
          {issues.data.items.slice(0, 5).map((item, index) => (
            <View key={item.id}>
              {index > 0 ? <Separator inset={48} /> : null}
              <InvolvedRow item={item} />
            </View>
          ))}
        </SectionPanel>
      )}

      <SectionHeader title="Activity" />
    </View>
  );

  return (
    <ScreenScaffold
      title="Home"
      header={
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center" }}>
          <Text
            style={{
              flex: 1, fontFamily: fonts.bodyBold, fontSize: 19,
              letterSpacing: -0.3, color: colors.text,
            }}
          >
            Home
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={unread ? `Inbox, ${unread} unread` : "Inbox"}
            hitSlop={4}
            onPress={() => router.navigate("/(tabs)/inbox" as Href)}
            style={({ pressed }) => ({
              width: 44, height: 44, borderRadius: 22,
              alignItems: "center", justifyContent: "center",
              backgroundColor: pressed ? colors.wash : "transparent",
            })}
          >
            <Bell size={23} color={colors.text} strokeWidth={2} />
            {unread ? (
              <View
                pointerEvents="none"
                style={{
                  position: "absolute", top: 4, right: 2,
                  minWidth: 17, height: 17, paddingHorizontal: 4, borderRadius: 9,
                  alignItems: "center", justifyContent: "center",
                  backgroundColor: colors.accent,
                  borderWidth: 1.5, borderColor: colors.bg,
                }}
              >
                <Text style={{ fontFamily: fonts.bodyBold, fontSize: 9.5, lineHeight: 11, color: colors.onAccent }}>
                  {unread > 99 ? "99+" : unread}
                </Text>
              </View>
            ) : null}
          </Pressable>
        </View>
      }
      refreshing={refreshing}
      onRefresh={refresh}
      virtualized
    >
      <VirtualList
        data={showRows ? events : []}
        renderItem={renderEvent}
        keyExtractor={(event) => event.id}
        header={dashboard}
        grouped={false}
        groupMarginTop={6}
        onEndReached={() => loadNextPage(feed)}
        pagination={paginationProps(feed)}
        empty={
          feed.isPending ? (
            <SkeletonRows variant="person" count={3} />
          ) : feed.isError && events.length === 0 ? (
            <ErrorState error={feed.error} onRetry={() => void feed.refetch()} />
          ) : (
            <EmptyState title="No activity yet" />
          )
        }
      />
    </ScreenScaffold>
  );
}

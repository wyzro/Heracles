import { useCallback, useMemo, useState } from "react";
import { Linking, Text, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import {
  BookMarked, Building2, Check, FileCode2,
  GitPullRequest, Link2, MapPin, Star,
} from "lucide-react-native";

import {
  Avatar, ButtonStatusIcon, ErrorState, Group, IconSquare, ListRow,
  PreviewBanner, Separator, SkeletonRows,
} from "@/design/components";
import {
  ContributionGraph, RecentActivitySummary, RepoMiniRow,
  SectionEmpty, SectionHeader, SectionPanel, SectionSkeleton,
} from "@/design/dashboard";
import { Burst, PressableScale, Rise } from "@/design/motion";
import { DetailScaffold, haptic, StatGroup } from "@/design/detail";
import { loadNextPage, paginationProps, VirtualList } from "@/design/list";
import { RepositoryRow } from "@/design/rows";
import { colors, fonts, mono } from "@/design/theme";
import { describeError } from "@/github/errors";
import type { GitHubPerson, GitHubRepository } from "@/github/types";
import {
  flattenPages, useFollowMutation, useIsFollowing, useUser, useUserRepositories,
} from "@/lib/queries";
import {
  topRepositories, useProfileGraph, useRecentActivity,
} from "@/lib/dashboard-data";
import { useCurrentUser, useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

export default function UserDetail() {
  useThemeScheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ login: string }>();
  const login = typeof params.login === "string" ? params.login : "";
  const currentUser = useCurrentUser();
  const { isPreview } = useSession();
  const userQuery = useUser(login);
  const repositories = useUserRepositories(login);
  const isFollowingQuery = useIsFollowing(login);
  const graph = useProfileGraph(login);
  const calendarUnavailable = graph.isSuccess && graph.data.calendar === null;
  const recentActivity = useRecentActivity(login, calendarUnavailable);
  const followMutation = useFollowMutation();
  const [actionError, setActionError] = useState<string | null>(null);

  const user = userQuery.data;
  const isSelf = login === currentUser.login;
  const isFollowing = isFollowingQuery.data ?? false;
  const followBusy = followMutation.isPending || isFollowingQuery.isPending;
  const repos = useMemo(() => flattenPages(repositories.data), [repositories.data]);
  const refreshing =
    (userQuery.isRefetching || repositories.isRefetching || graph.isRefetching) &&
    !repositories.isFetchingNextPage;

  const pinned = graph.data?.pinned ?? null;
  const showPinned = pinned !== null && pinned.length > 0;
  const profileRepos = useMemo(
    () => (showPinned ? pinned : topRepositories(repos, 6)),
    [showPinned, pinned, repos],
  );

  function handleToggleFollow() {
    if (!user || followBusy) return;
    haptic();
    setActionError(null);
    const person: GitHubPerson = {
      id: user.id,
      login: user.login,
      avatarUrl: user.avatarUrl,
      htmlUrl: `https://github.com/${user.login}`,
    };
    followMutation.mutate(
      { person, follow: !isFollowing },
      {
        onError: (error) => {
          const described = describeError(error);
          setActionError(`${described.title}. ${described.body}`);
        },
      },
    );
  }

  const metaRows = user
    ? [
        user.location ? { key: "location", title: user.location, Icon: MapPin } : null,
        user.company ? { key: "company", title: user.company, Icon: Building2 } : null,
        user.blog ? { key: "blog", title: user.blog, Icon: Link2 } : null,
      ].filter((row): row is NonNullable<typeof row> => row !== null)
    : [];

  const renderRepo = useCallback(
    ({ item: repo }: { item: GitHubRepository }) => <RepositoryRow repo={repo} />,
    [],
  );
  const userReady = !userQuery.isPending && !userQuery.isError && Boolean(user);
  const showRows = userReady && !repositories.isPending && repos.length > 0;

  return (
    <DetailScaffold
      title={user?.name ?? login}
      refreshing={refreshing}
      onRefresh={() => {
        void userQuery.refetch();
        void repositories.refetch();
        void graph.refetch();
        if (calendarUnavailable) void recentActivity.refetch();
        if (!isSelf) void isFollowingQuery.refetch();
      }}
      virtualized
    >
      <VirtualList
        data={showRows ? repos : []}
        renderItem={renderRepo}
        keyExtractor={(repo) => String(repo.id)}
        separatorInset={64}
        groupHeader="Repositories"
        onEndReached={() => loadNextPage(repositories)}
        pagination={paginationProps(repositories, `${repos.length} repositories loaded`)}
        header={
          user && !userQuery.isPending && !userQuery.isError ? (
            <>
              {isPreview ? <PreviewBanner /> : null}
            <Rise index={0} style={{ alignItems: "center", paddingHorizontal: 24 }}>
              <Avatar uri={user.avatarUrl} login={user.login} size={88} />
              <Text
                style={{
                  marginTop: 16, fontFamily: fonts.bodyBold, fontSize: 26,
                  letterSpacing: -0.4, color: colors.text, textAlign: "center",
                }}
                numberOfLines={2}
              >
                {user.name ?? user.login}
              </Text>
              <Text
                style={{ ...mono, marginTop: 4, fontSize: 14.5, color: colors.accentText }}
                numberOfLines={1}
              >
                @{user.login}
              </Text>
              {user.bio ? (
                <Text
                  style={{
                    marginTop: 12, fontFamily: fonts.body, fontSize: 15,
                    lineHeight: 21, color: colors.secondary, textAlign: "center",
                  }}
                >
                  {user.bio}
                </Text>
              ) : null}

              <View style={{ marginTop: 20, alignItems: "center" }}>
                {isSelf ? null : (
                  <PressableScale
                    accessibilityLabel={isFollowing ? `Unfollow ${user.login}` : `Follow ${user.login}`}
                    accessibilityState={{ selected: isFollowing, busy: followMutation.isPending, disabled: followBusy }}
                    disabled={followBusy}
                    onPress={handleToggleFollow}
                    style={{
                      minWidth: 168, minHeight: 46, paddingHorizontal: 24,
                      borderRadius: 999, flexDirection: "row",
                      alignItems: "center", justifyContent: "center",
                      backgroundColor: isFollowing ? colors.washStrong : colors.accent,
                      borderWidth: 1,
                      borderColor: isFollowing
                        ? colors.washStrong
                        : colors.accentBorder,
                      opacity: followBusy ? 0.45 : 1,
                    }}
                  >
                    <View style={{ width: 21, alignItems: "center", justifyContent: "center" }}>
                      {followMutation.isPending ? (
                        <ButtonStatusIcon
                          loading
                          size={15}
                          color={isFollowing ? colors.secondary : colors.onAccent}
                        />
                      ) : isFollowing ? (
                        <Burst active={isFollowing}>
                          <Check size={15} color={colors.secondary} />
                        </Burst>
                      ) : null}
                    </View>
                    <Text
                      style={{
                        fontFamily: fonts.bodySemi, fontSize: 15.5,
                        letterSpacing: -0.2,
                        color: isFollowing ? colors.secondary : colors.onAccent,
                      }}
                    >
                      {isFollowing ? "Following" : "Follow"}
                    </Text>
                  </PressableScale>
                )}
              </View>
            </Rise>

            {actionError ? (
              <Group index={1} style={{ marginTop: 20 }}>
                <View style={{ padding: 16, backgroundColor: colors.dangerSoft }}>
                  <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.text }}>
                    {actionError}
                  </Text>
                </View>
              </Group>
            ) : null}

            <View style={{ marginTop: 22 }}>
              <StatGroup
                index={2}
                stats={[
                  { label: "Followers", value: user.followers, onPress: () => router.push(`/user/${encodeURIComponent(login)}/people?kind=followers` as Href) },
                  { label: "Following", value: user.following, onPress: () => router.push(`/user/${encodeURIComponent(login)}/people?kind=following` as Href) },
                  { label: "Repos", value: user.publicRepos, accent: true },
                ]}
              />
            </View>

            {metaRows.length > 0 ? (
              <Group index={3} header="About">
                {metaRows.map((row, index) => (
                  <View key={row.key}>
                    {index > 0 ? <Separator inset={58} /> : null}
                    <ListRow
                      icon={
                        <IconSquare tint={colors.wash}>
                          <row.Icon size={16} color={colors.secondary} />
                        </IconSquare>
                      }
                      title={row.title}
                      chevron={row.key === "blog"}
                      onPress={
                        row.key === "blog" && user.blog
                          ? () =>
                              void Linking.openURL(
                                user.blog!.startsWith("http")
                                  ? user.blog!
                                  : `https://${user.blog}`,
                              )
                          : undefined
                      }
                    />
                  </View>
                ))}
              </Group>
            ) : null}


            <SectionHeader title={showPinned ? "Pinned" : "Top repositories"} />
            {graph.isPending || (!showPinned && repositories.isPending) ? (
              <SectionSkeleton rows={3} />
            ) : profileRepos.length === 0 ? (
              <SectionEmpty icon={BookMarked} text="No public repositories." />
            ) : (
              <SectionPanel>
                {profileRepos.map((repo, index) => (
                  <View key={repo.id}>
                    {index > 0 ? <Separator inset={16} /> : null}
                    <RepoMiniRow repo={repo} />
                  </View>
                ))}
              </SectionPanel>
            )}

            <SectionHeader title="Contributions" />
            {graph.isPending ? (
              <SectionSkeleton rows={2} />
            ) : graph.data?.calendar ? (
              <ContributionGraph calendar={graph.data.calendar} compact />
            ) : recentActivity.isPending ? (
              <SectionSkeleton rows={2} />
            ) : recentActivity.isError || !recentActivity.data ? (
              <SectionEmpty
                icon={GitPullRequest}
                text="Contribution data is unavailable."
                onRetry={() => { void graph.refetch(); void recentActivity.refetch(); }}
              />
            ) : (
              <RecentActivitySummary activity={recentActivity.data} />
            )}

            <Group index={5}>
              <ListRow
                icon={<IconSquare><Star size={18} color={colors.secondary} /></IconSquare>}
                title="Starred"
                chevron
                onPress={() =>
                  router.push(`/starred?login=${encodeURIComponent(login)}` as Href)
                }
              />
              <Separator inset={48} />
              <ListRow
                icon={<IconSquare><FileCode2 size={18} color={colors.secondary} /></IconSquare>}
                title="Gists"
                chevron
                onPress={() =>
                  router.push(`/gists?login=${encodeURIComponent(login)}` as Href)
                }
              />
              <Separator inset={48} />
              <ListRow
                icon={<IconSquare><Building2 size={18} color={colors.secondary} /></IconSquare>}
                title="Organizations"
                chevron
                onPress={() =>
                  router.push(`/orgs?login=${encodeURIComponent(login)}` as Href)
                }
              />
            </Group>
            </>
          ) : isPreview ? (
            <PreviewBanner />
          ) : null
        }
        empty={
          userQuery.isPending ? (
            <SkeletonRows count={4} />
          ) : userQuery.isError || !user ? (
            <ErrorState error={userQuery.error} onRetry={() => void userQuery.refetch()} context="user" />
          ) : repositories.isPending ? (
            <Group index={3} header="Repositories">
              <View style={{ padding: 16 }}>
                <Text style={{ fontFamily: fonts.body, fontSize: 14.5, color: colors.muted }}>
                  Loading
                </Text>
              </View>
            </Group>
          ) : repositories.isError && repos.length === 0 ? (
            <Group index={3} header="Repositories">
              <View style={{ padding: 16 }}>
                <Text style={{ fontFamily: fonts.body, fontSize: 14.5, lineHeight: 20, color: colors.muted }}>
                  Could not load. Pull to refresh.
                </Text>
              </View>
            </Group>
          ) : (
            <Group index={3} header="Repositories">
              <View style={{ padding: 16 }}>
                <Text style={{ fontFamily: fonts.body, fontSize: 14.5, color: colors.muted }}>
                  No public repositories.
                </Text>
              </View>
            </Group>
          )
        }
      />
    </DetailScaffold>
  );
}

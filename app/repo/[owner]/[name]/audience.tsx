import { memo, useCallback, useMemo, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { ChevronRight, ExternalLink } from "lucide-react-native";

import {
  Avatar, EmptyState, Group, SegmentedControl, SkeletonRows, ToolbarButton,
} from "@/design/components";
import { DetailScaffold } from "@/design/detail";
import { loadNextPage, paginationProps, VirtualList } from "@/design/list";
import { RepositoryRow } from "@/design/rows";
import { colors, mono, rowSubtitle, rowTitle } from "@/design/theme";
import type { GitHubPerson, GitHubRepository } from "@/github/types";
import {
  flattenPages, useForks, useRepository, useStargazers, useWatchers,
} from "@/lib/queries";
import { RepoCaption, SectionError, firstParam, githubRepoUrl } from "@/design/repo-shared";
import { useThemeScheme } from "@/lib/theme";

type Tab = "stars" | "forks" | "watchers";

const AudiencePersonRow = memo(function AudiencePersonRow({
  person, onPressLogin,
}: {
  person: GitHubPerson;
  onPressLogin: (login: string) => void;
}) {
  useThemeScheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open profile of ${person.login}`}
      onPress={() => onPressLogin(person.login)}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.glassPressed : "transparent",
      })}
    >
      <View style={{
        minHeight: 64, flexDirection: "row", alignItems: "center",
        paddingHorizontal: 16, paddingVertical: 10,
      }}>
        <Avatar uri={person.avatarUrl} login={person.login} size={44} />
        <View style={{ flex: 1, marginLeft: 12, paddingRight: 10 }}>
          <Text style={[rowTitle, { color: colors.text }, { color: colors.text }]} numberOfLines={1}>{person.login}</Text>
          <Text style={[rowSubtitle, { color: colors.muted }, { marginTop: 2 }]} numberOfLines={1}>
            <Text style={{ ...mono, fontSize: 12, color: colors.muted }}>@{person.login}</Text>
          </Text>
        </View>
        <ChevronRight size={17} color={colors.faint} />
      </View>
    </Pressable>
  );
});

type AudienceItem =
  | { kind: "person"; key: string; person: GitHubPerson }
  | { kind: "fork"; key: string; repo: GitHubRepository };

export default function AudienceScreen() {
  useThemeScheme();
  const params = useLocalSearchParams<{
    owner?: string | string[];
    name?: string | string[];
    tab?: string | string[];
  }>();
  const owner = firstParam(params.owner);
  const name = firstParam(params.name);
  const initial = firstParam(params.tab);
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(
    initial === "forks" || initial === "watchers" ? initial : "stars",
  );

  const repoQuery = useRepository(owner, name);
  const starsQuery = useStargazers(owner, name, tab === "stars");
  const forksQuery = useForks(owner, name, tab === "forks");
  const watchersQuery = useWatchers(owner, name, tab === "watchers");

  const stars = useMemo(() => flattenPages(starsQuery.data), [starsQuery.data]);
  const forks = useMemo(() => flattenPages(forksQuery.data), [forksQuery.data]);
  const watchers = useMemo(() => flattenPages(watchersQuery.data), [watchersQuery.data]);

  const active = tab === "stars" ? starsQuery : tab === "forks" ? forksQuery : watchersQuery;
  const people = tab === "stars" ? stars : watchers;
  const repo = repoQuery.data;

  const externalSuffix = tab === "stars" ? "/stargazers" : tab === "forks" ? "/forks" : "/watchers";

  const items = useMemo<AudienceItem[]>(
    () =>
      tab === "forks"
        ? forks.map((repo) => ({ kind: "fork" as const, key: String(repo.id), repo }))
        : people.map((person) => ({ kind: "person" as const, key: String(person.id), person })),
    [forks, people, tab],
  );

  const openLogin = useCallback(
    (login: string) => {
      router.push(`/user/${encodeURIComponent(login)}` as Href);
    },
    [router],
  );
  const renderItem = useCallback(
    ({ item }: { item: AudienceItem }) =>
      item.kind === "fork" ? (
        <RepositoryRow repo={item.repo} showOwner />
      ) : (
        <AudiencePersonRow person={item.person} onPressLogin={openLogin} />
      ),
    [openLogin],
  );
  const showRows = !active.isPending && items.length > 0;

  return (
    <DetailScaffold
      title="Audience"
      toolbar={(
        <ToolbarButton
          label="Open on GitHub"
          onPress={() => void Linking.openURL(githubRepoUrl(owner, name, externalSuffix))}
        >
          <ExternalLink size={20} color={colors.text} />
        </ToolbarButton>
      )}
      refreshing={active.isRefetching && !active.isFetchingNextPage}
      onRefresh={() => {
        void active.refetch();
        void repoQuery.refetch();
      }}
      virtualized
    >
      <VirtualList
        data={showRows ? items : []}
        renderItem={renderItem}
        keyExtractor={(item) => `${item.kind}-${item.key}`}
        itemHeight={tab === "forks" ? undefined : 64}
        separatorInset={tab === "forks" ? 64 : 72}
        groupHeader={
          tab === "stars" ? "Stargazers" : tab === "forks" ? "Forks" : "Watchers"
        }
        groupMarginTop={16}
        extraData={tab}
        onEndReached={() => loadNextPage(active)}
        pagination={paginationProps(active, `${items.length} loaded`)}
        header={
          <>
            <SegmentedControl
              options={[
                { value: "stars", label: "Stars", count: repo?.stars },
                { value: "forks", label: "Forks", count: repo?.forks },
                { value: "watchers", label: "Watchers", count: repo?.watchers },
              ]}
              value={tab}
              onChange={setTab}
            />
            <View style={{ marginTop: 14 }}>
              <RepoCaption owner={owner} name={name} />
            </View>
          </>
        }
        empty={
          active.isPending ? (
            <SkeletonRows count={7} variant="person" />
          ) : active.isError && items.length === 0 ? (
            <Group index={0} style={{ marginTop: 16 }}>
              <SectionError
                error={active.error}
                onRetry={() => void active.refetch()}
                note={tab === "watchers"
                  ? "Watchers could not load. The token may not see this repository."
                  : undefined}
              />
            </Group>
          ) : (
            <EmptyState
              title={
                tab === "stars" ? "No stars yet"
                : tab === "forks" ? "No forks"
                : "No watchers"
              }
            />
          )
        }
      />
    </DetailScaffold>
  );
}

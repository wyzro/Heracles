import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { CircleDot, FileCode2, GitPullRequest, Hash, History, X } from "lucide-react-native";

import {
  EmptyState, ErrorState, Group, IconSquare, ListRow, PreviewBanner,
  ScreenScaffold, SearchField, SkeletonRows,
} from "@/design/components";
import { loadNextPage, paginationProps, VirtualList } from "@/design/list";
import { colors, fonts } from "@/design/theme";
import { PersonRow, RepositoryRow } from "@/design/rows";
import { describeError } from "@/github/errors";
import type {
  GitHubPerson, GitHubRepository, SearchCodeResult, SearchIssueResult,
  SearchTopicResult,
} from "@/github/types";
import {
  flattenPages, useFollowers, useFollowing, useFollowMutation,
  useSearchCode, useSearchIssues, useSearchRepositories,
  useSearchTopics, useSearchUsers,
} from "@/lib/queries";
import { useCurrentUser, useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

type Kind = "repositories" | "people" | "issues" | "code" | "topics";

const RECENT_SEARCHES_KEY = "heracles.recent-searches";
const MAX_RECENT_SEARCHES = 8;

/**
 * Recent searches are best effort: storage failures (including web,
 * where SecureStore has no implementation) never block searching.
 * The stored value is validated instead of trusted, so a corrupted
 * or hand edited entry cannot crash the screen.
 */
async function loadRecentSearches(): Promise<string[]> {
  try {
    const Store = await import("expo-secure-store");
    const raw = await Store.getItemAsync(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((term): term is string => typeof term === "string" && term.trim().length > 0)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

async function saveRecentSearches(terms: string[] | null): Promise<void> {
  try {
    const Store = await import("expo-secure-store");
    if (terms === null) await Store.deleteItemAsync(RECENT_SEARCHES_KEY);
    else await Store.setItemAsync(RECENT_SEARCHES_KEY, JSON.stringify(terms));
  } catch {
    // Best effort only; see loadRecentSearches.
  }
}

const KINDS: { value: Kind; label: string; placeholder: string }[] = [
  { value: "repositories", label: "Repositories", placeholder: "Search repositories" },
  { value: "people", label: "People", placeholder: "Search people" },
  { value: "issues", label: "Issues", placeholder: "Search issues and pull requests" },
  { value: "code", label: "Code", placeholder: "Search code" },
  { value: "topics", label: "Topics", placeholder: "Search topics" },
];

type SearchItem =
  | { kind: "repositories"; key: string; repo: GitHubRepository }
  | { kind: "people"; key: string; person: GitHubPerson }
  | { kind: "issues"; key: string; issue: SearchIssueResult }
  | { kind: "code"; key: string; entry: SearchCodeResult }
  | { kind: "topics"; key: string; topic: SearchTopicResult };

function KindTabs({ value, onChange }: { value: Kind; onChange: (kind: Kind) => void }) {
  return (
    <View style={{ marginHorizontal: 16 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
        {KINDS.map((kind) => {
          const selected = kind.value === value;
          return (
            <Pressable
              key={kind.value}
              accessibilityRole="tab"
              accessibilityLabel={kind.label}
              accessibilityState={{ selected }}
              onPress={() => onChange(kind.value)}
              style={{
                minHeight: 44,
                paddingHorizontal: 16,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 999,
                backgroundColor: selected ? colors.raisedStrong : colors.panel,
              }}
            >
              <Text
                numberOfLines={1}
                style={{
                  fontFamily: selected ? fonts.bodySemi : fonts.bodyMedium,
                  fontSize: 15,
                  letterSpacing: -0.2,
                  color: selected ? colors.text : colors.muted,
                }}
              >
                {kind.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export default function Search() {
  useThemeScheme();
  const router = useRouter();
  const { isPreview } = useSession();
  const user = useCurrentUser();
  const [kind, setKind] = useState<Kind>("repositories");
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    void loadRecentSearches().then((terms) => {
      if (!cancelled) setRecent(terms);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) return;
    const timer = setTimeout(() => {
      setRecent((prev) => {
        const next = [
          term,
          ...prev.filter((item) => item.toLowerCase() !== term.toLowerCase()),
        ].slice(0, MAX_RECENT_SEARCHES);
        void saveRecentSearches(next);
        return next;
      });
    }, 1200);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(input), 400);
    return () => clearTimeout(timer);
  }, [input]);

  const repositories = useSearchRepositories(kind === "repositories" ? query : "");
  const people = useSearchUsers(kind === "people" ? query : "");
  const issues = useSearchIssues(kind === "issues" ? query : "");
  const code = useSearchCode(kind === "code" ? query : "");
  const topics = useSearchTopics(kind === "topics" ? query : "");
  // Connection lists only feed the people results, so they load
  // lazily when that tab opens and stay at their first page.
  const followers = useFollowers(kind === "people");
  const following = useFollowing(kind === "people");
  const followMutation = useFollowMutation();

  const followingLogins = useMemo(
    () => new Set(flattenPages(following.data).map((person) => person.login)),
    [following.data],
  );
  const followerLogins = useMemo(
    () => new Set(flattenPages(followers.data).map((person) => person.login)),
    [followers.data],
  );
  const repositoryEntries = useMemo(() => flattenPages(repositories.data), [repositories.data]);
  const peopleEntries = useMemo(() => flattenPages(people.data), [people.data]);
  const issueEntries = useMemo(() => flattenPages(issues.data), [issues.data]);
  // flattenPages dedupes by sha, which would collapse the same blob
  // appearing in several repositories. Dedupe code by repo and path.
  const codeEntries = useMemo(() => {
    const seen = new Set<string>();
    return (code.data?.pages.flat() ?? []).filter((entry) => {
      const key = `${entry.repoFullName}/${entry.path}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [code.data]);
  const topicEntries = useMemo(() => flattenPages(topics.data), [topics.data]);

  const active =
    kind === "repositories" ? repositories
    : kind === "people" ? people
    : kind === "issues" ? issues
    : kind === "code" ? code
    : topics;
  const searching = query.trim().length >= 2;
  const placeholder = KINDS.find((entry) => entry.value === kind)?.placeholder ?? "Search";
  const busyLogin = followMutation.isPending
    ? followMutation.variables?.person.login
    : undefined;

  const items = useMemo<SearchItem[]>(() => {
    switch (kind) {
      case "repositories":
        return repositoryEntries.map((repo) => ({
          kind, key: String(repo.id), repo,
        }));
      case "people":
        return peopleEntries.map((person) => ({
          kind, key: String(person.id), person,
        }));
      case "issues":
        return issueEntries.map((issue) => ({
          kind, key: String(issue.id), issue,
        }));
      case "code":
        return codeEntries.map((entry) => ({
          kind, key: `${entry.repoFullName}-${entry.path}-${entry.sha}`, entry,
        }));
      case "topics":
        return topicEntries.map((topic) => ({
          kind, key: topic.name, topic,
        }));
    }
  }, [codeEntries, issueEntries, kind, peopleEntries, repositoryEntries, topicEntries]);

  const toggleFollow = useCallback(
    (person: GitHubPerson, isFollowing: boolean) => {
      setActionError(null);
      followMutation.mutate(
        { person, follow: !isFollowing },
        {
          onError: (error) => {
            const described = describeError(error);
            setActionError(`${described.title}. ${described.body}`);
          },
        },
      );
    },
    [followMutation],
  );

  const openIssue = useCallback(
    (repoFullName: string, number: number, isPullRequest: boolean) => {
      const [owner, name] = repoFullName.split("/");
      if (!owner || !name) return;
      const section = isPullRequest ? "pulls" : "issues";
      router.push(
        `/repo/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/${section}/${number}` as Href,
      );
    },
    [router],
  );

  const openCode = useCallback(
    (repoFullName: string, path: string) => {
      const [owner, name] = repoFullName.split("/");
      if (!owner || !name || !path) return;
      router.push(
        `/repo/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/file?path=${encodeURIComponent(path)}` as Href,
      );
    },
    [router],
  );

  const openTopic = useCallback((name: string) => {
    const topicQuery = `topic:${name}`;
    setKind("repositories");
    setInput(topicQuery);
    setQuery(topicQuery);
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: SearchItem }) => {
      switch (item.kind) {
        case "repositories":
          return <RepositoryRow repo={item.repo} showOwner />;
        case "people": {
          const isFollowing = followingLogins.has(item.person.login);
          return (
            <PersonRow
              person={item.person}
              isMutual={isFollowing && followerLogins.has(item.person.login)}
              isFollowing={isFollowing}
              showFollow={item.person.login !== user.login}
              followBusy={busyLogin === item.person.login}
              onToggleFollow={toggleFollow}
            />
          );
        }
        case "issues":
          return (
            <ListRow
              icon={
                <IconSquare>
                  {item.issue.isPullRequest ? (
                    <GitPullRequest size={18} color={item.issue.state === "open" ? colors.secondary : colors.faint} />
                  ) : (
                    <CircleDot size={18} color={item.issue.state === "open" ? colors.secondary : colors.faint} />
                  )}
                </IconSquare>
              }
              title={item.issue.title}
              subtitle={`${item.issue.repoFullName} #${item.issue.number} · ${item.issue.authorLogin}`}
              value={item.issue.state}
              chevron
              onPress={() => openIssue(item.issue.repoFullName, item.issue.number, item.issue.isPullRequest)}
            />
          );
        case "code":
          return (
            <ListRow
              icon={
                <IconSquare>
                  <FileCode2 size={18} color={colors.secondary} />
                </IconSquare>
              }
              title={item.entry.name}
              subtitle={`${item.entry.repoFullName} · ${item.entry.path}`}
              chevron
              onPress={() => openCode(item.entry.repoFullName, item.entry.path)}
            />
          );
        case "topics":
          return (
            <ListRow
              icon={
                <IconSquare>
                  <Hash size={18} color={colors.secondary} />
                </IconSquare>
              }
              title={item.topic.displayName ?? item.topic.name}
              subtitle={item.topic.shortDescription ?? `topic:${item.topic.name}`}
              chevron
              onPress={() => openTopic(item.topic.name)}
            />
          );
      }
    },
    [busyLogin, followerLogins, followingLogins, openCode, openIssue, openTopic, toggleFollow, user.login],
  );

  const emptyTitle =
    kind === "repositories" ? "No repositories found"
    : kind === "people" ? "No people found"
    : kind === "issues" ? "No issues found"
    : kind === "code" ? "No code found"
    : "No topics found";
  const groupHeader =
    kind === "repositories" ? "Repositories"
    : kind === "people" ? "People"
    : kind === "issues" ? "Issues"
    : kind === "code" ? "Code"
    : "Topics";
  const showRows = searching && !active.isPending && items.length > 0;

  return (
    <ScreenScaffold
      title="Search"
      refreshing={searching && active.isRefetching && !active.isFetchingNextPage}
      onRefresh={searching ? () => void active.refetch() : undefined}
      virtualized
    >
      <VirtualList
        data={showRows ? items : []}
        renderItem={renderItem}
        keyExtractor={(item) => `${item.kind}-${item.key}`}
        itemHeight={kind === "people" ? 68 : undefined}
        separatorInset={kind === "repositories" ? 64 : kind === "people" ? 72 : 48}
        groupHeader={groupHeader}
        groupMarginTop={18}
        extraData={[kind, query, busyLogin]}
        onEndReached={() => {
          if (searching) loadNextPage(active);
        }}
        pagination={searching ? paginationProps(active, `${items.length} results loaded`) : undefined}
        header={
          <>
            {isPreview ? <PreviewBanner /> : null}
            <SearchField value={input} onChangeText={setInput} placeholder={placeholder} />
            <View style={{ height: 10 }} />
            <KindTabs value={kind} onChange={setKind} />
            {!input && recent.length ? <View style={{marginHorizontal:16,marginTop:14}}><View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><View style={{flexDirection:"row",alignItems:"center",gap:7}}><History size={15} color={colors.faint}/><Text style={{fontFamily:fonts.bodySemi,fontSize:12,letterSpacing:0.7,textTransform:"uppercase",color:colors.muted}}>Recent</Text></View><Pressable accessibilityLabel="Clear recent searches" hitSlop={10} onPress={() => { setRecent([]); void saveRecentSearches(null); }}><X size={16} color={colors.faint}/></Pressable></View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8,paddingTop:10}}>{recent.map((term)=>(<Pressable key={term} onPress={()=>setInput(term)} style={{minHeight:36,paddingHorizontal:14,borderRadius:18,justifyContent:"center",backgroundColor:colors.panel}}><Text style={{fontFamily:fonts.bodyMedium,fontSize:13.5,color:colors.secondary}}>{term}</Text></Pressable>))}</ScrollView></View> : null}
            {actionError ? (
              <Group index={0} style={{ marginTop: 16 }}>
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
          !searching ? (
            <EmptyState title="Search GitHub" />
          ) : active.isPending ? (
            <SkeletonRows
              count={5}
              variant={kind === "repositories" ? "repository" : kind === "people" ? "person" : "row"}
            />
          ) : active.isError && items.length === 0 ? (
            <ErrorState error={active.error} onRetry={() => void active.refetch()} />
          ) : (
            <EmptyState title={emptyTitle} />
          )
        }
      />
    </ScreenScaffold>
  );
}

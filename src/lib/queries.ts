import {
  keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient,
} from "@tanstack/react-query";

import * as api from "@/github/api";
import type { NotificationItem, NotificationsPage } from "@/github/types";

import type { GitHubPerson } from "@/github/types";
import {
  sampleBranches, sampleChecks, sampleComments, sampleCommitDetail, sampleCommits, sampleContents,
  sampleContributors, sampleFile, sampleFollowers, sampleFollowing, sampleIssues,
  sampleLanguages, sampleNotifications, sampleOtherUser, samplePulls, sampleReadme,
  sampleFeedEvents, sampleReleases, sampleRepositories, sampleRepositoryDetail, sampleTags,
} from "@/lib/sample-data";
import { useCurrentUser, useSession } from "@/lib/session";

/**
 * Cache tuning. Lists stay fresh for two minutes so tab switches and
 * back navigation render from cache instead of refetching every
 * loaded page, and inactive lists survive ten minutes in memory.
 * People lists change slowly and are the heaviest, so they stay
 * fresh for five minutes. Search keeps the previous results on
 * screen while the next query loads instead of flashing a skeleton.
 */
const LIST_STALE_TIME = 120_000;
const PEOPLE_STALE_TIME = 300_000;
const LIST_GC_TIME = 600_000;

function requireClient(client: ReturnType<typeof useSession>["client"]) {
  if (!client) throw new Error("GitHub client is not available in this session.");
  return client;
}

export function useOwnRepositories() {
  const { client, isPreview } = useSession();
  const user = useCurrentUser();
  return useInfiniteQuery({
    queryKey: ["repositories", user.login],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      isPreview
        ? Promise.resolve(pageParam === 1 ? sampleRepositories : [])
        : requireClient(client).listOwnRepositories(pageParam, 30),
    getNextPageParam: (last, all) => (last.length === 30 ? all.length + 1 : undefined),
    staleTime: LIST_STALE_TIME,
    gcTime: LIST_GC_TIME,
  });
}

export function usePeople(
  login: string,
  kind: "followers" | "following",
  enabled = true,
) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery({
    queryKey: [kind, login],
    enabled,
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      isPreview
        ? Promise.resolve(pageParam === 1 ? (kind === "followers" ? sampleFollowers : sampleFollowing) : [])
        : api.listPeople(requireClient(client), login, kind, pageParam, 30),
    getNextPageParam: (last, all) => (last.length === 30 ? all.length + 1 : undefined),
    staleTime: PEOPLE_STALE_TIME,
    gcTime: LIST_GC_TIME,
    placeholderData: keepPreviousData,
  });
}

export function useFollowers(enabled = true) {
  const user = useCurrentUser();
  return usePeople(user.login, "followers", enabled);
}

export function useFollowing(enabled = true) {
  const user = useCurrentUser();
  return usePeople(user.login, "following", enabled);
}

export function useSearchRepositories(query: string) {
  const { client, isPreview } = useSession();
  const trimmed = query.trim();
  return useInfiniteQuery({
    queryKey: ["search", "repositories", trimmed],
    enabled: trimmed.length >= 2,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => {
      if (isPreview) {
        if (pageParam > 1) return Promise.resolve([]);
        const lower = trimmed.toLowerCase();
        return Promise.resolve(
          sampleRepositories.filter(
            (repo) => repo.name.toLowerCase().includes(lower) || (repo.description ?? "").toLowerCase().includes(lower),
          ),
        );
      }
      return requireClient(client).searchRepositories(trimmed, pageParam, 30);
    },
    getNextPageParam: (last, all) => (last.length === 30 ? all.length + 1 : undefined),
    staleTime: LIST_STALE_TIME,
    gcTime: LIST_GC_TIME,
    placeholderData: keepPreviousData,
  });
}

export function useSearchUsers(query: string) {
  const { client, isPreview } = useSession();
  const trimmed = query.trim();
  return useInfiniteQuery({
    queryKey: ["search", "users", trimmed],
    enabled: trimmed.length >= 2,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => {
      if (isPreview) {
        if (pageParam > 1) return Promise.resolve([]);
        const lower = trimmed.toLowerCase();
        const people = [...sampleFollowers, ...sampleFollowing].filter(
          (person, index, all) => all.findIndex((other) => other.login === person.login) === index,
        );
        return Promise.resolve(people.filter((person) => person.login.toLowerCase().includes(lower)));
      }
      return requireClient(client).searchUsers(trimmed, pageParam, 30);
    },
    getNextPageParam: (last, all) => (last.length === 30 ? all.length + 1 : undefined),
    staleTime: LIST_STALE_TIME,
    gcTime: LIST_GC_TIME,
    placeholderData: keepPreviousData,
  });
}

interface FollowVariables {
  person: GitHubPerson;
  follow: boolean;
}

export function useFollowMutation() {
  const { client, isPreview } = useSession();
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const followingKey = ["following", user.login];

  return useMutation({
    mutationFn: async ({ person, follow }: FollowVariables) => {
      if (isPreview) return;
      const github = requireClient(client);
      if (follow) await github.follow(person.login);
      else await github.unfollow(person.login);
    },
    onMutate: async ({ person, follow }) => {
      await queryClient.cancelQueries({ queryKey: followingKey });
      const previous = queryClient.getQueryData(followingKey);
      queryClient.setQueryData(followingKey, (current: { pages: GitHubPerson[][]; pageParams: number[] } | undefined) => {
        if (!current) return current;
        // Only pages that actually change get a new identity, so rows
        // on untouched pages keep their memoized rendering.
        if (follow) {
          const present = current.pages.some((page) =>
            page.some((entry) => entry.login === person.login));
          if (present) return current;
          const pages = [...current.pages];
          pages[0] = [person, ...(pages[0] ?? [])];
          return { ...current, pages };
        }
        let changed = false;
        const pages = current.pages.map((page) => {
          if (!page.some((entry) => entry.login === person.login)) return page;
          changed = true;
          return page.filter((entry) => entry.login !== person.login);
        });
        return changed ? { ...current, pages } : current;
      });
      queryClient.setQueryData(["is-following", person.login], follow);
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(followingKey, context.previous);
    },
    // No invalidation on settle: the optimistic update already holds
    // the server state, and invalidating an infinite query refetches
    // every loaded page. The stale time and pull to refresh cover
    // drift from changes made elsewhere.
  });
}

const nextPage = <T,>(last: T[], all: T[][], perPage: number) =>
  last.length === perPage ? all.length + 1 : undefined;

function infinite<T>(
  key: unknown[],
  perPage: number,
  fetchPage: (page: number) => Promise<T[]>,
  enabled = true,
  keepPrevious = false,
) {
  return {
    queryKey: key, enabled, initialPageParam: 1,
    queryFn: ({ pageParam }: { pageParam: number }) => fetchPage(pageParam),
    getNextPageParam: (last: T[], all: T[][]) => nextPage(last, all, perPage),
    staleTime: LIST_STALE_TIME,
    gcTime: LIST_GC_TIME,
    ...(keepPrevious ? { placeholderData: keepPreviousData } : {}),
  };
}

export function useIsFollowing(login: string) {
  const { client, isPreview } = useSession();
  const user = useCurrentUser();
  return useQuery({
    queryKey: ["is-following", login],
    enabled: login !== user.login,
    queryFn: () => isPreview
      ? Promise.resolve(sampleFollowing.some((p) => p.login === login))
      : api.isFollowing(requireClient(client), login),
  });
}

export function useUser(login: string) {
  const { client, isPreview } = useSession();
  const user = useCurrentUser();
  return useQuery({
    queryKey: ["user", login],
    queryFn: () => isPreview
      ? Promise.resolve(login === user.login ? user : { ...sampleOtherUser, login })
      : api.getUser(requireClient(client), login),
  });
}

export function useUserRepositories(login: string) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["user-repositories", login], 30, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleRepositories : [])
      : api.listUserRepositories(requireClient(client), login, page, 30)));
}

export function useRepository(owner: string, name: string) {
  const { client, isPreview } = useSession();
  return useQuery({
    queryKey: ["repository", owner, name],
    queryFn: () => isPreview
      ? Promise.resolve({ ...sampleRepositoryDetail, name, fullName: `${owner}/${name}`, ownerLogin: owner })
      : api.getRepository(requireClient(client), owner, name),
  });
}

export function useIsStarred(owner: string, name: string) {
  const { client, isPreview } = useSession();
  return useQuery({
    queryKey: ["is-starred", owner, name],
    queryFn: () => isPreview ? Promise.resolve(true) : api.isStarred(requireClient(client), owner, name),
  });
}

export function useStarMutation(owner: string, name: string) {
  const { client, isPreview } = useSession();
  const queryClient = useQueryClient();
  const key = ["is-starred", owner, name];
  return useMutation({
    mutationFn: async (starred: boolean) => {
      if (!isPreview) await api.setStarred(requireClient(client), owner, name, starred);
    },
    onMutate: async (starred) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<boolean>(key);
      queryClient.setQueryData(key, starred);
      return { previous };
    },
    onError: (_e, _v, context) => { if (context) queryClient.setQueryData(key, context.previous); },
  });
}

export function useReadme(owner: string, name: string) {
  const { client, isPreview } = useSession();
  return useQuery({
    queryKey: ["readme", owner, name],
    queryFn: () => isPreview ? Promise.resolve(sampleReadme) : api.getReadme(requireClient(client), owner, name),
  });
}

export function useContents(owner: string, name: string, path: string) {
  const { client, isPreview } = useSession();
  return useQuery({
    queryKey: ["contents", owner, name, path],
    queryFn: () => isPreview ? Promise.resolve(sampleContents) : api.listContents(requireClient(client), owner, name, path),
  });
}

export function useFile(owner: string, name: string, path: string) {
  const { client, isPreview } = useSession();
  return useQuery({
    queryKey: ["file", owner, name, path],
    queryFn: () => isPreview
      ? Promise.resolve({
          ...sampleFile,
          name: path.split("/").pop() ?? sampleFile.name,
          path,
          text: path.toLowerCase().endsWith(".md") ? sampleReadme : sampleFile.text,
        })
      : api.getFile(requireClient(client), owner, name, path),
  });
}

export function useLanguages(owner: string, name: string) {
  const { client, isPreview } = useSession();
  return useQuery({
    queryKey: ["languages", owner, name],
    queryFn: () => isPreview ? Promise.resolve(sampleLanguages) : api.getLanguages(requireClient(client), owner, name),
  });
}

export function useCommits(owner: string, name: string, path?: string) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["commits", owner, name, path ?? ""], 30, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleCommits : [])
      : api.listCommits(requireClient(client), owner, name, page, 30, path)));
}

export function useCommit(owner: string, name: string, sha: string) {
  const { client, isPreview } = useSession();
  return useQuery({
    queryKey: ["commit", owner, name, sha],
    enabled: sha.length > 0,
    // A commit addressed by sha never changes, so revisits render
    // from cache instead of refetching a potentially large diff.
    staleTime: Infinity,
    queryFn: () => isPreview
      ? Promise.resolve({
          ...sampleCommitDetail,
          sha,
          htmlUrl: `https://github.com/${owner}/${name}/commit/${sha}`,
        })
      : api.getCommit(requireClient(client), owner, name, sha),
  });
}

export function useBranches(owner: string, name: string, enabled = true) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["branches", owner, name], 50, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleBranches : [])
      : api.listBranches(requireClient(client), owner, name, page, 50), enabled));
}

export function useTags(owner: string, name: string, enabled = true) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["tags", owner, name], 50, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleTags : [])
      : api.listTags(requireClient(client), owner, name, page, 50), enabled));
}

export function useReleases(owner: string, name: string) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["releases", owner, name], 20, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleReleases : [])
      : api.listReleases(requireClient(client), owner, name, page, 20)));
}

export function useContributors(owner: string, name: string) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["contributors", owner, name], 50, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleContributors : [])
      : api.listContributors(requireClient(client), owner, name, page, 50)));
}

export function useIssues(owner: string, name: string, state: "open" | "closed") {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["issues", owner, name, state], 30, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleIssues.filter((i) => i.state === state) : [])
      : api.listIssues(requireClient(client), owner, name, state, page, 30)));
}

export function useIssue(owner: string, name: string, number: number) {
  const { client, isPreview } = useSession();
  return useQuery({
    queryKey: ["issue", owner, name, number],
    queryFn: () => isPreview
      ? Promise.resolve(sampleIssues.find((i) => i.number === number) ?? sampleIssues[0])
      : api.getIssue(requireClient(client), owner, name, number),
  });
}

export function useIssueComments(owner: string, name: string, number: number) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["issue-comments", owner, name, number], 50, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleComments : [])
      : api.listIssueComments(requireClient(client), owner, name, number, page, 50)));
}

export function useAddComment(owner: string, name: string, number: number) {
  const { client, isPreview } = useSession();
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: string) => isPreview
      ? { id: -Date.now(), authorLogin: user.login, authorAvatarUrl: user.avatarUrl, body, createdAt: new Date().toISOString(), htmlUrl: "" }
      : api.addIssueComment(requireClient(client), owner, name, number, body),
    onSuccess: (comment) => {
      queryClient.setQueryData(["issue-comments", owner, name, number],
        (current: { pages: unknown[][]; pageParams: number[] } | undefined) => {
          if (!current) return current;
          const pages = current.pages.map((page) => [...page]);
          pages[pages.length - 1] = [...(pages[pages.length - 1] ?? []), comment];
          return { ...current, pages };
        });
    },
  });
}

export function useSetIssueState(owner: string, name: string, number: number) {
  const { client, isPreview } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (state: "open" | "closed") => isPreview
      ? { ...sampleIssues[0], number, state }
      : api.setIssueState(requireClient(client), owner, name, number, state),
    onSuccess: (issue) => {
      queryClient.setQueryData(["issue", owner, name, number], issue);
      void queryClient.invalidateQueries({ queryKey: ["issues", owner, name] });
    },
  });
}

export function usePulls(owner: string, name: string, state: "open" | "closed") {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["pulls", owner, name, state], 30, (page) =>
    isPreview ? Promise.resolve(page === 1 ? samplePulls.filter((p) => p.state === state) : [])
      : api.listPulls(requireClient(client), owner, name, state, page, 30)));
}

export function usePull(owner: string, name: string, number: number) {
  const { client, isPreview } = useSession();
  return useQuery({
    queryKey: ["pull", owner, name, number],
    queryFn: () => isPreview
      ? Promise.resolve(samplePulls.find((p) => p.number === number) ?? samplePulls[0])
      : api.getPull(requireClient(client), owner, name, number),
  });
}

export function usePullChecks(owner: string, name: string, number: number) {
  const { client, isPreview } = useSession();
  return useQuery({
    queryKey: ["pull-checks", owner, name, number],
    queryFn: async () => {
      if (isPreview) return sampleChecks;
      const github = requireClient(client);
      const sha = await api.getPullHeadSha(github, owner, name, number);
      return api.getPullChecks(github, owner, name, sha);
    },
  });
}

function notificationsOptions() {
  const { notificationsClient, isPreview, state } = useSession();
  const hasToken = isPreview || (state.status === "signed-in" && state.hasNotificationsToken);
  return {
    queryKey: ["notifications"] as string[],
    enabled: hasToken,
    initialPageParam: 1,
    refetchInterval: (query: { state: { data?: { pages: NotificationsPage[] } } }) => {
      const seconds = query.state.data?.pages[0]?.pollIntervalSeconds;
      return seconds ? Math.max(seconds, 60) * 1000 : 120_000;
    },
    queryFn: async ({ pageParam }: { pageParam: number }): Promise<NotificationsPage> => {
      if (isPreview) return { items: pageParam === 1 ? sampleNotifications : [], pollIntervalSeconds: 60 };
      if (!notificationsClient) throw new Error("Notifications token is not set.");
      return api.listNotifications(notificationsClient, pageParam, 30);
    },
    getNextPageParam: (last: NotificationsPage, all: NotificationsPage[]) =>
      last.items.length === 30 ? all.length + 1 : undefined,
    gcTime: LIST_GC_TIME,
  };
}

export function useNotifications() {
  return useInfiniteQuery(notificationsOptions());
}

export function useUnreadCount(): number {
  // select narrows the subscription to the count itself, so the top
  // bar re-renders only when the badge number changes, not on every
  // notifications page fetch or poll.
  const query = useInfiniteQuery({
    ...notificationsOptions(),
    select: (data: { pages: NotificationsPage[] }) => {
      let count = 0;
      for (const page of data.pages) {
        for (const item of page.items) if (item.unread) count++;
      }
      return count;
    },
  });
  return query.data ?? 0;
}

function updateNotifications(
  queryClient: ReturnType<typeof useQueryClient>,
  mutate: (item: NotificationItem) => NotificationItem,
) {
  const previous = queryClient.getQueryData(["notifications"]);
  queryClient.setQueryData(["notifications"],
    (current: { pages: { items: NotificationItem[] }[] } | undefined) => {
      if (!current) return current;
      // Preserve page and item identity where nothing changed, so
      // marking one thread read does not re-render every inbox row.
      let changed = false;
      const pages = current.pages.map((page) => {
        let pageChanged = false;
        const items = page.items.map((item) => {
          const next = mutate(item);
          if (next !== item) pageChanged = true;
          return next;
        });
        if (!pageChanged) return page;
        changed = true;
        return { ...page, items };
      });
      return changed ? { ...current, pages } : current;
    });
  return previous;
}

export function useMarkNotificationRead() {
  const { notificationsClient, isPreview } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!isPreview && notificationsClient) await api.markNotificationRead(notificationsClient, id);
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ["notifications"] });
      return { previous: updateNotifications(queryClient, (item) => item.id === id ? { ...item, unread: false } : item) };
    },
    onError: (_e, _v, context) => {
      if (context?.previous) queryClient.setQueryData(["notifications"], context.previous);
    },
  });
}

export function useMarkAllNotificationsRead() {
  const { notificationsClient, isPreview } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!isPreview && notificationsClient) await api.markAllNotificationsRead(notificationsClient);
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ["notifications"] });
      return { previous: updateNotifications(queryClient, (item) => item.unread ? { ...item, unread: false } : item) };
    },
    onError: (_e, _v, context) => {
      if (context?.previous) queryClient.setQueryData(["notifications"], context.previous);
    },
  });
}

const EMPTY_PAGES: readonly never[] = [];

/**
 * Flattened results cached by the query data object identity. React
 * Query hands back the same data object until a fetch or optimistic
 * update replaces it, so repeat calls (several screens call this
 * during render without useMemo) return the same array instead of
 * re-deduping, and the stable array identity keeps VirtualList from
 * treating the list as new data on every render.
 */
const flattenCache = new WeakMap<object, unknown[]>();

export function flattenPages<T>(data: { pages: T[][] } | undefined): T[] {
  if (!data) return EMPTY_PAGES as unknown as T[];
  const cached = flattenCache.get(data);
  if (cached) return cached as T[];
  const seen = new Set<string>();
  const seenObjects = new Set<object>();
  const result: T[] = [];
  for (const page of data.pages) {
    for (const item of page) {
      const record = item as {
        id?: number | string; login?: string; sha?: string; name?: string;
        filename?: string; number?: number; path?: string;
      };
      const rawKey =
        record.id ?? record.sha ?? record.login ?? record.filename ??
        record.name ?? record.number ?? record.path;
      if (rawKey === undefined) {
        // No stable key field: dedupe by identity only. The previous
        // JSON.stringify fallback serialized every such item (commit
        // files, milestones) on every call.
        if (seenObjects.has(item as object)) continue;
        seenObjects.add(item as object);
      } else {
        const key = String(rawKey);
        if (seen.has(key)) continue;
        seen.add(key);
      }
      result.push(item);
    }
  }
  flattenCache.set(data, result);
  return result;
}

// ---- Extended hooks ----
import {
  sampleWorkflows, sampleRuns, sampleJobs, sampleGists, sampleOrganizations,
  sampleDiscussions, sampleMilestones, sampleReviews, sampleRateLimit,
  sampleCommunity, sampleTraffic,
} from "@/lib/sample-data";

export function useRelease(owner: string, name: string, id: number) {
  const { client, isPreview } = useSession();
  return useQuery({ queryKey: ["release", owner, name, id],
    queryFn: () => isPreview ? Promise.resolve(sampleReleases.find((r) => r.id === id) ?? sampleReleases[0]) : api.getRelease(requireClient(client), owner, name, id) });
}
export function useLatestRelease(owner: string, name: string) {
  const { client, isPreview } = useSession();
  return useQuery({ queryKey: ["latest-release", owner, name],
    queryFn: () => isPreview ? Promise.resolve(sampleReleases[0] ?? null) : api.getLatestRelease(requireClient(client), owner, name) });
}
export function useStargazers(owner: string, name: string, enabled = true) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["stargazers", owner, name], 30, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleFollowers : []) : api.listStargazers(requireClient(client), owner, name, page, 30), enabled));
}
export function useForks(owner: string, name: string, enabled = true) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["forks", owner, name], 30, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleRepositories.slice(0, 2) : []) : api.listForks(requireClient(client), owner, name, page, 30), enabled));
}
export function useWatchers(owner: string, name: string, enabled = true) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["watchers", owner, name], 30, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleFollowing : []) : api.listWatchers(requireClient(client), owner, name, page, 30), enabled));
}
export function useLabels(owner: string, name: string) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["labels", owner, name], 50, (page) =>
    isPreview ? Promise.resolve(page === 1 ? [{ name: "bug", color: "d73a4a" }, { name: "enhancement", color: "a2eeef" }] : []) : api.listLabels(requireClient(client), owner, name, page, 50)));
}
export function useMilestones(owner: string, name: string) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["milestones", owner, name], 50, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleMilestones : []) : api.listMilestones(requireClient(client), owner, name, "all", page, 50)));
}
export function useCompare(owner: string, name: string, base: string, head: string) {
  const { client, isPreview } = useSession();
  return useQuery({ queryKey: ["compare", owner, name, base, head], enabled: Boolean(base && head && base !== head),
    queryFn: () => isPreview
      ? Promise.resolve({ status: "ahead", aheadBy: 3, behindBy: 0, totalCommits: 3, commits: sampleCommits.slice(0, 3), files: sampleCommitDetail.files, htmlUrl: "" })
      : api.compareRefs(requireClient(client), owner, name, base, head) });
}
export function usePullFiles(owner: string, name: string, number: number) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["pull-files", owner, name, number], 50, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleCommitDetail.files : []) : api.listPullFiles(requireClient(client), owner, name, number, page, 50)));
}
export function usePullCommits(owner: string, name: string, number: number) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["pull-commits", owner, name, number], 50, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleCommits.slice(0, 3) : []) : api.listPullCommits(requireClient(client), owner, name, number, page, 50)));
}
export function usePullReviews(owner: string, name: string, number: number) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["pull-reviews", owner, name, number], 50, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleReviews : []) : api.listPullReviews(requireClient(client), owner, name, number, page, 50)));
}
export function useWorkflows(owner: string, name: string) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["workflows", owner, name], 50, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleWorkflows : []) : api.listWorkflows(requireClient(client), owner, name, page, 50)));
}
export function useWorkflowRuns(owner: string, name: string) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["workflow-runs", owner, name], 30, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleRuns : []) : api.listWorkflowRuns(requireClient(client), owner, name, page, 30)));
}
export function useWorkflowRun(owner: string, name: string, id: number) {
  const { client, isPreview } = useSession();
  return useQuery({ queryKey: ["workflow-run", owner, name, id],
    queryFn: () => isPreview ? Promise.resolve(sampleRuns.find((r) => r.id === id) ?? sampleRuns[0]) : api.getWorkflowRun(requireClient(client), owner, name, id) });
}
export function useRunJobs(owner: string, name: string, id: number) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["run-jobs", owner, name, id], 50, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleJobs : []) : api.listRunJobs(requireClient(client), owner, name, id, page, 50)));
}
export function useRunAction(owner: string, name: string, id: number) {
  const { client, isPreview } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (action: "rerun" | "cancel") => {
      if (isPreview) return;
      const github = requireClient(client);
      if (action === "rerun") await api.rerunWorkflowRun(github, owner, name, id);
      else await api.cancelWorkflowRun(github, owner, name, id);
    },
    onSettled: () => { void queryClient.invalidateQueries({ queryKey: ["workflow-runs", owner, name] }); void queryClient.invalidateQueries({ queryKey: ["workflow-run", owner, name, id] }); },
  });
}
export function useStarred(login: string) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["starred", login], 30, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleRepositories.slice(0, 3) : []) : api.listStarred(requireClient(client), login, page, 30)));
}
export function useOrganizations(login: string) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["orgs", login], 50, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleOrganizations : []) : api.listOrganizations(requireClient(client), login, page, 50)));
}
export function useOrgRepositories(org: string) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["org-repositories", org], 30, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleRepositories : []) : api.listOrgRepositories(requireClient(client), org, page, 30)));
}
export function useGists(login: string) {
  const { client, isPreview } = useSession();
  return useInfiniteQuery(infinite(["gists", login], 30, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleGists : []) : api.listGists(requireClient(client), login, page, 30)));
}
export function useGist(id: string) {
  const { client, isPreview } = useSession();
  return useQuery({ queryKey: ["gist", id],
    queryFn: () => isPreview ? Promise.resolve(sampleGists.find((g) => g.id === id) ?? sampleGists[0]) : api.getGist(requireClient(client), id) });
}
export function useCreateGist() {
  const { client, isPreview } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { description: string; filename: string; content: string; isPublic: boolean }) =>
      isPreview ? { ...sampleGists[0], id: `sample-${Date.now()}`, description: input.description || null, isPublic: input.isPublic }
        : api.createGist(requireClient(client), input.description, input.filename, input.content, input.isPublic),
    onSettled: () => { void queryClient.invalidateQueries({ queryKey: ["gists"] }); },
  });
}
export function useDiscussions(owner: string, name: string) {
  const { client, isPreview } = useSession();
  return useQuery({ queryKey: ["discussions", owner, name],
    queryFn: () => isPreview ? Promise.resolve(sampleDiscussions) : api.listDiscussions(requireClient(client), owner, name) });
}
export function useSearchIssues(query: string) {
  const { client, isPreview } = useSession();
  const trimmed = query.trim();
  return useInfiniteQuery(infinite(["search", "issues", trimmed], 30, (page) =>
    isPreview ? Promise.resolve(page === 1 ? sampleIssues.map((i) => ({ id: i.id, number: i.number, title: i.title, state: i.state, isPullRequest: false, repoFullName: "sample-wyzro/heracles-sample", authorLogin: i.authorLogin, comments: i.comments, updatedAt: i.updatedAt, htmlUrl: i.htmlUrl })) : [])
      : api.searchIssues(requireClient(client), trimmed, page, 30), trimmed.length >= 2, true));
}
export function useSearchCode(query: string) {
  const { client, isPreview } = useSession();
  const trimmed = query.trim();
  return useInfiniteQuery(infinite(["search", "code", trimmed], 30, (page) =>
    isPreview ? Promise.resolve(page === 1 ? [{ name: "components.tsx", path: "src/design/components.tsx", repoFullName: "sample-wyzro/heracles-sample", htmlUrl: "", sha: "abc" }] : [])
      : api.searchCode(requireClient(client), trimmed, page, 30), trimmed.length >= 2, true));
}
export function useSearchTopics(query: string) {
  const { client, isPreview } = useSession();
  const trimmed = query.trim();
  return useInfiniteQuery(infinite(["search", "topics", trimmed], 30, (page) =>
    isPreview ? Promise.resolve(page === 1 ? [{ name: "react-native", displayName: "React Native", shortDescription: "Mobile apps with React", createdBy: null, featured: true }] : [])
      : api.searchTopics(requireClient(client), trimmed, page, 30), trimmed.length >= 2, true));
}
export function useRateLimit() {
  const { client, isPreview } = useSession();
  return useQuery({ queryKey: ["rate-limit"], queryFn: () => isPreview ? Promise.resolve(sampleRateLimit) : api.getRateLimit(requireClient(client)) });
}
export function useCommunity(owner: string, name: string) {
  const { client, isPreview } = useSession();
  return useQuery({ queryKey: ["community", owner, name], queryFn: () => isPreview ? Promise.resolve(sampleCommunity) : api.getCommunityProfile(requireClient(client), owner, name) });
}
export function useTraffic(owner: string, name: string) {
  const { client, isPreview } = useSession();
  return useQuery({ queryKey: ["traffic", owner, name], queryFn: () => isPreview ? Promise.resolve(sampleTraffic) : api.getTraffic(requireClient(client), owner, name) });
}
export function useCommitActivity(owner: string, name: string) {
  const { client, isPreview } = useSession();
  return useQuery({ queryKey: ["commit-activity", owner, name],
    queryFn: () => isPreview ? Promise.resolve(Array.from({ length: 12 }, (_, i) => ({ week: 0, total: 4 + i * 2, days: [1, 2, 0, 3, 2, 1, 0] }))) : api.getCommitActivity(requireClient(client), owner, name) });
}

export function useFeed() {
  const { client, isPreview } = useSession();
  const user = useCurrentUser();
  return useInfiniteQuery({
    queryKey: ["feed", user.login],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      isPreview
        ? Promise.resolve(pageParam === 1 ? sampleFeedEvents : [])
        : api.listFeedEvents(requireClient(client), user.login, pageParam, 30),
    // The events timeline keeps at most the latest 300 events, so
    // pagination stops before the upstream ceiling instead of erroring.
    getNextPageParam: (last, all) =>
      last.length >= 30 &&
      all.reduce((sum, page) => sum + page.length, 0) < 300
        ? all.length + 1
        : undefined,
    staleTime: LIST_STALE_TIME,
    gcTime: LIST_GC_TIME,
    placeholderData: keepPreviousData,
  });
}

export function useCreateIssue() {
  const { client, isPreview } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { owner: string; name: string; title: string; body: string }) =>
      isPreview
        ? { ...sampleIssues[0], id: Date.now(), number: 999, title: input.title, body: input.body || null }
        : api.createIssue(requireClient(client), input.owner, input.name, input.title, input.body),
    onSettled: (_data, _error, input) => {
      void queryClient.invalidateQueries({ queryKey: ["issues", input.owner, input.name] });
    },
  });
}

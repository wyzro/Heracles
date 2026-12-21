import { useQuery } from "@tanstack/react-query";

import type { GitHubRepository } from "@/github/types";
import {
  sampleFeedEvents, sampleIssues, samplePulls, sampleRepositories,
} from "@/lib/sample-data";
import { useCurrentUser, useSession } from "@/lib/session";

/**
 * Data for the home dashboard and the enriched profile.
 *
 * Sources, in order of preference:
 * - Involved pull requests and issues: REST search
 *   (/search/issues with is:pr / is:issue, is:open, involves:login),
 *   sorted by recent update. The same query backs the section rows
 *   and the profile overview counts, so both share one cache entry.
 * - Pinned repositories and the contribution calendar: one GraphQL
 *   request (pinnedItems + contributionsCollection). Fine grained
 *   tokens can lack GraphQL access, so failure is a normal state,
 *   not an error: the result carries nulls and the UI falls back to
 *   top starred repositories and a recent activity summary, labeled
 *   for what they are.
 * - Recent activity summary (fallback only): the public events
 *   timeline for the account, counted by type. Fetched lazily, only
 *   when the calendar is unavailable.
 *
 * Preview mode returns deterministic sample data for every hook.
 */

const DASHBOARD_STALE_TIME = 120_000;
const PROFILE_STALE_TIME = 300_000;
const GC_TIME = 600_000;

export interface InvolvedItem {
  id: number;
  number: number;
  title: string;
  isPullRequest: boolean;
  draft: boolean;
  repoFullName: string;
  authorLogin: string;
  comments: number;
  updatedAt: string;
  htmlUrl: string;
}

export interface InvolvedResult {
  items: InvolvedItem[];
  total: number;
}

interface SearchIssueDto {
  id: number;
  number: number;
  title: string;
  draft?: boolean;
  pull_request?: unknown;
  repository_url: string;
  user: { login: string };
  comments: number;
  updated_at: string;
  html_url: string;
}

function previewInvolved(kind: "pr" | "issue"): InvolvedResult {
  if (kind === "pr") {
    const items = samplePulls
      .filter((pull) => pull.state === "open")
      .map((pull) => ({
        id: pull.id, number: pull.number, title: pull.title,
        isPullRequest: true, draft: pull.draft,
        repoFullName: "sample-wyzro/heracles-sample",
        authorLogin: pull.authorLogin, comments: pull.comments,
        updatedAt: pull.updatedAt, htmlUrl: pull.htmlUrl,
      }));
    return { items, total: items.length };
  }
  const items = sampleIssues
    .filter((issue) => issue.state === "open")
    .map((issue) => ({
      id: issue.id, number: issue.number, title: issue.title,
      isPullRequest: false, draft: false,
      repoFullName: "sample-wyzro/heracles-sample",
      authorLogin: issue.authorLogin, comments: issue.comments,
      updatedAt: issue.updatedAt, htmlUrl: issue.htmlUrl,
    }));
  return { items, total: items.length };
}

/**
 * Open pull requests or issues involving the signed in user:
 * authored, assigned, mentioned, or review requested. Defaults to
 * the current user; pass a login only for counts elsewhere.
 */
export function useInvolved(kind: "pr" | "issue") {
  const { client, isPreview } = useSession();
  const user = useCurrentUser();
  const login = user.login;
  return useQuery({
    queryKey: ["involved", kind, login],
    staleTime: DASHBOARD_STALE_TIME,
    gcTime: GC_TIME,
    queryFn: async (): Promise<InvolvedResult> => {
      if (isPreview) return previewInvolved(kind);
      if (!client) throw new Error("GitHub client is not available in this session.");
      const query = `is:${kind} is:open involves:${login}`;
      const result = await client.request<{ total_count: number; items: SearchIssueDto[] }>(
        `/search/issues?q=${encodeURIComponent(query)}&sort=updated&order=desc&per_page=6`,
      );
      return {
        total: result.total_count,
        items: result.items.map((dto) => ({
          id: dto.id,
          number: dto.number,
          title: dto.title,
          isPullRequest: Boolean(dto.pull_request),
          draft: Boolean(dto.draft),
          repoFullName: dto.repository_url.replace("https://api.github.com/repos/", ""),
          authorLogin: dto.user.login,
          comments: dto.comments,
          updatedAt: dto.updated_at,
          htmlUrl: dto.html_url,
        })),
      };
    },
  });
}

export type ContributionLevel = 0 | 1 | 2 | 3 | 4;

export interface ContributionDay {
  date: string;
  count: number;
  level: ContributionLevel;
}

export interface ContributionCalendar {
  total: number;
  weeks: ContributionDay[][];
}

export interface ProfileGraph {
  /** Null when GraphQL was unavailable; empty when nothing is pinned. */
  pinned: GitHubRepository[] | null;
  /** Null when GraphQL was unavailable. */
  calendar: ContributionCalendar | null;
}

const PROFILE_QUERY = `query($login:String!){
  user(login:$login){
    pinnedItems(first:6, types:REPOSITORY){
      nodes{ ... on Repository {
        databaseId name nameWithOwner description url isPrivate isFork updatedAt
        stargazerCount forkCount
        primaryLanguage{ name }
        owner{ login avatarUrl }
      } }
    }
    contributionsCollection{
      contributionCalendar{
        totalContributions
        weeks{ contributionDays{ date contributionCount contributionLevel } }
      }
    }
  }
}`;

interface ProfileGraphDto {
  data?: {
    user?: {
      pinnedItems?: {
        nodes?: ({
          databaseId: number;
          name: string;
          nameWithOwner: string;
          description: string | null;
          url: string;
          isPrivate: boolean;
          isFork: boolean;
          updatedAt: string;
          stargazerCount: number;
          forkCount: number;
          primaryLanguage: { name: string } | null;
          owner: { login: string; avatarUrl: string };
        } | null)[];
      };
      contributionsCollection?: {
        contributionCalendar?: {
          totalContributions: number;
          weeks: {
            contributionDays: {
              date: string;
              contributionCount: number;
              contributionLevel: string;
            }[];
          }[];
        };
      };
    } | null;
  };
  errors?: { message: string }[];
}

const LEVEL_BY_NAME: Record<string, ContributionLevel> = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

/**
 * Deterministic preview calendar: 53 weeks ending on a fixed date,
 * counts from index arithmetic only, so screenshots never drift.
 */
function previewCalendar(): ContributionCalendar {
  const weeks: ContributionDay[][] = [];
  let total = 0;
  const end = Date.UTC(2026, 11, 19); // Saturday, fixed for preview.
  for (let week = 0; week < 53; week++) {
    const days: ContributionDay[] = [];
    for (let day = 0; day < 7; day++) {
      const index = week * 7 + day;
      const wave = Math.sin(week / 6) * 3 + Math.cos(day * 1.7) * 2;
      const count = Math.max(0, Math.round(wave + ((index * 37) % 9) - 3));
      total += count;
      const date = new Date(end - (52 - week) * 7 * 86_400_000 - (6 - day) * 86_400_000);
      days.push({
        date: date.toISOString().slice(0, 10),
        count,
        level: count === 0 ? 0 : count <= 2 ? 1 : count <= 5 ? 2 : count <= 9 ? 3 : 4,
      });
    }
    weeks.push(days);
  }
  return { total, weeks };
}

/**
 * Pinned repositories and contribution calendar for any login, in
 * one GraphQL request. GraphQL failure resolves to nulls instead of
 * throwing: callers render their labeled fallback, and pull to
 * refresh retries.
 */
export function useProfileGraph(login: string) {
  const { client, isPreview } = useSession();
  return useQuery({
    queryKey: ["profile-graph", login],
    enabled: login.length > 0,
    staleTime: PROFILE_STALE_TIME,
    gcTime: GC_TIME,
    queryFn: async (): Promise<ProfileGraph> => {
      if (isPreview) {
        return { pinned: sampleRepositories.slice(0, 4), calendar: previewCalendar() };
      }
      if (!client) return { pinned: null, calendar: null };
      try {
        const result = await client.request<ProfileGraphDto>("/graphql", {
          method: "POST",
          body: JSON.stringify({ query: PROFILE_QUERY, variables: { login } }),
        });
        const user = result.data?.user;
        if (!user || (result.errors?.length && !user.pinnedItems && !user.contributionsCollection)) {
          return { pinned: null, calendar: null };
        }
        const pinned = (user.pinnedItems?.nodes ?? [])
          .filter((node): node is NonNullable<typeof node> => node !== null)
          .map((node): GitHubRepository => ({
            id: node.databaseId,
            name: node.name,
            fullName: node.nameWithOwner,
            description: node.description,
            language: node.primaryLanguage?.name ?? null,
            stars: node.stargazerCount,
            forks: node.forkCount,
            openIssues: 0,
            isPrivate: node.isPrivate,
            isFork: node.isFork,
            updatedAt: node.updatedAt,
            htmlUrl: node.url,
            ownerLogin: node.owner.login,
            ownerAvatarUrl: node.owner.avatarUrl,
          }));
        const rawCalendar = user.contributionsCollection?.contributionCalendar;
        const calendar: ContributionCalendar | null = rawCalendar
          ? {
              total: rawCalendar.totalContributions,
              weeks: rawCalendar.weeks.map((week) =>
                week.contributionDays.map((day) => ({
                  date: day.date,
                  count: day.contributionCount,
                  level: LEVEL_BY_NAME[day.contributionLevel] ?? 0,
                })),
              ),
            }
          : null;
        return { pinned, calendar };
      } catch {
        return { pinned: null, calendar: null };
      }
    },
  });
}

export interface RecentActivity {
  pushes: number;
  pullRequests: number;
  issues: number;
  reviews: number;
  releases: number;
  stars: number;
  total: number;
}

function countEvents(types: string[]): RecentActivity {
  const count = (wanted: string[]) => types.filter((type) => wanted.includes(type)).length;
  return {
    pushes: count(["PushEvent"]),
    pullRequests: count(["PullRequestEvent"]),
    issues: count(["IssuesEvent", "IssueCommentEvent"]),
    reviews: count([
      "PullRequestReviewEvent", "PullRequestReviewCommentEvent",
    ]),
    releases: count(["ReleaseEvent"]),
    stars: count(["WatchEvent"]),
    total: types.length,
  };
}

/**
 * Recent public activity counts, used only when the contribution
 * calendar is unavailable. Reads one page of the events timeline.
 */
export function useRecentActivity(login: string, enabled: boolean) {
  const { client, isPreview } = useSession();
  return useQuery({
    queryKey: ["recent-activity", login],
    enabled: enabled && login.length > 0,
    staleTime: PROFILE_STALE_TIME,
    gcTime: GC_TIME,
    queryFn: async (): Promise<RecentActivity> => {
      if (isPreview) return countEvents(sampleFeedEvents.map((event) => event.type));
      if (!client) throw new Error("GitHub client is not available in this session.");
      const events = await client.request<{ type: string | null }[]>(
        `/users/${encodeURIComponent(login)}/events/public?per_page=100`,
      );
      return countEvents(events.map((event) => event.type ?? ""));
    },
  });
}

/** Top repositories by stars, then recent update. Input is not mutated. */
export function topRepositories(
  repositories: readonly GitHubRepository[],
  limit: number,
): GitHubRepository[] {
  return [...repositories]
    .sort((a, b) => b.stars - a.stars || b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, limit);
}

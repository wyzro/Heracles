import { GitHubApiError, type GitHubError } from "./errors";
import type { GitHubPerson, GitHubRepository, GitHubUser } from "./types";

const API_BASE = "https://api.github.com";
const API_VERSION = "2022-11-28";

export interface UserDto {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string;
  bio: string | null;
  company: string | null;
  location: string | null;
  blog: string | null;
  public_repos: number;
  followers: number;
  following: number;
  created_at: string;
}

export interface PersonDto {
  id: number;
  login: string;
  avatar_url: string;
  html_url: string;
}

export interface RepositoryDto {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  private: boolean;
  fork: boolean;
  updated_at: string;
  html_url: string;
  owner: { login: string; avatar_url: string };
  topics?: string[];
  license?: { spdx_id: string | null; name: string } | null;
  default_branch?: string;
  subscribers_count?: number;
  size?: number;
  homepage?: string | null;
  created_at?: string;
  pushed_at?: string;
  archived?: boolean;
}

export function mapUser(dto: UserDto): GitHubUser {
  return {
    id: dto.id,
    login: dto.login,
    name: dto.name,
    avatarUrl: dto.avatar_url,
    bio: dto.bio,
    company: dto.company,
    location: dto.location,
    blog: dto.blog,
    publicRepos: dto.public_repos,
    followers: dto.followers,
    following: dto.following,
    createdAt: dto.created_at,
  };
}

export function mapPerson(dto: PersonDto): GitHubPerson {
  return { id: dto.id, login: dto.login, avatarUrl: dto.avatar_url, htmlUrl: dto.html_url };
}

export function mapRepository(dto: RepositoryDto): GitHubRepository {
  return {
    id: dto.id,
    name: dto.name,
    fullName: dto.full_name,
    description: dto.description,
    language: dto.language,
    stars: dto.stargazers_count,
    forks: dto.forks_count,
    openIssues: dto.open_issues_count,
    isPrivate: dto.private,
    isFork: dto.fork,
    updatedAt: dto.updated_at,
    htmlUrl: dto.html_url,
    ownerLogin: dto.owner.login,
    ownerAvatarUrl: dto.owner.avatar_url,
  };
}

async function toError(response: Response): Promise<GitHubApiError> {
  let message = `GitHub returned ${response.status}.`;
  try {
    const body: unknown = await response.json();
    if (body && typeof body === "object" && "message" in body) {
      const detail = (body as { message: unknown }).message;
      if (typeof detail === "string" && detail) message = detail;
    }
  } catch {
  }

  const remaining = response.headers.get("x-ratelimit-remaining");
  const resetSeconds = Number(response.headers.get("x-ratelimit-reset"));
  const resetAt =
    Number.isFinite(resetSeconds) && resetSeconds > 0 ? new Date(resetSeconds * 1000) : null;

  let detail: GitHubError;
  if (response.status === 401) {
    detail = { kind: "unauthorized", message };
  } else if (response.status === 429 || (response.status === 403 && remaining === "0")) {
    detail = { kind: "rate-limited", message, resetAt };
  } else if (response.status === 403) {
    detail = { kind: "forbidden", message };
  } else if (response.status === 404) {
    detail = { kind: "not-found", message };
  } else if (response.status === 422) {
    detail = { kind: "validation", message };
  } else {
    detail = { kind: "unknown", message, status: response.status };
  }
  return new GitHubApiError(detail);
}

// The token is only ever sent to the API host: every request URL
// is built from API_BASE and input only fills path and query parts.
export class GitHubClient {
  private readonly token: string;

  constructor(token: string) {
    this.token = token;
  }

  async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const { data } = await this.requestWithHeaders<T>(path, init);
    return data;
  }

  async requestWithHeaders<T>(
    path: string,
    init: RequestInit = {},
  ): Promise<{ data: T; headers: Headers }> {
    let response: Response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        ...init,
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${this.token}`,
          "X-GitHub-Api-Version": API_VERSION,
          ...(init.headers ?? {}),
        },
      });
    } catch {
      throw new GitHubApiError({ kind: "network", message: "Network request failed." });
    }
    if (!response.ok) throw await toError(response);
    if (response.status === 204) return { data: undefined as T, headers: response.headers };
    let data: T;
    try {
      data = (await response.json()) as T;
    } catch {
      throw new GitHubApiError({
        kind: "unknown",
        message: "GitHub returned an unreadable response.",
        status: response.status,
      });
    }
    return { data, headers: response.headers };
  }

  async probe(
    path: string,
    init: RequestInit = {},
  ): Promise<{ status: number; headers: Headers; data: unknown; message: string | null }> {
    let response: Response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        ...init,
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${this.token}`,
          "X-GitHub-Api-Version": API_VERSION,
          ...(init.headers ?? {}),
        },
      });
    } catch {
      return { status: 0, headers: new Headers(), data: null, message: null };
    }
    let data: unknown = null;
    let message: string | null = null;
    if (response.status !== 204) {
      try {
        data = (await response.json()) as unknown;
        if (data && typeof data === "object" && "message" in data) {
          const detail = (data as { message: unknown }).message;
          if (typeof detail === "string" && detail) message = detail;
        }
      } catch {
        data = null;
      }
    }
    return { status: response.status, headers: response.headers, data, message };
  }

  async tokenExpiration(): Promise<string | null> {
    const { headers } = await this.requestWithHeaders<unknown>("/user");
    return headers.get("github-authentication-token-expiration");
  }

  async getAuthenticatedUser(): Promise<GitHubUser> {
    return mapUser(await this.request<UserDto>("/user"));
  }

  async listOwnRepositories(page = 1, perPage = 50): Promise<GitHubRepository[]> {
    const dtos = await this.request<RepositoryDto[]>(
      `/user/repos?sort=updated&per_page=${perPage}&page=${page}&affiliation=owner`,
    );
    return dtos.map(mapRepository);
  }

  async listFollowers(login: string, page = 1, perPage = 100): Promise<GitHubPerson[]> {
    const dtos = await this.request<PersonDto[]>(
      `/users/${encodeURIComponent(login)}/followers?per_page=${perPage}&page=${page}`,
    );
    return dtos.map(mapPerson);
  }

  async listFollowing(login: string, page = 1, perPage = 100): Promise<GitHubPerson[]> {
    const dtos = await this.request<PersonDto[]>(
      `/users/${encodeURIComponent(login)}/following?per_page=${perPage}&page=${page}`,
    );
    return dtos.map(mapPerson);
  }

  async follow(username: string): Promise<void> {
    await this.request<void>(`/user/following/${encodeURIComponent(username)}`, { method: "PUT" });
  }

  async unfollow(username: string): Promise<void> {
    await this.request<void>(`/user/following/${encodeURIComponent(username)}`, { method: "DELETE" });
  }

  async searchRepositories(query: string, page = 1, perPage = 30): Promise<GitHubRepository[]> {
    const result = await this.request<{ items: RepositoryDto[] }>(
      `/search/repositories?q=${encodeURIComponent(query)}&per_page=${perPage}&page=${page}`,
    );
    return result.items.map(mapRepository);
  }

  async searchUsers(query: string, page = 1, perPage = 30): Promise<GitHubPerson[]> {
    const result = await this.request<{ items: PersonDto[] }>(
      `/search/users?q=${encodeURIComponent(query)}&per_page=${perPage}&page=${page}`,
    );
    return result.items.map(mapPerson);
  }
}

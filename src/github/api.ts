import { mapPerson, mapRepository, mapUser, type GitHubClient, type PersonDto, type RepositoryDto, type UserDto } from "./client";
import type {
  Branch, CheckRun, CommitDetail, CommitFile, CommitFileStatus, CommitIdentity,
  CommitSummary, Contributor, FileContent, GitHubPerson, GitHubRepository,
  GitHubUser, Issue, IssueComment, Label, LanguageSlice, NotificationItem, NotificationsPage,
  PullRequest, Release, RepoContentEntry, RepositoryDetail, Tag,
  Milestone, Workflow, WorkflowRun, WorkflowJob, Gist, Organization, Discussion,
  SearchIssueResult, SearchCodeResult, SearchTopicResult, PullReview, CompareResult,
  RateLimitInfo, CommunityProfile, TrafficInfo, CommitActivityWeek, FeedEvent,
} from "./types";

/**
 * Extended GitHub REST surface. Every function takes the typed client so
 * tokens only ever travel to api.github.com through one code path.
 * DTOs are mapped at this boundary; screens never see snake_case.
 */

const enc = encodeURIComponent;
const repoPath = (owner: string, name: string) => `/repos/${enc(owner)}/${enc(name)}`;

interface LabelDto { name: string; color: string }
interface MilestoneDto { number: number; title: string; state: string; open_issues: number; closed_issues: number; due_on: string | null }
const mapLabels = (labels?: LabelDto[]): Label[] => (labels ?? []).map((l) => ({ name: l.name, color: l.color }));

export async function getUser(client: GitHubClient, login: string): Promise<GitHubUser> {
  return mapUser(await client.request<UserDto>(`/users/${enc(login)}`));
}

export async function listUserRepositories(client: GitHubClient, login: string, page = 1, perPage = 30): Promise<GitHubRepository[]> {
  const dtos = await client.request<RepositoryDto[]>(`/users/${enc(login)}/repos?sort=updated&per_page=${perPage}&page=${page}`);
  return dtos.map(mapRepository);
}

export async function listPeople(client: GitHubClient, login: string, kind: "followers" | "following", page = 1, perPage = 50): Promise<GitHubPerson[]> {
  const dtos = await client.request<PersonDto[]>(`/users/${enc(login)}/${kind}?per_page=${perPage}&page=${page}`);
  return dtos.map(mapPerson);
}

export async function isFollowing(client: GitHubClient, login: string): Promise<boolean> {
  try {
    await client.request<void>(`/user/following/${enc(login)}`);
    return true;
  } catch {
    return false;
  }
}

export async function getRepository(client: GitHubClient, owner: string, name: string): Promise<RepositoryDetail> {
  const dto = await client.request<RepositoryDto>(repoPath(owner, name));
  return {
    ...mapRepository(dto),
    topics: dto.topics ?? [],
    license: dto.license?.spdx_id && dto.license.spdx_id !== "NOASSERTION" ? dto.license.spdx_id : dto.license?.name ?? null,
    defaultBranch: dto.default_branch ?? "main",
    watchers: dto.subscribers_count ?? 0,
    sizeKb: dto.size ?? 0,
    homepage: dto.homepage || null,
    createdAt: dto.created_at ?? dto.updated_at,
    pushedAt: dto.pushed_at ?? dto.updated_at,
    archived: dto.archived ?? false,
  };
}

export async function isStarred(client: GitHubClient, owner: string, name: string): Promise<boolean> {
  try {
    await client.request<void>(`/user/starred/${enc(owner)}/${enc(name)}`);
    return true;
  } catch {
    return false;
  }
}

export async function setStarred(client: GitHubClient, owner: string, name: string, starred: boolean): Promise<void> {
  await client.request<void>(`/user/starred/${enc(owner)}/${enc(name)}`, { method: starred ? "PUT" : "DELETE" });
}

interface ContentDto {
  name: string; path: string; type: string; size: number; sha: string;
  download_url: string | null; html_url: string; content?: string; encoding?: string;
}

function decodeBase64Utf8(base64: string): string | null {
  try {
    const binary = atob(base64.includes("\n") ? base64.replace(/\n/g, "") : base64);
    // A plain loop beats Uint8Array.from with a callback by an order
    // of magnitude on the 512 KB files this decodes (measured).
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

export async function getReadme(client: GitHubClient, owner: string, name: string): Promise<string | null> {
  try {
    const dto = await client.request<ContentDto>(`${repoPath(owner, name)}/readme`);
    if (!dto.content) return null;
    return decodeBase64Utf8(dto.content);
  } catch {
    return null;
  }
}

export async function listContents(client: GitHubClient, owner: string, name: string, path = "", ref?: string): Promise<RepoContentEntry[]> {
  const query = ref ? `?ref=${enc(ref)}` : "";
  const dtos = await client.request<ContentDto[]>(`${repoPath(owner, name)}/contents/${path.split("/").filter(Boolean).map(enc).join("/")}${query}`);
  const entries = (Array.isArray(dtos) ? dtos : [dtos]).map((dto) => ({
    name: dto.name,
    path: dto.path,
    type: (["file", "dir", "symlink", "submodule"].includes(dto.type) ? dto.type : "file") as RepoContentEntry["type"],
    size: dto.size,
    sha: dto.sha,
    downloadUrl: dto.download_url,
  }));
  return entries.sort((a, b) => (a.type === "dir" ? 0 : 1) - (b.type === "dir" ? 0 : 1) || a.name.localeCompare(b.name));
}

const MAX_TEXT_BYTES = 512 * 1024;

export async function getFile(client: GitHubClient, owner: string, name: string, path: string, ref?: string): Promise<FileContent> {
  const query = ref ? `?ref=${enc(ref)}` : "";
  const dto = await client.request<ContentDto>(`${repoPath(owner, name)}/contents/${path.split("/").map(enc).join("/")}${query}`);
  let text: string | null = null;
  let isBinary = false;
  if (dto.content && dto.size <= MAX_TEXT_BYTES) {
    text = decodeBase64Utf8(dto.content);
    isBinary = text === null;
  } else if (dto.size > MAX_TEXT_BYTES) {
    isBinary = false;
  }
  return { name: dto.name, path: dto.path, size: dto.size, sha: dto.sha, text, isBinary, downloadUrl: dto.download_url, htmlUrl: dto.html_url };
}

interface IssueDto {
  id: number; number: number; title: string; body: string | null; state: string;
  user: { login: string; avatar_url: string }; labels: LabelDto[]; comments: number;
  assignees?: { login: string }[]; milestone?: MilestoneDto | null;
  reactions?: { total_count: number; '+1': number; '-1': number; laugh: number; hooray: number; confused: number; heart: number; rocket: number; eyes: number };
  created_at: string; updated_at: string; html_url: string; pull_request?: unknown;
}

const mapIssue = (dto: IssueDto): Issue => ({
  id: dto.id, number: dto.number, title: dto.title, body: dto.body,
  state: dto.state === "closed" ? "closed" : "open",
  authorLogin: dto.user.login, authorAvatarUrl: dto.user.avatar_url,
  labels: mapLabels(dto.labels), comments: dto.comments,
  createdAt: dto.created_at, updatedAt: dto.updated_at, htmlUrl: dto.html_url,
  isPullRequest: Boolean(dto.pull_request),
  assignees: (dto.assignees ?? []).map((a) => a.login),
  milestone: dto.milestone ? mapMilestone(dto.milestone) : null,
  reactions: dto.reactions ? { total: dto.reactions.total_count, plusOne: dto.reactions["+1"], minusOne: dto.reactions["-1"], laugh: dto.reactions.laugh, hooray: dto.reactions.hooray, confused: dto.reactions.confused, heart: dto.reactions.heart, rocket: dto.reactions.rocket, eyes: dto.reactions.eyes } : null,
});

export async function listIssues(client: GitHubClient, owner: string, name: string, state: "open" | "closed", page = 1, perPage = 30): Promise<Issue[]> {
  const dtos = await client.request<IssueDto[]>(`${repoPath(owner, name)}/issues?state=${state}&sort=updated&per_page=${perPage}&page=${page}`);
  return dtos.filter((dto) => !dto.pull_request).map(mapIssue);
}

export async function getIssue(client: GitHubClient, owner: string, name: string, number: number): Promise<Issue> {
  return mapIssue(await client.request<IssueDto>(`${repoPath(owner, name)}/issues/${number}`));
}

export async function createIssue(
  client: GitHubClient, owner: string, name: string, title: string, body: string,
): Promise<Issue> {
  const dto = await client.request<IssueDto>(`${repoPath(owner, name)}/issues`, {
    method: "POST", body: JSON.stringify({ title, body: body || undefined }),
  });
  return mapIssue(dto);
}

interface CommentDto {
  id: number; user: { login: string; avatar_url: string }; body: string;
  created_at: string; html_url: string;
}
const mapComment = (dto: CommentDto): IssueComment => ({
  id: dto.id, authorLogin: dto.user.login, authorAvatarUrl: dto.user.avatar_url,
  body: dto.body, createdAt: dto.created_at, htmlUrl: dto.html_url,
});

export async function listIssueComments(client: GitHubClient, owner: string, name: string, number: number, page = 1, perPage = 50): Promise<IssueComment[]> {
  const dtos = await client.request<CommentDto[]>(`${repoPath(owner, name)}/issues/${number}/comments?per_page=${perPage}&page=${page}`);
  return dtos.map(mapComment);
}

export async function addIssueComment(client: GitHubClient, owner: string, name: string, number: number, body: string): Promise<IssueComment> {
  const dto = await client.request<CommentDto>(`${repoPath(owner, name)}/issues/${number}/comments`, {
    method: "POST", body: JSON.stringify({ body }),
  });
  return mapComment(dto);
}

export async function setIssueState(client: GitHubClient, owner: string, name: string, number: number, state: "open" | "closed"): Promise<Issue> {
  return mapIssue(await client.request<IssueDto>(`${repoPath(owner, name)}/issues/${number}`, {
    method: "PATCH", body: JSON.stringify({ state }),
  }));
}

interface PullDto extends IssueDto {
  draft?: boolean; merged?: boolean; merged_at?: string | null;
  commits?: number; changed_files?: number; additions?: number; deletions?: number;
  mergeable?: boolean | null;
  head: { ref: string; sha: string }; base: { ref: string };
  requested_reviewers?: { login: string }[];
}

const mapPull = (dto: PullDto): PullRequest => ({
  id: dto.id, number: dto.number, title: dto.title, body: dto.body,
  state: dto.state === "closed" ? "closed" : "open",
  merged: Boolean(dto.merged ?? dto.merged_at), draft: Boolean(dto.draft),
  authorLogin: dto.user.login, authorAvatarUrl: dto.user.avatar_url,
  labels: mapLabels(dto.labels), comments: dto.comments ?? 0,
  commits: dto.commits ?? 0, changedFiles: dto.changed_files ?? 0,
  additions: dto.additions ?? 0, deletions: dto.deletions ?? 0,
  headRef: dto.head.ref, baseRef: dto.base.ref, mergeable: dto.mergeable ?? null,
  assignees: (dto.assignees ?? []).map((a) => a.login),
  requestedReviewers: (dto.requested_reviewers ?? []).map((a) => a.login),
  milestone: dto.milestone ? mapMilestone(dto.milestone) : null,
  reactions: dto.reactions ? { total: dto.reactions.total_count, plusOne: dto.reactions["+1"], minusOne: dto.reactions["-1"], laugh: dto.reactions.laugh, hooray: dto.reactions.hooray, confused: dto.reactions.confused, heart: dto.reactions.heart, rocket: dto.reactions.rocket, eyes: dto.reactions.eyes } : null,
  createdAt: dto.created_at, updatedAt: dto.updated_at, htmlUrl: dto.html_url,
});

export async function listPulls(client: GitHubClient, owner: string, name: string, state: "open" | "closed", page = 1, perPage = 30): Promise<PullRequest[]> {
  const dtos = await client.request<PullDto[]>(`${repoPath(owner, name)}/pulls?state=${state}&sort=updated&direction=desc&per_page=${perPage}&page=${page}`);
  return dtos.map(mapPull);
}

export async function getPull(client: GitHubClient, owner: string, name: string, number: number): Promise<PullRequest> {
  return mapPull(await client.request<PullDto>(`${repoPath(owner, name)}/pulls/${number}`));
}

export async function getPullChecks(client: GitHubClient, owner: string, name: string, sha: string): Promise<CheckRun[]> {
  try {
    const result = await client.request<{ check_runs: { name: string; status: string; conclusion: string | null }[] }>(
      `${repoPath(owner, name)}/commits/${enc(sha)}/check-runs?per_page=50`,
    );
    return result.check_runs.map((run) => ({ name: run.name, status: run.status, conclusion: run.conclusion }));
  } catch {
    return [];
  }
}

export async function getPullHeadSha(client: GitHubClient, owner: string, name: string, number: number): Promise<string> {
  const dto = await client.request<PullDto>(`${repoPath(owner, name)}/pulls/${number}`);
  return dto.head.sha;
}

interface ReleaseDto {
  id: number; tag_name: string; name: string | null; body: string | null;
  prerelease: boolean; draft: boolean;
  author: { login: string; avatar_url: string };
  published_at: string | null; html_url: string;
  created_at?: string; assets: { name: string; size: number; download_count: number; browser_download_url: string; content_type: string; created_at: string }[];
}

const mapRelease = (dto: ReleaseDto): Release => ({
  id: dto.id, tag: dto.tag_name, name: dto.name || dto.tag_name, body: dto.body,
  prerelease: dto.prerelease, draft: dto.draft,
  authorLogin: dto.author.login, authorAvatarUrl: dto.author.avatar_url,
  publishedAt: dto.published_at, createdAt: dto.created_at, htmlUrl: dto.html_url,
  assets: dto.assets.map((a) => ({ name: a.name, size: a.size, downloads: a.download_count, downloadUrl: a.browser_download_url, contentType: a.content_type, createdAt: a.created_at })),
});

export async function listReleases(client: GitHubClient, owner: string, name: string, page = 1, perPage = 20): Promise<Release[]> {
  const dtos = await client.request<ReleaseDto[]>(`${repoPath(owner, name)}/releases?per_page=${perPage}&page=${page}`);
  return dtos.map(mapRelease);
}

export async function listContributors(client: GitHubClient, owner: string, name: string, page = 1, perPage = 50): Promise<Contributor[]> {
  const dtos = await client.request<{ login: string; avatar_url: string; contributions: number; html_url: string }[]>(
    `${repoPath(owner, name)}/contributors?per_page=${perPage}&page=${page}`,
  );
  return dtos.map((dto) => ({ login: dto.login, avatarUrl: dto.avatar_url, contributions: dto.contributions, htmlUrl: dto.html_url }));
}

interface CommitIdentityDto { name: string; date: string }
interface CommitUserDto { login: string; avatar_url: string }

interface CommitDto {
  sha: string; html_url: string;
  commit: {
    message: string;
    author: CommitIdentityDto;
    committer: CommitIdentityDto;
    verification?: { verified: boolean; reason?: string } | null;
  };
  author: CommitUserDto | null;
  committer: CommitUserDto | null;
  parents?: { sha: string }[];
}

const mapIdentity = (identity: CommitIdentityDto, user: CommitUserDto | null): CommitIdentity => ({
  name: identity.name,
  login: user?.login ?? null,
  avatarUrl: user?.avatar_url ?? null,
  date: identity.date,
});

const mapCommit = (dto: CommitDto): CommitSummary => ({
  sha: dto.sha, message: dto.commit.message,
  authorLogin: dto.author?.login ?? null, authorAvatarUrl: dto.author?.avatar_url ?? null,
  authorName: dto.commit.author.name, date: dto.commit.author.date,
  committerLogin: dto.committer?.login ?? null,
  committerAvatarUrl: dto.committer?.avatar_url ?? null,
  committerName: dto.commit.committer.name, committerDate: dto.commit.committer.date,
  verified: dto.commit.verification?.verified ?? false,
  parents: (dto.parents ?? []).map((parent) => parent.sha),
  htmlUrl: dto.html_url,
});

export async function listCommits(client: GitHubClient, owner: string, name: string, page = 1, perPage = 30, path?: string): Promise<CommitSummary[]> {
  const pathQuery = path ? `&path=${enc(path)}` : "";
  const dtos = await client.request<CommitDto[]>(`${repoPath(owner, name)}/commits?per_page=${perPage}&page=${page}${pathQuery}`);
  return dtos.map(mapCommit);
}

interface CommitFileDto {
  filename: string; status: string;
  additions: number; deletions: number; changes: number;
  patch?: string; previous_filename?: string; blob_url?: string | null;
}

interface CommitDetailDto extends CommitDto {
  stats?: { additions: number; deletions: number; total: number };
  files?: CommitFileDto[];
}

const FILE_STATUSES: ReadonlySet<string> = new Set<CommitFileStatus>([
  "added", "modified", "removed", "renamed", "copied", "changed", "unchanged",
]);

const mapCommitFile = (dto: CommitFileDto): CommitFile => ({
  filename: dto.filename,
  status: FILE_STATUSES.has(dto.status)
    ? (dto.status as CommitFileStatus)
    : "modified",
  additions: dto.additions, deletions: dto.deletions, changes: dto.changes,
  patch: dto.patch,
  previousFilename: dto.previous_filename,
  blobUrl: dto.blob_url ?? null,
});

function sumFileStats(files: CommitFile[]) {
  let additions = 0;
  let deletions = 0;
  let total = 0;
  for (const file of files) {
    additions += file.additions;
    deletions += file.deletions;
    total += file.changes;
  }
  return { additions, deletions, total };
}

/** Upstream caps the changed file list of one commit at 300 entries. */
const COMMIT_FILE_CAP = 300;

export async function getCommit(client: GitHubClient, owner: string, name: string, sha: string): Promise<CommitDetail> {
  const dto = await client.request<CommitDetailDto>(`${repoPath(owner, name)}/commits/${enc(sha)}`);
  const files = (dto.files ?? []).map(mapCommitFile);
  return {
    ...mapCommit(dto),
    author: mapIdentity(dto.commit.author, dto.author),
    committer: mapIdentity(dto.commit.committer, dto.committer),
    stats: dto.stats ?? sumFileStats(files),
    files,
    filesTruncated: files.length >= COMMIT_FILE_CAP,
  };
}

export async function listBranches(client: GitHubClient, owner: string, name: string, page = 1, perPage = 50): Promise<Branch[]> {
  const dtos = await client.request<{ name: string; commit: { sha: string }; protected: boolean }[]>(
    `${repoPath(owner, name)}/branches?per_page=${perPage}&page=${page}`,
  );
  return dtos.map((dto) => ({ name: dto.name, sha: dto.commit.sha, isDefault: false, protected: dto.protected }));
}

export async function listTags(client: GitHubClient, owner: string, name: string, page = 1, perPage = 50): Promise<Tag[]> {
  const dtos = await client.request<{ name: string; commit: { sha: string } }[]>(
    `${repoPath(owner, name)}/tags?per_page=${perPage}&page=${page}`,
  );
  return dtos.map((dto) => ({ name: dto.name, sha: dto.commit.sha }));
}

export async function getLanguages(client: GitHubClient, owner: string, name: string): Promise<LanguageSlice[]> {
  const record = await client.request<Record<string, number>>(`${repoPath(owner, name)}/languages`);
  let total = 0;
  const slices: LanguageSlice[] = [];
  for (const [language, bytes] of Object.entries(record)) {
    total += bytes;
    slices.push({ name: language, bytes, percent: 0 });
  }
  if (total === 0) return [];
  for (const slice of slices) slice.percent = (slice.bytes / total) * 100;
  return slices.sort((a, b) => b.bytes - a.bytes);
}

interface NotificationDto {
  id: string; unread: boolean; reason: string; updated_at: string;
  subject: { title: string; type: string; url: string | null };
  repository: { full_name: string; name: string; owner: { login: string } };
}

export async function listNotifications(client: GitHubClient, page = 1, perPage = 50): Promise<NotificationsPage> {
  const { data, headers } = await client.requestWithHeaders<NotificationDto[]>(
    `/notifications?all=true&per_page=${perPage}&page=${page}`,
  );
  const poll = headers.get("x-poll-interval");
  const items: NotificationItem[] = data.map((dto) => ({
    id: dto.id, unread: dto.unread, reason: dto.reason, updatedAt: dto.updated_at,
    title: dto.subject.title, subjectType: dto.subject.type, subjectUrl: dto.subject.url,
    repoFullName: dto.repository.full_name, repoOwnerLogin: dto.repository.owner.login,
    repoName: dto.repository.name,
  }));
  return { items, pollIntervalSeconds: poll ? Number(poll) : null };
}

export async function markNotificationRead(client: GitHubClient, id: string): Promise<void> {
  await client.request<void>(`/notifications/threads/${enc(id)}`, { method: "PATCH" });
}

export async function markAllNotificationsRead(client: GitHubClient): Promise<void> {
  await client.request<void>("/notifications", { method: "PUT", body: JSON.stringify({ read: true }) });
}

// ---- Extended surface: releases, actions, account, search, insights ----

export async function getRelease(client: GitHubClient, owner: string, name: string, id: number): Promise<Release> {
  const dto = await client.request<ReleaseDto>(`${repoPath(owner, name)}/releases/${id}`);
  return mapRelease(dto);
}
export async function getLatestRelease(client: GitHubClient, owner: string, name: string): Promise<Release | null> {
  try { return mapRelease(await client.request<ReleaseDto>(`${repoPath(owner, name)}/releases/latest`)); }
  catch { return null; }
}
export async function listStargazers(client: GitHubClient, owner: string, name: string, page = 1, perPage = 50): Promise<GitHubPerson[]> {
  return (await client.request<PersonDto[]>(`${repoPath(owner, name)}/stargazers?per_page=${perPage}&page=${page}`)).map(mapPerson);
}
export async function listForks(client: GitHubClient, owner: string, name: string, page = 1, perPage = 30): Promise<GitHubRepository[]> {
  return (await client.request<RepositoryDto[]>(`${repoPath(owner, name)}/forks?sort=newest&per_page=${perPage}&page=${page}`)).map(mapRepository);
}
export async function listWatchers(client: GitHubClient, owner: string, name: string, page = 1, perPage = 50): Promise<GitHubPerson[]> {
  return (await client.request<PersonDto[]>(`${repoPath(owner, name)}/subscribers?per_page=${perPage}&page=${page}`)).map(mapPerson);
}
export async function listLabels(client: GitHubClient, owner: string, name: string, page = 1, perPage = 50): Promise<Label[]> {
  return mapLabels(await client.request<LabelDto[]>(`${repoPath(owner, name)}/labels?per_page=${perPage}&page=${page}`));
}
const mapMilestone = (d: MilestoneDto): Milestone => ({ number: d.number, title: d.title, state: d.state, openIssues: d.open_issues, closedIssues: d.closed_issues, dueOn: d.due_on });
export async function listMilestones(client: GitHubClient, owner: string, name: string, state = "all", page = 1, perPage = 50): Promise<Milestone[]> {
  return (await client.request<MilestoneDto[]>(`${repoPath(owner, name)}/milestones?state=${state}&per_page=${perPage}&page=${page}`)).map(mapMilestone);
}
export async function compareRefs(client: GitHubClient, owner: string, name: string, base: string, head: string): Promise<CompareResult> {
  const dto = await client.request<{ status: string; ahead_by: number; behind_by: number; total_commits: number; commits: CommitDto[]; files?: CommitFileDto[]; html_url: string }>(
    `${repoPath(owner, name)}/compare/${enc(base)}...${enc(head)}`);
  return { status: dto.status, aheadBy: dto.ahead_by, behindBy: dto.behind_by, totalCommits: dto.total_commits,
    commits: dto.commits.map(mapCommit), files: (dto.files ?? []).map(mapCommitFile), htmlUrl: dto.html_url };
}
export async function listPullFiles(client: GitHubClient, owner: string, name: string, number: number, page = 1, perPage = 50): Promise<CommitFile[]> {
  return (await client.request<CommitFileDto[]>(`${repoPath(owner, name)}/pulls/${number}/files?per_page=${perPage}&page=${page}`)).map(mapCommitFile);
}
export async function listPullCommits(client: GitHubClient, owner: string, name: string, number: number, page = 1, perPage = 50): Promise<CommitSummary[]> {
  return (await client.request<CommitDto[]>(`${repoPath(owner, name)}/pulls/${number}/commits?per_page=${perPage}&page=${page}`)).map(mapCommit);
}
export async function listPullReviews(client: GitHubClient, owner: string, name: string, number: number, page = 1, perPage = 50): Promise<PullReview[]> {
  const dtos = await client.request<{ id: number; user: { login: string; avatar_url: string }; state: string; body: string | null; submitted_at: string | null; html_url: string }[]>(
    `${repoPath(owner, name)}/pulls/${number}/reviews?per_page=${perPage}&page=${page}`);
  return dtos.map((d) => ({ id: d.id, authorLogin: d.user.login, authorAvatarUrl: d.user.avatar_url, state: d.state, body: d.body, submittedAt: d.submitted_at, htmlUrl: d.html_url }));
}
export async function addReaction(client: GitHubClient, owner: string, name: string, number: number, content: string): Promise<void> {
  await client.request(`${repoPath(owner, name)}/issues/${number}/reactions`, { method: "POST", body: JSON.stringify({ content }) });
}

interface WorkflowDto { id: number; name: string; path: string; state: string; html_url: string }
export async function listWorkflows(client: GitHubClient, owner: string, name: string, page = 1, perPage = 50): Promise<Workflow[]> {
  const r = await client.request<{ workflows: WorkflowDto[] }>(`${repoPath(owner, name)}/actions/workflows?per_page=${perPage}&page=${page}`);
  return r.workflows.map((d) => ({ id: d.id, name: d.name, path: d.path, state: d.state, htmlUrl: d.html_url }));
}
interface RunDto { id: number; name: string | null; run_number: number; event: string; status: string; conclusion: string | null; head_branch: string | null; head_sha: string; actor: { login: string; avatar_url: string }; created_at: string; updated_at: string; html_url: string; workflow_id: number }
const mapRun = (d: RunDto): WorkflowRun => ({ id: d.id, name: d.name ?? "Run", runNumber: d.run_number, event: d.event, status: d.status, conclusion: d.conclusion, branch: d.head_branch ?? "", sha: d.head_sha, actorLogin: d.actor.login, actorAvatarUrl: d.actor.avatar_url, createdAt: d.created_at, updatedAt: d.updated_at, htmlUrl: d.html_url, workflowId: d.workflow_id });
export async function listWorkflowRuns(client: GitHubClient, owner: string, name: string, page = 1, perPage = 30): Promise<WorkflowRun[]> {
  const r = await client.request<{ workflow_runs: RunDto[] }>(`${repoPath(owner, name)}/actions/runs?per_page=${perPage}&page=${page}`);
  return r.workflow_runs.map(mapRun);
}
export async function getWorkflowRun(client: GitHubClient, owner: string, name: string, id: number): Promise<WorkflowRun> {
  return mapRun(await client.request<RunDto>(`${repoPath(owner, name)}/actions/runs/${id}`));
}
export async function listRunJobs(client: GitHubClient, owner: string, name: string, id: number, page = 1, perPage = 50): Promise<WorkflowJob[]> {
  const r = await client.request<{ jobs: { id: number; name: string; status: string; conclusion: string | null; started_at: string | null; completed_at: string | null; html_url: string; steps?: { name: string; status: string; conclusion: string | null; number: number }[] }[] }>(
    `${repoPath(owner, name)}/actions/runs/${id}/jobs?per_page=${perPage}&page=${page}`);
  return r.jobs.map((d) => ({ id: d.id, name: d.name, status: d.status, conclusion: d.conclusion, startedAt: d.started_at, completedAt: d.completed_at, htmlUrl: d.html_url, steps: d.steps ?? [] }));
}
export async function rerunWorkflowRun(client: GitHubClient, owner: string, name: string, id: number): Promise<void> {
  await client.request<void>(`${repoPath(owner, name)}/actions/runs/${id}/rerun`, { method: "POST" });
}
export async function cancelWorkflowRun(client: GitHubClient, owner: string, name: string, id: number): Promise<void> {
  await client.request<void>(`${repoPath(owner, name)}/actions/runs/${id}/cancel`, { method: "POST" });
}

export async function listStarred(client: GitHubClient, login: string, page = 1, perPage = 30): Promise<GitHubRepository[]> {
  return (await client.request<RepositoryDto[]>(`/users/${enc(login)}/starred?per_page=${perPage}&page=${page}`)).map(mapRepository);
}
export async function listOrganizations(client: GitHubClient, login: string, page = 1, perPage = 50): Promise<Organization[]> {
  const dtos = await client.request<{ id: number; login: string; avatar_url: string; description: string | null }[]>(`/users/${enc(login)}/orgs?per_page=${perPage}&page=${page}`);
  return dtos.map((d) => ({ id: d.id, login: d.login, avatarUrl: d.avatar_url, description: d.description, htmlUrl: `https://github.com/${d.login}` }));
}
export async function listOrgRepositories(client: GitHubClient, org: string, page = 1, perPage = 30): Promise<GitHubRepository[]> {
  return (await client.request<RepositoryDto[]>(`/orgs/${enc(org)}/repos?sort=updated&per_page=${perPage}&page=${page}`)).map(mapRepository);
}
interface GistDto { id: string; description: string | null; public: boolean; owner: { login: string; avatar_url: string }; files: Record<string, { filename: string; language: string | null; size: number; raw_url: string; content?: string }>; comments: number; created_at: string; updated_at: string; html_url: string }
const mapGist = (d: GistDto): Gist => ({ id: d.id, description: d.description, isPublic: d.public, ownerLogin: d.owner.login, ownerAvatarUrl: d.owner.avatar_url,
  files: Object.values(d.files).map((f) => ({ filename: f.filename, language: f.language, size: f.size, rawUrl: f.raw_url, content: f.content })),
  comments: d.comments, createdAt: d.created_at, updatedAt: d.updated_at, htmlUrl: d.html_url });
export async function listGists(client: GitHubClient, login: string, page = 1, perPage = 30): Promise<Gist[]> {
  return (await client.request<GistDto[]>(`/users/${enc(login)}/gists?per_page=${perPage}&page=${page}`)).map(mapGist);
}
export async function getGist(client: GitHubClient, id: string): Promise<Gist> {
  return mapGist(await client.request<GistDto>(`/gists/${enc(id)}`));
}
export async function createGist(client: GitHubClient, description: string, filename: string, content: string, isPublic: boolean): Promise<Gist> {
  const dto = await client.request<GistDto>("/gists", { method: "POST", body: JSON.stringify({ description, public: isPublic, files: { [filename]: { content } } }) });
  return mapGist(dto);
}

export async function searchIssues(client: GitHubClient, query: string, page = 1, perPage = 30): Promise<SearchIssueResult[]> {
  const r = await client.request<{ items: (IssueDto & { repository_url: string })[] }>(`/search/issues?q=${enc(query)}&per_page=${perPage}&page=${page}`);
  return r.items.map((d) => ({ id: d.id, number: d.number, title: d.title, state: d.state, isPullRequest: Boolean(d.pull_request),
    repoFullName: d.repository_url.replace("https://api.github.com/repos/", ""), authorLogin: d.user.login, comments: d.comments, updatedAt: d.updated_at, htmlUrl: d.html_url }));
}
export async function searchCode(client: GitHubClient, query: string, page = 1, perPage = 30): Promise<SearchCodeResult[]> {
  const r = await client.request<{ items: { name: string; path: string; sha: string; html_url: string; repository: { full_name: string } }[] }>(
    `/search/code?q=${enc(query)}&per_page=${perPage}&page=${page}`);
  return r.items.map((d) => ({ name: d.name, path: d.path, sha: d.sha, htmlUrl: d.html_url, repoFullName: d.repository.full_name }));
}
export async function searchTopics(client: GitHubClient, query: string, page = 1, perPage = 30): Promise<SearchTopicResult[]> {
  const r = await client.request<{ items: { name: string; display_name: string | null; short_description: string | null; created_by: string | null; featured: boolean }[] }>(
    `/search/topics?q=${enc(query)}&per_page=${perPage}&page=${page}`);
  return r.items.map((d) => ({ name: d.name, displayName: d.display_name, shortDescription: d.short_description, createdBy: d.created_by, featured: d.featured }));
}

export async function getRateLimit(client: GitHubClient): Promise<RateLimitInfo> {
  const r = await client.request<{ resources: Record<string, { limit: number; remaining: number; used: number; reset: number }> }>("/rate_limit");
  const core = r.resources.core ?? { limit: 0, remaining: 0, used: 0, reset: 0 };
  const search = r.resources.search ?? { limit: 0, remaining: 0, used: 0, reset: 0 };
  const graphql = r.resources.graphql ?? { limit: 0, remaining: 0, used: 0, reset: 0 };
  return { limit: core.limit, remaining: core.remaining, used: core.used, resetAt: new Date(core.reset * 1000).toISOString(),
    searchLimit: search.limit, searchRemaining: search.remaining, searchResetAt: new Date(search.reset * 1000).toISOString(),
    graphqlLimit: graphql.limit, graphqlRemaining: graphql.remaining };
}
export async function getCommunityProfile(client: GitHubClient, owner: string, name: string): Promise<CommunityProfile> {
  const d = await client.request<{ health_percentage: number; description: string | null; files: Record<string, unknown> }>(`${repoPath(owner, name)}/community/profile`);
  const f = d.files ?? {};
  return { healthPercentage: d.health_percentage, description: d.description, hasReadme: Boolean(f.readme), hasLicense: Boolean(f.license),
    hasCodeOfConduct: Boolean(f.code_of_conduct), hasContributing: Boolean(f.contributing), hasIssueTemplate: Boolean(f.issue_template), hasPullRequestTemplate: Boolean(f.pull_request_template) };
}
export async function getTraffic(client: GitHubClient, owner: string, name: string): Promise<TrafficInfo> {
  const [views, clones, paths, referrers] = await Promise.all([
    client.request<{ count: number; uniques: number }>(`${repoPath(owner, name)}/traffic/views`),
    client.request<{ count: number; uniques: number }>(`${repoPath(owner, name)}/traffic/clones`),
    client.request<{ path: string; title: string; count: number; uniques: number }[]>(`${repoPath(owner, name)}/traffic/popular/paths`),
    client.request<{ referrer: string; count: number; uniques: number }[]>(`${repoPath(owner, name)}/traffic/popular/referrers`),
  ]);
  return { viewsCount: views.count, viewsUniques: views.uniques, clonesCount: clones.count, clonesUniques: clones.uniques, topPaths: paths, topReferrers: referrers };
}
export async function getCommitActivity(client: GitHubClient, owner: string, name: string): Promise<CommitActivityWeek[]> {
  const r = await client.request<CommitActivityWeek[] | null>(`${repoPath(owner, name)}/stats/commit_activity`);
  return Array.isArray(r) ? r : [];
}

/** Discussions live in GraphQL only. Fine grained tokens may lack access; errors surface honestly. */
export async function listDiscussions(client: GitHubClient, owner: string, name: string): Promise<Discussion[]> {
  const query = `query($owner:String!,$name:String!){repository(owner:$owner,name:$name){discussions(first:30,orderBy:{field:UPDATED_AT,direction:DESC}){nodes{id number title body author{login avatarUrl} category{name} comments{totalCount} createdAt updatedAt url answer{ id }}}}}`;
  const r = await client.request<{ data?: { repository?: { discussions?: { nodes: { id: string; number: number; title: string; body: string; author: { login: string; avatarUrl: string } | null; category: { name: string }; comments: { totalCount: number }; createdAt: string; updatedAt: string; url: string; answer: unknown }[] } } }; errors?: { message: string }[] }>(
    "/graphql", { method: "POST", body: JSON.stringify({ query, variables: { owner, name } }) });
  if (r.errors?.length) throw new Error(r.errors[0]?.message ?? "Discussions unavailable.");
  const nodes = r.data?.repository?.discussions?.nodes ?? [];
  return nodes.map((d) => ({ id: d.id, number: d.number, title: d.title, body: d.body, authorLogin: d.author?.login ?? "ghost",
    authorAvatarUrl: d.author?.avatarUrl ?? "", category: d.category.name, comments: d.comments.totalCount,
    createdAt: d.createdAt, updatedAt: d.updatedAt, url: d.url, answered: Boolean(d.answer) }));
}

// ---- Activity feed ----

interface FeedEventDto {
  id: string;
  type: string | null;
  actor: { login: string; avatar_url: string };
  repo: { name: string };
  payload?: Record<string, unknown>;
  created_at: string | null;
}

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : {};
const asString = (value: unknown): string | null =>
  typeof value === "string" && value ? value : null;
const asNumber = (value: unknown): number | null =>
  typeof value === "number" ? value : null;
const firstLine = (value: string | null): string | null => {
  if (!value) return null;
  const newline = value.indexOf("\n");
  return newline === -1 ? value : value.slice(0, newline);
};

function mapFeedEvent(dto: FeedEventDto): FeedEvent {
  const payload = asRecord(dto.payload);
  const issue = asRecord(payload.issue);
  const pull = asRecord(payload.pull_request);
  const release = asRecord(payload.release);
  const forkee = asRecord(payload.forkee);
  const member = asRecord(payload.member);
  const comment = asRecord(payload.comment);
  const discussion = asRecord(payload.discussion);
  const commits = Array.isArray(payload.commits) ? payload.commits : [];
  const firstCommit = asRecord(commits[0]);
  const rawRef = asString(payload.ref);
  const ref = rawRef?.replace(/^refs\/(heads|tags)\//, "") ?? null;
  const [repoOwnerLogin = "", repoName = ""] = dto.repo.name.split("/");
  const commentBody = asString(comment.body);
  return {
    id: dto.id,
    type: dto.type ?? "UnknownEvent",
    actorLogin: dto.actor.login,
    actorAvatarUrl: dto.actor.avatar_url,
    repoFullName: dto.repo.name,
    repoOwnerLogin,
    repoName,
    createdAt: dto.created_at ?? new Date(0).toISOString(),
    action: asString(payload.action),
    ref,
    refType: asString(payload.ref_type),
    headSha: asString(payload.head) ?? asString(comment.commit_id),
    number:
      asNumber(issue.number) ?? asNumber(pull.number) ??
      asNumber(discussion.number) ?? asNumber(payload.number),
    title: asString(issue.title) ?? asString(pull.title) ?? asString(discussion.title),
    isPullRequest: Boolean(issue.pull_request) || dto.type === "PullRequestEvent" ||
      dto.type === "PullRequestReviewEvent" || dto.type === "PullRequestReviewCommentEvent",
    detail:
      firstLine(asString(firstCommit.message)) ??
      (commentBody ? commentBody.replace(/\s+/g, " ").slice(0, 140) : null) ??
      asString(payload.description),
    releaseId: asNumber(release.id),
    releaseTag: asString(release.tag_name) ?? asString(release.name),
    forkFullName: asString(forkee.full_name),
    targetLogin: asString(member.login),
    targetAvatarUrl: asString(member.avatar_url),
  };
}

async function listEvents(
  client: GitHubClient, path: string, page: number, perPage: number,
): Promise<FeedEvent[]> {
  const dtos = await client.request<FeedEventDto[]>(
    `${path}?per_page=${perPage}&page=${page}`,
  );
  return dtos.map(mapFeedEvent);
}

/**
 * Home feed: activity from people and repositories the user follows,
 * merged with the user's own activity so a quiet following list never
 * leaves the feed empty. Either source may fail on token scope; the
 * feed survives on the other and only errors when both do.
 */
export async function listFeedEvents(
  client: GitHubClient, login: string, page = 1, perPage = 30,
): Promise<FeedEvent[]> {
  const [received, own] = await Promise.allSettled([
    listEvents(client, `/users/${enc(login)}/received_events`, page, perPage),
    listEvents(client, `/users/${enc(login)}/events`, page, perPage),
  ]);
  if (received.status === "rejected" && own.status === "rejected") {
    throw received.reason;
  }
  const receivedEvents = received.status === "fulfilled" ? received.value : [];
  const ownEvents = own.status === "fulfilled" ? own.value : [];
  // Both event streams arrive newest first, so a two-pointer merge
  // replaces the concatenate, filter, and localeCompare sort. ISO
  // timestamps order correctly as plain strings.
  const seen = new Set<string>();
  const merged: FeedEvent[] = [];
  const push = (event: FeedEvent) => {
    if (seen.has(event.id)) return;
    seen.add(event.id);
    merged.push(event);
  };
  let i = 0;
  let j = 0;
  while (i < receivedEvents.length && j < ownEvents.length) {
    const a = receivedEvents[i] as FeedEvent;
    const b = ownEvents[j] as FeedEvent;
    if (a.createdAt >= b.createdAt) {
      push(a);
      i++;
    } else {
      push(b);
      j++;
    }
  }
  while (i < receivedEvents.length) push(receivedEvents[i++] as FeedEvent);
  while (j < ownEvents.length) push(ownEvents[j++] as FeedEvent);
  return merged;
}

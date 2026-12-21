export interface GitHubUser {
  id: number;
  login: string;
  name: string | null;
  avatarUrl: string;
  bio: string | null;
  company: string | null;
  location: string | null;
  blog: string | null;
  publicRepos: number;
  followers: number;
  following: number;
  createdAt: string;
}

export interface GitHubPerson {
  id: number;
  login: string;
  avatarUrl: string;
  htmlUrl: string;
}

export interface GitHubRepository {
  id: number;
  name: string;
  fullName: string;
  description: string | null;
  language: string | null;
  stars: number;
  forks: number;
  openIssues: number;
  isPrivate: boolean;
  isFork: boolean;
  updatedAt: string;
  htmlUrl: string;
  ownerLogin: string;
  ownerAvatarUrl: string;
}

export interface RepositoryDetail extends GitHubRepository {
  topics: string[];
  license: string | null;
  defaultBranch: string;
  watchers: number;
  sizeKb: number;
  homepage: string | null;
  createdAt: string;
  pushedAt: string;
  archived: boolean;
}

export interface RepoContentEntry {
  name: string;
  path: string;
  type: "file" | "dir" | "symlink" | "submodule";
  size: number;
  sha: string;
  downloadUrl: string | null;
}

export interface FileContent {
  name: string;
  path: string;
  size: number;
  sha: string;
  text: string | null;
  isBinary: boolean;
  downloadUrl: string | null;
  htmlUrl: string;
}

export interface Label {
  name: string;
  color: string;
}

export interface Issue {
  id: number;
  number: number;
  title: string;
  body: string | null;
  state: "open" | "closed";
  authorLogin: string;
  authorAvatarUrl: string;
  labels: Label[];
  comments: number;
  createdAt: string;
  updatedAt: string;
  htmlUrl: string;
  isPullRequest: boolean;
  assignees?: string[];
  milestone?: Milestone | null;
  reactions?: ReactionSummary | null;
}

export interface IssueComment {
  id: number;
  authorLogin: string;
  authorAvatarUrl: string;
  body: string;
  createdAt: string;
  htmlUrl: string;
}

export interface PullRequest {
  id: number;
  number: number;
  title: string;
  body: string | null;
  state: "open" | "closed";
  merged: boolean;
  draft: boolean;
  authorLogin: string;
  authorAvatarUrl: string;
  labels: Label[];
  comments: number;
  commits: number;
  changedFiles: number;
  additions: number;
  deletions: number;
  headRef: string;
  baseRef: string;
  mergeable: boolean | null;
  createdAt: string;
  updatedAt: string;
  htmlUrl: string;
  assignees?: string[];
  requestedReviewers?: string[];
  milestone?: Milestone | null;
  reactions?: ReactionSummary | null;
}

export interface CheckRun {
  name: string;
  status: string;
  conclusion: string | null;
}

export interface Release {
  id: number;
  tag: string;
  name: string;
  body: string | null;
  prerelease: boolean;
  draft: boolean;
  authorLogin: string;
  authorAvatarUrl: string;
  publishedAt: string | null;
  htmlUrl: string;
  assets: { name: string; size: number; downloads: number; downloadUrl?: string; contentType?: string; createdAt?: string }[];
  createdAt?: string;
}

export interface Contributor {
  login: string;
  avatarUrl: string;
  contributions: number;
  htmlUrl: string;
}

export interface CommitSummary {
  sha: string;
  message: string;
  authorLogin: string | null;
  authorAvatarUrl: string | null;
  authorName: string;
  date: string;
  committerLogin: string | null;
  committerAvatarUrl: string | null;
  committerName: string;
  committerDate: string;
  verified: boolean;
  parents: string[];
  htmlUrl: string;
}

export interface CommitIdentity {
  name: string;
  login: string | null;
  avatarUrl: string | null;
  date: string;
}

export type CommitFileStatus =
  | "added"
  | "modified"
  | "removed"
  | "renamed"
  | "copied"
  | "changed"
  | "unchanged";

export interface CommitFile {
  filename: string;
  status: CommitFileStatus;
  additions: number;
  deletions: number;
  changes: number;
  patch?: string;
  previousFilename?: string;
  blobUrl: string | null;
}

export interface CommitDetail extends CommitSummary {
  author: CommitIdentity;
  committer: CommitIdentity;
  stats: { additions: number; deletions: number; total: number };
  files: CommitFile[];
  filesTruncated: boolean;
}

export interface Branch {
  name: string;
  sha: string;
  isDefault: boolean;
  protected: boolean;
}

export interface Tag {
  name: string;
  sha: string;
}

export interface LanguageSlice {
  name: string;
  bytes: number;
  percent: number;
}

export interface NotificationItem {
  id: string;
  unread: boolean;
  reason: string;
  updatedAt: string;
  title: string;
  subjectType: string;
  subjectUrl: string | null;
  repoFullName: string;
  repoOwnerLogin: string;
  repoName: string;
}

export interface NotificationsPage {
  items: NotificationItem[];
  pollIntervalSeconds: number | null;
}

export interface Milestone { number: number; title: string; state: string; openIssues: number; closedIssues: number; dueOn: string | null }
export interface ReactionSummary { total: number; plusOne: number; minusOne: number; laugh: number; hooray: number; confused: number; heart: number; rocket: number; eyes: number }
export interface Workflow { id: number; name: string; path: string; state: string; htmlUrl: string }
export interface WorkflowRun { id: number; name: string; runNumber: number; event: string; status: string; conclusion: string | null; branch: string; sha: string; actorLogin: string; actorAvatarUrl: string; createdAt: string; updatedAt: string; htmlUrl: string; workflowId: number }
export interface WorkflowJob { id: number; name: string; status: string; conclusion: string | null; startedAt: string | null; completedAt: string | null; htmlUrl: string; steps: { name: string; status: string; conclusion: string | null; number: number }[] }
export interface GistFile { filename: string; language: string | null; size: number; rawUrl: string; content?: string }
export interface Gist { id: string; description: string | null; isPublic: boolean; ownerLogin: string; ownerAvatarUrl: string; files: GistFile[]; comments: number; createdAt: string; updatedAt: string; htmlUrl: string }
export interface Organization { id: number; login: string; avatarUrl: string; description: string | null; htmlUrl: string }
export interface Discussion { id: string; number: number; title: string; body: string; authorLogin: string; authorAvatarUrl: string; category: string; comments: number; createdAt: string; updatedAt: string; url: string; answered: boolean }
export interface SearchIssueResult { id: number; number: number; title: string; state: string; isPullRequest: boolean; repoFullName: string; authorLogin: string; comments: number; updatedAt: string; htmlUrl: string }
export interface SearchCodeResult { name: string; path: string; repoFullName: string; htmlUrl: string; sha: string }
export interface SearchTopicResult { name: string; displayName: string | null; shortDescription: string | null; createdBy: string | null; featured: boolean }
export interface PullReview { id: number; authorLogin: string; authorAvatarUrl: string; state: string; body: string | null; submittedAt: string | null; htmlUrl: string }
export interface CompareResult { status: string; aheadBy: number; behindBy: number; totalCommits: number; commits: CommitSummary[]; files: CommitFile[]; htmlUrl: string }
export interface RateLimitInfo { limit: number; remaining: number; used: number; resetAt: string; searchLimit: number; searchRemaining: number; searchResetAt: string; graphqlLimit: number; graphqlRemaining: number }
export interface CommunityProfile { healthPercentage: number; description: string | null; hasReadme: boolean; hasLicense: boolean; hasCodeOfConduct: boolean; hasContributing: boolean; hasIssueTemplate: boolean; hasPullRequestTemplate: boolean }
export interface TrafficInfo { viewsCount: number; viewsUniques: number; clonesCount: number; clonesUniques: number; topPaths: { path: string; title: string; count: number; uniques: number }[]; topReferrers: { referrer: string; count: number; uniques: number }[] }
export interface CommitActivityWeek { week: number; total: number; days: number[] }

export interface FeedEvent {
  id: string;
  type: string;
  actorLogin: string;
  actorAvatarUrl: string;
  repoFullName: string;
  repoOwnerLogin: string;
  repoName: string;
  createdAt: string;
  action: string | null;
  ref: string | null;
  refType: string | null;
  headSha: string | null;
  number: number | null;
  title: string | null;
  isPullRequest: boolean;
  detail: string | null;
  releaseId: number | null;
  releaseTag: string | null;
  forkFullName: string | null;
  targetLogin: string | null;
  targetAvatarUrl: string | null;
}

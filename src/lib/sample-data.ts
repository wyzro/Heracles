import type { GitHubPerson, GitHubRepository, GitHubUser } from "@/github/types";

/**
 * Sample data for preview mode only. Every value here is fictional and
 * labeled as sample so it can never be mistaken for a real account.
 */

export const sampleUser: GitHubUser = {
  id: -1,
  login: "sample-wyzro",
  name: "Wyzro (sample)",
  avatarUrl: "",
  bio: "Building in public.",
  company: null,
  location: "Sample City",
  blog: null,
  publicRepos: 6,
  followers: 128,
  following: 96,
  createdAt: "2024-01-15T00:00:00Z",
};

function person(id: number, login: string): GitHubPerson {
  return { id, login, avatarUrl: "", htmlUrl: `https://github.com/${login}` };
}

export const sampleFollowers: GitHubPerson[] = [
  person(-11, "sample-ada"),
  person(-12, "sample-linus"),
  person(-13, "sample-grace"),
  person(-14, "sample-ken"),
  person(-15, "sample-margaret"),
  person(-16, "sample-dennis"),
];

export const sampleFollowing: GitHubPerson[] = [
  person(-11, "sample-ada"),
  person(-13, "sample-grace"),
  person(-15, "sample-margaret"),
  person(-17, "sample-radia"),
  person(-18, "sample-edsger"),
];

function repo(partial: Partial<GitHubRepository> & Pick<GitHubRepository, "id" | "name">): GitHubRepository {
  return {
    fullName: `sample-wyzro/${partial.name}`,
    description: null,
    language: null,
    stars: 0,
    forks: 0,
    openIssues: 0,
    isPrivate: false,
    isFork: false,
    updatedAt: "2026-12-18T10:00:00Z",
    htmlUrl: `https://github.com/sample-wyzro/${partial.name}`,
    ownerLogin: "sample-wyzro",
    ownerAvatarUrl: "",
    ...partial,
  };
}

export const sampleRepositories: GitHubRepository[] = [
  repo({
    id: -21,
    name: "heracles-sample",
    description: "A GitHub client for Android and iOS.",
    language: "TypeScript",
    stars: 42,
    forks: 5,
    openIssues: 3,
    updatedAt: "2026-12-20T14:30:00Z",
  }),
  repo({
    id: -22,
    name: "sample-api",
    description: "Typed API toolkit.",
    language: "Rust",
    stars: 318,
    forks: 27,
    openIssues: 9,
    updatedAt: "2026-12-19T08:12:00Z",
  }),
  repo({
    id: -23,
    name: "sample-notes",
    description: null,
    language: null,
    stars: 2,
    forks: 0,
    isPrivate: true,
    updatedAt: "2026-12-12T19:45:00Z",
  }),
  repo({
    id: -24,
    name: "sample-ui-kit",
    description: "Design system and components.",
    language: "TypeScript",
    stars: 96,
    forks: 11,
    openIssues: 1,
    updatedAt: "2026-12-08T11:20:00Z",
  }),
  repo({
    id: -25,
    name: "sample-cli",
    description: "Command line companion.",
    language: "Go",
    stars: 57,
    forks: 4,
    updatedAt: "2026-11-30T16:05:00Z",
  }),
];

import type {
  Branch, CheckRun, CommitDetail, CommitSummary, Contributor, FileContent, Issue, IssueComment,
  LanguageSlice, NotificationItem, PullRequest, Release, RepoContentEntry,
  RepositoryDetail, Tag,
} from "@/github/types";

export const sampleRepositoryDetail: RepositoryDetail = {
  ...(sampleRepositories[0] as GitHubRepository),
  name: "heracles-sample",
  description: "A GitHub client for Android and iOS.",
  stars: 1284, forks: 96, openIssues: 12, watchers: 48,
  topics: ["github-client", "react-native", "typescript"],
  license: "MIT", defaultBranch: "main", sizeKb: 4820,
  homepage: "https://example.com/heracles",
  createdAt: "2026-11-02T09:00:00Z", pushedAt: "2026-12-20T14:30:00Z", archived: false,
};

export const sampleReadme = `# Heracles

GitHub, in your pocket.

A GitHub client for Android and iOS with floating glass
controls, light and dark modes, and calm grouped lists.

## Why

- Your token, your device. No backend, no analytics.
- Dual token model: fine grained primary, classic for the inbox.
- Inspection first: code, commits, branches, languages.

## Quick start

\`\`\`bash
npm install
npx expo start
\`\`\`

> The labor is the network.

| Surface | Material |
| --- | --- |
| Navigation | Floating glass |
| Lists | Grouped panels |
| Modes | Light and dark |

- [x] Repository detail
- [x] Notifications inbox
- [ ] Push relay, by design never

Read the [documentation](https://example.com/docs) for token setup.
`;

export const sampleContents: RepoContentEntry[] = [
  { name: "src", path: "src", type: "dir", size: 0, sha: "a1", downloadUrl: null },
  { name: "app", path: "app", type: "dir", size: 0, sha: "a2", downloadUrl: null },
  { name: "assets", path: "assets", type: "dir", size: 0, sha: "a3", downloadUrl: null },
  { name: "README.md", path: "README.md", type: "file", size: 2841, sha: "b1", downloadUrl: null },
  { name: "package.json", path: "package.json", type: "file", size: 1120, sha: "b2", downloadUrl: null },
  { name: "tsconfig.json", path: "tsconfig.json", type: "file", size: 342, sha: "b3", downloadUrl: null },
  { name: "LICENSE", path: "LICENSE", type: "file", size: 1098, sha: "b4", downloadUrl: null },
];

export const sampleFile: FileContent = {
  name: "client.ts", path: "src/github/client.ts", size: 4210, sha: "c1",
  isBinary: false, downloadUrl: null, htmlUrl: "https://github.com/sample-wyzro/heracles-sample",
  text: `import { GitHubApiError } from "./errors";

const API_BASE = "https://api.github.com";

/**
 * Typed GitHub client. The token only ever
 * travels to api.github.com.
 */
export class GitHubClient {
  private readonly token: string;

  constructor(token: string) {
    this.token = token;
  }

  async getUser(login: string) {
    const response = await fetch(
      \`\${API_BASE}/users/\${login}\`,
      { headers: this.headers() },
    );
    if (!response.ok) {
      throw new GitHubApiError(response.status);
    }
    return response.json();
  }

  private headers() {
    return {
      Accept: "application/vnd.github+json",
      Authorization: \`Bearer \${this.token}\`,
    };
  }
}
`,
};

const sampleLabel = (name: string, color: string) => ({ name, color });

export const sampleIssues: Issue[] = [
  { id: -31, number: 42, title: "Inbox badge does not clear after mark all read", body: "After tapping **Mark all read**, the tab badge stays until the next poll.\n\nExpected: badge clears immediately, optimistic update.", state: "open", authorLogin: "sample-ada", authorAvatarUrl: "", labels: [sampleLabel("bug", "d73a4a"), sampleLabel("inbox", "0e8a16")], comments: 4, createdAt: "2026-12-19T08:00:00Z", updatedAt: "2026-12-20T12:00:00Z", htmlUrl: "https://github.com/sample-wyzro/heracles-sample/issues/42", isPullRequest: false, assignees: ["sample-wyzro"], milestone: { number: 3, title: "v0.4 complete GitHub", state: "open", openIssues: 4, closedIssues: 11, dueOn: null }, reactions: { total: 9, plusOne: 5, minusOne: 0, laugh: 0, hooray: 1, confused: 0, heart: 3, rocket: 0, eyes: 0 } },
  { id: -32, number: 41, title: "Add wrap toggle to code viewer", body: "Long lines in minified files force horizontal scrolling. A wrap toggle in the toolbar would help on small screens.", state: "open", authorLogin: "sample-grace", authorAvatarUrl: "", labels: [sampleLabel("enhancement", "a2eeef")], comments: 2, createdAt: "2026-12-18T10:30:00Z", updatedAt: "2026-12-19T16:00:00Z", htmlUrl: "https://github.com/sample-wyzro/heracles-sample/issues/41", isPullRequest: false },
  { id: -33, number: 38, title: "Tab bar flickers on Android 12", body: "Fixed in the latest build.", state: "closed", authorLogin: "sample-linus", authorAvatarUrl: "", labels: [sampleLabel("bug", "d73a4a"), sampleLabel("android", "5319e7")], comments: 7, createdAt: "2026-12-12T09:00:00Z", updatedAt: "2026-12-15T11:00:00Z", htmlUrl: "https://github.com/sample-wyzro/heracles-sample/issues/38", isPullRequest: false },
];

export const sampleComments: IssueComment[] = [
  { id: -41, authorLogin: "sample-grace", authorAvatarUrl: "", body: "Reproduced on iOS. The badge count comes from the query cache, so the optimistic update needs to write there too.", createdAt: "2026-12-19T09:12:00Z", htmlUrl: "https://github.com/sample-wyzro/heracles-sample/issues/42" },
  { id: -42, authorLogin: "sample-wyzro", authorAvatarUrl: "", body: "Good catch. Fix is in `fix/inbox-badge`, clearing the cache on mutate and rolling back on error.", createdAt: "2026-12-20T12:00:00Z", htmlUrl: "https://github.com/sample-wyzro/heracles-sample/issues/42" },
];

export const samplePulls: PullRequest[] = [
  { id: -51, number: 57, title: "feat: repository inspection with languages and commits", body: "Adds the inspection surface: language breakdown bar, commit history, branches and tags.\n\n- Languages grouped with percentages\n- Commits with author and relative time", state: "open", merged: false, draft: false, authorLogin: "sample-wyzro", authorAvatarUrl: "", labels: [sampleLabel("feature", "0e8a16")], comments: 3, commits: 6, changedFiles: 14, additions: 842, deletions: 96, headRef: "feat/inspection", baseRef: "main", mergeable: true, assignees: ["sample-wyzro"], requestedReviewers: ["sample-grace"], reactions: { total: 6, plusOne: 4, minusOne: 0, laugh: 0, hooray: 0, confused: 0, heart: 2, rocket: 0, eyes: 0 }, createdAt: "2026-12-20T07:00:00Z", updatedAt: "2026-12-20T15:00:00Z", htmlUrl: "https://github.com/sample-wyzro/heracles-sample/pull/57" },
  { id: -52, number: 55, title: "fix: inbox badge optimistic clear", body: "Badge clears on mutate, rolls back on error.", state: "closed", merged: true, draft: false, authorLogin: "sample-ada", authorAvatarUrl: "", labels: [], comments: 1, commits: 2, changedFiles: 3, additions: 48, deletions: 12, headRef: "fix/inbox-badge", baseRef: "main", mergeable: null, createdAt: "2026-12-19T13:00:00Z", updatedAt: "2026-12-19T18:00:00Z", htmlUrl: "https://github.com/sample-wyzro/heracles-sample/pull/55" },
];

export const sampleChecks: CheckRun[] = [
  { name: "Typecheck", status: "completed", conclusion: "success" },
  { name: "Web export", status: "completed", conclusion: "success" },
  { name: "Android build", status: "in_progress", conclusion: null },
];

export const sampleReleases: Release[] = [
  { id: -61, tag: "v0.2.0", name: "v0.2.0", body: "## Highlights\n\n- Repository detail with README and file browser\n- Notifications inbox with badge\n- Inspection: languages, commits, branches", prerelease: false, draft: false, authorLogin: "sample-wyzro", authorAvatarUrl: "", publishedAt: "2026-12-20T10:00:00Z", htmlUrl: "https://github.com/sample-wyzro/heracles-sample/releases", assets: [{ name: "heracles-android.apk", size: 18400000, downloads: 312, downloadUrl: "https://github.com/sample-wyzro/heracles-sample/releases", contentType: "application/vnd.android.package-archive" }, { name: "checksums.txt", size: 240, downloads: 58, downloadUrl: "https://github.com/sample-wyzro/heracles-sample/releases" }] },
  { id: -62, tag: "v0.1.0", name: "First labor", body: "Dual token sign in, profile, repositories, people, search.", prerelease: false, draft: false, authorLogin: "sample-wyzro", authorAvatarUrl: "", publishedAt: "2026-12-14T10:00:00Z", htmlUrl: "https://github.com/sample-wyzro/heracles-sample/releases", assets: [] },
];

export const sampleContributors: Contributor[] = [
  { login: "sample-wyzro", avatarUrl: "", contributions: 214, htmlUrl: "https://github.com/sample-wyzro" },
  { login: "sample-ada", avatarUrl: "", contributions: 47, htmlUrl: "https://github.com/sample-ada" },
  { login: "sample-grace", avatarUrl: "", contributions: 31, htmlUrl: "https://github.com/sample-grace" },
  { login: "sample-linus", avatarUrl: "", contributions: 18, htmlUrl: "https://github.com/sample-linus" },
];

function sampleCommit(
  partial: Pick<CommitSummary, "sha" | "message" | "authorLogin" | "authorName" | "date">
    & Partial<CommitSummary>,
): CommitSummary {
  return {
    authorAvatarUrl: "",
    committerLogin: partial.authorLogin,
    committerAvatarUrl: "",
    committerName: partial.authorName,
    committerDate: partial.date,
    verified: false,
    parents: [],
    htmlUrl: `https://github.com/sample-wyzro/heracles-sample/commit/${partial.sha}`,
    ...partial,
  };
}

export const sampleCommits: CommitSummary[] = [
  sampleCommit({
    sha: "9f3a1c2e4b5d6a7f8091a2b3c4d5e6f708192a3b",
    message: "feat: commit detail with per file diffs\n\nFull message, parents, stats, and a diff for every changed file.\nCopy the SHA or open the commit in the browser.",
    authorLogin: "sample-wyzro", authorName: "Wyzro", date: "2026-12-20T14:30:00Z",
    verified: true,
    parents: ["7b2e8d1a0c9f8e7d6c5b4a39281706f5e4d3c2b1"],
  }),
  sampleCommit({
    sha: "7b2e8d1a0c9f8e7d6c5b4a39281706f5e4d3c2b1",
    message: "feat: repository inspection surface\n\nLanguages, commits, branches, tags.",
    authorLogin: "sample-wyzro", authorName: "Wyzro", date: "2026-12-20T11:12:00Z",
    verified: true,
    parents: ["5a1f0e9d8c7b6a59483726150f4e3d2c1b0a9988"],
  }),
  sampleCommit({
    sha: "5a1f0e9d8c7b6a59483726150f4e3d2c1b0a9988",
    message: "fix: inbox badge optimistic clear",
    authorLogin: "sample-ada", authorName: "Ada", date: "2026-12-19T18:04:00Z",
    committerLogin: "sample-wyzro", committerName: "Wyzro",
    committerDate: "2026-12-19T18:20:00Z",
    parents: ["3c9d8e7f6a5b4c39281706f5e4d3c2b1a09f8e7d"],
  }),
  sampleCommit({
    sha: "3c9d8e7f6a5b4c39281706f5e4d3c2b1a09f8e7d",
    message: "feat: dual token sign in with secure storage",
    authorLogin: "sample-grace", authorName: "Grace", date: "2026-12-18T16:40:00Z",
    verified: true,
    parents: ["1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d"],
  }),
  sampleCommit({
    sha: "1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d",
    message: "Merge pull request #55 from sample-ada/fix/inbox-badge",
    authorLogin: "sample-wyzro", authorName: "Wyzro", date: "2026-12-17T09:05:00Z",
    parents: [
      "0f1e2d3c4b5a69788796a5b4c3d2e1f001122334",
      "5a1f0e9d8c7b6a59483726150f4e3d2c1b0a9988",
    ],
  }),
  sampleCommit({
    sha: "0f1e2d3c4b5a69788796a5b4c3d2e1f001122334",
    message: "chore: sample history begins",
    authorLogin: null, authorName: "Sample Bot", date: "2026-12-16T08:00:00Z",
    committerLogin: null, committerName: "Sample Bot",
  }),
];

export const sampleCommitDetail: CommitDetail = {
  ...(sampleCommits[0] as CommitSummary),
  author: {
    name: "Wyzro", login: "sample-wyzro", avatarUrl: "",
    date: "2026-12-20T14:30:00Z",
  },
  committer: {
    name: "Wyzro", login: "sample-wyzro", avatarUrl: "",
    date: "2026-12-20T14:30:00Z",
  },
  stats: { additions: 96, deletions: 31, total: 127 },
  filesTruncated: false,
  files: [
    {
      filename: "src/github/api.ts", status: "modified",
      additions: 48, deletions: 6, changes: 54, blobUrl: null,
      patch: [
        "@@ -240,6 +240,54 @@ export async function listContributors(",
        " export async function listCommits(client, owner, name) {",
        "   const dtos = await client.request(path);",
        "   return dtos.map(mapCommit);",
        " }",
        "+",
        "+export async function getCommit(client, owner, name, sha) {",
        "+  const dto = await client.request(commitPath(owner, name, sha));",
        "+  const files = (dto.files ?? []).map(mapCommitFile);",
        "+  return { ...mapCommit(dto), files };",
        "+}",
      ].join("\n"),
    },
    {
      filename: "app/repo/[owner]/[name]/commit/[sha].tsx", status: "added",
      additions: 42, deletions: 0, changes: 42, blobUrl: null,
      patch: [
        "@@ -0,0 +1,42 @@",
        "+import { Text, View } from \"react-native\";",
        "+",
        "+export default function CommitScreen() {",
        "+  const commit = useCommit(owner, name, sha);",
        "+  return (",
        "+    <DetailScaffold title=\"Commit\">",
        "+      <Text>{commit.data?.message}</Text>",
        "+    </DetailScaffold>",
        "+  );",
        "+}",
      ].join("\n"),
    },
    {
      filename: "src/design/diff-view.tsx", status: "renamed",
      previousFilename: "src/design/patch-view.tsx",
      additions: 4, deletions: 4, changes: 8, blobUrl: null,
      patch: [
        "@@ -1,4 +1,4 @@",
        "-export function PatchView({ file }) {",
        "+export function DiffFileView({ file }) {",
        "   const lines = file.patch?.split(\"\\n\") ?? [];",
        "   return lines.map(renderLine);",
        " }",
      ].join("\n"),
    },
    {
      filename: "src/lib/legacy-commits.ts", status: "removed",
      additions: 0, deletions: 21, changes: 21, blobUrl: null,
      patch: [
        "@@ -1,21 +0,0 @@",
        "-export function openCommitOnWeb(sha: string) {",
        "-  return `https://example.com/commit/${sha}`;",
        "-}",
      ].join("\n"),
    },
    {
      filename: "assets/app-icon.png", status: "modified",
      additions: 2, deletions: 0, changes: 2, blobUrl: null,
    },
  ],
};

export const sampleBranches: Branch[] = [
  { name: "main", sha: "9f3a1c2e4b5d6a7f8091a2b3c4d5e6f708192a3b", isDefault: true, protected: true },
  { name: "feat/inspection", sha: "7b2e8d1a0c9f8e7d6c5b4a39281706f5e4d3c2b1", isDefault: false, protected: false },
  { name: "fix/inbox-badge", sha: "5a1f0e9d8c7b6a59483726150f4e3d2c1b0a9988", isDefault: false, protected: false },
];

export const sampleTags: Tag[] = [
  { name: "v0.2.0", sha: "9f3a1c2e4b5d6a7f8091a2b3c4d5e6f708192a3b" },
  { name: "v0.1.0", sha: "3c9d8e7f6a5b4c39281706f5e4d3c2b1a09f8e7d" },
];

export const sampleLanguages: LanguageSlice[] = [
  { name: "TypeScript", bytes: 412000, percent: 78.4 },
  { name: "JavaScript", bytes: 68000, percent: 12.9 },
  { name: "CSS", bytes: 31000, percent: 5.9 },
  { name: "Shell", bytes: 14700, percent: 2.8 },
];

export const sampleNotifications: NotificationItem[] = [
  { id: "sample-1", unread: true, reason: "mention", updatedAt: "2026-12-20T15:20:00Z", title: "Inbox badge does not clear after mark all read", subjectType: "Issue", subjectUrl: "https://api.github.com/repos/sample-wyzro/heracles-sample/issues/42", repoFullName: "sample-wyzro/heracles-sample", repoOwnerLogin: "sample-wyzro", repoName: "heracles-sample" },
  { id: "sample-2", unread: true, reason: "review_requested", updatedAt: "2026-12-20T13:05:00Z", title: "feat: repository inspection with languages and commits", subjectType: "PullRequest", subjectUrl: "https://api.github.com/repos/sample-wyzro/heracles-sample/pulls/57", repoFullName: "sample-wyzro/heracles-sample", repoOwnerLogin: "sample-wyzro", repoName: "heracles-sample" },
  { id: "sample-3", unread: false, reason: "subscribed", updatedAt: "2026-12-19T09:40:00Z", title: "v0.2.0", subjectType: "Release", subjectUrl: "https://api.github.com/repos/sample-wyzro/heracles-sample/releases/1", repoFullName: "sample-wyzro/heracles-sample", repoOwnerLogin: "sample-wyzro", repoName: "heracles-sample" },
  { id: "sample-4", unread: true, reason: "comment", updatedAt: "2026-12-18T17:22:00Z", title: "Add wrap toggle to code viewer", subjectType: "Issue", subjectUrl: "https://api.github.com/repos/sample-wyzro/sample-ui-kit/issues/41", repoFullName: "sample-wyzro/sample-ui-kit", repoOwnerLogin: "sample-wyzro", repoName: "sample-ui-kit" },
];

export const sampleOtherUser = {
  ...sampleUser,
  id: -71, login: "sample-ada", name: "Ada Lovelace (sample)",
  bio: "Builder of engines and interfaces.",
  location: "London", publicRepos: 34, followers: 8214, following: 212,
};

import type { Workflow, WorkflowRun, WorkflowJob, Gist, Organization, Discussion, Milestone, PullReview, RateLimitInfo, CommunityProfile, TrafficInfo } from "@/github/types";
export const sampleWorkflows: Workflow[] = [
  { id: -81, name: "CI", path: ".github/workflows/ci.yml", state: "active", htmlUrl: "https://github.com/sample-wyzro/heracles-sample/actions" },
  { id: -82, name: "Release", path: ".github/workflows/release.yml", state: "active", htmlUrl: "https://github.com/sample-wyzro/heracles-sample/actions" },
];
export const sampleRuns: WorkflowRun[] = [
  { id: -91, name: "CI", runNumber: 128, event: "push", status: "completed", conclusion: "success", branch: "main", sha: "9f3a1c2e4b5d6a7f8091a2b3c4d5e6f708192a3b", actorLogin: "sample-wyzro", actorAvatarUrl: "", createdAt: "2026-12-20T14:00:00Z", updatedAt: "2026-12-20T14:06:00Z", htmlUrl: "https://github.com/sample-wyzro/heracles-sample/actions", workflowId: -81 },
  { id: -92, name: "CI", runNumber: 127, event: "pull_request", status: "in_progress", conclusion: null, branch: "feat/inspection", sha: "7b2e8d1a0c9f8e7d6c5b4a39281706f5e4d3c2b1", actorLogin: "sample-ada", actorAvatarUrl: "", createdAt: "2026-12-20T15:00:00Z", updatedAt: "2026-12-20T15:02:00Z", htmlUrl: "https://github.com/sample-wyzro/heracles-sample/actions", workflowId: -81 },
  { id: -93, name: "Release", runNumber: 12, event: "workflow_dispatch", status: "completed", conclusion: "failure", branch: "main", sha: "3c9d8e7f6a5b4c39281706f5e4d3c2b1a09f8e7d", actorLogin: "sample-wyzro", actorAvatarUrl: "", createdAt: "2026-12-19T10:00:00Z", updatedAt: "2026-12-19T10:09:00Z", htmlUrl: "https://github.com/sample-wyzro/heracles-sample/actions", workflowId: -82 },
];
export const sampleJobs: WorkflowJob[] = [
  { id: -101, name: "build", status: "completed", conclusion: "success", startedAt: "2026-12-20T14:00:10Z", completedAt: "2026-12-20T14:05:40Z", htmlUrl: "https://github.com/sample-wyzro/heracles-sample/actions", steps: [
    { name: "Set up job", status: "completed", conclusion: "success", number: 1 },
    { name: "Install dependencies", status: "completed", conclusion: "success", number: 2 },
    { name: "Typecheck", status: "completed", conclusion: "success", number: 3 },
    { name: "Build", status: "completed", conclusion: "success", number: 4 },
  ] },
];
export const sampleGists: Gist[] = [
  { id: "samplegist1", description: "Token checklist", isPublic: true, ownerLogin: "sample-wyzro", ownerAvatarUrl: "", files: [{ filename: "checklist.md", language: "Markdown", size: 420, rawUrl: "", content: "# Checklist\n\n- Metadata read\n- Contents read\n" }], comments: 2, createdAt: "2026-12-18T09:00:00Z", updatedAt: "2026-12-19T09:00:00Z", htmlUrl: "https://gist.github.com/samplegist1" },
  { id: "samplegist2", description: null, isPublic: false, ownerLogin: "sample-wyzro", ownerAvatarUrl: "", files: [{ filename: "notes.txt", language: "Text", size: 120, rawUrl: "", content: "private notes" }], comments: 0, createdAt: "2026-12-17T09:00:00Z", updatedAt: "2026-12-17T09:00:00Z", htmlUrl: "https://gist.github.com/samplegist2" },
];
export const sampleOrganizations: Organization[] = [
  { id: -111, login: "sample-labs", avatarUrl: "", description: "Sample organization", htmlUrl: "https://github.com/sample-labs" },
  { id: -112, login: "sample-tools", avatarUrl: "", description: null, htmlUrl: "https://github.com/sample-tools" },
];
export const sampleDiscussions: Discussion[] = [
  { id: "sample-d1", number: 7, title: "Roadmap for the next release", body: "What should land first: actions, gists, or insights?", authorLogin: "sample-wyzro", authorAvatarUrl: "", category: "Announcements", comments: 12, createdAt: "2026-12-18T08:00:00Z", updatedAt: "2026-12-20T08:00:00Z", url: "https://github.com/sample-wyzro/heracles-sample/discussions/7", answered: false },
  { id: "sample-d2", number: 6, title: "How do tokens work?", body: "Plain language explanation thread.", authorLogin: "sample-ada", authorAvatarUrl: "", category: "Q&A", comments: 5, createdAt: "2026-12-17T08:00:00Z", updatedAt: "2026-12-19T08:00:00Z", url: "https://github.com/sample-wyzro/heracles-sample/discussions/6", answered: true },
];
export const sampleMilestones: Milestone[] = [
  { number: 3, title: "v0.4 complete GitHub", state: "open", openIssues: 4, closedIssues: 11, dueOn: "2026-12-28T00:00:00Z" },
  { number: 2, title: "v0.3 polish", state: "closed", openIssues: 0, closedIssues: 9, dueOn: null },
];
export const sampleReviews: PullReview[] = [
  { id: -121, authorLogin: "sample-grace", authorAvatarUrl: "", state: "APPROVED", body: "Clean. Ship it.", submittedAt: "2026-12-20T12:00:00Z", htmlUrl: "https://github.com/sample-wyzro/heracles-sample/pull/57" },
  { id: -122, authorLogin: "sample-linus", authorAvatarUrl: "", state: "COMMENTED", body: "One naming nit inline.", submittedAt: "2026-12-20T11:00:00Z", htmlUrl: "https://github.com/sample-wyzro/heracles-sample/pull/57" },
];
export const sampleRateLimit: RateLimitInfo = { limit: 5000, remaining: 4832, used: 168, resetAt: "2026-12-21T06:00:00Z", searchLimit: 30, searchRemaining: 28, searchResetAt: "2026-12-21T05:01:00Z", graphqlLimit: 5000, graphqlRemaining: 4990 };
export const sampleCommunity: CommunityProfile = { healthPercentage: 87, description: "Sample project", hasReadme: true, hasLicense: true, hasCodeOfConduct: false, hasContributing: true, hasIssueTemplate: true, hasPullRequestTemplate: false };
export const sampleTraffic: TrafficInfo = { viewsCount: 1240, viewsUniques: 312, clonesCount: 96, clonesUniques: 41, topPaths: [{ path: "/sample-wyzro/heracles-sample", title: "Repository", count: 800, uniques: 210 }], topReferrers: [{ referrer: "github.com", count: 300, uniques: 90 }] };

import type { FeedEvent } from "@/github/types";

function feedEvent(partial: Partial<FeedEvent> & Pick<FeedEvent, "id" | "type" | "actorLogin" | "repoFullName" | "createdAt">): FeedEvent {
  const [repoOwnerLogin = "", repoName = ""] = partial.repoFullName.split("/");
  return {
    actorAvatarUrl: "", repoOwnerLogin, repoName, action: null, ref: null,
    refType: null, headSha: null, number: null, title: null,
    isPullRequest: false, detail: null, releaseId: null, releaseTag: null,
    forkFullName: null, targetLogin: null, targetAvatarUrl: null,
    ...partial,
  };
}

export const sampleFeedEvents: FeedEvent[] = [
  feedEvent({ id: "sample-event-1", type: "ReleaseEvent", action: "published", actorLogin: "sample-ada", repoFullName: "sample-ada/sample-api", createdAt: "2026-12-21T02:40:00Z", releaseId: -61, releaseTag: "v2.4.0" }),
  feedEvent({ id: "sample-event-2", type: "PushEvent", actorLogin: "sample-grace", repoFullName: "sample-grace/sample-ui-kit", createdAt: "2026-12-21T01:15:00Z", ref: "main", headSha: "9f31c2a4b8d04e6f1a2c3d4e5f60718293a4b5c6", detail: "Refine glass surfaces and spacing" }),
  feedEvent({ id: "sample-event-3", type: "PullRequestEvent", action: "opened", actorLogin: "sample-linus", repoFullName: "sample-wyzro/heracles-sample", createdAt: "2026-12-20T23:02:00Z", number: 57, isPullRequest: true, title: "Feed first home" }),
  feedEvent({ id: "sample-event-4", type: "WatchEvent", action: "started", actorLogin: "sample-margaret", repoFullName: "sample-wyzro/heracles-sample", createdAt: "2026-12-20T22:48:00Z" }),
  feedEvent({ id: "sample-event-5", type: "IssuesEvent", action: "opened", actorLogin: "sample-ken", repoFullName: "sample-ada/sample-api", createdAt: "2026-12-20T19:20:00Z", number: 118, title: "Rate limit headers are not surfaced" }),
  feedEvent({ id: "sample-event-6", type: "ForkEvent", actorLogin: "sample-radia", repoFullName: "sample-wyzro/heracles-sample", createdAt: "2026-12-20T16:05:00Z", forkFullName: "sample-radia/heracles-sample" }),
  feedEvent({ id: "sample-event-7", type: "IssueCommentEvent", action: "created", actorLogin: "sample-edsger", repoFullName: "sample-grace/sample-ui-kit", createdAt: "2026-12-20T11:31:00Z", number: 44, title: "Motion tokens", detail: "The calmer spring reads much better on device." }),
  feedEvent({ id: "sample-event-8", type: "CreateEvent", actorLogin: "sample-ada", repoFullName: "sample-ada/sample-cli", createdAt: "2026-12-19T15:44:00Z", ref: "sample-cli", refType: "repository", detail: "Command line companion." }),
];

import type { GitHubClient } from "./client";

export type CapabilityStatus = "ready" | "limited" | "blocked";
export type TokenKind = "fine-grained" | "classic" | "unknown";

export interface CapabilityResult {
  id: string;
  label: string;
  status: CapabilityStatus;
  reason: string;
  fix: string | null;
}

export interface CapabilityReport {
  login: string | null;
  primaryKind: TokenKind;
  notificationsKind: TokenKind | null;
  scopes: string[];
  rateRemaining: number | null;
  rateLimit: number | null;
  tokenExpiresAt: string | null;
  checkedAt: string;
  results: CapabilityResult[];
  readyCount: number;
  totalCount: number;
  score: number;
  missingChecklist: string[];
}

export function detectTokenKind(token: string): TokenKind {
  const value = token.trim();
  if (value.startsWith("github_pat_")) return "fine-grained";
  if (/^(ghp|gho|ghu|ghs|ghr)_/.test(value)) return "classic";
  return "unknown";
}

export function parseScopes(header: string | null): string[] {
  if (!header) return [];
  return header.split(",").map((scope) => scope.trim()).filter(Boolean);
}

export function hasScope(scopes: string[], needed: string): boolean {
  if (scopes.includes(needed)) return true;
  if (needed === "user:follow" && scopes.includes("user")) return true;
  if (needed === "public_repo" && scopes.includes("repo")) return true;
  if (needed === "read:org" && (scopes.includes("admin:org") || scopes.includes("write:org"))) return true;
  return false;
}

export function classifyProbe(
  status: number,
  options: { writeProbe?: boolean } = {},
): "ok" | "forbidden" | "unauthorized" | "rate-limited" | "error" {
  if (status >= 200 && status < 300) return "ok";
  if (options.writeProbe && (status === 404 || status === 422)) return "ok";
  if (status === 401) return "unauthorized";
  if (status === 403 || status === 404) return "forbidden";
  if (status === 429) return "rate-limited";
  return "error";
}

export function scoreReport(results: CapabilityResult[]): number {
  if (results.length === 0) return 0;
  const points = results.reduce(
    (sum, result) => sum + (result.status === "ready" ? 1 : result.status === "limited" ? 0.5 : 0),
    0,
  );
  return Math.round((points / results.length) * 100);
}

export function buildMissingChecklist(results: CapabilityResult[]): string[] {
  const seen = new Set<string>();
  const checklist: string[] = [];
  for (const result of results) {
    if (result.status !== "ready" && result.fix && !seen.has(result.fix)) {
      seen.add(result.fix);
      checklist.push(result.fix);
    }
  }
  return checklist;
}

interface ProbeOutcome {
  status: number;
  headers: Headers;
  data: unknown;
  message: string | null;
}

async function probe(
  client: GitHubClient,
  path: string,
  init: RequestInit = {},
): Promise<ProbeOutcome> {
  return client.probe(path, init);
}

const result = (
  id: string,
  label: string,
  status: CapabilityStatus,
  reason: string,
  fix: string | null = null,
): CapabilityResult => ({ id, label, status, reason, fix });

const NO_REPO_FIX =
  "Repository access: select at least one repository for the main key, and tick Metadata: Read";
const NETWORK_REASON = "Could not reach GitHub to check this. Check the connection and re-check.";

function readResult(
  id: string,
  label: string,
  outcome: ProbeOutcome,
  readyReason: string,
  fix: string,
): CapabilityResult {
  const verdict = classifyProbe(outcome.status);
  if (verdict === "ok") return result(id, label, "ready", readyReason);
  if (verdict === "unauthorized") {
    return result(id, label, "blocked", "GitHub rejected the key. It may be expired or revoked.", fix);
  }
  if (verdict === "rate-limited") {
    return result(id, label, "limited", "GitHub is rate limiting this account right now. Re-check in a few minutes.");
  }
  if (verdict === "error" && outcome.status === 0) {
    return result(id, label, "limited", NETWORK_REASON);
  }
  return result(
    id, label, "blocked",
    "GitHub refused this with the current key, so this part of Heracles will not work.",
    fix,
  );
}

function readWriteResult(
  id: string,
  label: string,
  read: ProbeOutcome,
  write: ProbeOutcome | null,
  readyReason: string,
  readFix: string,
  writeFix: string,
): CapabilityResult {
  const readVerdict = classifyProbe(read.status);
  if (readVerdict !== "ok") return readResult(id, label, read, readyReason, readFix);
  if (!write) return result(id, label, "ready", readyReason);
  const writeVerdict = classifyProbe(write.status, { writeProbe: true });
  if (writeVerdict === "ok") return result(id, label, "ready", readyReason);
  if (writeVerdict === "rate-limited" || (writeVerdict === "error" && write.status === 0)) {
    return result(id, label, "limited", "Reading works. Writing could not be checked right now; re-check in a few minutes.");
  }
  return result(
    id, label, "limited",
    "Reading works, but the key cannot write, so commenting and other actions will fail.",
    writeFix,
  );
}

export interface CapabilityClients {
  primary: GitHubClient;
  primaryKind: TokenKind;
  notifications: GitHubClient | null;
  notificationsKind: TokenKind | null;
}

export async function checkCapabilities(
  clients: CapabilityClients,
  now: Date = new Date(),
): Promise<CapabilityReport> {
  const { primary, primaryKind, notifications, notificationsKind } = clients;
  const results: CapabilityResult[] = [];

  const identity = await probe(primary, "/user");
  const identityData = (identity.data ?? {}) as { login?: string };
  const login = typeof identityData.login === "string" ? identityData.login : null;
  const scopes = parseScopes(identity.headers.get("x-oauth-scopes"));
  const tokenExpiresAt = identity.headers.get("github-authentication-token-expiration");
  const expired = tokenExpiresAt ? new Date(tokenExpiresAt).getTime() < now.getTime() : false;

  if (classifyProbe(identity.status) === "ok" && login) {
    results.push(result(
      "identity", "Account",
      expired ? "limited" : "ready",
      expired
        ? `Signed in as @${login}, but the key expiry date has passed.`
        : `Signed in as @${login}. The key is accepted by GitHub.`,
      expired ? "Create a new main key before this one stops working" : null,
    ));
  } else if (identity.status === 0) {
    results.push(result("identity", "Account", "limited", NETWORK_REASON));
  } else {
    results.push(result(
      "identity", "Account", "blocked",
      "GitHub rejected the main key. It may be expired, revoked, or copied with a piece missing.",
      "Create a new fine-grained main key and paste the whole key",
    ));
  }

  if (primaryKind === "classic") {
    results.push(result(
      "key-type", "Main key type", "limited",
      "The main key is a classic token. Heracles works best with a fine-grained key, which limits access to selected repositories.",
      "Replace the main key with a fine-grained token (starts with github_pat_)",
    ));
  } else if (primaryKind === "unknown") {
    results.push(result(
      "key-type", "Main key type", "limited",
      "The main key format is not recognized. Fine-grained keys start with github_pat_.",
      "Create a fine-grained main key (starts with github_pat_)",
    ));
  }

  const ownRepos = await probe(primary, "/user/repos?affiliation=owner&per_page=1&sort=updated");
  const repoList = Array.isArray(ownRepos.data) ? ownRepos.data : [];
  const firstRepo = (repoList[0] ?? null) as { owner?: { login?: string }; name?: string } | null;
  const repoOwner = firstRepo?.owner?.login ?? null;
  const repoName = firstRepo?.name ?? null;
  const repoPath = repoOwner && repoName
    ? `/repos/${encodeURIComponent(repoOwner)}/${encodeURIComponent(repoName)}`
    : null;

  if (classifyProbe(ownRepos.status) === "ok" && repoPath) {
    results.push(result("repositories", "Repositories", "ready",
      "Your repositories load, including private ones the key was given."));
  } else if (classifyProbe(ownRepos.status) === "ok") {
    results.push(result("repositories", "Repositories", "limited",
      "The key sees no repositories. Either none were selected when the key was made, or the account has none yet.",
      NO_REPO_FIX));
  } else {
    results.push(readResult("repositories", "Repositories", ownRepos,
      "Your repositories load.", "Metadata: Read, plus repository access for your repositories"));
  }

  const noRepo = (id: string, label: string, fix: string): CapabilityResult =>
    result(id, label, "limited",
      "Not checked: the key cannot see a repository to test against yet.", fix);

  const repoProbes = repoPath
    ? await Promise.all([
        probe(primary, `${repoPath}/contents?per_page=1`),
        probe(primary, `${repoPath}/issues?state=all&per_page=1`),
        probe(primary, `${repoPath}/issues`, { method: "POST", body: "{}" }),
        probe(primary, `${repoPath}/pulls?state=all&per_page=1`),
        probe(primary, `${repoPath}/pulls`, { method: "POST", body: "{}" }),
        probe(primary, `${repoPath}/actions/workflows?per_page=1`),
        probe(primary, `${repoPath}/actions/runs/999999999/rerun`, { method: "POST" }),
        probe(primary, `${repoPath}/releases?per_page=1`),
      ])
    : null;

  if (repoProbes) {
    const [contents, issuesRead, issuesWrite, pullsRead, pullsWrite, actionsRead, actionsWrite, releases] = repoProbes;
    results.push(readResult("contents", "Code and files", contents,
      "Files, README, and commits can be read.",
      "Contents: Read (repository permission), with this repository selected"));
    results.push(readWriteResult("issues", "Issues", issuesRead, issuesWrite,
      "Issues can be read, created, commented on, and closed.",
      "Issues: Read and write (repository permission)",
      "Issues: Read and write (repository permission)"));
    results.push(readWriteResult("pull-requests", "Pull requests", pullsRead, pullsWrite,
      "Pull requests can be read, commented on, and closed.",
      "Pull requests: Read and write (repository permission)",
      "Pull requests: Read and write (repository permission)"));
    results.push(readWriteResult("actions", "Actions", actionsRead, actionsWrite,
      "Workflow runs and checks can be seen, rerun, and cancelled.",
      "Actions: Read and write (repository permission)",
      "Actions: Read and write (repository permission)"));
    results.push(readResult("releases", "Releases", releases,
      "Releases and their downloadable files can be read.",
      "Contents: Read (repository permission), with this repository selected"));
  } else {
    results.push(noRepo("contents", "Code and files", "Contents: Read (repository permission)"));
    results.push(noRepo("issues", "Issues", "Issues: Read and write (repository permission)"));
    results.push(noRepo("pull-requests", "Pull requests", "Pull requests: Read and write (repository permission)"));
    results.push(noRepo("actions", "Actions", "Actions: Read and write (repository permission)"));
    results.push(noRepo("releases", "Releases", "Contents: Read (repository permission)"));
  }

  const [followers, followWrite, starred, starWrite, orgs, gists, search, rate] = await Promise.all([
    login
      ? probe(primary, `/users/${encodeURIComponent(login)}/followers?per_page=1`)
      : Promise.resolve<ProbeOutcome>({ status: 0, headers: new Headers(), data: null, message: null }),
    probe(primary, "/user/following/heracles-capability-check-nonexistent", { method: "PUT" }),
    probe(primary, "/user/starred?per_page=1"),
    probe(primary, "/user/starred/heracles-capability-check/nonexistent", { method: "PUT" }),
    probe(primary, "/user/orgs?per_page=1"),
    probe(primary, "/gists?per_page=1"),
    probe(primary, "/search/repositories?q=heracles&per_page=1"),
    probe(primary, "/rate_limit"),
  ]);

  results.push(readWriteResult("people", "People and following", followers, followWrite,
    "Followers load and following or unfollowing works.",
    "Followers: Read and write (account permission)",
    "Followers: Read and write (account permission)"));
  results.push(readWriteResult("starring", "Starring", starred, starWrite,
    "Starred repositories load and starring works.",
    "Starring: Read and write (account permission)",
    "Starring: Read and write (account permission)"));
  results.push(readResult("organizations", "Organizations", orgs,
    "Your organizations load.",
    "Organization permissions on the main key, or classic scope read:org"));
  results.push(readResult("gists", "Gists", gists,
    "Your gists load.",
    "Gists need a classic token with the gist scope; a fine-grained key usually cannot read them"));
  results.push(readResult("search", "Search", search,
    "Repository, people, issue, code, and topic search work.",
    "Metadata: Read (repository permission)"));

  if (repoOwner && repoName) {
    const discussions = await probe(primary, "/graphql", {
      method: "POST",
      body: JSON.stringify({
        query: "query($owner:String!,$name:String!){repository(owner:$owner,name:$name){discussions(first:1){totalCount}}}",
        variables: { owner: repoOwner, name: repoName },
      }),
    });
    const body = (discussions.data ?? {}) as { errors?: { message: string }[] };
    if (classifyProbe(discussions.status) === "ok" && !body.errors?.length) {
      results.push(result("discussions", "Discussions", "ready", "Discussions can be read."));
    } else {
      results.push(result("discussions", "Discussions", "limited",
        "Discussions could not be read with this key. They are the feature fine-grained keys most often miss.",
        "Discussions: Read (repository permission); if it still fails, use GitHub on the web for discussions"));
    }
  } else {
    results.push(noRepo("discussions", "Discussions", "Discussions: Read (repository permission)"));
  }

  if (!notifications) {
    results.push(result("notifications", "Notifications inbox", "blocked",
      "No notifications key is saved, so the inbox stays closed. Everything else still works.",
      "Add the classic notifications key with only the notifications scope ticked"));
  } else {
    const [notifIdentity, inbox] = await Promise.all([
      probe(notifications, "/user"),
      probe(notifications, "/notifications?per_page=1"),
    ]);
    const notifLogin = ((notifIdentity.data ?? {}) as { login?: string }).login ?? null;
    const notifScopes = parseScopes(notifIdentity.headers.get("x-oauth-scopes"));
    if (login && notifLogin && notifLogin !== login) {
      results.push(result("notifications", "Notifications inbox", "blocked",
        `The notifications key belongs to @${notifLogin}, but the main key belongs to @${login}. Both keys must come from the same account.`,
        "Create the classic notifications key while signed in to the same account as the main key"));
    } else if (notificationsKind === "fine-grained") {
      results.push(result("notifications", "Notifications inbox", "blocked",
        "The notifications key is fine-grained. GitHub only lets a classic key read notifications.",
        "Replace it with a classic token (starts with ghp_) with only the notifications scope ticked"));
    } else if (classifyProbe(inbox.status) === "ok") {
      results.push(result("notifications", "Notifications inbox", "ready",
        "The inbox opens and notifications load."));
    } else if (notifScopes.length > 0 && !hasScope(notifScopes, "notifications")) {
      results.push(result("notifications", "Notifications inbox", "blocked",
        "The classic key does not have the notifications scope ticked.",
        "Classic key: tick only the notifications scope"));
    } else {
      results.push(readResult("notifications", "Notifications inbox", inbox,
        "The inbox opens and notifications load.",
        "Classic key: tick only the notifications scope"));
    }
  }

  const rateData = (rate.data ?? {}) as {
    resources?: { core?: { limit?: number; remaining?: number } };
  };
  const rateLimit = rateData.resources?.core?.limit ?? null;
  const rateRemaining = rateData.resources?.core?.remaining ?? null;
  if (classifyProbe(rate.status) === "ok" && rateLimit !== null && rateRemaining !== null) {
    results.push(result("allowance", "GitHub allowance",
      rateRemaining < 100 ? "limited" : "ready",
      rateRemaining < 100
        ? `Only ${rateRemaining} of ${rateLimit} requests left this hour. The app will feel slow until it resets.`
        : `${rateRemaining} of ${rateLimit} requests left this hour.`));
  } else {
    results.push(result("allowance", "GitHub allowance", "limited",
      "The request allowance could not be read. Re-check in a few minutes."));
  }

  const readyCount = results.filter((entry) => entry.status === "ready").length;
  return {
    login,
    primaryKind,
    notificationsKind,
    scopes,
    rateRemaining,
    rateLimit,
    tokenExpiresAt,
    checkedAt: now.toISOString(),
    results,
    readyCount,
    totalCount: results.length,
    score: scoreReport(results),
    missingChecklist: buildMissingChecklist(results),
  };
}

export function sampleCapabilityReport(now: Date = new Date()): CapabilityReport {
  const results: CapabilityResult[] = [
    result("identity", "Account", "ready", "Signed in as @sample-wyzro. The key is accepted by GitHub."),
    result("repositories", "Repositories", "ready", "Your repositories load, including private ones the key was given."),
    result("contents", "Code and files", "ready", "Files, README, and commits can be read."),
    result("issues", "Issues", "limited",
      "Reading works, but the key cannot write, so commenting and other actions will fail.",
      "Issues: Read and write (repository permission)"),
    result("pull-requests", "Pull requests", "ready", "Pull requests can be read, commented on, and closed."),
    result("actions", "Actions", "ready", "Workflow runs and checks can be seen, rerun, and cancelled."),
    result("releases", "Releases", "ready", "Releases and their downloadable files can be read."),
    result("people", "People and following", "ready", "Followers load and following or unfollowing works."),
    result("starring", "Starring", "blocked",
      "GitHub refused this with the current key, so this part of Heracles will not work.",
      "Starring: Read and write (account permission)"),
    result("organizations", "Organizations", "ready", "Your organizations load."),
    result("gists", "Gists", "blocked",
      "GitHub refused this with the current key, so this part of Heracles will not work.",
      "Gists need a classic token with the gist scope; a fine-grained key usually cannot read them"),
    result("search", "Search", "ready", "Repository, people, issue, code, and topic search work."),
    result("discussions", "Discussions", "limited",
      "Discussions could not be read with this key. They are the feature fine-grained keys most often miss.",
      "Discussions: Read (repository permission); if it still fails, use GitHub on the web for discussions"),
    result("notifications", "Notifications inbox", "ready", "The inbox opens and notifications load."),
    result("allowance", "GitHub allowance", "ready", "4,812 of 5,000 requests left this hour."),
  ];
  return {
    login: "sample-wyzro",
    primaryKind: "fine-grained",
    notificationsKind: "classic",
    scopes: [],
    rateRemaining: 4812,
    rateLimit: 5000,
    tokenExpiresAt: null,
    checkedAt: now.toISOString(),
    results,
    readyCount: results.filter((entry) => entry.status === "ready").length,
    totalCount: results.length,
    score: scoreReport(results),
    missingChecklist: buildMissingChecklist(results),
  };
}

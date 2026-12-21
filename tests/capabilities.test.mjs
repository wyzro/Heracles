import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  buildMissingChecklist,
  checkCapabilities,
  classifyProbe,
  detectTokenKind,
  hasScope,
  parseScopes,
  sampleCapabilityReport,
  scoreReport,
} from "../src/github/capabilities.ts";

describe("token kind and scopes", () => {
  test("detects fine-grained, classic, and unknown keys by prefix", () => {
    assert.equal(detectTokenKind("github_pat_abc"), "fine-grained");
    assert.equal(detectTokenKind("ghp_abc"), "classic");
    assert.equal(detectTokenKind("gho_abc"), "classic");
    assert.equal(detectTokenKind("something-else"), "unknown");
  });

  test("parses scope headers and scope implication", () => {
    assert.deepEqual(parseScopes("repo, user:follow, notifications"), [
      "repo", "user:follow", "notifications",
    ]);
    assert.deepEqual(parseScopes(null), []);
    assert.equal(hasScope(["user"], "user:follow"), true);
    assert.equal(hasScope(["repo"], "public_repo"), true);
    assert.equal(hasScope(["notifications"], "user:follow"), false);
  });
});

describe("probe classification", () => {
  test("read probes", () => {
    assert.equal(classifyProbe(200), "ok");
    assert.equal(classifyProbe(401), "unauthorized");
    assert.equal(classifyProbe(403), "forbidden");
    assert.equal(classifyProbe(404), "forbidden");
    assert.equal(classifyProbe(429), "rate-limited");
    assert.equal(classifyProbe(0), "error");
  });

  test("write probes treat designed rejection as permission granted", () => {
    assert.equal(classifyProbe(422, { writeProbe: true }), "ok");
    assert.equal(classifyProbe(404, { writeProbe: true }), "ok");
    assert.equal(classifyProbe(403, { writeProbe: true }), "forbidden");
    assert.equal(classifyProbe(201, { writeProbe: true }), "ok");
  });
});

describe("scoring and checklist", () => {
  test("limited counts half, checklist dedupes fixes", () => {
    const results = [
      { id: "a", label: "A", status: "ready", reason: "", fix: null },
      { id: "b", label: "B", status: "limited", reason: "", fix: "Issues: Read and write" },
      { id: "c", label: "C", status: "blocked", reason: "", fix: "Issues: Read and write" },
      { id: "d", label: "D", status: "blocked", reason: "", fix: "Starring: Read and write" },
    ];
    assert.equal(scoreReport(results), 38);
    assert.deepEqual(buildMissingChecklist(results), [
      "Issues: Read and write",
      "Starring: Read and write",
    ]);
  });

  test("sample report is internally consistent", () => {
    const report = sampleCapabilityReport(new Date("2026-12-21T00:00:00Z"));
    assert.equal(report.totalCount, report.results.length);
    assert.equal(report.score, scoreReport(report.results));
    assert.ok(report.missingChecklist.length > 0);
  });
});

function fakeClient(routes, headers = {}) {
  return {
    async probe(path, init = {}) {
      const method = init.method ?? "GET";
      for (const [prefix, outcome] of routes) {
        if (path.startsWith(prefix)) {
          const value = typeof outcome === "function" ? outcome(method) : outcome;
          return {
            status: value.status,
            headers: new Headers({ ...headers, ...(value.headers ?? {}) }),
            data: value.data ?? null,
            message: value.message ?? null,
          };
        }
      }
      return { status: 404, headers: new Headers(headers), data: null, message: null };
    },
  };
}

const ok = (data = []) => ({ status: 200, data });

describe("checkCapabilities", () => {
  test("half-configured key: issues read-only is limited with exact fix", async () => {
    const primary = fakeClient([
      ["/user/repos", ok([{ owner: { login: "wyzro" }, name: "Heracles" }])],
      ["/repos/wyzro/Heracles/issues", (method) =>
        method === "POST" ? { status: 403 } : ok()],
      ["/repos/wyzro/Heracles/pulls", (method) =>
        method === "POST" ? { status: 422 } : ok()],
      ["/repos/wyzro/Heracles/actions/runs", { status: 404 }],
      ["/repos/wyzro/Heracles/actions/workflows", ok({ workflows: [] })],
      ["/repos/wyzro/Heracles/contents", ok()],
      ["/repos/wyzro/Heracles/releases", ok()],
      ["/users/wyzro/followers", ok()],
      ["/user/following/", { status: 404 }],
      ["/user/starred/heracles-capability-check", { status: 403 }],
      ["/user/starred", ok()],
      ["/user/orgs", ok()],
      ["/gists", { status: 403 }],
      ["/search/repositories", ok({ items: [] })],
      ["/rate_limit", ok({ resources: { core: { limit: 5000, remaining: 4990 } } })],
      ["/graphql", ok({ data: { repository: { discussions: { totalCount: 0 } } } })],
      ["/user", ok({ login: "wyzro" })],
    ]);
    const report = await checkCapabilities({
      primary,
      primaryKind: "fine-grained",
      notifications: null,
      notificationsKind: null,
    });
    const byId = Object.fromEntries(report.results.map((entry) => [entry.id, entry]));
    assert.equal(byId.identity.status, "ready");
    assert.equal(byId.issues.status, "limited");
    assert.match(byId.issues.fix, /Issues: Read and write/);
    assert.equal(byId["pull-requests"].status, "ready");
    assert.equal(byId.actions.status, "ready");
    assert.equal(byId.people.status, "ready");
    assert.equal(byId.starring.status, "limited");
    assert.equal(byId.gists.status, "blocked");
    assert.equal(byId.notifications.status, "blocked");
    assert.ok(report.score > 0 && report.score < 100);
    assert.ok(report.missingChecklist.some((fix) => fix.includes("notifications")));
  });

  test("wrong account notifications key is blocked with both logins named", async () => {
    const primary = fakeClient([
      ["/user/repos", ok([])],
      ["/rate_limit", ok({ resources: { core: { limit: 5000, remaining: 10 } } })],
      ["/user", ok({ login: "wyzro" })],
    ]);
    const notifications = fakeClient([
      ["/notifications", ok()],
      ["/user", ok({ login: "someone-else" })],
    ]);
    const report = await checkCapabilities({
      primary,
      primaryKind: "fine-grained",
      notifications,
      notificationsKind: "classic",
    });
    const inbox = report.results.find((entry) => entry.id === "notifications");
    assert.equal(inbox.status, "blocked");
    assert.match(inbox.reason, /someone-else/);
    assert.match(inbox.reason, /wyzro/);
    const repos = report.results.find((entry) => entry.id === "repositories");
    assert.equal(repos.status, "limited");
  });

  test("rejected key reports blocked identity, never throws", async () => {
    const primary = fakeClient([["/", { status: 401 }]]);
    const report = await checkCapabilities({
      primary,
      primaryKind: "unknown",
      notifications: null,
      notificationsKind: null,
    });
    assert.equal(report.results[0].status, "blocked");
    assert.equal(report.login, null);
  });
});

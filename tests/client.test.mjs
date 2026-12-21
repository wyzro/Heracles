import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";

import { GitHubClient, mapPerson, mapRepository, mapUser } from "../src/github/client.ts";
import { describeError, GitHubApiError } from "../src/github/errors.ts";

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

function stubFetch(response) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    if (response instanceof Error) throw response;
    return response;
  };
  return calls;
}

function jsonResponse(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

async function errorFrom(promise) {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof GitHubApiError, `expected GitHubApiError, got ${error}`);
    return error.detail;
  }
  assert.fail("expected the request to throw");
}

describe("GitHubClient requests", () => {
  test("sends the token only to api.github.com with the version header", async () => {
    const calls = stubFetch(jsonResponse(200, { login: "wyzro" }));
    const client = new GitHubClient("secret-token");
    await client.request("/user");
    assert.equal(calls[0].url, "https://api.github.com/user");
    assert.equal(calls[0].init.headers.Authorization, "Bearer secret-token");
    assert.equal(calls[0].init.headers["X-GitHub-Api-Version"], "2022-11-28");
  });

  test("204 responses resolve to undefined", async () => {
    stubFetch(new Response(null, { status: 204 }));
    const client = new GitHubClient("token");
    assert.equal(await client.request("/user/following/x", { method: "PUT" }), undefined);
  });

  test("network failures map to the network kind", async () => {
    stubFetch(new TypeError("fetch failed"));
    const detail = await errorFrom(new GitHubClient("token").request("/user"));
    assert.equal(detail.kind, "network");
  });

  test("a success status with an unreadable body is an unknown API error", async () => {
    stubFetch(new Response("<html>not json</html>", { status: 200 }));
    const detail = await errorFrom(new GitHubClient("token").request("/user"));
    assert.equal(detail.kind, "unknown");
    assert.equal(detail.status, 200);
  });
});

describe("GitHubClient error mapping", () => {
  test("status codes map to kinds and keep the API message", async () => {
    const cases = [
      [401, "unauthorized"],
      [403, "forbidden"],
      [404, "not-found"],
      [422, "validation"],
      [500, "unknown"],
    ];
    for (const [status, kind] of cases) {
      stubFetch(jsonResponse(status, { message: `msg ${status}` }));
      const detail = await errorFrom(new GitHubClient("token").request("/user"));
      assert.equal(detail.kind, kind, `status ${status}`);
      assert.equal(detail.message, `msg ${status}`);
    }
  });

  test("429 is always rate limited, 403 only when the quota is exhausted", async () => {
    stubFetch(jsonResponse(429, { message: "slow down" }));
    assert.equal((await errorFrom(new GitHubClient("t").request("/user"))).kind, "rate-limited");

    stubFetch(
      jsonResponse(403, { message: "limited" }, {
        "x-ratelimit-remaining": "0",
        "x-ratelimit-reset": "1893456000",
      }),
    );
    const detail = await errorFrom(new GitHubClient("t").request("/user"));
    assert.equal(detail.kind, "rate-limited");
    assert.equal(detail.resetAt.getTime(), 1893456000 * 1000);
  });

  test("a malformed reset header yields no reset time, not an invalid date", async () => {
    stubFetch(
      jsonResponse(429, { message: "limited" }, { "x-ratelimit-reset": "soon" }),
    );
    const detail = await errorFrom(new GitHubClient("t").request("/user"));
    assert.equal(detail.resetAt, null);
  });

  test("non string and non JSON error bodies fall back to the status message", async () => {
    stubFetch(jsonResponse(404, { message: 42 }));
    assert.equal((await errorFrom(new GitHubClient("t").request("/user"))).message, "GitHub returned 404.");

    stubFetch(new Response("plain text", { status: 502 }));
    const detail = await errorFrom(new GitHubClient("t").request("/user"));
    assert.equal(detail.kind, "unknown");
    assert.equal(detail.message, "GitHub returned 502.");
  });
});

describe("DTO mapping", () => {
  test("mapUser, mapPerson, and mapRepository rename snake_case fields", () => {
    assert.deepEqual(
      mapUser({
        id: 1, login: "wyzro", name: null, avatar_url: "a", bio: null,
        company: null, location: null, blog: null, public_repos: 3,
        followers: 4, following: 5, created_at: "2020-01-01T00:00:00Z",
      }),
      {
        id: 1, login: "wyzro", name: null, avatarUrl: "a", bio: null,
        company: null, location: null, blog: null, publicRepos: 3,
        followers: 4, following: 5, createdAt: "2020-01-01T00:00:00Z",
      },
    );
    assert.deepEqual(mapPerson({ id: 2, login: "octo", avatar_url: "a", html_url: "h" }), {
      id: 2, login: "octo", avatarUrl: "a", htmlUrl: "h",
    });
    const repo = mapRepository({
      id: 3, name: "Heracles", full_name: "wyzro/Heracles", description: null,
      language: "TypeScript", stargazers_count: 7, forks_count: 1,
      open_issues_count: 2, private: false, fork: false,
      updated_at: "2026-12-21T00:00:00Z", html_url: "h",
      owner: { login: "wyzro", avatar_url: "a" },
    });
    assert.equal(repo.stars, 7);
    assert.equal(repo.isPrivate, false);
    assert.equal(repo.ownerLogin, "wyzro");
  });
});

describe("describeError", () => {
  test("every API error kind has a title and body", () => {
    const kinds = [
      { kind: "unauthorized", message: "m" },
      { kind: "forbidden", message: "m" },
      { kind: "rate-limited", message: "m", resetAt: new Date() },
      { kind: "rate-limited", message: "m", resetAt: null },
      { kind: "not-found", message: "m" },
      { kind: "validation", message: "bad input" },
      { kind: "network", message: "m" },
      { kind: "unknown", message: "odd", status: 500 },
    ];
    for (const detail of kinds) {
      const described = describeError(new GitHubApiError(detail));
      assert.ok(described.title.length > 0, detail.kind);
      assert.ok(described.body.length > 0, detail.kind);
    }
    assert.equal(describeError(new GitHubApiError({ kind: "validation", message: "bad input" })).body, "bad input");
  });

  test("non API errors get the generic description", () => {
    assert.equal(describeError(new Error("boom")).title, "Something went wrong");
    assert.equal(describeError("boom").title, "Something went wrong");
    assert.equal(describeError(null).title, "Something went wrong");
  });
});

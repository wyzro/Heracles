import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { loadNextPage, paginationProps } from "../src/design/list.tsx";

function fakeQuery(overrides = {}) {
  const query = {
    hasNextPage: true,
    isFetchingNextPage: false,
    isError: false,
    error: null,
    fetchCount: 0,
    fetchNextPage() {
      query.fetchCount += 1;
      return Promise.resolve();
    },
    ...overrides,
  };
  return query;
}

describe("loadNextPage", () => {
  test("fetches when a next page exists and nothing blocks it", () => {
    const query = fakeQuery();
    loadNextPage(query);
    assert.equal(query.fetchCount, 1);
  });

  test("does not fetch without a next page", () => {
    const query = fakeQuery({ hasNextPage: false });
    loadNextPage(query);
    assert.equal(query.fetchCount, 0);
  });

  test("does not fetch while a page is already loading", () => {
    const query = fakeQuery({ isFetchingNextPage: true });
    loadNextPage(query);
    assert.equal(query.fetchCount, 0);
  });

  test("does not auto retry after an error, so scrolling cannot loop requests", () => {
    const query = fakeQuery({ isError: true, error: new Error("boom") });
    loadNextPage(query);
    assert.equal(query.fetchCount, 0);
  });
});

describe("paginationProps", () => {
  test("maps loading, hasNextPage, and the end label", () => {
    const props = paginationProps(fakeQuery({ isFetchingNextPage: true }), "All loaded");
    assert.equal(props.loading, true);
    assert.equal(props.hasNextPage, true);
    assert.equal(props.error, null);
    assert.equal(props.endLabel, "All loaded");
  });

  test("exposes the error only in the error state and retry fetches", () => {
    const error = new Error("boom");
    const query = fakeQuery({ isError: true, error });
    const props = paginationProps(query);
    assert.equal(props.error, error);
    props.onRetry();
    assert.equal(query.fetchCount, 1);
  });

  test("undefined hasNextPage reads as false", () => {
    assert.equal(paginationProps(fakeQuery({ hasNextPage: undefined })).hasNextPage, false);
  });
});

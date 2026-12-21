import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  checkPresentation,
  issueStatePresentation,
  labelDotColor,
  pullStatePresentation,
  releasePresentation,
  runStatusColor,
} from "../src/design/semantic.ts";
import { colors } from "../src/design/theme.ts";

describe("pullStatePresentation", () => {
  test("merged wins over closed and keeps the purple", () => {
    const merged = pullStatePresentation({ state: "closed", merged: true, draft: false });
    assert.equal(merged.label, "Merged");
    assert.equal(merged.color, colors.merged);
    assert.equal(merged.soft, colors.mergedSoft);
  });

  test("closed without merging is red, draft is gray, open is green", () => {
    assert.deepEqual(pullStatePresentation({ state: "closed", merged: false, draft: false }), {
      label: "Closed",
      color: colors.closed,
      soft: colors.closedSoft,
    });
    assert.equal(pullStatePresentation({ state: "open", merged: false, draft: true }).label, "Draft");
    assert.equal(pullStatePresentation({ state: "open", merged: false, draft: true }).color, colors.draft);
    assert.equal(pullStatePresentation({ state: "open", merged: false, draft: false }).color, colors.open);
  });
});

describe("issueStatePresentation", () => {
  test("open is green and closed is purple, unlike a closed pull request", () => {
    assert.equal(issueStatePresentation("open").color, colors.open);
    assert.equal(issueStatePresentation("closed").color, colors.merged);
    assert.equal(issueStatePresentation("closed").label, "Closed");
  });
});

describe("checkPresentation", () => {
  test("verdicts", () => {
    assert.deepEqual(checkPresentation({ status: "completed", conclusion: "success" }), {
      label: "Passed",
      color: colors.open,
    });
    for (const conclusion of ["failure", "timed_out", "action_required", "startup_failure"]) {
      assert.equal(checkPresentation({ status: "completed", conclusion }).color, colors.closed);
    }
    assert.equal(checkPresentation({ status: "completed", conclusion: "cancelled" }).label, "Cancelled");
    assert.equal(checkPresentation({ status: "completed", conclusion: "skipped" }).label, "Skipped");
    assert.equal(checkPresentation({ status: "completed", conclusion: "neutral" }).label, "Neutral");
  });

  test("active and unknown states are pending amber", () => {
    assert.deepEqual(checkPresentation({ status: "in_progress", conclusion: null }), {
      label: "Running",
      color: colors.pending,
    });
    assert.equal(checkPresentation({ status: "queued", conclusion: null }).label, "Pending");
    assert.equal(checkPresentation({ status: "completed", conclusion: null }).label, "Completed");
  });

  test("status and conclusion are case insensitive", () => {
    assert.equal(checkPresentation({ status: "COMPLETED", conclusion: "SUCCESS" }).label, "Passed");
  });
});

describe("runStatusColor", () => {
  test("active amber, success green, failure red, no verdict gray", () => {
    assert.equal(runStatusColor("in_progress", null), colors.pending);
    assert.equal(runStatusColor("queued", null), colors.pending);
    assert.equal(runStatusColor("completed", "success"), colors.open);
    assert.equal(runStatusColor("completed", "failure"), colors.closed);
    assert.equal(runStatusColor("completed", "cancelled"), colors.muted);
    assert.equal(runStatusColor("completed", "skipped"), colors.faint);
    assert.equal(runStatusColor("completed", "neutral"), colors.faint);
  });
});

describe("releasePresentation", () => {
  test("draft, pre-release, latest, and plain releases", () => {
    assert.deepEqual(releasePresentation({ draft: true, prerelease: true, isLatest: false }), {
      label: "Draft",
      color: colors.draft,
    });
    assert.equal(releasePresentation({ draft: false, prerelease: true, isLatest: false }).color, colors.pending);
    assert.equal(releasePresentation({ draft: false, prerelease: false, isLatest: true }).color, colors.info);
    assert.deepEqual(releasePresentation({ draft: false, prerelease: false, isLatest: false }), {
      label: null,
      color: colors.secondary,
    });
  });
});

describe("labelDotColor", () => {
  test("bare hex gains a hash, malformed values fall back", () => {
    assert.equal(labelDotColor("d73a4a"), "#d73a4a");
    assert.equal(labelDotColor("D73A4A"), "#D73A4A");
    assert.equal(labelDotColor("#d73a4a"), colors.muted);
    assert.equal(labelDotColor("red"), colors.muted);
    assert.equal(labelDotColor(""), colors.muted);
  });
});

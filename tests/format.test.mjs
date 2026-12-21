import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { formatCount, formatRelativeTime, languageColor } from "../src/lib/format.ts";

describe("formatCount", () => {
  test("small counts use locale grouping", () => {
    assert.equal(formatCount(0), "0");
    assert.equal(formatCount(999), "999");
    assert.equal(formatCount(1_000), "1,000");
    assert.equal(formatCount(9_999), "9,999");
  });

  test("thousands abbreviate with one decimal, trailing zero dropped", () => {
    assert.equal(formatCount(10_000), "10k");
    assert.equal(formatCount(12_345), "12.3k");
    assert.equal(formatCount(999_949), "999.9k");
  });

  test("millions abbreviate, including values that would round to 1000k", () => {
    assert.equal(formatCount(999_950), "1M");
    assert.equal(formatCount(999_999), "1M");
    assert.equal(formatCount(1_500_000), "1.5M");
    assert.equal(formatCount(12_345_678), "12.3M");
  });
});

describe("formatRelativeTime", () => {
  const now = new Date("2026-12-21T12:00:00Z");
  const ago = (seconds) => new Date(now.getTime() - seconds * 1000).toISOString();

  test("each unit boundary", () => {
    assert.equal(formatRelativeTime(ago(0), now), "just now");
    assert.equal(formatRelativeTime(ago(59), now), "just now");
    assert.equal(formatRelativeTime(ago(60), now), "1m ago");
    assert.equal(formatRelativeTime(ago(3_599), now), "59m ago");
    assert.equal(formatRelativeTime(ago(3_600), now), "1h ago");
    assert.equal(formatRelativeTime(ago(86_399), now), "23h ago");
    assert.equal(formatRelativeTime(ago(86_400), now), "1d ago");
    assert.equal(formatRelativeTime(ago(29 * 86_400), now), "29d ago");
    assert.equal(formatRelativeTime(ago(30 * 86_400), now), "1mo ago");
    assert.equal(formatRelativeTime(ago(364 * 86_400), now), "1y ago");
    assert.equal(formatRelativeTime(ago(730 * 86_400), now), "2y ago");
  });

  test("invalid dates render empty and future dates clamp to just now", () => {
    assert.equal(formatRelativeTime("not a date", now), "");
    assert.equal(formatRelativeTime(ago(-600), now), "just now");
  });
});

describe("languageColor", () => {
  test("known languages have a color, unknown and null fall back", () => {
    assert.match(languageColor("TypeScript"), /^#[0-9A-Fa-f]{6}$/);
    assert.notEqual(languageColor("TypeScript"), languageColor("Rust"));
    assert.equal(languageColor(null), "#7E8A9E");
    assert.equal(languageColor("No Such Language"), "#A6B2C4");
  });
});

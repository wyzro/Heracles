import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  detectLanguage,
  languageLabel,
  plainLine,
  tokenize,
  withinHighlightBudget,
} from "../src/design/highlight.ts";

function kinds(tokens) {
  return tokens.flat().map((token) => [token.text, token.kind]);
}

function roundTrip(code, language) {
  return tokenize(code, language)
    .map((line) => line.map((token) => token.text).join(""))
    .join("\n");
}

describe("detectLanguage", () => {
  test("file paths and extensions", () => {
    assert.equal(detectLanguage("src/app.tsx"), "tsx");
    assert.equal(detectLanguage("Cargo.toml"), "toml");
    assert.equal(detectLanguage("style.scss"), "scss");
    assert.equal(detectLanguage("data.jsonc"), "json");
    assert.equal(detectLanguage("README.md"), "markdown");
  });

  test("special file names", () => {
    assert.equal(detectLanguage("Dockerfile"), "shell");
    assert.equal(detectLanguage("a/b/Makefile"), "shell");
    assert.equal(detectLanguage(".env.local"), "ini");
  });

  test("markdown fence info strings", () => {
    assert.equal(detectLanguage("ts"), "typescript");
    assert.equal(detectLanguage("```python"), "python");
    assert.equal(detectLanguage("{.rust}"), "rust");
    assert.equal(detectLanguage("tsx title=app"), "tsx");
  });

  test("unknown and empty input fall back to plain", () => {
    assert.equal(detectLanguage("x.unknownext"), "plain");
    assert.equal(detectLanguage(null), "plain");
    assert.equal(detectLanguage(undefined), "plain");
    assert.equal(detectLanguage(""), "plain");
  });
});

describe("tokenize", () => {
  test("typescript keywords, strings, comments, and numbers", () => {
    const tokens = tokenize('const x = "hi"; // note\nreturn x + 42;', "typescript");
    assert.deepEqual(kinds(tokens).filter(([, kind]) => kind !== "plain" && kind !== "punctuation"), [
      ["const", "keyword"],
      ['"hi"', "string"],
      ["// note", "comment"],
      ["return", "keyword"],
      ["42", "number"],
    ]);
  });

  test("json keys are properties and literals are keywords", () => {
    const tokens = tokenize('{"a": 1, "b": true}', "json");
    assert.deepEqual(kinds(tokens).filter(([, kind]) => kind !== "punctuation" && kind !== "plain"), [
      ['"a"', "property"],
      ["1", "number"],
      ['"b"', "property"],
      ["true", "keyword"],
    ]);
  });

  test("diff lines carry added and removed kinds", () => {
    assert.deepEqual(kinds(tokenize("+added\n-removed\n context", "diff")), [
      ["+added", "added"],
      ["-removed", "removed"],
      [" context", "plain"],
    ]);
  });

  test("markdown headings", () => {
    const tokens = tokenize("# Title\n\n- item", "markdown");
    assert.ok(kinds(tokens).some(([text, kind]) => text === "Title" && kind === "heading"));
  });

  test("language can be a file path", () => {
    const tokens = tokenize("fn main() {}", "src/main.rs");
    assert.ok(kinds(tokens).some(([text, kind]) => text === "fn" && kind === "keyword"));
  });

  test("plain text and empty input", () => {
    assert.deepEqual(tokenize("a\r\nb\n", "plain"), [
      [{ text: "a", kind: "plain" }],
      [{ text: "b", kind: "plain" }],
      [],
    ]);
    assert.deepEqual(tokenize("", "typescript"), [[]]);
  });

  test("token text always reconstructs the source", () => {
    const samples = [
      ['const s = `a ${b} c`; /* multi\nline */', "typescript"],
      ["def f(x):\n    return f'{x}'  # comment", "python"],
      ['<div class="a">{items.map(render)}</div>', "tsx"],
      [".a { color: #fff; margin: 0px; }", "css"],
      ["key: value # comment\nother: 42", "yaml"],
      ["unterminated 'string", "javascript"],
      ["a < b && c > d", "typescript"],
    ];
    for (const [code, language] of samples) {
      assert.equal(roundTrip(code, language), code, `${language}: ${code}`);
    }
  });

  test("malformed input never throws", () => {
    for (const code of ["{{{", "'\\", "`${", "<div", "/*", '"', "\\u{"]) {
      assert.doesNotThrow(() => tokenize(code, "tsx"));
    }
  });
});

describe("highlight budget and labels", () => {
  test("budget rejects oversized input by chars and by lines", () => {
    assert.equal(withinHighlightBudget("ok"), true);
    assert.equal(withinHighlightBudget("x".repeat(200_001)), false);
    assert.equal(withinHighlightBudget("x\n".repeat(4_000)), false);
    assert.equal(withinHighlightBudget("x\n".repeat(3_999)), true);
  });

  test("labels and plain lines", () => {
    assert.equal(languageLabel("tsx"), "TSX");
    assert.equal(languageLabel("plain"), "Text");
    assert.deepEqual(plainLine(""), []);
    assert.deepEqual(plainLine("hi"), [{ text: "hi", kind: "plain" }]);
  });
});

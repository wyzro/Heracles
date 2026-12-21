import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  activeColorScheme,
  applyColorScheme,
  colors,
  darkPalette,
  lightPalette,
  rowTitle,
} from "../src/design/theme.ts";
import { pullStatePresentation } from "../src/design/semantic.ts";

function luminance(hex) {
  const channels = [1, 3, 5].map((index) => {
    const value = parseInt(hex.slice(index, index + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(foreground, background) {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort(
    (a, b) => b - a,
  );
  return (lighter + 0.05) / (darker + 0.05);
}

describe("palettes", () => {
  test("light and dark define exactly the same tokens", () => {
    assert.deepEqual(
      Object.keys(lightPalette).sort(),
      Object.keys(darkPalette).sort(),
    );
    assert.equal(lightPalette.graphLevels.length, darkPalette.graphLevels.length);
  });

  test("text roles clear contrast floors on both grounds", () => {
    for (const palette of [lightPalette, darkPalette]) {
      for (const ground of [palette.bg, palette.panel]) {
        assert.ok(contrast(palette.text, ground) >= 7, `text on ${ground}`);
        assert.ok(contrast(palette.secondary, ground) >= 4.5, `secondary on ${ground}`);
        assert.ok(contrast(palette.muted, ground) >= 4.5, `muted on ${ground}`);
        assert.ok(contrast(palette.accentText, ground) >= 4.5, `accentText on ${ground}`);
      }
      assert.ok(contrast(palette.onAccent, palette.accent) >= 4.5, "onAccent on accent");
    }
  });

  test("semantic states clear the large text floor in both modes", () => {
    for (const palette of [lightPalette, darkPalette]) {
      for (const key of ["open", "merged", "closed", "pending", "info", "danger"]) {
        assert.ok(
          contrast(palette[key], palette.bg) >= 3,
          `${key} on ${palette.bg}: ${contrast(palette[key], palette.bg).toFixed(2)}`,
        );
      }
    }
  });
});

describe("applyColorScheme", () => {
  test("swaps the live palette and shared text styles in place", () => {
    applyColorScheme("light");
    assert.equal(activeColorScheme(), "light");
    assert.equal(colors.bg, lightPalette.bg);
    assert.equal(rowTitle.color, lightPalette.text);
    assert.equal(pullStatePresentation({ state: "closed", merged: true, draft: false }).color, lightPalette.merged);

    applyColorScheme("dark");
    assert.equal(activeColorScheme(), "dark");
    assert.equal(colors.bg, darkPalette.bg);
    assert.equal(rowTitle.color, darkPalette.text);
    assert.equal(pullStatePresentation({ state: "open", merged: false, draft: false }).color, darkPalette.open);
  });
});

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";

import {
  ACCENT_CHOICES,
  activeAccent,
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

  test("every text token clears WCAG AA on every surface in both modes", () => {
    const textTokens = [
      "text", "secondary", "muted", "faint", "accentText", "bronze",
      "danger", "success", "open", "merged", "closed", "draft",
      "pending", "info", "added", "removed", "star",
      "codeString", "codeNumber", "codeType", "codeProperty",
    ];
    for (const palette of [lightPalette, darkPalette]) {
      for (const ground of [palette.bg, palette.panel, palette.card, palette.raised]) {
        for (const key of textTokens) {
          assert.ok(
            contrast(palette[key], ground) >= 4.5,
            `${key} ${palette[key]} on ${ground}: ${contrast(palette[key], ground).toFixed(2)}`,
          );
        }
      }
      assert.ok(contrast(palette.onDanger, palette.danger) >= 4.5, "onDanger on danger");
    }
  });

  test("shared text styles always carry a live color override", () => {
    const shared = ["largeTitle", "fragment", "rowTitle", "rowSubtitle", "groupHeader", "groupHeaderStyle"];
    const files = ["src", "app"].flatMap((root) =>
      readdirSync(root, { recursive: true })
        .filter((name) => String(name).endsWith(".tsx"))
        .map((name) => `${root}/${name}`),
    );
    for (const file of files) {
      const source = readFileSync(file, "utf8").replace(/\s+/g, " ");
      for (const name of shared) {
        assert.ok(!source.includes(`style={${name}}`), `${file} uses bare ${name}`);
        assert.ok(
          !new RegExp(`\\[${name},\\s*\\{`).test(source.split(`[${name}, { color:`).join("")),
          `${file} uses ${name} without a live color`,
        );
      }
    }
  });
});

describe("accent choices", () => {
  test("every accent is contrast-safe in both modes", () => {
    for (const choice of ACCENT_CHOICES) {
      for (const scheme of ["light", "dark"]) {
        const variant = choice[scheme];
        const ground = scheme === "light" ? lightPalette.bg : darkPalette.bg;
        const panel = scheme === "light" ? lightPalette.panel : darkPalette.panel;
        assert.ok(
          contrast(variant.onAccent, variant.accent) >= 4.5,
          `${choice.id} ${scheme} onAccent`,
        );
        assert.ok(
          contrast(variant.accentText, ground) >= 4.5,
          `${choice.id} ${scheme} accentText on bg: ${contrast(variant.accentText, ground).toFixed(2)}`,
        );
        assert.ok(
          contrast(variant.accentText, panel) >= 4.5,
          `${choice.id} ${scheme} accentText on panel`,
        );
        assert.ok(
          contrast(variant.onAccent, variant.accentPressed) >= 4.5,
          `${choice.id} ${scheme} onAccent on pressed`,
        );
        const palette = scheme === "light" ? lightPalette : darkPalette;
        for (const surface of [palette.bg, palette.panel, palette.card, palette.raised]) {
          assert.ok(
            contrast(variant.accentText, surface) >= 4.5,
            `${choice.id} ${scheme} accentText on ${surface}`,
          );
        }
      }
    }
  });

  test("applying an accent swaps only accent tokens", () => {
    applyColorScheme("dark", "violet");
    assert.equal(activeAccent(), "violet");
    assert.equal(colors.accent, "#B79CFF");
    assert.equal(colors.bg, darkPalette.bg);
    applyColorScheme("light", "teal");
    assert.equal(colors.accentText, "#0B6B6A");
    applyColorScheme("dark", "acid");
    assert.equal(colors.accent, darkPalette.accent);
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

import type { TextStyle } from "react-native";

/**
 * One design system, two fully designed modes.
 *
 * Light: soft off-white ground, ink text, white panels lifted by a
 * tinted shadow instead of a border, acid deepened where it carries
 * text so contrast holds. Dark: cool neutral layers, soft bone text,
 * acid at full signature strength. Both share the same geometry,
 * type, and spacing; only the palette changes.
 *
 * `colors` is the live palette. Every style in the app is computed
 * inline at render time from this object, so switching modes swaps
 * the palette values in place and re-renders the tree once. No
 * component needs a theme prop, and list virtualization is untouched.
 * The few module level style objects below are updated in place too.
 *
 * Semantic colors keep their meaning in both modes: merged violet,
 * closed red, open emerald, pending amber, info blue. Meaning is
 * never carried by color alone; callers pair an icon or label.
 */

export type ColorScheme = "light" | "dark";

export interface Palette {
  bg: string;
  panel: string;
  card: string;
  raised: string;
  raisedStrong: string;
  glass: string;
  glassStrong: string;
  glassPressed: string;
  glassBorder: string;
  glassTint: string;
  glassTintStrong: string;
  glassSheen: string;
  specular: string;
  shadow: string;
  separator: string;
  text: string;
  secondary: string;
  muted: string;
  faint: string;
  accent: string;
  accentPressed: string;
  accentSoft: string;
  accentText: string;
  accentBorder: string;
  onAccent: string;
  bronze: string;
  danger: string;
  dangerSoft: string;
  line: string;
  lineStrong: string;
  stamp: string;
  success: string;
  successSoft: string;
  codeBg: string;
  codePanel: string;
  scrim: string;
  whisper: string;
  whisperSoft: string;
  whisperPink: string;
  whisperBlue: string;
  open: string;
  openSoft: string;
  merged: string;
  mergedSoft: string;
  closed: string;
  closedSoft: string;
  draft: string;
  pending: string;
  pendingSoft: string;
  info: string;
  infoSoft: string;
  added: string;
  addedSoft: string;
  removed: string;
  removedSoft: string;
  star: string;
  /** Neutral washes for quiet fills, strongest last. */
  washFaint: string;
  wash: string;
  washStrong: string;
  washBar: string;
  skeleton: string;
  /** Transparent stop matching the wash hue, for color interpolation. */
  fadeFrom: string;
  /** Code token tints with no other UI role. */
  codeString: string;
  codeNumber: string;
  codeType: string;
  codeProperty: string;
  /** Contribution graph intensity steps, empty first. */
  graphLevels: readonly string[];
}

export const darkPalette: Palette = {
  bg: "#090B0F",
  panel: "#0F1218",
  card: "#141922",
  raised: "#1A202C",
  raisedStrong: "#232B3A",
  glass: "rgba(158,176,214,0.08)",
  glassStrong: "rgba(168,186,222,0.14)",
  glassPressed: "rgba(178,196,232,0.18)",
  glassBorder: "rgba(203,215,240,0.14)",
  glassTint: "rgba(13,16,23,0.42)",
  glassTintStrong: "rgba(13,16,23,0.86)",
  glassSheen: "rgba(190,206,240,0.05)",
  specular: "rgba(240,246,255,0.13)",
  shadow: "#030509",
  separator: "rgba(196,212,238,0.10)",
  text: "#ECEEF2",
  secondary: "#BCC3D0",
  muted: "#939DB0",
  faint: "#77839A",
  accent: "#C8F04A",
  accentPressed: "#AED63E",
  accentSoft: "rgba(200,240,74,0.14)",
  accentText: "#C8F04A",
  accentBorder: "rgba(200,240,74,0.45)",
  onAccent: "#12160A",
  bronze: "#A8B4C6",
  danger: "#E0A3AE",
  dangerSoft: "rgba(224,163,174,0.13)",
  line: "rgba(196,212,238,0.10)",
  lineStrong: "rgba(203,215,240,0.22)",
  stamp: "#525D70",
  success: "#45B57E",
  successSoft: "rgba(69,181,126,0.14)",
  codeBg: "rgba(4,6,11,0.50)",
  codePanel: "rgba(4,6,11,0.42)",
  scrim: "rgba(3,4,8,0.58)",
  whisper: "#C8F04A",
  whisperSoft: "rgba(200,240,74,0.35)",
  whisperPink: "#C8F04A",
  whisperBlue: "#C8F04A",
  open: "#45B57E",
  openSoft: "rgba(69,181,126,0.14)",
  merged: "#B79CFF",
  mergedSoft: "rgba(183,156,255,0.15)",
  closed: "#E08A9B",
  closedSoft: "rgba(224,138,155,0.13)",
  draft: "#939DB0",
  pending: "#E0AC5F",
  pendingSoft: "rgba(224,172,95,0.14)",
  info: "#8FB4E0",
  infoSoft: "rgba(143,180,224,0.14)",
  added: "#45B57E",
  addedSoft: "rgba(69,181,126,0.12)",
  removed: "#E08A9B",
  removedSoft: "rgba(224,138,155,0.11)",
  star: "#E3C05F",
  washFaint: "rgba(196,212,238,0.05)",
  wash: "rgba(196,212,238,0.10)",
  washStrong: "rgba(196,212,238,0.16)",
  washBar: "rgba(196,212,238,0.42)",
  skeleton: "rgba(196,212,238,0.14)",
  fadeFrom: "rgba(196,212,238,0)",
  codeString: "#C2CCDB",
  codeNumber: "#ADB8C9",
  codeType: "#BAC5D6",
  codeProperty: "#CBD4E2",
  graphLevels: ["#171C26", "#1E4634", "#2A6B4A", "#3E9B66", "#57AB7A"],
};

export const lightPalette: Palette = {
  bg: "#F6F7F4",
  panel: "#FCFCFA",
  card: "#FDFDFB",
  raised: "#EEF0EA",
  raisedStrong: "#E2E6DB",
  glass: "rgba(255,255,255,0.55)",
  glassStrong: "rgba(255,255,255,0.74)",
  glassPressed: "rgba(28,36,24,0.08)",
  glassBorder: "rgba(28,36,24,0.10)",
  glassTint: "rgba(252,252,250,0.55)",
  glassTintStrong: "rgba(252,252,250,0.90)",
  glassSheen: "rgba(255,255,255,0.35)",
  specular: "rgba(255,255,255,0.65)",
  shadow: "#2A3324",
  separator: "rgba(28,36,24,0.08)",
  text: "#171C14",
  secondary: "#3E463A",
  muted: "#5A6557",
  faint: "#6E7A6B",
  accent: "#A9DA3C",
  accentPressed: "#93C22E",
  accentSoft: "rgba(110,148,24,0.14)",
  accentText: "#4C680E",
  accentBorder: "rgba(76,104,14,0.38)",
  onAccent: "#141A08",
  bronze: "#6B7563",
  danger: "#A93447",
  dangerSoft: "rgba(169,52,71,0.10)",
  line: "rgba(28,36,24,0.08)",
  lineStrong: "rgba(28,36,24,0.18)",
  stamp: "#98A294",
  success: "#1C7447",
  successSoft: "rgba(28,116,71,0.12)",
  codeBg: "rgba(28,36,24,0.045)",
  codePanel: "rgba(28,36,24,0.045)",
  scrim: "rgba(20,26,18,0.40)",
  whisper: "#4C680E",
  whisperSoft: "rgba(110,148,24,0.38)",
  whisperPink: "#4C680E",
  whisperBlue: "#4C680E",
  open: "#1C7447",
  openSoft: "rgba(28,116,71,0.12)",
  merged: "#6543C4",
  mergedSoft: "rgba(101,67,196,0.12)",
  closed: "#A93447",
  closedSoft: "rgba(169,52,71,0.10)",
  draft: "#5A6557",
  pending: "#8F5C0E",
  pendingSoft: "rgba(143,92,14,0.13)",
  info: "#2C5E99",
  infoSoft: "rgba(44,94,153,0.12)",
  added: "#1C7447",
  addedSoft: "rgba(28,116,71,0.11)",
  removed: "#A93447",
  removedSoft: "rgba(169,52,71,0.09)",
  star: "#8F6E0E",
  washFaint: "rgba(28,36,24,0.04)",
  wash: "rgba(28,36,24,0.06)",
  washStrong: "rgba(28,36,24,0.09)",
  washBar: "rgba(28,36,24,0.30)",
  skeleton: "rgba(28,36,24,0.10)",
  fadeFrom: "rgba(28,36,24,0)",
  codeString: "#43513C",
  codeNumber: "#5A6557",
  codeType: "#33402C",
  codeProperty: "#26301F",
  graphLevels: ["#E4E8DE", "#B7D9C2", "#7FBE97", "#3E9B66", "#1C7447"],
};

/** The live palette. Mutated in place by applyColorScheme. */
export const colors: Palette = { ...darkPalette };

let currentScheme: ColorScheme = "dark";

export function activeColorScheme(): ColorScheme {
  return currentScheme;
}

/**
 * Swap the live palette and the shared text styles to a scheme.
 * Callers re-render the tree afterwards; every inline style then
 * reads the new values.
 */
export function applyColorScheme(scheme: ColorScheme): void {
  currentScheme = scheme;
  Object.assign(colors, scheme === "light" ? lightPalette : darkPalette);
  const styles: { style: TextStyle; color: string }[] = [
    { style: largeTitle, color: colors.text },
    { style: fragment, color: colors.secondary },
    { style: body, color: colors.text },
    { style: rowTitle, color: colors.text },
    { style: rowSubtitle, color: colors.muted },
    { style: groupHeader, color: colors.muted },
  ];
  for (const { style, color } of styles) {
    (style as { color?: string }).color = color;
  }
}

/**
 * Radius scale, one geometry for every surface. Nested surfaces
 * step down one tier so inner corners stay optically concentric
 * with their parent: sheet 28 holds cards 20 holds controls 14
 * holds chips 10. The dock is a true pill; its raised center
 * button is a true circle. Nothing uses an off-scale radius.
 */
export const radius = {
  xs: 6, sm: 10, md: 14, lg: 20, xl: 28,
  group: 20, control: 14, sheet: 28, dock: 999, pill: 999, iconSquare: 0,
} as const;

/** 4pt spacing rhythm. Every margin and padding lands on this grid. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** Shared layout grid. Screens use these instead of ad hoc values. */
export const layout = {
  screenInset: 16,
  rowInset: 16,
  rowMinHeight: 52,
  iconSquare: 20,
  iconSquareLarge: 20,
  iconGap: 12,
  separatorInset: 48,
  separatorInsetLarge: 48,
  touchTarget: 44,
} as const;

export const fonts = {
  body: "HeraclesBody",
  bodyMedium: "HeraclesBodyMedium",
  bodySemi: "HeraclesBodySemi",
  bodyBold: "HeraclesBodyBold",
  mono: "HeraclesMono",
  monoBold: "HeraclesMonoBold",
  serif: "HeraclesSerif",
  serifItalic: "HeraclesSerifItalic",
} as const;

/**
 * Type scale. One sans family carries every functional role with
 * distinct loaded weights; hierarchy comes from size, weight, and
 * spacing. Space Mono is for usernames, counts, and code-adjacent
 * values, always tabular where numbers align.
 */
export const typeScale = {
  largeTitle: { fontFamily: fonts.bodyBold, fontSize: 29, lineHeight: 34, letterSpacing: -0.6 },
  fragment: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21 },
  title: { fontFamily: fonts.bodyBold, fontSize: 20, lineHeight: 25, letterSpacing: -0.3 },
  rowTitle: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 21, letterSpacing: -0.2 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
  rowSubtitle: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18, letterSpacing: 0.1 },
  caption: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 17, letterSpacing: 0.1 },
  groupHeader: {
    fontFamily: fonts.bodySemi, fontSize: 11, lineHeight: 15,
    letterSpacing: 0.8, textTransform: "uppercase" as const,
  },
  mono: { fontFamily: fonts.mono, fontVariant: ["tabular-nums"] as const },
} as const;

export const largeTitle: TextStyle = { ...typeScale.largeTitle, color: colors.text };
export const fragment: TextStyle = { ...typeScale.fragment, color: colors.secondary };
export const body: TextStyle = { ...typeScale.body, color: colors.text };
export const rowTitle: TextStyle = { ...typeScale.rowTitle, color: colors.text };
export const rowSubtitle: TextStyle = { ...typeScale.rowSubtitle, color: colors.muted };
export const groupHeader: TextStyle = { ...typeScale.groupHeader, color: colors.muted };
export const mono: TextStyle = { ...typeScale.mono };
export const serifItalic: TextStyle = fragment;

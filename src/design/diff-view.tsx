import { memo, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  View,
  type LayoutChangeEvent,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import {
  ChevronRight,
  FileDiff,
  FileMinus,
  FilePen,
  FilePlus,
  FileSymlink,
} from "lucide-react-native";

import { HighlightedLine } from "@/design/code-view";
import {
  detectLanguage,
  plainLine,
  tokenize,
  type Language,
  type Token,
} from "@/design/highlight";
import { springs, useReducedMotion } from "@/design/motion";
import { colors, fonts, mono } from "@/design/theme";
import { useThemeScheme } from "@/lib/theme";

/**
 * Reusable unified diff renderer for one changed file.
 *
 * The card has one clean border and no decorative top strip. The header
 * collapses the body with a spring on height and opacity plus chevron
 * rotation; reduced motion swaps instantly. Diff lines carry old and
 * new line numbers, hunk headers, added and removed tints, and syntax
 * highlighting from the owned tokenizer. Highlighting runs on each side
 * of a hunk separately (old side: context plus removals, new side:
 * context plus additions) so multiline strings and comments keep their
 * state instead of breaking at every changed line.
 */

export type DiffFileStatus =
  | "added"
  | "removed"
  | "modified"
  | "renamed"
  | "copied"
  | "changed"
  | "unchanged"
  | (string & {});

export interface DiffFile {
  filename: string;
  status: DiffFileStatus;
  additions: number;
  deletions: number;
  patch?: string | null;
  previousFilename?: string | null;
}

export type DiffRowKind = "hunk" | "added" | "removed" | "context" | "meta";

export interface DiffRow {
  kind: DiffRowKind;
  /** Line content without the leading +, -, or space marker. */
  text: string;
  oldLine: number | null;
  newLine: number | null;
}

const DIFF_FONT_SIZE = 12;
const DIFF_LINE_HEIGHT = 18;
const DIFF_INITIAL_ROWS = 400;
const DIFF_ROW_PAGE = 400;
const DIFF_MAX_HIGHLIGHT_CHARS = 150_000;
const AUTO_EXPAND_MAX_ROWS = 400;

/** Parse a unified diff patch into rows with old and new line numbers. */
export function parseUnifiedDiff(patch: string): DiffRow[] {
  const rows: DiffRow[] = [];
  const lines = patch.replace(/\r\n?/g, "\n").split("\n");
  let oldLine = 0;
  let newLine = 0;
  let inHunk = false;

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index] ?? "";
    const hunk = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunk) {
      oldLine = Number(hunk[1]);
      newLine = Number(hunk[2]);
      inHunk = true;
      rows.push({ kind: "hunk", text: line, oldLine: null, newLine: null });
      continue;
    }
    if (!inHunk) {
      // File headers and other preamble before the first hunk.
      if (
        line.startsWith("diff ") ||
        line.startsWith("index ") ||
        line.startsWith("---") ||
        line.startsWith("+++") ||
        line.startsWith("rename ") ||
        line.startsWith("similarity ") ||
        line.startsWith("Binary files") ||
        line.startsWith("new file") ||
        line.startsWith("deleted file") ||
        line.startsWith("old mode") ||
        line.startsWith("new mode") ||
        line === ""
      ) {
        continue;
      }
      // A patch fragment without hunk headers: number from 1.
      inHunk = true;
      oldLine = 1;
      newLine = 1;
    }
    if (line.startsWith("\\")) {
      rows.push({ kind: "meta", text: line.replace(/^\\\s*/, ""), oldLine: null, newLine: null });
    } else if (line.startsWith("+")) {
      rows.push({ kind: "added", text: line.slice(1), oldLine: null, newLine: newLine++ });
    } else if (line.startsWith("-")) {
      rows.push({ kind: "removed", text: line.slice(1), oldLine: oldLine++, newLine: null });
    } else if (line.startsWith(" ") || line === "") {
      if (line === "" && index === lines.length - 1) continue;
      rows.push({
        kind: "context",
        text: line.startsWith(" ") ? line.slice(1) : line,
        oldLine: oldLine++,
        newLine: newLine++,
      });
    } else {
      rows.push({ kind: "meta", text: line, oldLine: null, newLine: null });
    }
  }
  return rows;
}

function highlightRows(rows: DiffRow[], language: Language, enabled: boolean): Token[][] {
  const result: Token[][] = rows.map((row) => plainLine(row.text));
  if (!enabled || language === "plain") return result;

  let segmentStart = 0;
  const flush = (end: number) => {
    const segment = rows.slice(segmentStart, end);
    const oldSide = segment.filter((row) => row.kind === "context" || row.kind === "removed");
    const newSide = segment.filter((row) => row.kind === "context" || row.kind === "added");
    const oldTokens = tokenize(oldSide.map((row) => row.text).join("\n"), language);
    const newTokens = tokenize(newSide.map((row) => row.text).join("\n"), language);
    let oldIndex = 0;
    let newIndex = 0;
    segment.forEach((row, offset) => {
      const target = segmentStart + offset;
      if (row.kind === "removed") {
        result[target] = oldTokens[oldIndex++] ?? plainLine(row.text);
      } else if (row.kind === "added") {
        result[target] = newTokens[newIndex++] ?? plainLine(row.text);
      } else if (row.kind === "context") {
        oldIndex++;
        result[target] = newTokens[newIndex++] ?? plainLine(row.text);
      }
    });
  };

  rows.forEach((row, index) => {
    if (row.kind === "hunk" || row.kind === "meta") {
      flush(index);
      segmentStart = index + 1;
    }
  });
  flush(rows.length);
  return result;
}

interface StatusMeta {
  icon: ComponentType<{ size: number; color: string }>;
  color: string;
  background: string;
  label: string;
}

function statusMeta(status: DiffFileStatus): StatusMeta {
  switch (status) {
    case "added":
      return { icon: FilePlus, color: colors.added, background: colors.addedSoft, label: "Added" };
    case "removed":
      return { icon: FileMinus, color: colors.removed, background: colors.removedSoft, label: "Removed" };
    case "renamed":
      return { icon: FileSymlink, color: colors.bronze, background: colors.washStrong, label: "Renamed" };
    case "copied":
      return { icon: FileSymlink, color: colors.bronze, background: colors.washStrong, label: "Copied" };
    case "modified":
    case "changed":
      return { icon: FilePen, color: colors.codeType, background: colors.washStrong, label: "Modified" };
    default:
      return { icon: FileDiff, color: colors.muted, background: colors.washFaint, label: "Changed" };
  }
}

const DiffRowView = memo(function DiffRowView({
  row,
  tokens,
  gutterWidth,
}: {
  row: DiffRow;
  tokens: Token[];
  gutterWidth: number;
}) {
  useThemeScheme();
  const codeOffset = gutterWidth * 2 + 18;
  if (row.kind === "hunk") {
    return (
      <View
        style={{
          minHeight: DIFF_LINE_HEIGHT + 6,
          justifyContent: "center",
          backgroundColor: colors.washFaint,
          paddingLeft: codeOffset,
          paddingRight: 16,
        }}
      >
        <Text style={{ ...mono, fontSize: 11.5, lineHeight: DIFF_LINE_HEIGHT, color: colors.muted }}>
          {row.text}
        </Text>
      </View>
    );
  }
  if (row.kind === "meta") {
    return (
      <View style={{ minHeight: DIFF_LINE_HEIGHT, justifyContent: "center", paddingLeft: codeOffset, paddingRight: 16 }}>
        <Text
          style={{
            ...mono,
            fontSize: 11.5,
            lineHeight: DIFF_LINE_HEIGHT,
            color: colors.faint,
            fontStyle: "italic",
          }}
        >
          {row.text}
        </Text>
      </View>
    );
  }
  const background =
    row.kind === "added"
      ? colors.addedSoft
      : row.kind === "removed"
        ? colors.removedSoft
        : "transparent";
  const sign = row.kind === "added" ? "+" : row.kind === "removed" ? "-" : " ";
  const signColor =
    row.kind === "added" ? colors.added : row.kind === "removed" ? colors.removed : colors.faint;
  const gutterStyle = {
    ...mono,
    width: gutterWidth,
    textAlign: "right" as const,
    paddingRight: 8,
    fontSize: 11,
    lineHeight: DIFF_LINE_HEIGHT,
    color: colors.faint,
  };
  return (
    <View style={{ flexDirection: "row", minHeight: DIFF_LINE_HEIGHT, backgroundColor: background }}>
      <Text style={gutterStyle}>{row.oldLine ?? ""}</Text>
      <Text style={gutterStyle}>{row.newLine ?? ""}</Text>
      <Text
        style={{
          ...mono,
          width: 18,
          textAlign: "center",
          fontSize: DIFF_FONT_SIZE,
          lineHeight: DIFF_LINE_HEIGHT,
          color: signColor,
        }}
      >
        {sign}
      </Text>
      <HighlightedLine
        tokens={tokens}
        fontSize={DIFF_FONT_SIZE}
        lineHeight={DIFF_LINE_HEIGHT}
        selectable
        style={{ paddingRight: 16 }}
      />
    </View>
  );
});

export function DiffFileView({
  file,
  defaultExpanded,
  style,
}: {
  file: DiffFile;
  /** Defaults to expanded for patches up to 400 rows, collapsed beyond. */
  defaultExpanded?: boolean;
  style?: ViewStyle;
}) {
  const reduced = useReducedMotion();
  const rows = useMemo(
    () => (file.patch ? parseUnifiedDiff(file.patch) : []),
    [file.patch],
  );
  const language = useMemo(() => detectLanguage(file.filename), [file.filename]);
  const tokenLines = useMemo(
    () =>
      highlightRows(
        rows,
        language,
        (file.patch?.length ?? 0) <= DIFF_MAX_HIGHLIGHT_CHARS,
      ),
    [rows, language, file.patch],
  );

  const [expanded, setExpanded] = useState(
    () => defaultExpanded ?? rows.length <= AUTO_EXPAND_MAX_ROWS,
  );
  const [mounted, setMounted] = useState(expanded);
  const [visibleRows, setVisibleRows] = useState(DIFF_INITIAL_ROWS);
  const [contentHeight, setContentHeight] = useState(0);
  const hasToggled = useRef(false);

  const height = useSharedValue(expanded ? -1 : 0);
  const opacity = useSharedValue(expanded ? 1 : 0);
  const chevron = useSharedValue(expanded ? 90 : 0);

  useEffect(() => {
    setVisibleRows(DIFF_INITIAL_ROWS);
  }, [file.patch]);

  // Reset collapse state if a list reuses this component for a new file.
  const previousFilename = useRef(file.filename);
  useEffect(() => {
    if (previousFilename.current === file.filename) return;
    previousFilename.current = file.filename;
    const nextExpanded = defaultExpanded ?? rows.length <= AUTO_EXPAND_MAX_ROWS;
    hasToggled.current = false;
    setExpanded(nextExpanded);
    setMounted(nextExpanded);
    setContentHeight(0);
    height.value = nextExpanded ? -1 : 0;
    opacity.value = nextExpanded ? 1 : 0;
    chevron.value = nextExpanded ? 90 : 0;
  }, [file.filename, defaultExpanded, rows.length, height, opacity, chevron]);

  useEffect(() => {
    if (contentHeight <= 0) return;
    const target = expanded ? contentHeight : 0;
    if (reduced || !hasToggled.current) {
      height.value = target;
      opacity.value = expanded ? 1 : 0;
      chevron.value = expanded ? 90 : 0;
    } else {
      height.value = withSpring(target, springs.gentle);
      opacity.value = withSpring(expanded ? 1 : 0, springs.gentle);
      chevron.value = withSpring(expanded ? 90 : 0, springs.snappy);
    }
  }, [expanded, contentHeight, reduced, height, opacity, chevron]);

  const bodyStyle = useAnimatedStyle(() => ({
    height: height.value < 0 ? undefined : height.value,
    opacity: opacity.value,
  }));
  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${chevron.value}deg` }],
  }));

  function toggle() {
    hasToggled.current = true;
    if (!expanded) setMounted(true);
    setExpanded((value) => !value);
  }

  function measure(event: LayoutChangeEvent) {
    const next = event.nativeEvent.layout.height;
    setContentHeight((current) => (Math.abs(current - next) > 0.5 ? next : current));
  }

  const meta = statusMeta(file.status);
  const StatusIcon = meta.icon;
  const maxLineNumber = rows.reduce(
    (max, row) => Math.max(max, row.oldLine ?? 0, row.newLine ?? 0),
    0,
  );
  const gutterWidth = String(Math.max(maxLineNumber, 1)).length * 7 + 12;
  const shownRows = Math.min(visibleRows, rows.length);
  const displayName =
    file.previousFilename && file.previousFilename !== file.filename
      ? `${file.previousFilename} → ${file.filename}`
      : file.filename;
  const emptyMessage =
    file.status === "renamed" && file.additions === 0 && file.deletions === 0
      ? "Renamed without content changes."
      : "No diff to show. The file may be binary or too large.";

  return (
    <View
      style={[
        {
          borderRadius: 20,
          overflow: "hidden",
          backgroundColor: colors.codePanel,
          borderWidth: 1,
          borderColor: colors.separator,
        },
        style,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${meta.label} file ${file.filename}, ${file.additions} additions, ${file.deletions} deletions`}
        accessibilityState={{ expanded }}
        onPress={toggle}
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 12,
          paddingVertical: 10,
          minHeight: 48,
        }}
      >
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: 8,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: meta.background,
            marginRight: 10,
          }}
        >
          <StatusIcon size={15} color={meta.color} />
        </View>
        <Text
          style={{ ...mono, flex: 1, fontSize: 12.5, color: colors.text }}
          numberOfLines={1}
        >
          {displayName}
        </Text>
        <Text style={{ ...mono, fontSize: 12, marginLeft: 10 }}>
          <Text style={{ color: colors.added }}>+{file.additions}</Text>
          <Text style={{ color: colors.faint }}> </Text>
          <Text style={{ color: colors.removed }}>-{file.deletions}</Text>
        </Text>
        <Animated.View style={[{ marginLeft: 6 }, chevronStyle]}>
          <ChevronRight size={16} color={colors.faint} />
        </Animated.View>
      </Pressable>

      {mounted ? (
        <Animated.View
          style={[{ overflow: "hidden" }, bodyStyle]}
          accessibilityElementsHidden={!expanded}
          importantForAccessibility={expanded ? "auto" : "no-hide-descendants"}
        >
          <View
            onLayout={measure}
            style={{ borderTopWidth: 1, borderTopColor: colors.separator }}
          >
            {rows.length === 0 ? (
              <Text
                style={{
                  fontFamily: fonts.body,
                  fontSize: 13,
                  lineHeight: 19,
                  color: colors.muted,
                  paddingHorizontal: 14,
                  paddingVertical: 14,
                }}
              >
                {emptyMessage}
              </Text>
            ) : (
              <>
                <ScrollView
                  horizontal
                  nestedScrollEnabled
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ minWidth: "100%" }}
                >
                  <View
                    style={{
                      paddingVertical: 8,
                      minWidth: "100%",
                      alignSelf: "flex-start",
                    }}
                  >
                    {rows.slice(0, shownRows).map((row, index) => (
                      <DiffRowView
                        key={index}
                        row={row}
                        tokens={tokenLines[index] ?? plainLine(row.text)}
                        gutterWidth={gutterWidth}
                      />
                    ))}
                  </View>
                </ScrollView>
                {shownRows < rows.length ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      borderTopWidth: 1,
                      borderTopColor: colors.separator,
                    }}
                  >
                    <Text style={{ ...mono, flex: 1, fontSize: 11.5, color: colors.faint }}>
                      Showing {shownRows} of {rows.length} lines.
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Show more diff lines for ${file.filename}`}
                      onPress={() => setVisibleRows((value) => value + DIFF_ROW_PAGE)}
                      hitSlop={8}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 14,
                        backgroundColor: "transparent",
                      }}
                    >
                      <Text style={{ ...mono, fontSize: 12, color: colors.accentText }}>
                        Show more
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </>
            )}
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}


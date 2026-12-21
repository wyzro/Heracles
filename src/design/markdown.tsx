import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Image, Linking, Pressable, ScrollView, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { Check, Copy } from "lucide-react-native";

import { HighlightedLine } from "@/design/code-view";
import {
  detectLanguage,
  languageLabel,
  plainLine,
  tokenize,
  type Token,
} from "@/design/highlight";
import { Fade } from "@/design/motion";
import { colors, fonts, mono } from "@/design/theme";
import { useThemeScheme } from "@/lib/theme";

/**
 * Safe markdown renderer owned by Heracles.
 *
 * Why not a library: the maintained React Native markdown packages either
 * render through a WebView, pull a large dependency tree, or style through
 * global rule overrides that fight the design system. This renderer
 * parses a practical flavored markdown subset (headings, paragraphs, lists,
 * task lists, code fences, tables, blockquotes, images, links, emphasis,
 * inline code, strikethrough) into native views. Raw HTML is never
 * executed; tags are stripped to text. Links open externally only for
 * http and https URLs.
 */

function openLink(url: string) {
  if (/^https?:\/\//i.test(url)) void Linking.openURL(url);
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern =
    /(!\[[^\]]*\]\([^)]+\)|\[[^\]]+\]\([^)]+\)|`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|~~[^~]+~~)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let counter = 0;
  const pushText = (value: string) => {
    if (value) nodes.push(value.replace(/<[^>]+>/g, ""));
  };
  while ((match = pattern.exec(text)) !== null) {
    pushText(text.slice(lastIndex, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${counter++}`;
    if (token.startsWith("![")) {
      const url = token.slice(token.indexOf("(") + 1, -1).trim().split(/\s+/)[0] ?? "";
      nodes.push(<MarkdownImage key={key} url={url} />);
    } else if (token.startsWith("[")) {
      const label = token.slice(1, token.indexOf("]"));
      const url = token.slice(token.indexOf("(") + 1, -1).trim().split(/\s+/)[0] ?? "";
      nodes.push(
        <Text
          key={key}
          accessibilityRole="link"
          onPress={() => openLink(url)}
          style={{ color: colors.accentText, textDecorationLine: "underline" }}
        >
          {label}
        </Text>,
      );
    } else if (token.startsWith("`")) {
      nodes.push(
        <Text key={key} style={{ ...mono, fontSize: 13, color: colors.accentText, backgroundColor: colors.wash }}>
          {` ${token.slice(1, -1)} `}
        </Text>,
      );
    } else if (token.startsWith("**") || token.startsWith("__")) {
      nodes.push(
        <Text key={key} style={{ fontFamily: fonts.bodyBold, color: colors.text }}>
          {token.slice(2, -2)}
        </Text>,
      );
    } else if (token.startsWith("~~")) {
      nodes.push(
        <Text key={key} style={{ textDecorationLine: "line-through", color: colors.muted }}>
          {token.slice(2, -2)}
        </Text>,
      );
    } else {
      nodes.push(
        <Text key={key} style={{ fontFamily: fonts.bodyMedium, fontStyle: "italic", fontSize: 15 }}>
          {token.slice(1, -1)}
        </Text>,
      );
    }
    lastIndex = match.index + token.length;
  }
  pushText(text.slice(lastIndex));
  return nodes;
}

function MarkdownImage({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  if (!/^https?:\/\//i.test(url) || failed) return null;
  return (
    <Image
      source={{ uri: url }}
      accessibilityLabel="Image from README"
      onError={() => setFailed(true)}
      style={{ width: "100%", height: 180, borderRadius: 14, marginVertical: 8, backgroundColor: colors.raised }}
      resizeMode="contain"
    />
  );
}

const CODE_BLOCK_INITIAL_LINES = 400;
const CODE_BLOCK_LINE_PAGE = 400;
const CODE_BLOCK_MAX_HIGHLIGHT_CHARS = 60_000;

/**
 * Fenced code block: highlighted with the owned tokenizer, one clean
 * border, language label and copy in the header, and horizontal scroll
 * inside the block so long lines are never clipped at the right edge.
 * The scroll content keeps right padding, so the last character always
 * has breathing room when scrolled to the end.
 */
const CodeBlock = memo(function CodeBlock({ code, info }: { code: string; info: string }) {
  useThemeScheme();
  const [copied, setCopied] = useState(false);
  const [visibleLines, setVisibleLines] = useState(CODE_BLOCK_INITIAL_LINES);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    [],
  );

  const language = useMemo(() => detectLanguage(info), [info]);
  const tokenLines = useMemo<Token[][]>(() => {
    const source = code.replace(/\n$/, "");
    if (source.length > CODE_BLOCK_MAX_HIGHLIGHT_CHARS) {
      return source.split("\n").map(plainLine);
    }
    return tokenize(source, language);
  }, [code, language]);

  const totalLines = tokenLines.length;
  const shownLines = Math.min(visibleLines, totalLines);

  async function copy() {
    await Clipboard.setStringAsync(code);
    setCopied(true);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(false), 1600);
  }

  return (
    <View
      style={{
        marginVertical: 8,
        borderRadius: 14,
        overflow: "hidden",
        backgroundColor: colors.codePanel,
        borderWidth: 1,
        borderColor: colors.separator,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 14,
          paddingVertical: 6,
          borderBottomWidth: 1,
          borderBottomColor: colors.separator,
        }}
      >
        <Text style={{ ...mono, fontSize: 11, color: colors.faint }}>
          {info ? languageLabel(language) : "Code"}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Copy code block"
          onPress={() => void copy()}
          hitSlop={8}
          style={{
            width: 36,
            height: 32,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 10,
          }}
        >
          {copied ? (
            <Check size={15} color={colors.accentText} />
          ) : (
            <Copy size={14} color={colors.muted} />
          )}
        </Pressable>
      </View>
      <ScrollView
        horizontal
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ minWidth: "100%", paddingHorizontal: 14, paddingVertical: 12 }}
      >
        <View style={{ alignSelf: "flex-start", minWidth: "100%" }}>
          {tokenLines.slice(0, shownLines).map((tokens, index) => (
            <HighlightedLine key={index} tokens={tokens} selectable style={{ paddingRight: 14 }} />
          ))}
        </View>
      </ScrollView>
      {shownLines < totalLines ? (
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
            Showing {shownLines} of {totalLines} lines.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Show more code lines"
            onPress={() => setVisibleLines((value) => value + CODE_BLOCK_LINE_PAGE)}
            hitSlop={8}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 14,
              backgroundColor: "transparent",
            }}
          >
            <Text style={{ ...mono, fontSize: 12, color: colors.accentText }}>Show more</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
});

function paragraphStyle() {
  return {
    fontFamily: fonts.body, fontSize: 15, lineHeight: 23, color: colors.secondary,
  } as const;
}

export function Markdown({ source }: { source: string }) {
  const scheme = useThemeScheme();
  return useMemo(() => renderMarkdown(source), [scheme, source]);
}

function renderMarkdown(source: string): ReactNode {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();
    if (!trimmed) { i++; continue; }

    const fence = trimmed.match(/^(```+|~~~+)\s*(.*)$/);
    if (fence) {
      const marker = (fence[1] ?? "```").slice(0, 3);
      const info = (fence[2] ?? "").trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !(lines[i] ?? "").trim().startsWith(marker)) {
        codeLines.push(lines[i++] ?? "");
      }
      i++;
      blocks.push(<CodeBlock key={key++} code={codeLines.join("\n")} info={info} />);
      continue;
    }

    const heading = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = (heading[1] ?? "#").length;
      const size = level === 1 ? 24 : level === 2 ? 20 : level === 3 ? 17 : 15;
      blocks.push(
        <Text
          key={key++}
          style={{
            fontFamily: fonts.bodyBold, letterSpacing: -0.4,
            fontSize: size, lineHeight: size + 6, color: colors.text,
            marginTop: blocks.length === 0 ? 2 : 18, marginBottom: 6,
          }}
        >
          {renderInline((heading[2] ?? "").replace(/\s+#*$/, ""), `h${key}`)}
        </Text>,
      );
      i++;
      continue;
    }

    if (/^([-*_])(\s*\1){2,}$/.test(trimmed)) {
      blocks.push(<View key={key++} style={{ height: 14 }} />);
      i++;
      continue;
    }

    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? "").trim().startsWith(">")) {
        quoteLines.push((lines[i] ?? "").trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push(
        <View key={key++} style={{ flexDirection: "row", marginVertical: 8 }}>
          <View style={{ width: 3, borderRadius: 2, backgroundColor: colors.accent, marginRight: 12 }} />
          <Text style={{ flex: 1, fontFamily: fonts.bodyMedium, fontStyle: "italic", fontSize: 15, lineHeight: 22, color: colors.secondary }}>
            {renderInline(quoteLines.join(" "), `q${key}`)}
          </Text>
        </View>,
      );
      continue;
    }

    if (trimmed.startsWith("|") && i + 1 < lines.length && /^\|?[\s:|-]+\|?$/.test((lines[i + 1] ?? "").trim())) {
      const parseRow = (row: string) => row.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
      const header = parseRow(lines[i] ?? "");
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && (lines[i] ?? "").trim().startsWith("|")) rows.push(parseRow(lines[i++] ?? ""));
      blocks.push(
        <ScrollView key={key++} horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 8 }}>
          <View style={{ borderRadius: 14, overflow: "hidden", backgroundColor: colors.washFaint }}>
            <View style={{ flexDirection: "row", backgroundColor: colors.wash }}>
              {header.map((cell, index) => (
                <Text key={index} style={{ width: 130, padding: 10, fontFamily: fonts.bodySemi, fontSize: 13, color: colors.text }}>
                  {renderInline(cell, `th${key}-${index}`)}
                </Text>
              ))}
            </View>
            {rows.map((row, rowIndex) => (
              <View key={rowIndex} style={{ flexDirection: "row", backgroundColor: rowIndex % 2 ? colors.washFaint : "transparent" }}>
                {row.map((cell, index) => (
                  <Text key={index} style={{ width: 130, padding: 10, fontFamily: fonts.body, fontSize: 13, color: colors.secondary }}>
                    {renderInline(cell, `td${key}-${rowIndex}-${index}`)}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>,
      );
      continue;
    }

    const listItem = trimmed.match(/^([-*+]|\d+[.)])\s+(.*)$/);
    if (listItem) {
      const items: { text: string; checked: boolean | null; ordered: boolean }[] = [];
      while (i < lines.length) {
        const item = (lines[i] ?? "").trim().match(/^([-*+]|\d+[.)])\s+(.*)$/);
        if (!item) break;
        const task = (item[2] ?? "").match(/^\[([ xX])\]\s+(.*)$/);
        items.push({
          text: task ? (task[2] ?? "") : (item[2] ?? ""),
          checked: task ? (task[1] ?? "").toLowerCase() === "x" : null,
          ordered: /^\d/.test(item[1] ?? ""),
        });
        i++;
      }
      blocks.push(
        <View key={key++} style={{ marginVertical: 6 }}>
          {items.map((item, index) => (
            <View key={index} style={{ flexDirection: "row", marginBottom: 5, paddingLeft: 4 }}>
              <Text style={{ width: 24, fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accentText }}>
                {item.checked !== null ? (item.checked ? "✓" : "○") : item.ordered ? `${index + 1}.` : "·"}
              </Text>
              <Text style={{ flex: 1, ...paragraphStyle(), color: item.checked ? colors.muted : colors.secondary }}>
                {renderInline(item.text, `li${key}-${index}`)}
              </Text>
            </View>
          ))}
        </View>,
      );
      continue;
    }

    if (/^!\[[^\]]*\]\([^)]+\)$/.test(trimmed)) {
      const url = trimmed.slice(trimmed.indexOf("(") + 1, -1).trim().split(/\s+/)[0] ?? "";
      blocks.push(<MarkdownImage key={key++} url={url} />);
      i++;
      continue;
    }

    const paragraphLines: string[] = [trimmed];
    i++;
    while (
      i < lines.length &&
      (lines[i] ?? "").trim() &&
      !/^(#{1,6}\s|```|~~~|>|[-*+]\s|\d+[.)]\s|\|)/.test((lines[i] ?? "").trim())
    ) {
      paragraphLines.push((lines[i] ?? "").trim());
      i++;
    }
    blocks.push(
      <Text key={key++} style={{ ...paragraphStyle(), marginVertical: 5 }}>
        {renderInline(paragraphLines.join(" "), `p${key}`)}
      </Text>,
    );
  }

  return <Fade>{blocks}</Fade>;
}


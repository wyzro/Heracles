import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View, type TextStyle } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import * as Clipboard from "expo-clipboard";
import { Check, Copy, Minus, Plus, WrapText } from "lucide-react-native";

import {
  detectLanguage,
  languageLabel,
  plainLine,
  tokenStyle,
  tokenize,
  withinHighlightBudget,
  type Token,
} from "@/design/highlight";
import { useReducedMotion } from "@/design/motion";
import { colors, mono } from "@/design/theme";
import { useThemeScheme } from "@/lib/theme";

/**
 * Native code viewer. Highlighting comes from the owned tokenizer in
 * highlight.ts and renders as nested native text, so selection, wrap,
 * and scrolling stay platform behavior. Long lines scroll horizontally
 * and are never clipped; wrap is a user toggle. Very large files fall
 * back to plain text and render in pages so opening one stays cheap.
 */

export const CODE_FONT_SIZE = 12.5;
export const CODE_LINE_HEIGHT = 19;

const INITIAL_VISIBLE_LINES = 2_000;
const VISIBLE_LINE_PAGE = 2_000;
const ANIMATED_ROWS = 40;

/** One highlighted line of code as nested native text. */
export const HighlightedLine = memo(function HighlightedLine({
  tokens,
  fontSize = CODE_FONT_SIZE,
  lineHeight = CODE_LINE_HEIGHT,
  selectable = false,
  style,
}: {
  tokens: Token[];
  fontSize?: number;
  lineHeight?: number;
  selectable?: boolean;
  style?: TextStyle;
}) {
  useThemeScheme();
  if (tokens.length === 0) {
    return (
      <Text selectable={selectable} style={[{ ...mono, fontSize, lineHeight, color: colors.secondary }, style]}>
        {" "}
      </Text>
    );
  }
  return (
    <Text
      selectable={selectable}
      style={[{ ...mono, fontSize, lineHeight, color: colors.secondary }, style]}
    >
      {tokens.map((token, index) => {
        const tint = tokenStyle(token.kind);
        return (
          <Text
            key={index}
            style={{ color: tint.color, fontStyle: tint.italic ? "italic" : "normal" }}
          >
            {token.text}
          </Text>
        );
      })}
    </Text>
  );
});

const CodeRow = memo(function CodeRow({
  tokens,
  lineNumber,
  gutterWidth,
  wrap,
  animate,
  fontSize,
}: {
  tokens: Token[];
  lineNumber: number;
  gutterWidth: number;
  wrap: boolean;
  animate: boolean;
  fontSize: number;
}) {
  useThemeScheme();
  const reduced = useReducedMotion();
  const row = (
    <>
      <Text
        style={{
          ...mono,
          width: gutterWidth,
          textAlign: "right",
          paddingRight: 12,
          fontSize: Math.max(10, fontSize - 0.5),
          lineHeight: fontSize * 1.52,
          color: colors.faint,
        }}
      >
        {lineNumber}
      </Text>
      <HighlightedLine
        tokens={tokens}
        fontSize={fontSize}
        lineHeight={fontSize * 1.52}
        selectable
        style={{ flex: wrap ? 1 : undefined, paddingRight: 16 }}
      />
    </>
  );
  if (reduced || !animate) {
    return <View style={{ flexDirection: "row" }}>{row}</View>;
  }
  return (
    <Animated.View
      entering={FadeIn.delay((lineNumber - 1) * 18).duration(260)}
      style={{ flexDirection: "row" }}
    >
      {row}
    </Animated.View>
  );
});

export function CodeView({ code, fileName }: { code: string; fileName: string }) {
  const reduced = useReducedMotion();
  const [wrap, setWrap] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fontSize, setFontSize] = useState(CODE_FONT_SIZE);
  const [visibleLines, setVisibleLines] = useState(INITIAL_VISIBLE_LINES);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setVisibleLines(INITIAL_VISIBLE_LINES);
  }, [code]);

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    [],
  );

  const language = useMemo(() => detectLanguage(fileName), [fileName]);
  const highlighted = useMemo(() => withinHighlightBudget(code), [code]);
  const tokenLines = useMemo<Token[][]>(() => {
    const source = code.replace(/\n$/, "");
    if (!highlighted) return source.split("\n").map(plainLine);
    return tokenize(source, language);
  }, [code, highlighted, language]);

  const totalLines = tokenLines.length;
  const shownLines = Math.min(visibleLines, totalLines);
  const gutterWidth = String(totalLines).length * 8 + 18;

  async function copy() {
    await Clipboard.setStringAsync(code);
    setCopied(true);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(false), 1600);
  }

  return (
    <View
      style={{
        borderRadius: 20,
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
          paddingVertical: 9,
          borderBottomWidth: 1,
          borderBottomColor: colors.separator,
        }}
      >
        <Text
          style={{ ...mono, flex: 1, fontSize: 12, color: colors.muted }}
          numberOfLines={1}
        >
          {fileName} · {totalLines} lines · {languageLabel(language)}
        </Text>
        <View style={{ flexDirection: "row" }}>
          {[{label:"Decrease code size",icon:<Minus size={15} color={colors.muted}/>,delta:-1},{label:"Increase code size",icon:<Plus size={15} color={colors.muted}/>,delta:1}].map((b)=>(<Pressable key={b.label} accessibilityRole="button" accessibilityLabel={b.label} onPress={()=>setFontSize((v)=>Math.min(17,Math.max(10.5,v+b.delta)))} hitSlop={8} style={{width:32,height:32,alignItems:"center",justifyContent:"center"}}>{b.icon}</Pressable>))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={wrap ? "Disable line wrap" : "Enable line wrap"}
            accessibilityState={{ selected: wrap }}
            onPress={() => setWrap((value) => !value)}
            hitSlop={8}
            style={{
              width: 36,
              height: 32,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 10,
              backgroundColor: wrap ? colors.accentSoft : "transparent",
            }}
          >
            <WrapText size={16} color={wrap ? colors.accentText : colors.muted} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Copy file contents"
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
              <Animated.View
                key="copied"
                entering={reduced ? undefined : FadeIn.duration(180)}
              >
                <Check size={16} color={colors.accentText} />
              </Animated.View>
            ) : (
              <Copy size={15} color={colors.muted} />
            )}
          </Pressable>
        </View>
      </View>

      <ScrollView
        horizontal={!wrap}
        scrollEnabled={!wrap}
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ minWidth: "100%" }}
      >
        <View
          style={{
            paddingVertical: 12,
            minWidth: "100%",
            alignSelf: wrap ? "stretch" : "flex-start",
          }}
        >
          {tokenLines.slice(0, shownLines).map((tokens, index) => (
            <CodeRow
              key={index}
              tokens={tokens}
              lineNumber={index + 1}
              gutterWidth={gutterWidth}
              wrap={wrap}
              animate={index < ANIMATED_ROWS}
              fontSize={fontSize}
            />
          ))}
        </View>
      </ScrollView>

      {shownLines < totalLines || !highlighted ? (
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
            {!highlighted
              ? "Highlighting off for this large file."
              : `Showing ${shownLines} of ${totalLines} lines.`}
          </Text>
          {shownLines < totalLines ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Show more lines"
              onPress={() => setVisibleLines((value) => value + VISIBLE_LINE_PAGE)}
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
          ) : null}
        </View>
      ) : null}
    </View>
  );
}


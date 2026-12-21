import { useCallback, useMemo, useRef, type ReactNode } from "react";
import { Pressable, RefreshControl, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronLeft } from "lucide-react-native";

import { FloatingButton, GlassSurface } from "@/design/components";
import { PaginationFooter, ScaffoldScrollContext, type PaginationFooterProps } from "@/design/list";
import { AmbientBackground } from "@/design/identity";
import {
  CountUp,
  Rise,
  haptic,
  useCollapsingHeader,
} from "@/design/motion";
import { labelDotColor } from "@/design/semantic";
import { colors, fonts, mono, radius } from "@/design/theme";

export { haptic };

/**
 * Stack screen scaffold with floating chrome only: a circular
 * glass back button, circular glass toolbar actions, and the title
 * as a small glass pill that materializes once content scrolls
 * beneath. No header bar, no background strip, no dividing line.
 * Pull to refresh with a haptic tick; infinite scroll near the
 * bottom. Collapse runs on the UI thread.
 */
export function DetailScaffold({
  title, fragment, toolbar, refreshing = false, onRefresh, onEndReached,
  bottomInset = 48, virtualized = false, children,
}: {
  title: string;
  fragment?: string;
  toolbar?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  onEndReached?: () => void;
  bottomInset?: number;
  /**
   * The child is a VirtualList that owns scrolling. The scaffold
   * supplies the collapsing header handler, refresh control, and
   * insets through context instead of wrapping in a ScrollView, and
   * pagination triggers from the list threshold rather than scroll
   * position.
   */
  virtualized?: boolean;
  children: ReactNode;
}) {
  void fragment;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const navHeight = insets.top + 52;
  const { scrollHandler, inlineTitleStyle } =
    useCollapsingHeader(virtualized ? undefined : onEndReached);
  // Stable identities, as in ScreenScaffold: a fresh context value
  // or refresh control re-renders the VirtualList subtree.
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;
  const onEndReachedRef = useRef(onEndReached);
  onEndReachedRef.current = onEndReached;
  const hasOnRefresh = onRefresh !== undefined;
  const refreshControl = useMemo(
    () =>
      hasOnRefresh ? (
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            haptic();
            onRefreshRef.current?.();
          }}
          progressViewOffset={navHeight}
          tintColor={colors.accent}
          colors={[colors.accent]}
          progressBackgroundColor={colors.raised}
        />
      ) : undefined,
    [hasOnRefresh, navHeight, refreshing],
  );
  const stableOnEndReached = useCallback(() => onEndReachedRef.current?.(), []);
  const scaffoldValue = useMemo(
    () => ({
      onScroll: scrollHandler,
      refreshControl,
      paddingTop: navHeight + 14,
      paddingBottom: bottomInset,
      scrollIndicatorTop: navHeight,
      onEndReached: stableOnEndReached,
    }),
    [bottomInset, navHeight, refreshControl, scrollHandler, stableOnEndReached],
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AmbientBackground />
      {virtualized ? (
        <ScaffoldScrollContext.Provider value={scaffoldValue}>
          <View style={{ flex: 1 }}>{children}</View>
        </ScaffoldScrollContext.Provider>
      ) : (
        <Animated.ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingTop: navHeight + 14, paddingBottom: bottomInset }}
          scrollIndicatorInsets={{ top: navHeight, bottom: bottomInset }}
          scrollEventThrottle={16}
          onScroll={scrollHandler}
          keyboardShouldPersistTaps="handled"
          refreshControl={refreshControl}
        >
          {children}
        </Animated.ScrollView>
      )}
      <View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: navHeight }}>
        <View style={{ flex: 1, paddingTop: insets.top, paddingHorizontal: 16, flexDirection: "row", alignItems: "center" }}>
          <FloatingButton
            label="Go back"
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))}
          >
            <ChevronLeft size={21} color={colors.text} />
          </FloatingButton>
          <View pointerEvents="none" style={{ flex: 1, alignItems: "center", paddingHorizontal: 10 }}>
            <Animated.View style={inlineTitleStyle}>
              <GlassSurface cornerRadius={999} intensity={48} style={{ height: 36, maxWidth: 230 }}>
                <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: 15 }}>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontFamily: fonts.bodySemi, fontSize: 14.5,
                      letterSpacing: -0.2, color: colors.text, textAlign: "center",
                    }}
                  >
                    {title}
                  </Text>
                </View>
              </GlassSurface>
            </Animated.View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minWidth: 44, justifyContent: "flex-end" }}>
            {toolbar}
          </View>
        </View>
      </View>
    </View>
  );
}

/** Stat strip with count up numbers, rising in as one group. */
export function StatGroup({
  stats,
  index = 1,
}: {
  stats: { label: string; value: number; accent?: boolean; onPress?: () => void }[];
  index?: number;
}) {
  return (
    <Rise index={index} style={{ marginHorizontal: 16 }}>
        <View
          style={{
            flexDirection: "row", paddingVertical: 16,
            backgroundColor: colors.panel,
            borderRadius: radius.group, overflow: "hidden",
          }}
        >
          {stats.map((stat, statIndex) => {
            void statIndex;
            const cellStyle = {
              flex: 1, alignItems: "center" as const, paddingHorizontal: 4,
            };
            const cell = (<>
              <CountUp
                value={stat.value}
                style={{
                  fontSize: 21,
                  color: stat.accent ? colors.accentText : colors.text,
                }}
              />
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ marginTop: 4, paddingBottom: 2, fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 16, color: colors.muted }}>
                {stat.label}
              </Text>
            </>);
            if (!stat.onPress) {
              return (
                <View key={stat.label} accessibilityLabel={`${stat.label}: ${stat.value}`} style={cellStyle}>
                  {cell}
                </View>
              );
            }
            return (
              <Pressable
                key={stat.label}
                accessibilityRole="button"
                accessibilityLabel={`${stat.label}: ${stat.value}`}
                onPress={stat.onPress}
                style={({ pressed }) => ({ ...cellStyle, opacity: pressed ? 0.55 : 1 })}
              >
                {cell}
              </Pressable>
            );
          })}
        </View>
    </Rise>
  );
}

/** Plain label text. No chip background. */
export function LabelChip({ name, color }: { name: string; color: string }) {
  const dot = labelDotColor(color);
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} />
      <Text style={{ marginLeft: 5, fontFamily: fonts.bodySemi, fontSize: 12, color: colors.secondary }}>{name}</Text>
    </View>
  );
}

/**
 * Pagination footer for the remaining scroll screens. Delegates to
 * the shared footer with its reserved height, spinner, end label,
 * and inline retry for a failed next page.
 */
export function LoadMoreFooter(props: PaginationFooterProps) {
  if (!props.loading && !props.error && props.hasNextPage !== false) return null;
  return <PaginationFooter {...props} />;
}

export function MonoText({ children, size = 12, color }: { children: ReactNode; size?: number; color?: string }) {
  return <Text style={{ ...mono, fontSize: size, color: color ?? colors.muted }}>{children}</Text>;
}

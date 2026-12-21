import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  View,
  type ImageStyle,
  type ViewStyle,
} from "react-native";
import Animated, {
  FadeIn,
  FadeOut,

  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { BlurView } from "expo-blur";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, CheckCircle2, ChevronRight, Eye, EyeOff, Search as SearchIcon, TriangleAlert, X } from "lucide-react-native";

import { describeError, GitHubApiError } from "@/github/errors";
import {
  PressableScale,
  Rise,
  Shimmer,
  haptic,
  hapticSelection,
  springs,
  useCollapsingHeader,
  useReducedMotion,
} from "@/design/motion";
import { AmbientBackground, Mark } from "@/design/identity";
import { useThemeScheme } from "@/lib/theme";
import { ScaffoldScrollContext } from "@/design/list";
import {
  body,
  colors,
  fonts,
  groupHeader,
  mono,
  radius,
  rowSubtitle,
  rowTitle,
} from "@/design/theme";

export { colors };

/**
 * Glass material layers, absolute fill: real blur, a mode aware
 * tint for legibility, and a faint sheen. iOS blurs natively and
 * web uses backdrop-filter. Android blur needs a target view, so
 * there the tint alone carries the material and runs stronger.
 * Glass belongs to the floating control layer only: circular
 * chrome buttons, search, segmented controls, and sheets. Content
 * sections are solid panels separated by whitespace.
 */
export function GlassBackdrop({
  intensity = 52,
  specular = false,
  cornerRadius = 0,
}: {
  intensity?: number;
  specular?: boolean;
  cornerRadius?: number;
}) {
  const scheme = useThemeScheme();
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute", top: 0, right: 0, bottom: 0, left: 0,
        borderRadius: cornerRadius, overflow: "hidden",
      }}
    >
      <BlurView
        tint={scheme}
        intensity={intensity}
        style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
      />
      <View
        style={{
          position: "absolute", top: 0, right: 0, bottom: 0, left: 0,
          backgroundColor:
            Platform.OS === "ios" ? colors.glassTint : colors.glassTintStrong,
        }}
      />
      <View
        style={{
          position: "absolute", top: 0, right: 0, bottom: 0, left: 0,
          backgroundColor: colors.glassSheen,
        }}
      />
      {specular ? (
        <View
          style={{
            position: "absolute", top: 0, left: 14, right: 14, height: 1,
            backgroundColor: colors.specular,
          }}
        />
      ) : null}
    </View>
  );
}

/**
 * Floating glass surface: blur and tint over whatever scrolls
 * beneath, a whisper of edge definition, and a soft tinted shadow
 * that runs lighter in light mode. For floating chrome, sheets,
 * search, and segmented controls.
 */
export function GlassSurface({
  children,
  style,
  cornerRadius = radius.group,
  intensity = 52,
}: {
  children?: ReactNode;
  style?: ViewStyle;
  cornerRadius?: number;
  intensity?: number;
}) {
  const scheme = useThemeScheme();
  return (
    <View
      style={[
        {
          borderRadius: cornerRadius,
          borderWidth: 1,
          borderColor: colors.glassBorder,
          shadowColor: colors.shadow,
          shadowOpacity: scheme === "light" ? 0.10 : 0.42,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 6 },
        },
        style,
      ]}
    >
      <GlassBackdrop intensity={intensity} cornerRadius={cornerRadius} />
      {children}
    </View>
  );
}

/**
 * Floating circular glass button: the only top chrome shape.
 * No bar behind it, no divider under it. Content scrolls beneath
 * and the blur keeps the icon legible. 44px target, spring press.
 */
export function FloatingButton({
  label,
  onPress,
  children,
  accessibilityState,
}: {
  label: string;
  onPress: () => void;
  children: ReactNode;
  accessibilityState?: { selected?: boolean };
}) {
  return (
    <PressableScale
      accessibilityLabel={label}
      accessibilityState={accessibilityState}
      onPress={onPress}
      hitSlop={4}
      hapticOnPress
    >
      <GlassSurface cornerRadius={22} intensity={48} style={{ width: 44, height: 44 }}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          {children}
        </View>
      </GlassSurface>
    </PressableScale>
  );
}

/** Toolbar actions are floating circular glass buttons. */
export function ToolbarButton({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <FloatingButton label={label} onPress={onPress}>
      {children}
    </FloatingButton>
  );
}

/**
 * Floating glass pill with a short label, for contextual actions
 * such as Edit. Same material as the circular buttons.
 */
export function FloatingPill({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children?: ReactNode;
}) {
  return (
    <PressableScale accessibilityLabel={label} onPress={onPress} hitSlop={4} hapticOnPress>
      <GlassSurface cornerRadius={22} intensity={48} style={{ height: 44 }}>
        <View
          style={{
            flex: 1, flexDirection: "row", alignItems: "center",
            paddingHorizontal: 16, gap: 6,
          }}
        >
          {children}
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 14.5, color: colors.text }}>
            {label}
          </Text>
        </View>
      </GlassSurface>
    </PressableScale>
  );
}

/**
 * Tab screen scaffold: ambient ground, scrolling content, and
 * floating chrome over it. There is no header bar, no background
 * strip, and no dividing line; the header row holds floating
 * circular glass buttons and, by default, a quiet title that fades
 * as content scrolls beneath. The tab bar sits in layout flow
 * below the scene, so bottom padding is plain breathing room.
 * Pull to
 * refresh stays native with a haptic tick on trigger.
 */
export function ScreenScaffold({
  title,
  fragment,
  toolbar,
  header,
  refreshing = false,
  onRefresh,
  onEndReached,
  bottomInset = 32,
  virtualized = false,
  children,
}: {
  title: string;
  fragment?: string;
  toolbar?: ReactNode;
  /** Custom top chrome replacing mark, title, and toolbar. */
  header?: ReactNode;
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
  const insets = useSafeAreaInsets();
  const navHeight = insets.top + 52;
  const { scrollHandler, largeTitleStyle } =
    useCollapsingHeader(virtualized ? undefined : onEndReached);
  // Stable identities: a fresh context value or refresh control on
  // every scaffold render re-renders the VirtualList subtree even
  // when only the refresh spinner state changed.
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

      <View
        pointerEvents="box-none"
        style={{ position: "absolute", top: 0, left: 0, right: 0, height: navHeight }}
      >
        <View
          pointerEvents="box-none"
          style={{
            flex: 1, paddingTop: insets.top, paddingHorizontal: 16,
            flexDirection: "row", alignItems: "center",
          }}
        >
          {header ? header : (<>
            <Animated.View pointerEvents="none" style={[{ flex: 1 }, largeTitleStyle]}>
              <Text
                numberOfLines={1}
                style={{
                  fontFamily: fonts.bodyBold, fontSize: 19,
                  letterSpacing: -0.3, color: colors.text,
                }}
              >
                {title}
              </Text>
            </Animated.View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {toolbar}
            </View>
          </>)}
        </View>
      </View>
    </View>
  );
}

/**
 * Grouped section: one solid panel step above the ground, no
 * border and no dividing lines. Separation comes from whitespace,
 * the surface step, and a soft tinted shadow in light mode.
 * Groups rise in with a capped stagger. Pass index in screen order.
 */
export function Group({
  header,
  footer,
  children,
  style,
  index = 0,
}: {
  header?: string;
  footer?: string;
  children: ReactNode;
  style?: ViewStyle;
  index?: number;
}) {
  const scheme = useThemeScheme();
  return (
    <Rise index={index} style={{ marginHorizontal: 16, marginTop: 24, ...style }}>
      {header ? <Text style={[groupHeader, { marginLeft: 4, marginBottom: 9 }]}>{header}</Text> : null}
      <View
        style={{
          backgroundColor: colors.panel,
          borderRadius: radius.group,
          overflow: "hidden",
          shadowColor: colors.shadow,
          shadowOpacity: scheme === "light" ? 0.055 : 0,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 4 },
        }}
      >
        {children}
      </View>
      {footer ? (
        <Text style={{ marginLeft: 4, marginTop: 8, fontSize: 12.5, lineHeight: 17, color: colors.muted, fontFamily: fonts.body }}>
          {footer}
        </Text>
      ) : null}
    </Rise>
  );
}

/**
 * Row separation is whitespace, never a line. This keeps the old
 * call sites and their geometry: a 1px transparent spacer, so row
 * rhythm and fixed-height list math stay exactly as measured.
 */
export function Separator({ inset = 16 }: { inset?: number }) {
  void inset;
  return <View style={{ height: 1 }} />;
}

/** Bare icon. No tile, no background, one alignment edge. */
export function IconSquare({
  children,
}: {
  children: ReactNode;
  tint?: string;
  size?: number;
}) {
  return (
    <View style={{ width: 20, height: 20, flexShrink: 0, alignItems: "center", justifyContent: "center" }}>
      {children}
    </View>
  );
}

/** Standard grouped list row: icon, title, subtitle, value, chevron. */
export const ListRow = memo(function ListRow({
  icon,
  title,
  subtitle,
  value,
  valueMono = false,
  trailing,
  chevron = false,
  destructive = false,
  onPress,
  accessibilityLabel,
}: {
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  value?: string;
  valueMono?: boolean;
  trailing?: ReactNode;
  chevron?: boolean;
  destructive?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  useThemeScheme();
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const highlight = useSharedValue(0);
  const contentStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    backgroundColor: interpolateColor(
      highlight.value,
      [0, 1],
      [colors.fadeFrom, colors.glassPressed],
    ),
  }));
  const content = (
    <View style={{ minHeight: 50, flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 8 }}>
      {icon ? <View style={{ marginRight: 12, flexShrink: 0, alignItems: "center", justifyContent: "center" }}>{icon}</View> : null}
      <View style={{ flex: 1, minWidth: 0, paddingRight: 12 }}>
        <Text style={[rowTitle, destructive ? { color: colors.danger } : null]} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={[rowSubtitle, { marginTop: 2 }]} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {value ? (
        <Text
          style={{
            ...(valueMono ? mono : { fontFamily: fonts.body }),
            fontSize: valueMono ? 13.5 : 15, color: colors.muted, textAlign: "right",
            flexShrink: 1, maxWidth: "42%",
          }}
          numberOfLines={1}
        >
          {value}
        </Text>
      ) : null}
      {trailing ? (
        <View style={{ marginLeft: 8, width: 24, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          {trailing}
        </View>
      ) : chevron ? (
        <View style={{ marginLeft: 6, width: 20, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <ChevronRight size={17} color={colors.faint} />
        </View>
      ) : null}
    </View>
  );
  if (!onPress) {
    return accessibilityLabel ? (
      <View accessible accessibilityLabel={accessibilityLabel}>{content}</View>
    ) : content;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={() => {
        hapticSelection();
        onPress();
      }}
      onPressIn={() => {
        highlight.value = reduced ? 1 : withSpring(1, springs.snappy);
        if (!reduced) scale.value = withSpring(0.985, springs.snappy);
      }}
      onPressOut={() => {
        highlight.value = reduced ? 0 : withSpring(0, springs.snappy);
        if (!reduced) scale.value = withSpring(1, springs.snappy);
      }}
    >
      <Animated.View style={contentStyle}>{content}</Animated.View>
    </Pressable>
  );
});

/**
 * Avatar at display size. The image service is asked for a sized
 * variant (64px for inline avatars, 96px for rows, up to 192px for
 * profile headers) instead of the full original, and the image
 * renders plainly with no fade: rows
 * recycle while scrolling, so a per-row entrance would replay
 * constantly. Memoized so a busy sibling row never re-renders it.
 */
export const Avatar = memo(function Avatar({
  uri,
  login,
  size = 44,
}: {
  uri: string;
  login: string;
  size?: number;
}) {
  useThemeScheme();
  const frame: ImageStyle = {
    width: size, height: size, borderRadius: size / 2,
    backgroundColor: colors.raised,
    borderWidth: 1, borderColor: colors.separator,
  };
  if (uri) {
    const sized = sizedAvatarUrl(uri, size);
    return (
      <Image
        source={{ uri: sized }}
        accessibilityLabel={`${login} avatar`}
        resizeMode="cover"
        fadeDuration={0}
        style={frame}
      />
    );
  }
  const initials = login.replace(/^sample-/, "").slice(0, 2).toUpperCase();
  return (
    <View accessibilityLabel={`${login} avatar`} style={[frame, { alignItems: "center", justifyContent: "center" }]}>
      <Text style={{ fontFamily: fonts.bodySemi, color: colors.secondary, fontSize: Math.max(12, size * 0.34) }}>
        {initials}
      </Text>
    </View>
  );
});

function sizedAvatarUrl(uri: string, displaySize: number): string {
  if (!uri.includes("avatars.githubusercontent.com")) return uri;
  const pixels =
    displaySize <= 24 ? 64 : displaySize <= 44 ? 96 : displaySize <= 64 ? 128 : 192;
  if (/[?&]s=\d+/.test(uri)) return uri.replace(/([?&]s=)\d+/, `$1${pixels}`);
  return `${uri}${uri.includes("?") ? "&" : "?"}s=${pixels}`;
}

/** Plain small status text. No pill, no background. */
export function Badge({
  label: text,
  tone = "muted",
}: {
  label: string;
  tone?: "muted" | "accent" | "success" | "danger" | "stamp";
}) {
  const fg = tone === "muted" ? colors.muted : colors.secondary;
  return (
    <Text style={{ fontFamily: fonts.bodySemi, fontSize: 12, color: fg }}>{text}</Text>
  );
}

/**
 * Fixed slot for button status: spinner while loading, check on
 * success, empty otherwise. The slot width never changes, so the
 * label beside it never shifts. Shared by the primary button and
 * the custom pill buttons for star, follow, and comment actions.
 */
export function ButtonStatusIcon({
  loading = false,
  success = false,
  color,
  size = 18,
}: {
  loading?: boolean;
  success?: boolean;
  color: string;
  size?: number;
}) {
  const reduced = useReducedMotion();
  return (
    <View
      style={{ width: size, height: size, alignItems: "center", justifyContent: "center", flexShrink: 0 }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {loading ? (
        <ActivityIndicator color={color} size="small" />
      ) : success ? (
        <Animated.View
          key="success"
          entering={reduced ? undefined : FadeIn.duration(180)}
        >
          <Check size={size} color={color} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * Primary action: acid pill, spring press. Loading shows a spinner
 * inside the button and success morphs to a check, both in a slot
 * pinned to the leading edge so the centered label and the button
 * width stay stable through every state.
 */
export function PrimaryButton({
  label: text,
  onPress,
  disabled = false,
  loading = false,
  success = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  success?: boolean;
}) {
  const inactive = disabled || loading;
  const dimmed = disabled && !loading && !success;
  return (
    <PressableScale
      accessibilityLabel={text}
      accessibilityState={{ busy: loading, disabled: inactive }}
      disabled={inactive}
      onPress={onPress}
      style={{
        minHeight: 52, paddingVertical: 10, paddingHorizontal: 44, borderRadius: 999,
        flexDirection: "row", alignItems: "center", justifyContent: "center",
        backgroundColor: dimmed ? colors.glassStrong : colors.accent,
        borderWidth: 1,
        borderColor: dimmed ? colors.glassBorder : colors.accent,
      }}
    >
      <View
        pointerEvents="none"
        style={{
          position: "absolute", left: 14, top: 0, bottom: 0,
          alignItems: "center", justifyContent: "center",
        }}
      >
        <ButtonStatusIcon loading={loading} success={success} color={colors.onAccent} />
      </View>
      <Text numberOfLines={1} style={{
        fontFamily: fonts.bodySemi, fontSize: 16.5,
        letterSpacing: -0.2, color: dimmed ? colors.faint : colors.onAccent,
      }}>
        {text}
      </Text>
    </PressableScale>
  );
}

/**
 * Segmented control with a sliding thumb. The thumb is measured
 * from the container and springs between equal segments on the UI
 * thread; before the first layout (and under reduced motion) the
 * selected segment simply paints its own background, so the control
 * is never blank or collapsed. Labels and counts sit inline.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
  const segmentWidth = width > 0 ? (width - 6) / options.length : 0;
  const thumbX = useSharedValue(0);
  const placed = useRef(false);

  useEffect(() => {
    if (segmentWidth <= 0) return;
    const target = selectedIndex * segmentWidth;
    if (!placed.current || reduced) {
      placed.current = true;
      thumbX.value = target;
      return;
    }
    thumbX.value = withSpring(target, springs.indicator);
  }, [reduced, segmentWidth, selectedIndex, thumbX]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: thumbX.value }],
  }));

  return (
    <Rise index={0} style={{ marginHorizontal: 16 }}>
      <GlassSurface cornerRadius={999} intensity={45}>
        <View
          style={{ flexDirection: "row", padding: 3 }}
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        >
          {segmentWidth > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                {
                  position: "absolute", top: 3, left: 3, bottom: 3,
                  width: segmentWidth, borderRadius: 999,
                  backgroundColor: colors.raisedStrong,
                },
                thumbStyle,
              ]}
            />
          ) : null}
          {options.map((option) => {
            const selected = option.value === value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="tab"
                accessibilityLabel={option.count !== undefined ? `${option.label}, ${option.count}` : option.label}
                accessibilityState={{ selected }}
                onPress={() => {
                  if (!selected) hapticSelection();
                  onChange(option.value);
                }}
                style={{
                  flex: 1, minHeight: 44, borderRadius: 999,
                  paddingHorizontal: 8,
                  flexDirection: "row", alignItems: "center", justifyContent: "center",
                  backgroundColor:
                    selected && segmentWidth <= 0 ? colors.raisedStrong : "transparent",
                }}
              >
                <Text
                  numberOfLines={1}
                  style={{
                    textAlign: "center",
                    fontFamily: selected ? fonts.bodySemi : fonts.bodyMedium,
                    fontSize: 14.5, letterSpacing: -0.2,
                    color: selected ? colors.text : colors.muted,
                  }}
                >
                  {option.label}
                </Text>
                {option.count !== undefined ? (
                  <Text numberOfLines={1} style={{ ...mono, marginLeft: 6, fontSize: 12, color: selected ? colors.accentText : colors.faint }}>
                    {option.count}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </GlassSurface>
    </Rise>
  );
}

/**
 * Search field: floating glass pill, clear button, cancel while
 * editing. Focus springs a ring and a slight scale. Cancel slides
 * in by animating its width, so the field itself contracts like iOS.
 */
export function SearchField({
  value,
  onChangeText,
  placeholder,
  autoFocus = false,
  inset = true,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  autoFocus?: boolean;
  inset?: boolean;
}) {
  const reduced = useReducedMotion();
  const [focused, setFocused] = useState(false);
  const showCancel = focused || value.length > 0;
  const focusProgress = useSharedValue(0);
  const cancelProgress = useSharedValue(showCancel ? 1 : 0);

  useEffect(() => {
    focusProgress.value = reduced
      ? focused ? 1 : 0
      : withSpring(focused ? 1 : 0, springs.snappy);
  }, [focusProgress, focused, reduced]);

  useEffect(() => {
    cancelProgress.value = reduced
      ? showCancel ? 1 : 0
      : withSpring(showCancel ? 1 : 0, springs.indicator);
  }, [cancelProgress, reduced, showCancel]);

  const fieldStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(focusProgress.value, [0, 1], [1, 1.012]) }],
  }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: focusProgress.value }));
  const cancelStyle = useAnimatedStyle(() => ({
    width: interpolate(cancelProgress.value, [0, 1], [0, 52]),
    opacity: cancelProgress.value,
    transform: [{ translateX: interpolate(cancelProgress.value, [0, 1], [14, 0]) }],
  }));

  return (
    <Rise index={0} style={{ marginHorizontal: inset ? 16 : 0, flex: inset ? undefined : 1, flexDirection: "row", alignItems: "center" }}>
      <Animated.View style={[{ flex: 1 }, fieldStyle]}>
        <GlassSurface cornerRadius={999} intensity={45}>
          <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 6, minHeight: 48 }}>
            <SearchIcon size={17} color={focused ? colors.accentText : colors.muted} />
            <TextInput
              accessibilityLabel={placeholder}
              value={value}
              onChangeText={onChangeText}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder={placeholder}
              placeholderTextColor={colors.faint}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              autoFocus={autoFocus}
              style={[
                { flex: 1, minHeight: 46, paddingVertical: 8, paddingHorizontal: 8, fontFamily: fonts.body, fontSize: 16, color: colors.text },
                { outlineStyle: "none" } as never,
              ]}
            />
            {value ? (
              <Animated.View
                entering={reduced ? undefined : FadeIn.duration(180)}
                exiting={reduced ? undefined : FadeOut.duration(140)}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  onPress={() => onChangeText("")}
                  hitSlop={4}
                  style={({ pressed }) => ({
                    width: 44, height: 44, alignItems: "center", justifyContent: "center",
                    opacity: pressed ? 0.6 : 1,
                  })}
                >
                  <View style={{ width: 26, height: 26, alignItems: "center", justifyContent: "center" }}>
                    <X size={14} color={colors.secondary} />
                  </View>
                </Pressable>
              </Animated.View>
            ) : null}
          </View>
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: "absolute", top: 0, right: 0, bottom: 0, left: 0,
                borderRadius: 999, borderWidth: 1,
                borderColor: colors.whisperSoft,
                
              },
              glowStyle,
            ]}
          />
        </GlassSurface>
      </Animated.View>
      <Animated.View
        style={[{ overflow: "hidden" }, cancelStyle]}
        pointerEvents={showCancel ? "auto" : "none"}
        accessibilityElementsHidden={!showCancel}
        importantForAccessibility={showCancel ? "auto" : "no-hide-descendants"}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel search"
          onPress={() => onChangeText("")}
          style={({ pressed }) => ({
            width: 44, height: 44, marginLeft: 8, borderRadius: 14,
            alignItems: "center", justifyContent: "center",
            backgroundColor: pressed ? colors.glassPressed : "transparent",
            transform: [{ scale: pressed ? 0.94 : 1 }],
          })}
        >
          <X size={18} color={colors.secondary} />
        </Pressable>
      </Animated.View>
    </Rise>
  );
}

/**
 * Skeleton matching final list geometry per row type, so content
 * arrival causes no layout shift: person rows are 68 tall with a 44
 * avatar, repository rows 76 with a 36 icon square, notification rows
 * 68 with dot plus 36 icon square. Shimmer is subtle, no top strip.
 */
export function SkeletonRows({
  count = 6,
  variant = "person",
}: {
  count?: number;
  variant?: "person" | "repository" | "notification" | "row";
}) {
  const geometry = {
    person: { height: 68, leading: 44, radius: 22, inset: 72 },
    repository: { height: 76, leading: 20, radius: 4, inset: 48 },
    notification: { height: 68, leading: 20, radius: 4, inset: 66 },
    row: { height: 52, leading: 20, radius: 4, inset: 48 },
  }[variant];
  return (
    <Group style={{ marginTop: 16 }}>
      <View accessibilityLabel="Loading">
        {Array.from({ length: count }, (_, index) => (
          <View key={index}>
            {index > 0 ? <Separator inset={geometry.inset} /> : null}
            <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, minHeight: geometry.height }}>
              {variant === "notification" ? (
                <Shimmer width={8} height={8} radius={4} style={{ marginRight: 10 }} />
              ) : null}
              <Shimmer width={geometry.leading} height={geometry.leading} radius={geometry.radius} />
              <View style={{ marginLeft: 12, flex: 1 }}>
                <Shimmer width={index % 2 ? "52%" : "42%"} height={14} radius={6} />
                <Shimmer width={index % 2 ? "68%" : "58%"} height={11} radius={6} style={{ marginTop: 8 }} />
              </View>
              {variant === "person" ? (
                <Shimmer width={76} height={36} radius={12} style={{ marginLeft: 12 }} />
              ) : null}
            </View>
          </View>
        ))}
      </View>
    </Group>
  );
}

/** Stat strip skeleton: same card, height, and dividers as StatGroup. */
export function SkeletonStatStrip({ cells = 4 }: { cells?: number }) {
  return (
    <View style={{ marginHorizontal: 16 }}>
      <View style={{ backgroundColor: colors.panel, borderRadius: radius.group }}>
        <View accessibilityLabel="Loading" style={{ flexDirection: "row", paddingVertical: 16 }}>
          {Array.from({ length: cells }, (_, index) => (
            <View
              key={index}
              style={{ flex: 1, alignItems: "center", paddingHorizontal: 8 }}
            >
              <Shimmer width={36} height={21} radius={6} />
              <Shimmer width={44} height={12} radius={6} style={{ marginTop: 7 }} />
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

export function EmptyState({ title }: { title: string; body?: string }) {
  return (
    <Rise index={1} style={{ alignItems: "center", paddingHorizontal: 36, paddingTop: 44, paddingBottom: 12 }}>
      <Mark size={28} color={colors.muted} />
      <Text style={{ marginTop: 14, fontFamily: fonts.bodySemi, fontSize: 17, letterSpacing: -0.3, color: colors.text, textAlign: "center" }}>
        {title}
      </Text>
      
    </Rise>
  );
}

/**
 * Designed error card. Repository context distinguishes a true missing
 * repository from one a fine grained token cannot see: GitHub returns
 * 404 for private repositories outside the token selected access, so
 * the copy points at token repository access instead of a dead end.
 */
export function ErrorState({
  error,
  onRetry,
  context = "generic",
  onOpenExternal,
  externalLabel = "Open on GitHub",
}: {
  error: unknown;
  onRetry: () => void;
  context?: "generic" | "repository" | "user";
  onOpenExternal?: () => void;
  externalLabel?: string;
}) {
  const described = describeError(error);
  const notFound =
    error instanceof GitHubApiError && error.detail.kind === "not-found";
  const title = notFound && context === "repository"
    ? "Repository not visible"
    : notFound && context === "user"
      ? "Person not found"
      : described.title;
  const text = notFound && context === "repository"
    ? "It may be private, renamed, or outside your token access. Fine grained tokens only see the owner and repositories you selected. Check the name, then check token repository access in GitHub settings."
    : notFound && context === "user"
      ? "Check the username. The account may have been renamed or removed."
      : described.body;
  return (
    <Group style={{ marginTop: 16 }}>
      <View style={{ padding: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <IconSquare tint={colors.dangerSoft}>
            <TriangleAlert size={16} color={colors.danger} />
          </IconSquare>
          <Text style={{ marginLeft: 12, flex: 1, fontFamily: fonts.bodySemi, fontSize: 16, color: colors.text }}>{title}</Text>
        </View>
        <Text style={{ ...body, marginTop: 10, fontSize: 14, lineHeight: 20, color: colors.muted }}>{text}</Text>
        <View style={{ marginTop: 14, flexDirection: "row", flexWrap: "wrap", alignItems: "center" }}>
          <PressableScale
            accessibilityLabel="Retry"
            onPress={onRetry}
            style={{
              minHeight: 44, paddingHorizontal: 22,
              borderRadius: 14, alignItems: "center", justifyContent: "center",
              backgroundColor: colors.accent,
            }}
          >
            <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.onAccent }}>Retry</Text>
          </PressableScale>
          {onOpenExternal ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={externalLabel}
              onPress={onOpenExternal}
              style={({ pressed }) => ({
                minHeight: 44, paddingHorizontal: 16, marginLeft: 6,
                alignItems: "center", justifyContent: "center", opacity: pressed ? 0.55 : 1,
              })}
            >
              <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.accentText }}>
                {externalLabel}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Group>
  );
}

/** Inline banner: auto height, never clips wrapped text, optional dismiss. */
export function Banner({
  tone,
  message,
  onDismiss,
}: {
  tone: "success" | "error";
  message: string | null;
  onDismiss?: () => void;
}) {
  const reduced = useReducedMotion();
  const shake = useSharedValue(0);
  useEffect(() => {
    if (!message || reduced || tone !== "error") return;
    shake.value = withSequence(
      withTiming(-5, { duration: 55 }), withTiming(5, { duration: 55 }),
      withTiming(-3, { duration: 55 }), withTiming(0, { duration: 55 }),
    );
  }, [message, reduced, shake, tone]);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  if (!message) return null;
  return (
    <Animated.View
      entering={reduced ? undefined : FadeIn.duration(220)}
      style={[{ marginHorizontal: 16, marginBottom: 14 }, shakeStyle]}
    >
      <View
        accessibilityLiveRegion="polite"
        style={{
          flexDirection: "row", alignItems: "flex-start",
          paddingLeft: 14, paddingRight: 6, paddingVertical: 12,
          borderRadius: 20,
          backgroundColor: tone === "success" ? colors.accentSoft : colors.dangerSoft,
        }}
      >
        {tone === "success"
          ? <CheckCircle2 size={18} color={colors.accentText} style={{ marginTop: 1 }} />
          : <TriangleAlert size={18} color={colors.danger} style={{ marginTop: 1 }} />}
        <Text style={{ marginLeft: 10, flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14.5, lineHeight: 21, color: colors.text }}>
          {message}
        </Text>
        {onDismiss ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss"
            onPress={onDismiss}
            hitSlop={4}
            style={{ width: 36, height: 36, marginTop: -6, alignItems: "center", justifyContent: "center" }}
          >
            <X size={16} color={colors.secondary} />
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

/** Token visibility toggle with an animated icon swap, 44px target. */
export function VisibilityToggle({
  visible,
  label,
  onToggle,
}: {
  visible: boolean;
  label: string;
  onToggle: () => void;
}) {
  const reduced = useReducedMotion();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={visible ? `Hide ${label}` : `Show ${label}`}
      accessibilityState={{ selected: visible }}
      onPress={() => {
        hapticSelection();
        onToggle();
      }}
      hitSlop={4}
      style={({ pressed }) => ({
        width: 44, height: 44, alignItems: "center",
        justifyContent: "center", opacity: pressed ? 0.5 : 1,
      })}
    >
      <Animated.View
        key={visible ? "visible" : "hidden"}
        entering={reduced ? undefined : FadeIn.duration(180)}
        exiting={reduced ? undefined : FadeOut.duration(120)}
      >
        {visible
          ? <EyeOff size={18} color={colors.muted} />
          : <Eye size={18} color={colors.muted} />}
      </Animated.View>
    </Pressable>
  );
}

/** Preview needs no chrome. Sample data speaks for itself. */
export function PreviewBanner() {
  return null;
}

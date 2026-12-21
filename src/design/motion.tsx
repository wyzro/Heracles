import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Platform,
  Pressable,
  Text,
  View,
  type AccessibilityState,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  Extrapolation,
  FadeIn,
  FadeInDown,
  LinearTransition,
  interpolate,
  runOnJS,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { colors, fonts } from "@/design/theme";
import { formatCount } from "@/lib/format";

/**
 * Heracles motion system: strength in motion, shared tokens.
 *
 * Springs are interruptible and restrained: snappy for micro
 * interactions, gentle for entrances, indicator for sliding thumbs
 * and tab morphs. No bounce, no overshoot slop. Every animation
 * respects the system reduced motion setting and runs on the UI
 * thread through Reanimated worklets, except the count tween which
 * lands the real value on every platform.
 */

export const springs = {
  snappy: { damping: 22, stiffness: 380, mass: 0.9 },
  gentle: { damping: 26, stiffness: 220, mass: 1 },
  calm: { damping: 30, stiffness: 320, mass: 1 },
  indicator: { damping: 24, stiffness: 300, mass: 0.85 },
} as const;

export const durations = { fast: 160, base: 260, slow: 420, shimmer: 1300 } as const;

/** Entrance stagger step and cap, shared by groups and lists. */
export const stagger = { step: 45, cap: 6 } as const;

export { useReducedMotion };

/**
 * Light haptic tick for selection and refresh moments. Native only:
 * the web export must never touch expo-haptics.
 */
export function hapticSuccess() {
  if (Platform.OS === "web") return;
  void import("expo-haptics")
    .then((Haptics) =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
    )
    .catch(() => undefined);
}
export function haptic() {
  if (Platform.OS === "web") return;
  void import("expo-haptics")
    .then((Haptics) => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light))
    .catch(() => undefined);
}

/** Selection haptic, the iOS picker and tab feel. */
export function hapticSelection() {
  if (Platform.OS === "web") return;
  void import("expo-haptics")
    .then((Haptics) => Haptics.selectionAsync())
    .catch(() => undefined);
}

/** Staggered fade and rise entrance for groups and rows. Stagger is capped. */
export function Rise({
  index = 0,
  children,
  style,
}: {
  index?: number;
  children: ReactNode;
  style?: ViewStyle;
}) {
  const reduced = useReducedMotion();
  if (reduced) return <View style={style}>{children}</View>;
  return (
    <Animated.View
      entering={FadeInDown.delay(Math.min(Math.max(index, 0), stagger.cap) * stagger.step)
        .springify()
        .damping(springs.gentle.damping)
        .stiffness(springs.gentle.stiffness)}
      layout={LinearTransition.springify().damping(26).stiffness(240)}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

export function Fade({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const reduced = useReducedMotion();
  if (reduced) return <View style={style}>{children}</View>;
  return (
    <Animated.View entering={FadeIn.duration(durations.base)} style={style}>
      {children}
    </Animated.View>
  );
}

/** Pressable with spring scale, the Heracles touch feel. */
export function PressableScale({
  children,
  onPress,
  style,
  containerStyle,
  accessibilityLabel,
  accessibilityState,
  disabled = false,
  hitSlop,
  hapticOnPress = false,
}: {
  children: ReactNode;
  onPress: () => void;
  style?: ViewStyle;
  containerStyle?: ViewStyle;
  accessibilityLabel: string;
  accessibilityState?: AccessibilityState;
  disabled?: boolean;
  hitSlop?: number;
  hapticOnPress?: boolean;
}) {
  const scale = useSharedValue(1);
  const reduced = useReducedMotion();
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, ...accessibilityState }}
      disabled={disabled}
      hitSlop={hitSlop}
      style={containerStyle}
      onPress={() => {
        if (hapticOnPress) haptic();
        onPress();
      }}
      onPressIn={() => {
        if (!reduced && !disabled) scale.value = withSpring(0.96, springs.snappy);
      }}
      onPressOut={() => {
        if (!reduced) scale.value = withSpring(1, springs.snappy);
      }}
    >
      <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>
    </Pressable>
  );
}

/**
 * Count up number for stats. Rendered as plain text driven by a short
 * requestAnimationFrame tween, so the real value always lands on every
 * platform. An animated text input was used before; on Android its
 * animated text prop never applied, leaving the default 0 on screen
 * while other surfaces showed the true count.
 */
export function CountUp({ value, style }: { value: number; style?: TextStyle }) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(reduced ? value : 0);
  const fromRef = useRef(reduced ? value : 0);

  useEffect(() => {
    if (reduced) {
      fromRef.current = value;
      setDisplay(value);
      return;
    }
    const from = fromRef.current;
    if (from === value) {
      setDisplay(value);
      return;
    }
    const duration = from === 0 ? 650 : 380;
    let frame = 0;
    const started = Date.now();
    const tick = () => {
      const progress = Math.min(1, (Date.now() - started) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(from + (value - from) * eased);
      setDisplay(next);
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        fromRef.current = value;
        setDisplay(value);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reduced, value]);

  return (
    <Text
      accessibilityLabel={formatCount(value)}
      numberOfLines={1}
      style={[
        {
          fontFamily: fonts.bodyBold,
          fontVariant: ["tabular-nums"],
          color: colors.text,
          textAlign: "center",
          alignSelf: "stretch",
        },
        style,
      ]}
    >
      {formatCount(display)}
    </Text>
  );
}

/**
 * Animated disclosure container. Height and opacity spring between
 * closed and the measured content height, so expanding rows, confirm
 * panels, and banners never pop. Reduced motion swaps instantly.
 * Content stays mounted while closing so the collapse is visible.
 */
export function Expandable({
  expanded,
  children,
}: {
  expanded: boolean;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const [mounted, setMounted] = useState(expanded);
  const [settled, setSettled] = useState(expanded);
  const [contentHeight, setContentHeight] = useState(0);
  const progress = useSharedValue(expanded ? 1 : 0);

  useEffect(() => {
    if (expanded) setMounted(true);
    if (reduced) {
      progress.value = expanded ? 1 : 0;
      if (!expanded) setMounted(false);
      return;
    }
    if (!expanded) setSettled(false);
    progress.value = withSpring(expanded ? 1 : 0, springs.gentle, (finished) => {
      if (!finished) return;
      if (!expanded) runOnJS(setMounted)(false);
      else runOnJS(setSettled)(true);
    });
  }, [expanded, progress, reduced]);

  const style = useAnimatedStyle(() => ({
    // Once settled open, height is auto so wrapped text can never clip.
    height: settled ? undefined : contentHeight > 0 ? progress.value * contentHeight : undefined,
    opacity: settled ? 1 : progress.value,
    overflow: "hidden" as const,
  }));

  if (!mounted) return null;
  if (reduced) return expanded ? <View>{children}</View> : null;
  return (
    <Animated.View style={style} pointerEvents={expanded ? "auto" : "none"}>
      <View
        onLayout={(event) => {
          const height = event.nativeEvent.layout.height;
          if (height > 0 && Math.abs(height - contentHeight) > 1) {
            setContentHeight(height);
          }
        }}
      >
        {children}
      </View>
    </Animated.View>
  );
}

/** Chevron that rotates with disclosure state. */
export function DisclosureChevron({
  expanded,
  degrees = 90,
  children,
}: {
  expanded: boolean;
  degrees?: number;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const rotation = useSharedValue(expanded ? degrees : 0);
  useEffect(() => {
    rotation.value = reduced
      ? expanded ? degrees : 0
      : withSpring(expanded ? degrees : 0, springs.snappy);
  }, [degrees, expanded, reduced, rotation]);
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Skeleton shimmer block. */
export function Shimmer({
  width,
  height,
  radius = 8,
  style,
}: {
  width: number | `${number}%`;
  height: number;
  radius?: number;
  style?: ViewStyle;
}) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(reduced ? 0.65 : 0.45);
  useEffect(() => {
    if (reduced) {
      opacity.value = 0.65;
      return;
    }
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.9, { duration: durations.shimmer / 2, easing: Easing.inOut(Easing.quad) }),
        withTiming(0.45, { duration: durations.shimmer / 2, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
  }, [opacity, reduced]);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      style={[
        { width, height, borderRadius: radius, backgroundColor: colors.skeleton },
        style,
        animatedStyle,
      ]}
    />
  );
}

/** Animated proportion bar, for the language breakdown. */
export function ProportionBar({
  segments,
}: {
  segments: { percent: number; color: string; label: string }[];
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    progress.value = reduced
      ? 1
      : withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [progress, reduced]);
  const containerStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: Math.max(progress.value, 0.001) }],
    opacity: progress.value,
  }));
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={segments
        .map((segment) => `${segment.label} ${segment.percent.toFixed(1)} percent`)
        .join(", ")}
      style={{
        height: 10,
        borderRadius: 14,
        overflow: "hidden",
        backgroundColor: colors.wash,
      }}
    >
      <Animated.View
        style={[{ flex: 1, flexDirection: "row", transformOrigin: "left" }, containerStyle]}
      >
        {segments.map((segment) => (
          <View
            key={segment.label}
            style={{ width: `${segment.percent}%`, backgroundColor: segment.color }}
          />
        ))}
      </Animated.View>
    </View>
  );
}

/**
 * Celebratory scale pulse. Fires only on the false to true edge, so a
 * repository that loads already starred does not burst on arrival.
 */
export function Burst({ active, children }: { active: boolean; children: ReactNode }) {
  const scale = useSharedValue(1);
  const reduced = useReducedMotion();
  const wasActive = useRef(active);
  useEffect(() => {
    const rising = active && !wasActive.current;
    wasActive.current = active;
    if (reduced || !rising) return;
    scale.value = withSequence(
      withSpring(1.08, springs.calm),
      withSpring(1, springs.calm),
    );
  }, [active, reduced, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/**
 * Scroll driven collapsing large title, shared by both scaffolds.
 *
 * The large title scales, drifts, and fades as it scrolls away. The
 * glass navigation bar is present from the start at low opacity so
 * scrolled content never sits unreadably under the title, then firms
 * up as the inline title rises into place. All of it is interpolated
 * from one shared value on the UI thread. Reduced motion keeps a
 * short crossfade with no transform.
 */
export function useCollapsingHeader(onEndReached?: () => void) {
  const reduced = useReducedMotion();
  const scrollY = useSharedValue(0);

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
      if (
        onEndReached &&
        event.contentOffset.y + event.layoutMeasurement.height >
          event.contentSize.height - 600
      ) {
        runOnJS(onEndReached)();
      }
    },
  });

  const largeTitleStyle = useAnimatedStyle(() => {
    if (reduced) {
      return {
        opacity: interpolate(scrollY.value, [48, 64], [1, 0], Extrapolation.CLAMP),
      };
    }
    return {
      opacity: interpolate(scrollY.value, [0, 44], [1, 0], Extrapolation.CLAMP),
      transform: [
        { translateY: interpolate(scrollY.value, [0, 72], [0, -14], Extrapolation.CLAMP) },
        { scale: interpolate(scrollY.value, [0, 72], [1, 0.92], Extrapolation.CLAMP) },
      ],
    };
  });

  const navGlassStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      scrollY.value,
      reduced ? [0, 56] : [0, 52],
      [0.94, 1],
      Extrapolation.CLAMP,
    ),
  }));

  const inlineTitleStyle = useAnimatedStyle(() => {
    if (reduced) {
      return {
        opacity: interpolate(scrollY.value, [48, 64], [0, 1], Extrapolation.CLAMP),
      };
    }
    return {
      opacity: interpolate(scrollY.value, [26, 52], [0, 1], Extrapolation.CLAMP),
      transform: [
        { translateY: interpolate(scrollY.value, [26, 52], [8, 0], Extrapolation.CLAMP) },
        { scale: interpolate(scrollY.value, [26, 52], [0.94, 1], Extrapolation.CLAMP) },
      ],
    };
  });

  return { scrollHandler, largeTitleStyle, navGlassStyle, inlineTitleStyle };
}

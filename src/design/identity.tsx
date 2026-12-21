import { View } from "react-native";
import Svg, { Defs, Ellipse, Path, RadialGradient, Rect, Stop } from "react-native-svg";

import { colors } from "@/design/theme";
import { useThemeScheme } from "@/lib/theme";

/**
 * The Heracles mark, kept small and refined: two pillars joined by a
 * stepped crossbar forming an H, one node at the crossing.
 * Sign in and empty states only. No illustration, no poster.
 */
export function Mark({
  size = 28,
  color = colors.text,
  nodeColor = colors.accent,
}: {
  size?: number;
  color?: string;
  nodeColor?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityLabel="Heracles mark">
      <Rect x={4} y={4} width={9} height={40} rx={2} fill={color} />
      <Rect x={35} y={4} width={9} height={40} rx={2} fill={color} />
      <Path d="M13 18 H28 V24 H35 V31 H20 V25 H13 Z" fill={color} />
      <Rect x={20} y={20} width={8} height={8} rx={1.5} fill={nodeColor} />
    </Svg>
  );
}

/**
 * Solid ground with one faint acid glow at the top, easing to
 * transparent well before mid-screen. Quieter in light mode so the
 * off-white stays clean. Identical on web and Android through
 * react-native-svg.
 */
export function AmbientBackground() {
  const scheme = useThemeScheme();
  const glow = scheme === "light" ? 0.05 : 0.08;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={{
        position: "absolute", top: 0, right: 0, bottom: 0, left: 0,
        backgroundColor: colors.bg, overflow: "hidden",
      }}
    >
      <Svg
        width="100%"
        height={440}
        viewBox="0 0 400 440"
        preserveAspectRatio="none"
        style={{ position: "absolute", top: 0, left: 0, right: 0 }}
      >
        <Defs>
          <RadialGradient id="ambientAcid" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={colors.accent} stopOpacity={glow} />
            <Stop offset="55%" stopColor={colors.accent} stopOpacity={glow * 0.4} />
            <Stop offset="100%" stopColor={colors.accent} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={200} cy={-120} rx={280} ry={210} fill="url(#ambientAcid)" />
      </Svg>
    </View>
  );
}

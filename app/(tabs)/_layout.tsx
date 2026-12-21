import { useEffect } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, {
  interpolate, useAnimatedStyle, useSharedValue, withSpring,
} from "react-native-reanimated";
import { Redirect, Tabs, useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Bell, BookMarked, CircleUserRound, House, Search, type LucideIcon,
} from "lucide-react-native";

import { hapticSelection, springs, useReducedMotion } from "@/design/motion";
import { colors, fonts } from "@/design/theme";
import { useUnreadCount } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

/**
 * Normal bottom tab bar, anchored to the bottom edge like a
 * familiar native app: solid surface, one hairline on top, five
 * tabs with icon plus small label. Home, Repositories, Inbox,
 * Search, Profile. The profile slot is a person icon, never the
 * avatar. Active tab carries the acid signature; the inbox badge
 * rides the bell. The bar sits in layout flow below the scene, so
 * content ends above it and is never obscured.
 */

interface TabDef {
  name: string;
  label: string;
  href: Href;
  Icon: LucideIcon;
}

const TABS: TabDef[] = [
  { name: "index", label: "Home", href: "/(tabs)" as Href, Icon: House },
  { name: "repositories", label: "Repos", href: "/(tabs)/repositories" as Href, Icon: BookMarked },
  { name: "inbox", label: "Inbox", href: "/(tabs)/inbox" as Href, Icon: Bell },
  { name: "search", label: "Search", href: "/(tabs)/search" as Href, Icon: Search },
  { name: "profile", label: "Profile", href: "/(tabs)/profile" as Href, Icon: CircleUserRound },
];

function TabSlot({
  tab, active, badge, onPress,
}: {
  tab: TabDef;
  active: boolean;
  badge?: number;
  onPress: () => void;
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(active ? 1 : 0);
  const press = useSharedValue(1);
  useEffect(() => {
    progress.value = reduced ? (active ? 1 : 0) : withSpring(active ? 1 : 0, springs.indicator);
  }, [active, progress, reduced]);
  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: interpolate(progress.value, [0, 1], [1, 1.08]) * press.value },
      { translateY: interpolate(progress.value, [0, 1], [0, -1]) },
    ],
  }));
  const { Icon } = tab;
  const color = active ? colors.accentText : colors.muted;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={badge ? `${tab.label}, ${badge} unread` : tab.label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      onPressIn={() => { if (!reduced) press.value = withSpring(0.9, springs.snappy); }}
      onPressOut={() => { if (!reduced) press.value = withSpring(1, springs.snappy); }}
      style={{
        flex: 1, minHeight: 52, paddingTop: 7, paddingBottom: 5,
        alignItems: "center", justifyContent: "center", gap: 3,
      }}
    >
      <Animated.View style={iconStyle}>
        <Icon
          size={23}
          color={color}
          strokeWidth={active ? 2.3 : 1.9}
          fill={active ? colors.accentSoft : "transparent"}
        />
        {badge ? (
          <View
            pointerEvents="none"
            style={{
              position: "absolute", top: -5, right: -11,
              minWidth: 17, height: 17, paddingHorizontal: 4, borderRadius: 9,
              alignItems: "center", justifyContent: "center",
              backgroundColor: colors.accent,
              borderWidth: 1.5, borderColor: colors.panel,
            }}
          >
            <Text style={{ fontFamily: fonts.bodyBold, fontSize: 9.5, lineHeight: 11, color: colors.onAccent }}>
              {badge > 99 ? "99+" : badge}
            </Text>
          </View>
        ) : null}
      </Animated.View>
      <Text
        numberOfLines={1}
        style={{
          fontFamily: active ? fonts.bodySemi : fonts.bodyMedium,
          fontSize: 11, lineHeight: 13, letterSpacing: 0.1, color,
        }}
      >
        {tab.label}
      </Text>
    </Pressable>
  );
}

function TabBar({ activeRoute }: { activeRoute: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const unread = useUnreadCount();
  useThemeScheme();

  return (
    <View
      style={{
        backgroundColor: colors.panel,
        borderTopWidth: 1,
        borderTopColor: colors.line,
        paddingBottom: insets.bottom,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "stretch", paddingHorizontal: 4 }}>
        {TABS.map((tab) => (
          <TabSlot
            key={tab.name}
            tab={tab}
            active={activeRoute === tab.name}
            badge={tab.name === "inbox" ? unread : undefined}
            onPress={() => {
              if (activeRoute !== tab.name) hapticSelection();
              router.navigate(tab.href);
            }}
          />
        ))}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  useThemeScheme();
  const { state } = useSession();
  const reduced = useReducedMotion();
  if (state.status === "signed-out") return <Redirect href="/sign-in" />;
  if (state.status === "loading") return <Redirect href="/" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        animation: reduced ? "none" : "shift",
        transitionSpec: {
          animation: "spring",
          config: {
            stiffness: springs.indicator.stiffness,
            damping: springs.indicator.damping,
            mass: springs.indicator.mass,
          },
        },
      }}
      tabBar={(props) => (
        <TabBar activeRoute={props.state.routes[props.state.index]?.name ?? "index"} />
      )}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="repositories" />
      <Tabs.Screen name="inbox" />
      <Tabs.Screen name="search" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

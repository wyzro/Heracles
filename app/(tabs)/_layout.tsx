import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, {
  interpolate, useAnimatedStyle, useSharedValue, withSpring,
} from "react-native-reanimated";
import { Redirect, Tabs, useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  BookMarked, CircleUserRound, House, Plus, Search, type LucideIcon,
} from "lucide-react-native";

import { hapticSelection, springs, useReducedMotion } from "@/design/motion";
import { colors, fonts } from "@/design/theme";
import { CreateSheet } from "@/design/create-sheet";
import { useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

interface TabDef {
  name: string;
  label: string;
  href: Href;
  Icon: LucideIcon;
}

const TABS: TabDef[] = [
  { name: "index", label: "Home", href: "/(tabs)" as Href, Icon: House },
  { name: "repositories", label: "Repos", href: "/(tabs)/repositories" as Href, Icon: BookMarked },
  { name: "create", label: "Create", href: "/(tabs)" as Href, Icon: Plus },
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
      <Animated.View
        style={[
          iconStyle,
          tab.name === "create"
            ? {
                width: 40, height: 40, borderRadius: 20,
                alignItems: "center", justifyContent: "center",
                backgroundColor: colors.accent,
              }
            : null,
        ]}
      >
        <Icon
          size={23}
          color={tab.name === "create" ? colors.onAccent : color}
          strokeWidth={tab.name === "create" ? 2.4 : active ? 2.3 : 1.9}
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
  const [createOpen, setCreateOpen] = useState(false);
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
            onPress={() => {
              hapticSelection();
              if (tab.name === "create") {
                setCreateOpen(true);
                return;
              }
              router.navigate(tab.href);
            }}
          />
        ))}
      </View>
      <CreateSheet open={createOpen} onClose={() => setCreateOpen(false)} />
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
      <Tabs.Screen name="inbox" options={{ href: null }} />
      <Tabs.Screen name="search" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

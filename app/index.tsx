import { ActivityIndicator, View } from "react-native";
import { Redirect } from "expo-router";

import { colors } from "@/design/theme";
import { useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

/**
 * First frame after the plain splash: the same background with one
 * small centered spinner and nothing else, so the transition into
 * the first screen has no logo pop, resize jump, or text flash.
 */
export default function Index() {
  useThemeScheme();
  const { state } = useSession();

  if (state.status === "loading") {
    return (
      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Loading"
        style={{
          flex: 1,
          backgroundColor: colors.bg,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color={colors.muted} size="small" />
      </View>
    );
  }
  if (state.status === "signed-out") return <Redirect href="/sign-in" />;
  return <Redirect href="/(tabs)" />;
}

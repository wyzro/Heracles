import { useEffect, useState } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { Archivo_400Regular } from "@expo-google-fonts/archivo/400Regular";
import { Archivo_500Medium } from "@expo-google-fonts/archivo/500Medium";
import { Archivo_600SemiBold } from "@expo-google-fonts/archivo/600SemiBold";
import { Archivo_700Bold } from "@expo-google-fonts/archivo/700Bold";
import { SpaceMono_400Regular } from "@expo-google-fonts/space-mono/400Regular";
import { SpaceMono_700Bold } from "@expo-google-fonts/space-mono/700Bold";

import { GestureHandlerRootView } from "react-native-gesture-handler";

import { useReducedMotion } from "@/design/motion";
import { colors } from "@/design/theme";
import { SessionProvider } from "@/lib/session";
import { PreferencesProvider } from "@/lib/preferences";
import { ThemeProvider, useTheme } from "@/lib/theme";
import { LaunchUpdateCheck } from "@/design/update-sheet";

void SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ fade: true, duration: 250 });

export default function RootLayout() {
  return (
    <PreferencesProvider>
      <ThemeProvider>
        <RootShell />
      </ThemeProvider>
    </PreferencesProvider>
  );
}

function RootShell() {
  const { scheme } = useTheme();
  const reducedMotion = useReducedMotion();
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 60_000, gcTime: 600_000, retry: 1, refetchOnWindowFocus: false },
        },
      }),
  );
  const [fontsLoaded, fontError] = useFonts({
    HeraclesBody: Archivo_400Regular,
    HeraclesBodyMedium: Archivo_500Medium,
    HeraclesBodySemi: Archivo_600SemiBold,
    HeraclesBodyBold: Archivo_700Bold,
    HeraclesMono: SpaceMono_400Regular,
    HeraclesMonoBold: SpaceMono_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <SafeAreaProvider>
            <StatusBar style={scheme === "light" ? "dark" : "light"} />
          <LaunchUpdateCheck />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.bg },
                animation: reducedMotion ? "fade" : "slide_from_right",
                animationDuration: reducedMotion ? 180 : undefined,
                gestureEnabled: true,
                fullScreenGestureEnabled: true,
                gestureDirection: "horizontal",
              }}
            >
              <Stack.Screen name="index" options={{ animation: "fade" }} />
              <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
              <Stack.Screen
                name="sign-in"
                options={{ animation: "fade", animationDuration: 320, gestureEnabled: false }}
              />
              <Stack.Screen
                name="settings"
                options={{
                  presentation: "card",
                  animation: reducedMotion ? "fade" : "slide_from_left",
                  animationDuration: reducedMotion ? 160 : 300,
                  gestureEnabled: true,
                  fullScreenGestureEnabled: true,
                  gestureDirection: "horizontal",
                }}
              />
              <Stack.Screen
                name="settings/[section]"
                options={{
                  presentation: "card",
                  animation: reducedMotion ? "fade" : "slide_from_left",
                  animationDuration: reducedMotion ? 160 : 300,
                  gestureEnabled: true,
                  fullScreenGestureEnabled: true,
                  gestureDirection: "horizontal",
                }}
              />
            </Stack>
          </SafeAreaProvider>
        </SessionProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Platform, useColorScheme as useSystemColorScheme } from "react-native";
import * as SecureStore from "expo-secure-store";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { useReducedMotion } from "@/design/motion";

import { usePreferences } from "@/lib/preferences";
import {
  applyColorScheme,
  darkPalette,
  lightPalette,
  type ColorScheme,
} from "@/design/theme";

export type ThemePreference = "system" | ColorScheme;

const STORAGE_KEY = "heracles.themePreference";

interface ThemeContextValue {
  preference: ThemePreference;
  scheme: ColorScheme;
  accent: string;
  setPreference: (preference: ThemePreference) => void;
  toggleScheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isPreference(value: string | null): value is ThemePreference {
  return value === "system" || value === "light" || value === "dark";
}

function queryOverride(): ThemePreference | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  const value = new URLSearchParams(window.location.search).get("theme");
  return isPreference(value) ? value : null;
}

function readWebPreference(): ThemePreference | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return isPreference(value) ? value : null;
  } catch {
    return null;
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useSystemColorScheme();
  const { accent } = usePreferences();
  const reducedMotion = useReducedMotion();
  const [preference, setPreferenceState] = useState<ThemePreference>(
    () => queryOverride() ?? (Platform.OS === "web" ? readWebPreference() : null) ?? "system",
  );
  const [hydrated, setHydrated] = useState(Platform.OS === "web");

  useEffect(() => {
    if (Platform.OS === "web" || queryOverride()) return;
    let cancelled = false;
    SecureStore.getItemAsync(STORAGE_KEY)
      .then((value) => {
        if (!cancelled && isPreference(value)) setPreferenceState(value);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const scheme: ColorScheme =
    preference === "system" ? (systemScheme === "light" ? "light" : "dark") : preference;

  const fade = useSharedValue(0);
  const previousBg = useRef<string | null>(null);
  const [fadeBg, setFadeBg] = useState<string | null>(null);
  const lastScheme = useRef<string | null>(null);

  applyColorScheme(scheme, accent);

  useEffect(() => {
    const key = `${scheme}:${accent}`;
    if (lastScheme.current === null) {
      lastScheme.current = key;
      return;
    }
    if (lastScheme.current === key) return;
    const from = lastScheme.current.split(":")[0] as ColorScheme;
    lastScheme.current = key;
    if (reducedMotion) return;
    previousBg.current = from === "light" ? lightPalette.bg : darkPalette.bg;
    setFadeBg(previousBg.current);
    fade.value = 1;
    fade.value = withTiming(0, { duration: 320 });
    const timer = setTimeout(() => setFadeBg(null), 360);
    return () => clearTimeout(timer);
  }, [accent, fade, reducedMotion, scheme]);

  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }));

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    if (Platform.OS === "web") {
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
      }
      return;
    }
    void SecureStore.setItemAsync(STORAGE_KEY, next).catch(() => undefined);
  }, []);

  const toggleScheme = useCallback(() => {
    setPreference(scheme === "light" ? "dark" : "light");
  }, [scheme, setPreference]);

  const value = useMemo<ThemeContextValue>(
    () => ({ preference, scheme, accent, setPreference, toggleScheme }),
    [accent, preference, scheme, setPreference, toggleScheme],
  );

  if (!hydrated) return null;

  return (
    <ThemeContext.Provider value={value}>
      {children}
      {fadeBg ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: "absolute", top: 0, right: 0, bottom: 0, left: 0,
              backgroundColor: fadeBg, zIndex: 999,
            },
            fadeStyle,
          ]}
        />
      ) : null}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider.");
  return context;
}

export function useThemeScheme(): ColorScheme {
  return useTheme().scheme;
}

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
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import {
  applyColorScheme,
  darkPalette,
  lightPalette,
  type ColorScheme,
} from "@/design/theme";

/**
 * Appearance preference: follow the system, or pin light or dark.
 *
 * The preference is not a secret. On device it persists in the same
 * store the app already ships; on web it persists in localStorage.
 * A `theme` query parameter on web overrides the stored value for
 * that load only, which keeps screenshot and preview runs honest
 * without touching the saved preference.
 *
 * Switching swaps the live palette in place (see design/theme.ts)
 * and every screen subscribes through useThemeScheme, so the whole
 * tree repaints in one render with navigation state intact. A short
 * crossfade from the previous background softens the change.
 */

export type ThemePreference = "system" | ColorScheme;

const STORAGE_KEY = "heracles.themePreference";

interface ThemeContextValue {
  preference: ThemePreference;
  scheme: ColorScheme;
  setPreference: (preference: ThemePreference) => void;
  /** Flip between light and dark, pinning the result. */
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

  // Crossfade from the previous ground color. The overlay starts
  // opaque in the old background and eases out over the new palette.
  const fade = useSharedValue(0);
  const previousBg = useRef<string | null>(null);
  const [fadeBg, setFadeBg] = useState<string | null>(null);
  const lastScheme = useRef<ColorScheme | null>(null);

  // Apply before children render so no frame paints the old palette.
  applyColorScheme(scheme);

  useEffect(() => {
    if (lastScheme.current === null) {
      lastScheme.current = scheme;
      return;
    }
    if (lastScheme.current === scheme) return;
    const from = lastScheme.current;
    lastScheme.current = scheme;
    if (reducedMotion) return;
    previousBg.current = from === "light" ? lightPalette.bg : darkPalette.bg;
    setFadeBg(previousBg.current);
    fade.value = 1;
    fade.value = withTiming(0, { duration: 320 });
    const timer = setTimeout(() => setFadeBg(null), 360);
    return () => clearTimeout(timer);
  }, [fade, reducedMotion, scheme]);

  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }));

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    if (Platform.OS === "web") {
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Storage can be unavailable; the choice still applies now.
      }
      return;
    }
    void SecureStore.setItemAsync(STORAGE_KEY, next).catch(() => undefined);
  }, []);

  const toggleScheme = useCallback(() => {
    setPreference(scheme === "light" ? "dark" : "light");
  }, [scheme, setPreference]);

  const value = useMemo<ThemeContextValue>(
    () => ({ preference, scheme, setPreference, toggleScheme }),
    [preference, scheme, setPreference, toggleScheme],
  );

  // Hold the first frame until the saved preference is known, so a
  // pinned light theme never flashes dark on launch. The splash
  // covers this on device.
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

/**
 * Subscribe a screen or memoized row to the active scheme. The
 * return value is rarely needed; subscribing is what makes the
 * component repaint when the palette swaps.
 */
export function useThemeScheme(): ColorScheme {
  return useTheme().scheme;
}

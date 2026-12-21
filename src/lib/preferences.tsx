import {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
  useSyncExternalStore, type ReactNode,
} from "react";
import { Platform, Text } from "react-native";
import * as SecureStore from "expo-secure-store";

import type { AccentId } from "@/design/theme";

export type FeedSource = "both" | "following" | "own";
export type AvatarQuality = "small" | "medium" | "large";
export type TextSize = "standard" | "large" | "extra-large";

export interface Preferences {
  accent: AccentId;
  reduceMotion: boolean;
  haptics: boolean;
  textSize: TextSize;
  avatarQuality: AvatarQuality;
  pageSize: number;
  feedSource: FeedSource;
  pollingMultiplier: number;
  codeFontSize: number;
  codeWrap: boolean;
  syntaxHighlighting: boolean;
  dataSaver: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
  accent: "acid",
  reduceMotion: false,
  haptics: true,
  textSize: "standard",
  avatarQuality: "medium",
  pageSize: 30,
  feedSource: "both",
  pollingMultiplier: 1,
  codeFontSize: 13,
  codeWrap: false,
  syntaxHighlighting: true,
  dataSaver: false,
};

const STORAGE_KEY = "heracles.preferences";

let current: Preferences = { ...DEFAULT_PREFERENCES };
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function getPreferences(): Preferences {
  return current;
}

export function subscribePreferences(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(subscribePreferences, getPreferences, getPreferences);
}

function sanitize(raw: unknown): Preferences {
  const value = (raw ?? {}) as Partial<Preferences>;
  const pick = <T,>(candidate: T | undefined, allowed: readonly T[], fallback: T): T =>
    candidate !== undefined && allowed.includes(candidate) ? candidate : fallback;
  return {
    accent: pick(value.accent, ["acid", "violet", "blue", "pink", "orange", "teal", "neutral"], "acid"),
    reduceMotion: value.reduceMotion === true,
    haptics: value.haptics !== false,
    textSize: pick(value.textSize, ["standard", "large", "extra-large"], "standard"),
    avatarQuality: pick(value.avatarQuality, ["small", "medium", "large"], "medium"),
    pageSize: pick(value.pageSize, [20, 30, 50], 30),
    feedSource: pick(value.feedSource, ["both", "following", "own"], "both"),
    pollingMultiplier: pick(value.pollingMultiplier, [1, 2, 4], 1),
    codeFontSize: pick(value.codeFontSize, [12, 13, 14, 15], 13),
    codeWrap: value.codeWrap === true,
    syntaxHighlighting: value.syntaxHighlighting !== false,
    dataSaver: value.dataSaver === true,
  };
}

async function persist(next: Preferences): Promise<void> {
  const json = JSON.stringify(next);
  if (Platform.OS === "web") {
    try {
      window.localStorage.setItem(STORAGE_KEY, json);
    } catch {}
    return;
  }
  await SecureStore.setItemAsync(STORAGE_KEY, json).catch(() => undefined);
}

export function updatePreferences(patch: Partial<Preferences>): void {
  current = sanitize({ ...current, ...patch });
  emit();
  void persist(current);
}

export function resetPreferences(): void {
  current = { ...DEFAULT_PREFERENCES };
  emit();
  void persist(current);
}

export function avatarPixelSize(displaySize: number): number {
  const prefs = current;
  if (prefs.dataSaver || prefs.avatarQuality === "small") return 64;
  if (prefs.avatarQuality === "large") return Math.max(192, displaySize * 3);
  return Math.max(96, displaySize * 2);
}

export function effectivePageSize(): number {
  return current.dataSaver ? Math.min(current.pageSize, 20) : current.pageSize;
}

export function textScaleCap(): number {
  switch (current.textSize) {
    case "large": return 1.3;
    case "extra-large": return 1.6;
    default: return 1.15;
  }
}

interface PreferencesContextValue {
  preferences: Preferences;
  update: (patch: Partial<Preferences>) => void;
  reset: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const preferences = usePreferences();
  const [, setHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw =
          Platform.OS === "web"
            ? window.localStorage.getItem(STORAGE_KEY)
            : await SecureStore.getItemAsync(STORAGE_KEY);
        if (!cancelled && raw) {
          current = sanitize(JSON.parse(raw) as unknown);
          emit();
        }
      } catch {} finally {
        if (!cancelled) setHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const textComponent = Text as unknown as {
      defaultProps?: { maxFontSizeMultiplier?: number };
    };
    textComponent.defaultProps = {
      ...(textComponent.defaultProps ?? {}),
      maxFontSizeMultiplier: textScaleCap(),
    };
  }, [preferences.textSize]);

  const update = useCallback((patch: Partial<Preferences>) => updatePreferences(patch), []);
  const reset = useCallback(() => resetPreferences(), []);
  const value = useMemo(
    () => ({ preferences, update, reset }),
    [preferences, update, reset],
  );
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferencesContext(): PreferencesContextValue {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error("usePreferencesContext must be used inside PreferencesProvider.");
  return context;
}

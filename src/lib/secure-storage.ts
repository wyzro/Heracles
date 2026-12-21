import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

const PRIMARY_KEY = "heracles.primaryToken";
const NOTIFICATIONS_KEY = "heracles.notificationsToken";

// SecureStore has no web implementation. On web the session lives in memory
// only and ends when the page closes, so tokens are never written to
// localStorage or any other browser persistence.
const memoryFallback = new Map<string, string>();

async function get(key: string): Promise<string | null> {
  if (Platform.OS === "web") return memoryFallback.get(key) ?? null;
  return SecureStore.getItemAsync(key);
}

async function set(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    memoryFallback.set(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function remove(key: string): Promise<void> {
  if (Platform.OS === "web") {
    memoryFallback.delete(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export interface StoredTokens {
  primaryToken: string;
  notificationsToken: string | null;
}

export async function loadTokens(): Promise<StoredTokens | null> {
  const primaryToken = await get(PRIMARY_KEY);
  if (!primaryToken) return null;
  return { primaryToken, notificationsToken: await get(NOTIFICATIONS_KEY) };
}

export async function saveTokens(tokens: StoredTokens): Promise<void> {
  await set(PRIMARY_KEY, tokens.primaryToken);
  if (tokens.notificationsToken) {
    await set(NOTIFICATIONS_KEY, tokens.notificationsToken);
  } else {
    await remove(NOTIFICATIONS_KEY);
  }
}

export async function clearTokens(): Promise<void> {
  await remove(PRIMARY_KEY);
  await remove(NOTIFICATIONS_KEY);
}

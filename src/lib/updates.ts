import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Updates from "expo-updates";

export type UpdateState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "up-to-date"; checkedAt: Date }
  | { kind: "downloading" }
  | { kind: "ready" }
  | { kind: "unavailable"; reason: string }
  | { kind: "error"; message: string };

export interface UpdateInfo {
  appVersion: string;
  runtimeVersion: string;
  channel: string;
  updateId: string | null;
  otaConfigured: boolean;
}

export function getUpdateInfo(): UpdateInfo {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  return {
    appVersion: Constants.expoConfig?.version || "0.8.3",
    runtimeVersion: Updates.runtimeVersion?.trim() ?? "",
    channel: Updates.channel?.trim() ?? "",
    updateId: Updates.updateId ?? null,
    otaConfigured: Boolean(projectId) && !projectId?.includes("REPLACE_WITH"),
  };
}

export function otaUnavailableReason(): string | null {
  if (Platform.OS === "web") return "Available in the installed app.";
  if (__DEV__) return "Not available in this build.";
  if (!Updates.isEnabled) return "Not available in this build.";
  if (!getUpdateInfo().otaConfigured) return "Not available in this build yet.";
  return null;
}

export async function checkAndDownload(
  onState: (state: UpdateState) => void,
): Promise<UpdateState> {
  const unavailable = otaUnavailableReason();
  if (unavailable) {
    const state: UpdateState = { kind: "unavailable", reason: unavailable };
    onState(state);
    return state;
  }
  try {
    onState({ kind: "checking" });
    const check = await Updates.checkForUpdateAsync();
    if (!check.isAvailable) {
      const state: UpdateState = { kind: "up-to-date", checkedAt: new Date() };
      onState(state);
      return state;
    }
    onState({ kind: "downloading" });
    await Updates.fetchUpdateAsync();
    const state: UpdateState = { kind: "ready" };
    onState(state);
    return state;
  } catch (error) {
    const state: UpdateState = {
      kind: "error",
      message: error instanceof Error ? error.message : "Update check failed.",
    };
    onState(state);
    return state;
  }
}

export async function applyUpdate(): Promise<void> {
  await Updates.reloadAsync();
}

export interface NativeRelease {
  version: string;
  url: string;
  name: string;
}

function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/, "").split(".").map(Number);
  const pb = b.replace(/^v/, "").split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export async function checkNativeRelease(): Promise<NativeRelease | null> {
  try {
    const response = await fetch(
      "https://api.github.com/repos/wyzro/Heracles/releases/latest",
      { headers: { Accept: "application/vnd.github+json" } },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as {
      tag_name?: string; html_url?: string; name?: string;
    };
    if (!data.tag_name || !data.html_url) return null;
    const current = getUpdateInfo().appVersion;
    if (compareVersions(data.tag_name, current) <= 0) return null;
    return { version: data.tag_name.replace(/^v/, ""), url: data.html_url, name: data.name ?? data.tag_name };
  } catch {
    return null;
  }
}

import { useEffect, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { ChevronRight, RefreshCw } from "lucide-react-native";

import { ButtonStatusIcon, ListRow, PrimaryButton, Separator } from "@/design/components";
import { DialogButton } from "@/design/dialog";
import { BottomSheet, SheetActions } from "@/design/sheet";
import { DisclosureChevron, Expandable } from "@/design/motion";
import { colors, fonts } from "@/design/theme";
import {
  applyUpdate, checkAndDownload, checkNativeRelease, getUpdateInfo,
  type NativeRelease, type UpdateState,
} from "@/lib/updates";

export function LaunchUpdateCheck() {
  const [ready, setReady] = useState(false);
  const [nativeRelease, setNativeRelease] = useState<NativeRelease | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        const state = await checkAndDownload(() => undefined);
        if (cancelled) return;
        if (state.kind === "ready") setReady(true);
        const release = await checkNativeRelease();
        if (!cancelled && release) setNativeRelease(release);
      })();
    }, 2500);
    return () => { cancelled = true; clearTimeout(timer); };
  }, []);

  if (dismissed || (!ready && !nativeRelease)) return null;

  return (
    <BottomSheet visible title={ready ? "Update ready" : "New version"} onClose={() => setDismissed(true)}>
      <Text style={{ paddingHorizontal: 20, fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.secondary }}>
        {ready
          ? "Restart to apply it."
          : `Heracles ${nativeRelease?.version} is available on GitHub Releases.`}
      </Text>
      <SheetActions>
        <DialogButton label="Later" tone="secondary" onPress={() => setDismissed(true)} />
        <DialogButton
          label={ready ? "Restart now" : "View release"}
          onPress={() => {
            if (ready) void applyUpdate();
            else if (nativeRelease) void Linking.openURL(nativeRelease.url);
          }}
        />
      </SheetActions>
    </BottomSheet>
  );
}

export function UpdateSettingsRows() {
  const info = getUpdateInfo();
  const [state, setState] = useState<UpdateState>({ kind: "idle" });
  const [nativeRelease, setNativeRelease] = useState<NativeRelease | null>(null);
  const [detailsExpanded, setDetailsExpanded] = useState(false);

  const statusText =
    state.kind === "checking" ? "Checking"
    : state.kind === "downloading" ? "Downloading"
    : state.kind === "ready" ? "Ready to restart"
    : state.kind === "up-to-date" ? "Up to date"
    : state.kind === "unavailable" ? "Unavailable"
    : state.kind === "error" ? "Check failed"
    : "Not checked";

  async function runCheck() {
    const result = await checkAndDownload(setState);
    if (result.kind !== "ready") {
      setNativeRelease(await checkNativeRelease());
    }
  }

  const hasDetails = Boolean(info.channel || info.runtimeVersion);

  return (
    <View>
      <ListRow title="Version" value={info.appVersion} valueMono />
      <Separator inset={16} />
      <ListRow
        title="Status"
        subtitle={
          state.kind === "unavailable" ? state.reason
          : state.kind === "error" ? state.message
          : state.kind === "up-to-date"
            ? `Checked ${state.checkedAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`
            : undefined
        }
        value={statusText}
      />
      {hasDetails ? (
        <>
          <Separator inset={16} />
          <ListRow
            title="Details"
            trailing={(
              <DisclosureChevron expanded={detailsExpanded}>
                <ChevronRight size={17} color={colors.faint} />
              </DisclosureChevron>
            )}
            accessibilityLabel={detailsExpanded ? "Hide update details" : "Show update details"}
            onPress={() => setDetailsExpanded((value) => !value)}
          />
          <Expandable expanded={detailsExpanded}>
            {info.channel ? (
              <>
                <Separator inset={16} />
                <ListRow title="Channel" value={info.channel} valueMono />
              </>
            ) : null}
            {info.runtimeVersion ? (
              <>
                <Separator inset={16} />
                <ListRow title="Build" value={info.runtimeVersion.slice(0, 8)} valueMono />
              </>
            ) : null}
          </Expandable>
        </>
      ) : null}
      <View style={{ paddingHorizontal: 16, paddingVertical: 14 }}>
        {state.kind === "ready" ? (
          <PrimaryButton label="Restart to update" onPress={() => void applyUpdate()} />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Check for updates"
            accessibilityState={{ disabled: state.kind === "checking" || state.kind === "downloading", busy: state.kind === "checking" || state.kind === "downloading" }}
            disabled={state.kind === "checking" || state.kind === "downloading"}
            onPress={() => void runCheck()}
            android_ripple={{ color: colors.glassPressed }}
            style={{
              minHeight: 44, paddingVertical: 8, borderRadius: 12, flexDirection: "row",
              alignItems: "center", justifyContent: "center",
              backgroundColor: colors.glassStrong,
              borderWidth: 1, borderColor: colors.glassBorder,
              opacity: 1,
            }}
          >
            <View style={{ width: 17, height: 17, alignItems: "center", justifyContent: "center" }}>
              {state.kind === "checking" || state.kind === "downloading" ? (
                <ButtonStatusIcon loading size={17} color={colors.text} />
              ) : state.kind === "up-to-date" ? (
                <ButtonStatusIcon success size={17} color={colors.secondary} />
              ) : (
                <RefreshCw size={16} color={colors.text} />
              )}
            </View>
            <Text style={{ marginLeft: 8, fontFamily: fonts.bodySemi, fontSize: 15, color: colors.text }}>
              {state.kind === "checking" ? "Checking" : state.kind === "downloading" ? "Downloading" : "Check for updates"}
            </Text>
          </Pressable>
        )}
        {nativeRelease ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`View Heracles ${nativeRelease.version} release`}
            onPress={() => void Linking.openURL(nativeRelease.url)}
            style={({ pressed }) => ({
              marginTop: 8, minHeight: 44, alignItems: "center", justifyContent: "center",
              opacity: pressed ? 0.55 : 1,
            })}
          >
            <Text style={{ fontFamily: fonts.bodySemi, fontSize: 14, color: colors.secondary }}>
              Heracles {nativeRelease.version} available
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

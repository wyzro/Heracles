import { useEffect, useState } from "react";
import { Linking, Modal, Pressable, Text, View } from "react-native";
import { ChevronRight, RefreshCw, Sparkles, X } from "lucide-react-native";

import { ButtonStatusIcon, GlassSurface, ListRow, PrimaryButton, Separator } from "@/design/components";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DisclosureChevron, Expandable, Rise } from "@/design/motion";
import { colors, fonts } from "@/design/theme";
import {
  applyUpdate, checkAndDownload, checkNativeRelease, getUpdateInfo,
  type NativeRelease, type UpdateState,
} from "@/lib/updates";

/**
 * Launch update check. Silent unless an update is downloaded and ready
 * or a newer native release exists. Never blocks sign in.
 */
export function LaunchUpdateCheck() {
  const insets = useSafeAreaInsets();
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
    <Modal transparent animationType="fade" visible onRequestClose={() => setDismissed(true)}>
      <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: "flex-end", padding: 16, paddingBottom: Math.max(insets.bottom, 16) }}>
        <Rise>
          <GlassSurface cornerRadius={28} intensity={80}>
            <View style={{ padding: 22 }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Sparkles size={20} color={colors.accentText} />
                <Text style={{ marginLeft: 10, flex: 1, fontFamily: fonts.bodyBold, fontSize: 22, letterSpacing: -0.4, color: colors.text }}>
                  {ready ? "Update ready" : "New version"}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss update"
                  onPress={() => setDismissed(true)}
                  style={({ pressed }) => ({
                    width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center",
                    backgroundColor: pressed ? colors.glassPressed : "transparent",
                    transform: [{ scale: pressed ? 0.94 : 1 }],
                  })}
                >
                  <X size={18} color={colors.secondary} />
                </Pressable>
              </View>
              <Text style={{ marginTop: 8, fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.secondary }}>
                {ready
                  ? "Restart to apply it."
                  : `Heracles ${nativeRelease?.version} is available on GitHub Releases.`}
              </Text>
              <View style={{ marginTop: 18 }}>
                <PrimaryButton
                  label={ready ? "Restart now" : "View release"}
                  onPress={() => {
                    if (ready) void applyUpdate();
                    else if (nativeRelease) void Linking.openURL(nativeRelease.url);
                  }}
                />
              </View>
            </View>
          </GlassSurface>
        </Rise>
      </View>
    </Modal>
  );
}

/** Settings Updates group content. Rendered inside a Group by Settings.
 * Version and status only; build details hide behind a disclosure and
 * empty channel or runtime values never render. */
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
              minHeight: 48, paddingVertical: 10, borderRadius: 14, flexDirection: "row",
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
                <ButtonStatusIcon success size={17} color={colors.accentText} />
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
            <Text style={{ fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accentText }}>
              Heracles {nativeRelease.version} available
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

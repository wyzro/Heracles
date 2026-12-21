import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { TriangleAlert } from "lucide-react-native";

import { Group, PreviewBanner, PrimaryButton } from "@/design/components";
import { DetailScaffold } from "@/design/detail";
import { CapabilityCheckingView, CapabilityReportView } from "@/design/token-check";
import { colors, fonts } from "@/design/theme";
import {
  checkCapabilities, sampleCapabilityReport, type CapabilityReport,
} from "@/github/capabilities";
import { cacheReport, loadCachedReport } from "@/lib/capability-cache";
import { useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

export default function TokenCheck() {
  useThemeScheme();
  const { client, notificationsClient, primaryTokenKind, notificationsTokenKind, isPreview } =
    useSession();
  const [report, setReport] = useState<CapabilityReport | null>(
    isPreview ? sampleCapabilityReport() : null,
  );
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);

  const runCheck = useCallback(async () => {
    if (isPreview) {
      setReport(sampleCapabilityReport());
      return;
    }
    if (!client) {
      setError("Sign in first, then check the key here.");
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const next = await checkCapabilities({
        primary: client,
        primaryKind: primaryTokenKind,
        notifications: notificationsClient,
        notificationsKind: notificationsTokenKind,
      });
      setReport(next);
      await cacheReport(next);
    } catch {
      setError("The check could not finish. Check the connection and try again.");
    } finally {
      setChecking(false);
    }
  }, [client, notificationsClient, primaryTokenKind, notificationsTokenKind, isPreview]);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    if (isPreview) return;
    void loadCachedReport().then((cached) => {
      if (cached) setReport((current) => current ?? cached);
    });
    void runCheck();
  }, [isPreview, runCheck]);

  return (
    <DetailScaffold title="Check token">
      {isPreview ? <PreviewBanner /> : null}
      <View style={{ paddingHorizontal: 20, marginTop: 2, marginBottom: 8 }}>
        <Text style={{ fontFamily: fonts.bodySemi, fontSize: 22, letterSpacing: -0.4, color: colors.text }}>
          What can this key do?
        </Text>
        <Text style={{ marginTop: 6, fontFamily: fonts.body, fontSize: 14.5, lineHeight: 20, color: colors.muted }}>
          Some keys only unlock a few features because a permission was
          left unticked. This check asks GitHub directly and names the
          exact fix for anything missing.
        </Text>
      </View>

      {error ? (
        <Group index={0}>
          <View style={{ padding: 16 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <TriangleAlert size={19} color={colors.pending} />
              <Text style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 15.5, color: colors.text }}>
                Check failed
              </Text>
            </View>
            <Text style={{ marginTop: 8, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted }}>
              {error}
            </Text>
            <View style={{ marginTop: 14 }}>
              <PrimaryButton label="Try again" onPress={() => void runCheck()} loading={checking} />
            </View>
          </View>
        </Group>
      ) : report ? (
        <CapabilityReportView
          report={report}
          checking={checking}
          onRecheck={() => void runCheck()}
        />
      ) : (
        <CapabilityCheckingView />
      )}
    </DetailScaffold>
  );
}

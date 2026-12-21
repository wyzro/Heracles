import { useEffect, useState, type ReactNode } from "react";
import { Linking, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import * as Clipboard from "expo-clipboard";
import {
  Bell, Check, ChevronRight, CircleCheck, Copy, ExternalLink, KeyRound,
  ShieldCheck, TriangleAlert,
} from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Group, PrimaryButton, Separator, VisibilityToggle } from "@/design/components";
import { AmbientBackground, Mark } from "@/design/identity";
import { DisclosureChevron, Expandable, Rise, haptic } from "@/design/motion";
import { body, colors, fonts, fragment, largeTitle, mono } from "@/design/theme";
import { describeError } from "@/github/errors";
import { GitHubClient } from "@/github/client";
import {
  checkCapabilities, detectTokenKind, type CapabilityReport,
} from "@/github/capabilities";
import { CapabilityReportView } from "@/design/token-check";
import { cacheReport } from "@/lib/capability-cache";
import { AccountMismatchError, useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

const FINE_GRAINED_URL = "https://github.com/settings/personal-access-tokens/new";
const CLASSIC_URL =
  "https://github.com/settings/tokens/new?scopes=notifications&description=Heracles%20notifications";

const PERMISSIONS: { name: string; level: string; why: string }[] = [
  { name: "Metadata", level: "Read", why: "Basic repository info. GitHub requires this one." },
  { name: "Contents", level: "Read", why: "Files, README, and commits." },
  { name: "Issues", level: "Read and write", why: "Read, comment, react, close, and reopen issues." },
  { name: "Pull requests", level: "Read and write", why: "Read, comment, react, close, and reopen pull requests." },
  { name: "Actions", level: "Read and write", why: "See checks and runs, rerun or cancel them." },
  { name: "Followers", level: "Read and write", why: "Account permission. Follow and unfollow people." },
  { name: "Starring", level: "Read and write", why: "Account permission. Star and unstar repositories." },
];

const CHECKLIST_TEXT = [
  "Heracles main key (fine-grained token)",
  "Repository access: select the repositories Heracles should see.",
  ...PERMISSIONS.map((permission) => `${permission.name}: ${permission.level}`),
].join("\n");

function StepHeader({
  step, title, purpose, optional = false,
}: {
  step: number;
  title: string;
  purpose: string;
  optional?: boolean;
}) {
  return (
    <View style={{ paddingHorizontal: 20, marginTop: 30 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Text style={{ ...mono, fontSize: 15, color: colors.muted }}>{step}</Text>
        <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: colors.whisper }} />
        <Text style={{ fontFamily: fonts.bodySemi, fontSize: 19, letterSpacing: -0.3, color: colors.text }}>
          {title}
        </Text>
        {optional ? (
          <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.muted }}>Optional</Text>
        ) : null}
      </View>
      <Text style={{ marginTop: 6, fontFamily: fonts.body, fontSize: 14.5, lineHeight: 20, color: colors.muted }}>
        {purpose}
      </Text>
    </View>
  );
}

function OpenGitHubRow({
  label, url, accessibilityLabel,
}: {
  label: string;
  url: string;
  accessibilityLabel: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Opens GitHub in your browser"
      onPress={() => void Linking.openURL(url)}
      style={({ pressed }) => ({ backgroundColor: pressed ? colors.glassPressed : "transparent" })}
    >
      <View
        style={{
          minHeight: 54, flexDirection: "row", alignItems: "center",
          paddingHorizontal: 16, gap: 12,
        }}
      >
        <ExternalLink size={18} color={colors.text} />
        <Text style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 16, color: colors.text }}>
          {label}
        </Text>
        <ChevronRight size={17} color={colors.faint} />
      </View>
    </Pressable>
  );
}

function TokenInputRow({
  fieldLabel, value, onChangeText, placeholder, hint,
}: {
  fieldLabel: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  hint?: string | null;
}) {
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
      <View
        style={{
          flexDirection: "row", alignItems: "center", minHeight: 50,
          borderRadius: 14, paddingLeft: 12, paddingRight: 4,
          backgroundColor: colors.raised,
          borderWidth: 1,
          borderColor: focused ? colors.whisperSoft : colors.separator,
        }}
      >
        <KeyRound size={17} color={colors.muted} />
        <TextInput
          accessibilityLabel={fieldLabel}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          placeholderTextColor={colors.faint}
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          style={[
            { flex: 1, height: 50, paddingHorizontal: 10, color: colors.text, ...mono, fontSize: 14 },
            { outlineStyle: "none" } as never,
          ]}
        />
        <VisibilityToggle
          visible={visible}
          label={fieldLabel}
          onToggle={() => setVisible((current) => !current)}
        />
      </View>
      {hint ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ marginTop: 8, fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted }}
        >
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

function DisclosureRow({
  title, children, last = false,
}: {
  title: string;
  children: ReactNode;
  last?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((current) => !current)}
        style={({ pressed }) => ({ backgroundColor: pressed ? colors.glassPressed : "transparent" })}
      >
        <View
          style={{
            minHeight: 52, flexDirection: "row", alignItems: "center",
            paddingHorizontal: 16, gap: 12,
          }}
        >
          <Text style={{ flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15.5, color: colors.text }}>
            {title}
          </Text>
          <DisclosureChevron expanded={expanded}>
            <ChevronRight size={17} color={colors.faint} />
          </DisclosureChevron>
        </View>
      </Pressable>
      <Expandable expanded={expanded}>
        <Text
          style={{
            paddingHorizontal: 16, paddingBottom: 14,
            fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted,
          }}
        >
          {children}
        </Text>
      </Expandable>
      {!last ? <Separator inset={16} /> : null}
    </View>
  );
}

export default function SignIn() {
  useThemeScheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { signIn, enterPreview } = useSession();
  const [primaryToken, setPrimaryToken] = useState("");
  const [notificationsToken, setNotificationsToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [checking, setChecking] = useState(false);
  const [report, setReport] = useState<CapabilityReport | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const canSubmit = primaryToken.trim().length >= 10 && !busy && !signedIn;

  const primaryHint =
    primaryToken.trim().length > 0 && !primaryToken.trim().startsWith("github_pat_")
      ? "This does not look like a fine-grained token. Those start with github_pat_. A classic token (ghp_) belongs in step 2."
      : null;
  const notificationsHint =
    notificationsToken.trim().length > 0 && notificationsToken.trim().startsWith("github_pat_")
      ? "This is a fine-grained token. Notifications need a classic token, which starts with ghp_."
      : null;

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copyChecklist() {
    try {
      await Clipboard.setStringAsync(CHECKLIST_TEXT);
      setCopied(true);
      haptic();
    } catch {
      setError("Copy failed. The checklist above is everything you need to tick.");
    }
  }

  async function handleCheck() {
    if (checking || primaryToken.trim().length < 10) return;
    setChecking(true);
    setError(null);
    try {
      const next = await checkCapabilities({
        primary: new GitHubClient(primaryToken.trim()),
        primaryKind: detectTokenKind(primaryToken),
        notifications: notificationsToken.trim()
          ? new GitHubClient(notificationsToken.trim())
          : null,
        notificationsKind: notificationsToken.trim()
          ? detectTokenKind(notificationsToken)
          : null,
      });
      setReport(next);
      setReportOpen(true);
      await cacheReport(next);
      haptic();
    } catch {
      setError("The check could not finish. Check the connection and try again.");
    } finally {
      setChecking(false);
    }
  }

  async function handleSignIn() {
    setBusy(true);
    setError(null);
    try {
      await signIn(primaryToken, notificationsToken.trim() ? notificationsToken : null);
      setSignedIn(true);
      haptic();
      setTimeout(() => router.replace("/(tabs)"), 900);
    } catch (caught) {
      if (caught instanceof AccountMismatchError) {
        setError(
          "The two keys belong to different GitHub accounts. Create both keys while signed in to the same account, then paste them again.",
        );
      } else {
        const described = describeError(caught);
        setError(`${described.title}. ${described.body}`);
      }
    } finally {
      setBusy(false);
    }
  }

  function handlePreview() {
    enterPreview();
    router.replace("/(tabs)");
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AmbientBackground />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: insets.top + 28, paddingBottom: insets.bottom + 28 }}
        keyboardShouldPersistTaps="handled"
      >
        <Rise index={0} style={{ paddingHorizontal: 20 }}>
          <Mark size={34} />
          <Text style={[largeTitle, { marginTop: 18, fontSize: 40, lineHeight: 44 }]}>Heracles</Text>
          <Text style={[fragment, { marginTop: 6, fontSize: 18 }]}>Connect your GitHub account.</Text>
          <Text style={{ ...body, marginTop: 12, fontSize: 15, lineHeight: 21, color: colors.muted }}>
            No password. You make a key on GitHub, paste it here, and it stays on this device.
          </Text>
        </Rise>

        <StepHeader
          step={1}
          title="Make the main key"
          purpose="This key lets Heracles read your repositories and act for you: comment, react, follow, and star."
        />
        <Group index={1} style={{ marginTop: 14 }}>
          <OpenGitHubRow
            label="Open the token page on GitHub"
            url={FINE_GRAINED_URL}
            accessibilityLabel="Open the fine-grained token page on GitHub"
          />
          <Separator inset={16} />
          <View style={{ paddingHorizontal: 16, paddingVertical: 14 }}>
            <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.text }}>
              On that page
            </Text>
            <Text style={{ marginTop: 6, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted }}>
              Name it Heracles. Pick an expiry you are comfortable with. Under repository access,
              select the repositories Heracles should see. Then tick these permissions:
            </Text>
            <View style={{ marginTop: 12, gap: 10 }}>
              {PERMISSIONS.map((permission) => (
                <View key={permission.name} style={{ flexDirection: "row", gap: 10 }}>
                  <Check size={17} color={colors.secondary} style={{ marginTop: 2 }} />
                  <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted }}>
                    <Text style={{ fontFamily: fonts.bodySemi, color: colors.text }}>
                      {permission.name}: {permission.level}.
                    </Text>{" "}
                    {permission.why}
                  </Text>
                </View>
              ))}
            </View>
            <Text style={{ marginTop: 14, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, color: colors.muted }}>
              Honest limit: a fine-grained key cannot do everything. Gists and discussions may not
              work fully with this key, and notifications need the second key below.
            </Text>
          </View>
          <Separator inset={16} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Copy the permission checklist"
            onPress={() => void copyChecklist()}
            style={({ pressed }) => ({ backgroundColor: pressed ? colors.glassPressed : "transparent" })}
          >
            <View
              style={{
                minHeight: 52, flexDirection: "row", alignItems: "center",
                paddingHorizontal: 16, gap: 12,
              }}
            >
              {copied ? (
                <CircleCheck size={18} color={colors.text} />
              ) : (
                <Copy size={18} color={colors.text} />
              )}
              <Text style={{ flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15.5, color: colors.text }}>
                {copied ? "Checklist copied" : "Copy this checklist"}
              </Text>
            </View>
          </Pressable>
          <Separator inset={16} />
          <TokenInputRow
            fieldLabel="Main key, fine-grained token"
            value={primaryToken}
            onChangeText={(value) => {
              setPrimaryToken(value);
              setError(null);
              setReport(null);
            }}
            placeholder="Paste the key: github_pat_..."
            hint={primaryHint}
          />
        </Group>

        <StepHeader
          step={2}
          title="Add notifications"
          purpose="Optional. GitHub only lets an older classic key read notifications, so this second key opens your inbox. Skip it and everything else still works."
          optional
        />
        <Group index={2} style={{ marginTop: 14 }}>
          <OpenGitHubRow
            label="Open the classic token page"
            url={CLASSIC_URL}
            accessibilityLabel="Open the classic token page on GitHub with the notifications permission preset"
          />
          <Separator inset={16} />
          <View style={{ paddingHorizontal: 16, paddingTop: 14, flexDirection: "row", gap: 10 }}>
            <Bell size={17} color={colors.muted} style={{ marginTop: 2 }} />
            <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted }}>
              The notifications permission is already ticked for you. Leave the rest unticked,
              generate the key, and paste it below. Use the same GitHub account as step 1.
            </Text>
          </View>
          <TokenInputRow
            fieldLabel="Notifications key, classic token"
            value={notificationsToken}
            onChangeText={(value) => {
              setNotificationsToken(value);
              setError(null);
              setReport(null);
            }}
            placeholder="Paste the key: ghp_... (optional)"
            hint={notificationsHint}
          />
        </Group>

        {signedIn ? (
          <Rise index={3} style={{ paddingHorizontal: 16, marginTop: 26 }}>
            <View
              accessibilityLiveRegion="polite"
              style={{
                flexDirection: "row", alignItems: "center", gap: 12,
                borderRadius: 14, padding: 16,
                backgroundColor: colors.panel,
                borderWidth: 1, borderColor: colors.separator,
              }}
            >
              <CircleCheck size={22} color={colors.text} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.bodySemi, fontSize: 16, color: colors.text }}>
                  Signed in
                </Text>
                <Text style={{ marginTop: 2, fontFamily: fonts.body, fontSize: 14, color: colors.muted }}>
                  Your keys check out. Opening Heracles.
                </Text>
              </View>
            </View>
          </Rise>
        ) : error ? (
          <Rise index={3} style={{ paddingHorizontal: 16, marginTop: 26 }}>
            <View
              accessibilityLiveRegion="polite"
              style={{
                flexDirection: "row", alignItems: "flex-start", gap: 12,
                borderRadius: 14, padding: 16,
                backgroundColor: colors.panel,
                borderWidth: 1, borderColor: colors.separator,
              }}
            >
              <TriangleAlert size={20} color={colors.secondary} style={{ marginTop: 1 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15.5, color: colors.text }}>
                  Sign in failed
                </Text>
                <Text style={{ marginTop: 4, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted }}>
                  {error}
                </Text>
              </View>
            </View>
          </Rise>
        ) : null}

        <Rise index={4} style={{ paddingHorizontal: 16, marginTop: 26 }}>
          <PrimaryButton
            label={checking ? "Checking" : "Check"}
            onPress={() => void handleCheck()}
            disabled={!canSubmit || checking}
            loading={checking}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Preview with sample data"
            onPress={handlePreview}
            style={({ pressed }) => ({
              minHeight: 52, alignItems: "center", justifyContent: "center",
              opacity: pressed ? 0.55 : 1,
            })}
          >
            <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 16, color: colors.text }}>
              Preview with sample data
            </Text>
          </Pressable>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 }}>
            <ShieldCheck size={14} color={colors.faint} />
            <Text style={{ fontFamily: fonts.body, fontSize: 12.5, lineHeight: 17, color: colors.faint }}>
              Keys stay on this device. Sent only to GitHub.
            </Text>
          </View>
        </Rise>

        <Group index={5} header="Something wrong?" style={{ marginTop: 30 }}>
          <DisclosureRow title="The keys belong to different accounts">
            Both keys must come from the same GitHub account. Before creating each key, check the
            profile picture at the top right of GitHub. If it is not your account, sign in to the
            right one and create the key again.
          </DisclosureRow>
          <DisclosureRow title="GitHub rejected my key">
            The key may be expired, deleted, or copied with a piece missing. Create a new key and
            copy the whole thing, with no spaces before or after. GitHub only shows a key once, so
            a lost key cannot be recovered.
          </DisclosureRow>
          <DisclosureRow title="A permission is missing">
            Open your token on GitHub and compare it with the checklist in step 1. Tick what is
            missing and save. If GitHub makes you generate a new key instead, paste the new one
            here. The old key stops working.
          </DisclosureRow>
          <DisclosureRow title="A private repository does not show" last>
            A fine-grained key only sees the repositories you selected when you created it. Edit
            the token on GitHub and add the repository, or allow all repositories. For an
            organization repository, an owner may also need to approve the key first.
          </DisclosureRow>
        </Group>
        <Modal
          visible={reportOpen && report !== null}
          transparent
          animationType="slide"
          onRequestClose={() => setReportOpen(false)}
        >
          <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.45)" }}>
            <View
              style={{
                maxHeight: "88%", borderTopLeftRadius: 28, borderTopRightRadius: 28,
                paddingTop: 12, paddingBottom: insets.bottom + 16,
                backgroundColor: colors.bg,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20 }}>
                <Text style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 18, color: colors.text }}>
                  What this key can do
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  onPress={() => setReportOpen(false)}
                  style={({ pressed }) => ({
                    width: 40, height: 40, borderRadius: 20,
                    alignItems: "center", justifyContent: "center",
                    backgroundColor: pressed ? colors.wash : colors.raised,
                  })}
                >
                  <Text style={{ fontFamily: fonts.bodySemi, fontSize: 16, color: colors.text }}>✕</Text>
                </Pressable>
              </View>
              <ScrollView style={{ marginTop: 8 }}>
                {report ? (
                  <CapabilityReportView
                    report={report}
                    checking={checking}
                    onRecheck={() => void handleCheck()}
                    compact
                  />
                ) : null}
              </ScrollView>
              <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
                <PrimaryButton
                  label={signedIn ? "Signed in" : "Sign in"}
                  onPress={() => void handleSignIn()}
                  disabled={!canSubmit}
                  loading={busy}
                  success={signedIn}
                />
              </View>
            </View>
          </View>
        </Modal>
      </ScrollView>
    </View>
  );
}

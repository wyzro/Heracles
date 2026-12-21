import { useEffect, useState, type ReactNode } from "react";
import {
  ActivityIndicator, Linking, Modal, Platform, Pressable, Text, TextInput, View,
} from "react-native";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import {
  Bell, Braces, CalendarClock, CircleCheck, Copy, Gauge,
  Info, KeyRound, LogOut, RefreshCw, Scale, Search, ShieldCheck,
  Trash2, TriangleAlert, UserRound,
} from "lucide-react-native";

import {
  Avatar, Banner, Group, IconSquare, ListRow, PreviewBanner,
  PrimaryButton, Separator, VisibilityToggle,
} from "@/design/components";
import { Expandable, haptic, useReducedMotion } from "@/design/motion";
import { Mark } from "@/design/identity";
import { UpdateSettingsRows } from "@/design/update-sheet";
import { ACCENT_CHOICES, colors, fonts, groupHeader, mono, type AccentId } from "@/design/theme";
import { describeError } from "@/github/errors";
import type { CapabilityReport } from "@/github/capabilities";
import { cacheReport, clearCachedReport, loadCachedReport } from "@/lib/capability-cache";
import { checkCapabilities, detectTokenKind } from "@/github/capabilities";
import { GitHubClient } from "@/github/client";
import { formatCount } from "@/lib/format";
import {
  usePreferencesContext, type AvatarQuality, type FeedSource, type TextSize,
} from "@/lib/preferences";
import { useRateLimit } from "@/lib/queries";
import { AccountMismatchError, useCurrentUser, useSession } from "@/lib/session";
import { useTheme, type ThemePreference } from "@/lib/theme";
import { getUpdateInfo } from "@/lib/updates";
import type { SettingsSectionId } from "@/design/settings-catalog";
import { ConfirmRow, OptionGroup, ToggleRow } from "@/design/settings-primitives";

const TOKENS_URL = "https://github.com/settings/tokens";
const CLASSIC_URL =
  "https://github.com/settings/tokens/new?scopes=notifications&description=Heracles%20notifications";

function formatExpiry(raw: string): string {
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function formatResetTime(raw: string): string {
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function RateLimitRow({
  icon, label, remaining, limit, resetAt,
}: {
  icon: ReactNode;
  label: string;
  remaining: number;
  limit: number;
  resetAt?: string;
}) {
  const percent = limit > 0 ? Math.max(0, Math.min(100, (remaining / limit) * 100)) : 0;
  const reset = resetAt ? formatResetTime(resetAt) : "";
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${remaining} of ${limit} requests left${reset ? `, resets at ${reset}` : ""}`}
      style={{ paddingHorizontal: 16, paddingVertical: 13 }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 20, alignItems: "center", justifyContent: "center" }}>{icon}</View>
        <Text style={{ flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15.5, color: colors.text }}>{label}</Text>
        <Text style={{ ...mono, fontSize: 13, color: colors.muted }}>
          {formatCount(remaining)} / {formatCount(limit)} left
        </Text>
      </View>
      <View style={{ marginTop: 10, marginLeft: 32, height: 4, borderRadius: 2, backgroundColor: colors.raised, overflow: "hidden" }}>
        <View style={{ width: `${percent}%`, height: 4, borderRadius: 2, backgroundColor: percent < 10 ? colors.danger : colors.accentText }} />
      </View>
      {reset ? (
        <Text style={{ marginTop: 7, marginLeft: 32, fontFamily: fonts.body, fontSize: 12.5, color: colors.faint }}>
          Resets at {reset}
        </Text>
      ) : null}
    </View>
  );
}

const PERMISSION_ROWS: { name: string; level: string; why: string }[] = [
  { name: "Metadata", level: "Read", why: "Basic repository info. GitHub requires it." },
  { name: "Contents", level: "Read", why: "Files, README, and commits." },
  { name: "Issues", level: "Read and write", why: "Comment, react, close, and reopen." },
  { name: "Pull requests", level: "Read and write", why: "Comment, react, close, and reopen." },
  { name: "Actions", level: "Read and write", why: "Checks and runs. Rerun or cancel." },
  { name: "Followers", level: "Read and write", why: "Account permission. Follow people." },
  { name: "Starring", level: "Read and write", why: "Account permission. Star repositories." },
  { name: "Notifications", level: "Classic key only", why: "The second key. Opens the inbox." },
];

function AccountSection() {
  const router = useRouter();
  const user = useCurrentUser();
  const { state, client, notificationsClient, notificationsTokenKind, isPreview, signOut, replacePrimaryToken } = useSession();
  const hasNotificationsToken = state.status === "signed-in" && state.hasNotificationsToken;
  const [capability, setCapability] = useState<CapabilityReport | null>(null);
  const [tokenExpiry, setTokenExpiry] = useState<string | null>(null);
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const [replacingKey, setReplacingKey] = useState(false);
  const [newKey, setNewKey] = useState("");
  const [replaceBusy, setReplaceBusy] = useState(false);
  const [replaceError, setReplaceError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const rateLimit = useRateLimit();

  useEffect(() => {
    let cancelled = false;
    void loadCachedReport().then((cached) => {
      if (!cancelled) setCapability(cached);
    });
    if (client) {
      client.tokenExpiration()
        .then((value) => { if (!cancelled) setTokenExpiry(value); })
        .catch(() => { if (!cancelled) setTokenExpiry(null); });
    }
    return () => { cancelled = true; };
  }, [client]);

  async function handleReplaceKey() {
    if (replaceBusy || newKey.trim().length < 10) return;
    setReplaceBusy(true);
    setReplaceError(null);
    try {
      await replacePrimaryToken(newKey);
      const report = await checkCapabilities({
        primary: new GitHubClient(newKey.trim()),
        primaryKind: detectTokenKind(newKey),
        notifications: notificationsClient,
        notificationsKind: notificationsTokenKind,
      });
      await cacheReport(report);
      setCapability(report);
      setNewKey("");
      setReplacingKey(false);
    } catch (caught) {
      setReplaceError(
        caught instanceof AccountMismatchError
          ? "That key belongs to a different account."
          : `${describeError(caught).title}. ${describeError(caught).body}`,
      );
    } finally {
      setReplaceBusy(false);
    }
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      setConfirmingSignOut(false);
      router.dismissAll();
      router.replace("/sign-in");
      await signOut();
    } catch {
      setSigningOut(false);
    }
  }

  return (
    <View>
      {isPreview ? <PreviewBanner /> : null}
      <Group index={0} header="Profile">
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 14 }}>
          <Avatar uri={user.avatarUrl} login={user.login} size={52} />
          <View style={{ marginLeft: 14, flex: 1 }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.bodySemi, fontSize: 18, letterSpacing: -0.3, color: colors.text }}>
              {user.name ?? user.login}
            </Text>
            <Text style={{ ...mono, marginTop: 2, fontSize: 13, color: colors.muted }}>@{user.login}</Text>
          </View>
        </View>
        <Separator inset={16} />
        <ListRow
          icon={<IconSquare tint={colors.wash}><UserRound size={16} color={colors.secondary} /></IconSquare>}
          title="View profile on GitHub"
          chevron
          onPress={() => void Linking.openURL(`https://github.com/${user.login}`)}
        />
      </Group>

      <Group index={1} header="Keys">
        <ListRow
          icon={<IconSquare tint={colors.washStrong}><ShieldCheck size={16} color={colors.accentText} /></IconSquare>}
          title="Check token"
          subtitle={capability
            ? `${capability.readyCount} of ${capability.totalCount} features ready`
            : "See which features your key unlocks"}
          value={capability ? `${capability.score}%` : undefined}
          chevron
          onPress={() => router.push("/token-check")}
        />
        <Separator inset={58} />
        <ListRow
          icon={<IconSquare tint={colors.washStrong}><KeyRound size={16} color={colors.accentText} /></IconSquare>}
          title="Fine grained token"
          subtitle={isPreview ? undefined : "Tap to replace without signing out"}
          value={isPreview ? "None" : "Active"}
          chevron={!isPreview}
          onPress={isPreview ? undefined : () => setReplacingKey(true)}
        />
        {tokenExpiry ? (
          <>
            <Separator inset={58} />
            <ListRow
              icon={<IconSquare tint={colors.wash}><CalendarClock size={16} color={colors.secondary} /></IconSquare>}
              title="Token expiry"
              value={formatExpiry(tokenExpiry)}
            />
          </>
        ) : null}
        <Separator inset={58} />
        <ListRow
          icon={<IconSquare tint={colors.washStrong}><Bell size={16} color={colors.bronze} /></IconSquare>}
          title="Notifications token"
          value={hasNotificationsToken ? "On" : isPreview ? "Preview" : "Off"}
          chevron
          onPress={() => router.push("/settings/notifications")}
        />
        <Separator inset={58} />
        <ListRow
          icon={<IconSquare tint={colors.wash}><ShieldCheck size={16} color={colors.secondary} /></IconSquare>}
          title="Manage tokens on GitHub"
          chevron
          onPress={() => void Linking.openURL(TOKENS_URL)}
        />
      </Group>

      <Group index={2} header="GitHub allowance">
        {rateLimit.isPending ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 16 }}>
            <ActivityIndicator color={colors.accent} />
            <Text style={{ fontFamily: fonts.body, fontSize: 14.5, color: colors.muted }}>Checking your allowance</Text>
          </View>
        ) : rateLimit.isError ? (
          <View style={{ paddingHorizontal: 16, paddingVertical: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <TriangleAlert size={18} color={colors.secondary} />
              <Text style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 15, color: colors.text }}>
                {describeError(rateLimit.error).title}
              </Text>
            </View>
            <Text style={{ marginTop: 8, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted }}>
              Your allowance could not be loaded. {describeError(rateLimit.error).body}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry loading GitHub allowance"
              onPress={() => void rateLimit.refetch()}
              style={({ pressed }) => ({
                marginTop: 14, alignSelf: "flex-start", minHeight: 44,
                paddingHorizontal: 22, borderRadius: 14,
                alignItems: "center", justifyContent: "center",
                backgroundColor: pressed ? colors.accentPressed : colors.accent,
              })}
            >
              <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.onAccent }}>Retry</Text>
            </Pressable>
          </View>
        ) : rateLimit.data ? (
          <>
            <RateLimitRow icon={<Gauge size={18} color={colors.muted} />} label="Main requests"
              remaining={rateLimit.data.remaining} limit={rateLimit.data.limit} resetAt={rateLimit.data.resetAt} />
            <Separator inset={48} />
            <RateLimitRow icon={<Search size={18} color={colors.muted} />} label="Search"
              remaining={rateLimit.data.searchRemaining} limit={rateLimit.data.searchLimit} resetAt={rateLimit.data.searchResetAt} />
            <Separator inset={48} />
            <RateLimitRow icon={<Braces size={18} color={colors.muted} />} label="GraphQL"
              remaining={rateLimit.data.graphqlRemaining} limit={rateLimit.data.graphqlLimit} />
            <Separator inset={16} />
            <ListRow
              icon={<IconSquare><RefreshCw size={16} color={colors.secondary} /></IconSquare>}
              title={rateLimit.isRefetching ? "Checking again" : "Check again"}
              onPress={() => void rateLimit.refetch()}
              accessibilityLabel="Check GitHub allowance again"
            />
          </>
        ) : null}
      </Group>

      <Group index={3} header="What your keys can do" footer="Compare your key against this list if a permission fails.">
        {PERMISSION_ROWS.map((permission, index) => (
          <View key={permission.name}>
            {index > 0 ? <Separator inset={16} /> : null}
            <ListRow title={permission.name} subtitle={permission.why} value={permission.level} />
          </View>
        ))}
      </Group>

      <Group index={4} header="Session">
        <ListRow
          icon={<IconSquare tint={colors.dangerSoft}><LogOut size={16} color={colors.danger} /></IconSquare>}
          title={isPreview ? "Exit preview" : "Sign out"}
          destructive
          onPress={() => setConfirmingSignOut(true)}
        />
      </Group>
      <Modal
        visible={replacingKey}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!replaceBusy) setReplacingKey(false); }}
      >
        <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: 28, backgroundColor: "rgba(0,0,0,0.45)" }}>
          <View style={{ borderRadius: 24, padding: 24, backgroundColor: colors.panel }}>
            <Text style={{ fontFamily: fonts.bodySemi, fontSize: 19, color: colors.text }}>
              Replace main key
            </Text>
            <Text style={{ marginTop: 6, fontFamily: fonts.body, fontSize: 14.5, lineHeight: 21, color: colors.muted }}>
              Paste the new fine-grained token for @{user.login}. It is checked before it replaces the old key.
            </Text>
            <TextInput
              accessibilityLabel="New fine-grained token"
              value={newKey}
              onChangeText={setNewKey}
              placeholder="github_pat_..."
              placeholderTextColor={colors.faint}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              style={{
                marginTop: 18, minHeight: 52, borderRadius: 16, paddingHorizontal: 16,
                backgroundColor: colors.raised, color: colors.text,
                fontFamily: fonts.body, fontSize: 15,
              }}
            />
            {replaceError ? (
              <Text style={{ marginTop: 12, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.danger }}>
                {replaceError}
              </Text>
            ) : null}
            <View style={{ marginTop: 20, gap: 10 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Save new key"
                disabled={replaceBusy || newKey.trim().length < 10}
                onPress={() => void handleReplaceKey()}
                style={({ pressed }) => ({
                  minHeight: 52, borderRadius: 16, alignItems: "center", justifyContent: "center",
                  backgroundColor: colors.accent,
                  opacity: pressed || replaceBusy || newKey.trim().length < 10 ? 0.6 : 1,
                })}
              >
                {replaceBusy ? (
                  <ActivityIndicator color={colors.onAccent} />
                ) : (
                  <Text style={{ fontFamily: fonts.bodySemi, fontSize: 16, color: colors.onAccent }}>
                    Check and save
                  </Text>
                )}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel"
                disabled={replaceBusy}
                onPress={() => setReplacingKey(false)}
                style={({ pressed }) => ({
                  minHeight: 52, borderRadius: 16, alignItems: "center", justifyContent: "center",
                  backgroundColor: pressed ? colors.glassPressed : colors.raised,
                })}
              >
                <Text style={{ fontFamily: fonts.bodySemi, fontSize: 16, color: colors.text }}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      <Modal
        visible={confirmingSignOut}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!signingOut) setConfirmingSignOut(false); }}
      >
        <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: 28, backgroundColor: "rgba(0,0,0,0.45)" }}>
          <View style={{ borderRadius: 24, padding: 24, backgroundColor: colors.panel, alignItems: "center" }}>
            <Avatar uri={user.avatarUrl} login={user.login} size={64} />
            <Text style={{ marginTop: 16, fontFamily: fonts.bodySemi, fontSize: 19, color: colors.text }}>
              {isPreview ? "Exit preview?" : "Sign out?"}
            </Text>
            <Text style={{ marginTop: 6, textAlign: "center", fontFamily: fonts.body, fontSize: 14.5, lineHeight: 21, color: colors.muted }}>
              {user.name ?? user.login} (@{user.login})
              {isPreview ? " Sample data will be cleared." : " Your keys will be removed from this device."}
            </Text>
            <View style={{ marginTop: 24, alignSelf: "stretch", gap: 10 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isPreview ? "Exit preview" : "Sign out"}
                disabled={signingOut}
                onPress={() => void handleSignOut()}
                style={({ pressed }) => ({
                  minHeight: 52, borderRadius: 16, alignItems: "center", justifyContent: "center",
                  backgroundColor: colors.danger, opacity: pressed || signingOut ? 0.75 : 1,
                })}
              >
                {signingOut ? (
                  <ActivityIndicator color={colors.onAccent} />
                ) : (
                  <Text style={{ fontFamily: fonts.bodySemi, fontSize: 16, color: colors.onAccent }}>
                    {isPreview ? "Exit preview" : "Sign out"}
                  </Text>
                )}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel"
                disabled={signingOut}
                onPress={() => setConfirmingSignOut(false)}
                style={({ pressed }) => ({
                  minHeight: 52, borderRadius: 16, alignItems: "center", justifyContent: "center",
                  backgroundColor: pressed ? colors.glassPressed : colors.raised,
                })}
              >
                <Text style={{ fontFamily: fonts.bodySemi, fontSize: 16, color: colors.text }}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function AppearanceSection() {
  const { preference, scheme, setPreference } = useTheme();
  const { preferences, update } = usePreferencesContext();
  return (
    <View>
      <OptionGroup<ThemePreference>
        index={0}
        header="Theme"
        options={[
          { value: "system", label: "System" },
          { value: "light", label: "Light" },
          { value: "dark", label: "Dark" },
        ]}
        value={preference}
        onChange={setPreference}
        footer={preference === "system"
          ? `Following your device, currently ${scheme}.`
          : `Pinned to ${scheme} on this device.`}
      />
      <View style={{ marginTop: 24 }}>
        <Text style={[groupHeader, { marginHorizontal: 20, marginBottom: 9 }]}>Accent color</Text>
        <View style={{ marginHorizontal: 16, borderRadius: 20, padding: 16, backgroundColor: colors.panel }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
            {ACCENT_CHOICES.map((choice) => {
              const selected = preferences.accent === choice.id;
              const swatch = choice[scheme].accent;
              return (
                <Pressable
                  key={choice.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${choice.label} accent${selected ? ", selected" : ""}`}
                  accessibilityState={{ selected }}
                  onPress={() => { haptic(); update({ accent: choice.id as AccentId }); }}
                  style={{ alignItems: "center", width: 64, paddingVertical: 4 }}
                >
                  <View
                    style={{
                      width: 46, height: 46, borderRadius: 23,
                      backgroundColor: swatch,
                      alignItems: "center", justifyContent: "center",
                      borderWidth: selected ? 3 : 1,
                      borderColor: selected ? colors.text : colors.separator,
                    }}
                  >
                    {selected ? <CircleCheck size={20} color={choice[scheme].onAccent} /> : null}
                  </View>
                  <Text style={{
                    marginTop: 7, fontFamily: selected ? fonts.bodySemi : fonts.body,
                    fontSize: 12.5, color: selected ? colors.text : colors.muted,
                  }}>
                    {choice.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={{ marginTop: 12, fontFamily: fonts.body, fontSize: 12.5, lineHeight: 17, color: colors.muted }}>
            Applies everywhere instantly. Each accent has a contrast-safe variant for light and dark.
          </Text>
        </View>
      </View>
      <OptionGroup<AvatarQuality>
        index={1}
        header="Avatar quality"
        options={[
          { value: "small", label: "Small" },
          { value: "medium", label: "Medium" },
          { value: "large", label: "Large" },
        ]}
        value={preferences.avatarQuality}
        onChange={(avatarQuality) => update({ avatarQuality })}
        footer="Larger avatars look sharper and use more data. Data saver overrides this."
      />
    </View>
  );
}

function NotificationsSection() {
  const { state, isPreview, setNotificationsToken } = useSession();
  const { preferences, update } = usePreferencesContext();
  const hasNotificationsToken = state.status === "signed-in" && state.hasNotificationsToken;
  const [tokenInput, setTokenInput] = useState("");
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function handleSave() {
    const token = tokenInput.trim();
    if (token.length < 10 || saving) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await setNotificationsToken(token);
      setTokenInput("");
      setNotice("Saved. Inbox is open.");
      haptic();
    } catch (caught) {
      setError(caught instanceof AccountMismatchError
        ? "Different GitHub account. Both tokens must match."
        : `${describeError(caught).title}. ${describeError(caught).body}`);
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove() {
    if (removing) return;
    setRemoving(true);
    try {
      await setNotificationsToken(null);
      setConfirmingRemove(false);
      setNotice("Removed from this device.");
      haptic();
    } catch (caught) {
      setError(`${describeError(caught).title}. ${describeError(caught).body}`);
    } finally {
      setRemoving(false);
    }
  }

  return (
    <View>
      {isPreview ? <PreviewBanner /> : null}
      <Banner tone="success" message={notice} onDismiss={() => setNotice(null)} />
      <Banner tone="error" message={error} onDismiss={() => setError(null)} />
      <Group index={0} header="Inbox key" footer="GitHub only lets a classic key read notifications. A fine-grained key cannot open the inbox.">
        <ListRow
          icon={<IconSquare tint={colors.washStrong}><Bell size={16} color={colors.bronze} /></IconSquare>}
          title="Notifications token"
          value={hasNotificationsToken ? "On" : isPreview ? "Preview" : "Off"}
        />
        {!isPreview ? (
          <>
            <Separator inset={16} />
            <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 6, minHeight: 54 }}>
              <KeyRound size={17} color={colors.muted} />
              <TextInput
                accessibilityLabel="Classic notifications token"
                value={tokenInput}
                onChangeText={(value) => { setTokenInput(value); setError(null); setNotice(null); }}
                placeholder={hasNotificationsToken ? "Paste a replacement ghp_..." : "ghp_..."}
                placeholderTextColor={colors.faint}
                secureTextEntry={!visible}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
                style={[
                  { flex: 1, height: 54, paddingHorizontal: 12, color: colors.text, ...mono, fontSize: 14 },
                  { outlineStyle: "none" } as never,
                ]}
              />
              <VisibilityToggle visible={visible} label="notifications token" onToggle={() => setVisible((v) => !v)} />
            </View>
            <View style={{ paddingHorizontal: 16, paddingBottom: 16, paddingTop: 4 }}>
              <PrimaryButton
                label={hasNotificationsToken ? "Replace notifications token" : "Save notifications token"}
                onPress={() => void handleSave()}
                disabled={tokenInput.trim().length < 10 || saving}
                loading={saving}
                success={Boolean(notice)}
              />
            </View>
            <Separator inset={16} />
            <ListRow
              icon={<IconSquare tint={colors.washStrong}><Bell size={16} color={colors.bronze} /></IconSquare>}
              title="Create classic token on GitHub"
              chevron
              onPress={() => void Linking.openURL(CLASSIC_URL)}
            />
            {hasNotificationsToken ? (
              <>
                <Separator inset={58} />
                <Expandable expanded={confirmingRemove}>
                  <ConfirmRow
                    message="Remove it from this device? The inbox will close."
                    confirmLabel="Remove token"
                    busy={removing}
                    onConfirm={() => void handleRemove()}
                    onCancel={() => setConfirmingRemove(false)}
                  />
                </Expandable>
                {!confirmingRemove ? (
                  <ListRow
                    icon={<IconSquare tint={colors.dangerSoft}><Trash2 size={16} color={colors.danger} /></IconSquare>}
                    title="Remove notifications token"
                    destructive
                    onPress={() => setConfirmingRemove(true)}
                  />
                ) : null}
              </>
            ) : null}
          </>
        ) : null}
      </Group>

      <OptionGroup
        index={1}
        header="Polling interval"
        options={[
          { value: "1", label: "Normal" },
          { value: "2", label: "2x slower" },
          { value: "4", label: "4x slower" },
        ]}
        value={String(preferences.pollingMultiplier)}
        onChange={(value) => update({ pollingMultiplier: Number(value) })}
        footer="How often the inbox checks for new notifications, relative to the interval GitHub asks for. Slower saves battery and allowance."
      />
    </View>
  );
}

function ContentSection() {
  const { preferences, update } = usePreferencesContext();
  return (
    <View>
      <OptionGroup<FeedSource>
        index={0}
        header="Feed source"
        options={[
          { value: "both", label: "Both" },
          { value: "following", label: "Following" },
          { value: "own", label: "Mine" },
        ]}
        value={preferences.feedSource}
        onChange={(feedSource) => update({ feedSource })}
        footer="Whose activity fills the home feed."
      />
      <OptionGroup
        index={1}
        header="Page size"
        options={[
          { value: "20", label: "20" },
          { value: "30", label: "30" },
          { value: "50", label: "50" },
        ]}
        value={String(preferences.pageSize)}
        onChange={(value) => update({ pageSize: Number(value) })}
        footer="Items loaded per page in lists. Larger pages scroll further before loading."
      />
      <OptionGroup
        index={2}
        header="Code font size"
        options={[
          { value: "12", label: "12" },
          { value: "13", label: "13" },
          { value: "14", label: "14" },
          { value: "15", label: "15" },
        ]}
        value={String(preferences.codeFontSize)}
        onChange={(value) => update({ codeFontSize: Number(value) })}
      />
      <Group index={3} header="Code view">
        <ToggleRow
          title="Wrap lines by default"
          subtitle="Long code lines wrap instead of scrolling sideways."
          value={preferences.codeWrap}
          onChange={(codeWrap) => update({ codeWrap })}
        />
        <Separator inset={16} />
        <ToggleRow
          title="Syntax highlighting"
          subtitle="Color code by language. Off renders plain text, faster on huge files."
          value={preferences.syntaxHighlighting}
          onChange={(syntaxHighlighting) => update({ syntaxHighlighting })}
        />
      </Group>
    </View>
  );
}

function AccessibilitySection() {
  const { preferences, update } = usePreferencesContext();
  const reduced = useReducedMotion();
  return (
    <View>
      <Group index={0} header="Motion" footer="The system reduced motion setting is always respected, even with this toggle off.">
        <ToggleRow
          title="Reduce motion"
          subtitle={reduced && !preferences.reduceMotion
            ? "On from your system setting. Transitions, stagger, springs, and shimmer are minimized."
            : "Minimize transitions, stagger, springs, and shimmer."}
          value={preferences.reduceMotion}
          onChange={(reduceMotion) => update({ reduceMotion })}
        />
      </Group>
      <OptionGroup<TextSize>
        index={1}
        header="Text size"
        options={[
          { value: "standard", label: "Standard" },
          { value: "large", label: "Large" },
          { value: "extra-large", label: "Extra large" },
        ]}
        value={preferences.textSize}
        onChange={(textSize) => update({ textSize })}
        footer="Raises how far text can scale with your device font size setting."
      />
      <Group index={2} header="Touch">
        <ToggleRow
          title="Haptics"
          subtitle="Small vibration on taps, refresh, and success."
          value={preferences.haptics}
          onChange={(haptics) => update({ haptics })}
        />
      </Group>
    </View>
  );
}

function AdvancedSection() {
  const queryClient = useQueryClient();
  const { preferences, update, reset } = usePreferencesContext();
  const { scheme } = useTheme();
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function clearCache() {
    queryClient.clear();
    await clearCachedReport();
    setNotice("Cache cleared. Lists will reload fresh.");
    haptic();
  }

  async function copyDebug() {
    const info = getUpdateInfo();
    const text = [
      "Heracles debug info",
      `Version: ${info.appVersion}`,
      `Platform: ${Platform.OS}`,
      `Theme: ${scheme}`,
      `Reduce motion: ${preferences.reduceMotion ? "on" : "off"}`,
      `Text size: ${preferences.textSize}`,
      `Avatar quality: ${preferences.avatarQuality}`,
      `Page size: ${preferences.pageSize}`,
      `Feed source: ${preferences.feedSource}`,
      `Polling multiplier: ${preferences.pollingMultiplier}x`,
      `Code font size: ${preferences.codeFontSize}`,
      `Code wrap: ${preferences.codeWrap ? "on" : "off"}`,
      `Syntax highlighting: ${preferences.syntaxHighlighting ? "on" : "off"}`,
      `Haptics: ${preferences.haptics ? "on" : "off"}`,
      `Data saver: ${preferences.dataSaver ? "on" : "off"}`,
    ].join("\n");
    try {
      await Clipboard.setStringAsync(text);
      setCopied(true);
      setNotice("Debug info copied. It contains no keys.");
      haptic();
    } catch {
      setNotice("Copy failed on this device.");
    }
  }

  return (
    <View>
      <Banner tone="success" message={notice} onDismiss={() => setNotice(null)} />
      <Group index={0} header="Data">
        <ToggleRow
          title="Data saver"
          subtitle="Smaller avatars, shorter pages, slower inbox polling."
          value={preferences.dataSaver}
          onChange={(dataSaver) => update({ dataSaver })}
        />
        <Separator inset={16} />
        <ListRow
          icon={<IconSquare tint={colors.wash}><Trash2 size={16} color={colors.secondary} /></IconSquare>}
          title="Clear cache"
          subtitle="Drop loaded lists and the saved token check."
          onPress={() => void clearCache()}
        />
      </Group>
      <Group index={1} header="Diagnostics">
        <ListRow
          icon={<IconSquare tint={colors.wash}>{copied
            ? <CircleCheck size={16} color={colors.open} />
            : <Copy size={16} color={colors.secondary} />}</IconSquare>}
          title={copied ? "Debug info copied" : "Copy debug info"}
          subtitle="Versions and settings only. Never keys."
          onPress={() => void copyDebug()}
        />
      </Group>
      <Group index={2} header="Preferences">
        <Expandable expanded={confirmingReset}>
          <ConfirmRow
            message="Reset every preference to its default? Your keys and account stay signed in."
            confirmLabel="Reset preferences"
            busy={false}
            onConfirm={() => {
              reset();
              setConfirmingReset(false);
              setNotice("Preferences reset to defaults.");
              haptic();
            }}
            onCancel={() => setConfirmingReset(false)}
          />
        </Expandable>
        {!confirmingReset ? (
          <ListRow
            icon={<IconSquare tint={colors.dangerSoft}><RefreshCw size={16} color={colors.danger} /></IconSquare>}
            title="Reset preferences"
            destructive
            onPress={() => setConfirmingReset(true)}
          />
        ) : null}
      </Group>
    </View>
  );
}

function AboutSection() {
  return (
    <View>
      <Group index={0} header="Updates">
        <UpdateSettingsRows />
      </Group>
      <Group index={1} header="About">
        <ListRow
          icon={<IconSquare tint={colors.wash}><Info size={16} color={colors.secondary} /></IconSquare>}
          title="Heracles"
          value={getUpdateInfo().appVersion}
        />
        <Separator inset={58} />
        <ListRow
          icon={<IconSquare tint={colors.wash}><Scale size={16} color={colors.secondary} /></IconSquare>}
          title="License"
          subtitle="MIT + NO CLAUDE License (MITNC-1.0)."
        />
        <Separator inset={58} />
        <ListRow
          icon={<IconSquare tint={colors.wash}><ShieldCheck size={16} color={colors.secondary} /></IconSquare>}
          title="Not affiliated with GitHub"
          subtitle="Independent client."
        />
      </Group>
      <View style={{ marginTop: 36, alignItems: "center" }}>
        <Mark size={26} color={colors.muted} />
        <Text style={{ marginTop: 6, fontFamily: fonts.body, fontSize: 12.5, color: colors.faint }}>
          Version {getUpdateInfo().appVersion}
        </Text>
      </View>
    </View>
  );
}

export function SettingsSection({ section }: { section: SettingsSectionId }) {
  switch (section) {
    case "account": return <AccountSection />;
    case "appearance": return <AppearanceSection />;
    case "notifications": return <NotificationsSection />;
    case "content": return <ContentSection />;
    case "accessibility": return <AccessibilitySection />;
    case "advanced": return <AdvancedSection />;
    case "about": return <AboutSection />;
  }
}

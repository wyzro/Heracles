import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Linking, Pressable, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import {
  Bell, Braces, CalendarClock, Gauge, Info, KeyRound, LogOut,
  RefreshCw, Scale, Search, ShieldCheck, Trash2, TriangleAlert, UserRound, X,
} from "lucide-react-native";

import {
  Avatar, Banner, Group, IconSquare, ListRow, PreviewBanner,
  PrimaryButton, SegmentedControl, Separator, VisibilityToggle,
} from "@/design/components";
import { DetailScaffold, haptic } from "@/design/detail";
import { Expandable, Rise } from "@/design/motion";
import { Mark } from "@/design/identity";
import { colors, fonts, groupHeader, mono } from "@/design/theme";
import { useTheme, type ThemePreference } from "@/lib/theme";
import { describeError } from "@/github/errors";
import { UpdateSettingsRows } from "@/design/update-sheet";
import { getUpdateInfo } from "@/lib/updates";
import { formatCount } from "@/lib/format";
import { useRateLimit } from "@/lib/queries";
import { AccountMismatchError, useCurrentUser, useSession } from "@/lib/session";

const TOKENS_URL = "https://github.com/settings/tokens";
const CLASSIC_URL =
  "https://github.com/settings/tokens/new?scopes=notifications&description=Heracles%20notifications";

function formatExpiry(raw: string): string {
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return date.toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric",
  });
}

function formatResetTime(raw: string): string {
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

/** One allowance: plain label, remaining count, and a thin bar. */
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
  const low = percent < 10;
  const reset = resetAt ? formatResetTime(resetAt) : "";
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${remaining} of ${limit} requests left${reset ? `, resets at ${reset}` : ""}`}
      style={{ paddingHorizontal: 16, paddingVertical: 13 }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 20, alignItems: "center", justifyContent: "center" }}>{icon}</View>
        <Text style={{ flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15.5, color: colors.text }}>
          {label}
        </Text>
        <Text style={{ ...mono, fontSize: 13, color: colors.muted }}>
          {formatCount(remaining)} / {formatCount(limit)} left
        </Text>
      </View>
      <View
        style={{
          marginTop: 10, marginLeft: 32, height: 4, borderRadius: 2,
          backgroundColor: colors.raised, overflow: "hidden",
        }}
      >
        <View
          style={{
            width: `${percent}%`, height: 4, borderRadius: 2,
            backgroundColor: low ? colors.danger : colors.accentText,
          }}
        />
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

function TokenInputRow({
  value,
  onChangeText,
  placeholder,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <View
      style={{
        flexDirection: "row", alignItems: "center",
        paddingLeft: 16, paddingRight: 6, minHeight: 54,
      }}
    >
      <KeyRound size={17} color={colors.muted} />
      <TextInput
        accessibilityLabel="Classic notifications token"
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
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
      <VisibilityToggle
        visible={visible}
        label="notifications token"
        onToggle={() => setVisible((current) => !current)}
      />
    </View>
  );
}

function ConfirmRow({
  message,
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
}: {
  message: string;
  confirmLabel: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <View style={{ padding: 16, backgroundColor: colors.dangerSoft }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 14.5, lineHeight: 20, color: colors.text }}>
        {message}
      </Text>
      <View style={{ flexDirection: "row", marginTop: 14 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={confirmLabel}
          accessibilityState={{ disabled: busy, busy }}
          disabled={busy}
          onPress={onConfirm}
          style={({ pressed }) => ({
            flex: 1, minHeight: 46, borderRadius: 14,
            alignItems: "center", justifyContent: "center",
            backgroundColor: pressed ? colors.raisedStrong : colors.stamp,
            opacity: busy ? 0.5 : 1,
            transform: [{ scale: pressed ? 0.98 : 1 }],
          })}
        >
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.onAccent }}>
            {busy ? "Working" : confirmLabel}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          disabled={busy}
          onPress={onCancel}
          style={({ pressed }) => ({
            width: 46, height: 46, borderRadius: 14, marginLeft: 10,
            alignItems: "center", justifyContent: "center",
            backgroundColor: pressed ? colors.glassPressed : colors.glassStrong,
            borderWidth: 1, borderColor: colors.glassBorder,
            opacity: busy ? 0.5 : 1,
            transform: [{ scale: pressed ? 0.94 : 1 }],
          })}
        >
          <X size={18} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

export default function Settings() {
  const { preference, scheme, setPreference } = useTheme();
  const router = useRouter();
  const user = useCurrentUser();
  const { state, client, isPreview, setNotificationsToken, signOut } = useSession();
  const hasNotificationsToken =
    state.status === "signed-in" && state.hasNotificationsToken;

  const [tokenInput, setTokenInput] = useState("");
  const [savingToken, setSavingToken] = useState(false);
  const [removingToken, setRemovingToken] = useState(false);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [tokenNotice, setTokenNotice] = useState<string | null>(null);
  const [tokenExpiry, setTokenExpiry] = useState<string | null>(null);
  const rateLimit = useRateLimit();

  useEffect(() => {
    let cancelled = false;
    if (!client) {
      setTokenExpiry(null);
      return;
    }
    client
      .tokenExpiration()
      .then((value) => {
        if (!cancelled) setTokenExpiry(value);
      })
      .catch(() => {
        if (!cancelled) setTokenExpiry(null);
      });
    return () => {
      cancelled = true;
    };
  }, [client]);

  async function handleSaveToken() {
    const token = tokenInput.trim();
    if (token.length < 10 || savingToken) return;
    setSavingToken(true);
    setTokenError(null);
    setTokenNotice(null);
    try {
      await setNotificationsToken(token);
      setTokenInput("");
      setTokenNotice("Saved. Inbox is open.");
      haptic();
    } catch (caught) {
      if (caught instanceof AccountMismatchError) {
        setTokenError(
          "Different GitHub account. Both tokens must match.",
        );
      } else {
        const described = describeError(caught);
        setTokenError(`${described.title}. ${described.body}`);
      }
    } finally {
      setSavingToken(false);
    }
  }

  async function handleRemoveToken() {
    if (removingToken) return;
    setRemovingToken(true);
    setTokenError(null);
    setTokenNotice(null);
    try {
      await setNotificationsToken(null);
      setConfirmingRemove(false);
      setTokenNotice("Removed from this device.");
      haptic();
    } catch (caught) {
      const described = describeError(caught);
      setTokenError(`${described.title}. ${described.body}`);
    } finally {
      setRemovingToken(false);
    }
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      router.replace("/sign-in");
    } finally {
      setSigningOut(false);
    }
  }

  useEffect(() => {
    if (!tokenNotice) return;
    const timer = setTimeout(() => setTokenNotice(null), 3000);
    return () => clearTimeout(timer);
  }, [tokenNotice]);

  const canSaveToken = tokenInput.trim().length >= 10 && !savingToken;

  return (
    <DetailScaffold title="Settings" fragment="Guard the key.">
      {isPreview ? <PreviewBanner /> : null}
      <Banner tone="success" message={tokenNotice} onDismiss={() => setTokenNotice(null)} />
      <Banner tone="error" message={tokenError} onDismiss={() => setTokenError(null)} />

      <Rise index={0} style={{ marginTop: 2 }}>
        <Text style={[groupHeader, { marginHorizontal: 20, marginBottom: 9 }]}>
          Appearance
        </Text>
        <SegmentedControl<ThemePreference>
          options={[
            { value: "system", label: "System" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
          value={preference}
          onChange={setPreference}
        />
        <Text
          style={{
            marginHorizontal: 20, marginTop: 9, fontFamily: fonts.body,
            fontSize: 12.5, lineHeight: 17, color: colors.muted,
          }}
        >
          {preference === "system"
            ? `Following your device, currently ${scheme}.`
            : `Pinned to ${scheme} on this device.`}
        </Text>
      </Rise>

      <Group index={1} header="Account">
        <View
          style={{
            flexDirection: "row", alignItems: "center",
            paddingHorizontal: 16, paddingVertical: 14,
          }}
        >
          <Avatar uri={user.avatarUrl} login={user.login} size={52} />
          <View style={{ marginLeft: 14, flex: 1 }}>
            <Text
              style={{
                fontFamily: fonts.bodySemi, fontSize: 18,
                letterSpacing: -0.3, color: colors.text,
              }}
              numberOfLines={1}
            >
              {user.name ?? user.login}
            </Text>
            <Text style={{ ...mono, marginTop: 2, fontSize: 13, color: colors.muted }}>
              @{user.login}
            </Text>
          </View>
        </View>
        <Separator inset={16} />
        <ListRow
          icon={
            <IconSquare tint={colors.wash}>
              <UserRound size={16} color={colors.secondary} />
            </IconSquare>
          }
          title="View profile on GitHub"
          chevron
          onPress={() =>
            void Linking.openURL(
              `https://github.com/${user.login.replace(/^sample-/, "")}`,
            )
          }
        />
      </Group>

      <Group index={1}
        header="Tokens"
      >
        <ListRow
          icon={
            <IconSquare tint={colors.washStrong}>
              <KeyRound size={16} color={colors.accentText} />
            </IconSquare>
          }
          title="Fine grained token"
          value={isPreview ? "None" : "Active"}
        />
        {tokenExpiry ? (
          <>
            <Separator inset={58} />
            <ListRow
              icon={
                <IconSquare tint={colors.wash}>
                  <CalendarClock size={16} color={colors.secondary} />
                </IconSquare>
              }
              title="Token expiry"
              value={formatExpiry(tokenExpiry)}
            />
          </>
        ) : null}
        <Separator inset={58} />
        <ListRow
          icon={
            <IconSquare tint={colors.washStrong}>
              <Bell size={16} color={colors.bronze} />
            </IconSquare>
          }
          title="Notifications token"
          value={hasNotificationsToken ? "On" : isPreview ? "Preview" : "Off"}
        />
        {!isPreview ? (
          <>
            <Separator inset={16} />
            <TokenInputRow
              value={tokenInput}
              onChangeText={(value) => {
                setTokenInput(value);
                setTokenError(null);
                setTokenNotice(null);
              }}
              placeholder={hasNotificationsToken ? "Paste a replacement ghp_..." : "ghp_..."}
            />
            <View style={{ paddingHorizontal: 16, paddingBottom: 16, paddingTop: 4 }}>
              <PrimaryButton
                label={hasNotificationsToken ? "Replace notifications token" : "Save notifications token"}
                onPress={() => void handleSaveToken()}
                disabled={!canSaveToken}
                loading={savingToken}
                success={Boolean(tokenNotice)}
              />
            </View>
            <Separator inset={16} />
            <ListRow
              icon={
                <IconSquare tint={colors.washStrong}>
                  <Bell size={16} color={colors.bronze} />
                </IconSquare>
              }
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
                    busy={removingToken}
                    onConfirm={() => void handleRemoveToken()}
                    onCancel={() => setConfirmingRemove(false)}
                  />
                </Expandable>
                {!confirmingRemove ? (
                  <ListRow
                    icon={
                      <IconSquare tint={colors.dangerSoft}>
                        <Trash2 size={16} color={colors.danger} />
                      </IconSquare>
                    }
                    title="Remove notifications token"
                    destructive
                    onPress={() => setConfirmingRemove(true)}
                  />
                ) : null}
              </>
            ) : null}
          </>
        ) : null}
        <Separator inset={58} />
        <ListRow
          icon={
            <IconSquare tint={colors.wash}>
              <ShieldCheck size={16} color={colors.secondary} />
            </IconSquare>
          }
          title="Manage tokens on GitHub"
          chevron
          onPress={() => void Linking.openURL(TOKENS_URL)}
        />
      </Group>


      <Group
        index={2}
        header="GitHub allowance"
      >
        {rateLimit.isPending ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 16 }}>
            <ActivityIndicator color={colors.accent} />
            <Text style={{ fontFamily: fonts.body, fontSize: 14.5, color: colors.muted }}>
              Checking your allowance
            </Text>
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
            <RateLimitRow
              icon={<Gauge size={18} color={colors.muted} />}
              label="Main requests"
              remaining={rateLimit.data.remaining}
              limit={rateLimit.data.limit}
              resetAt={rateLimit.data.resetAt}
            />
            <Separator inset={48} />
            <RateLimitRow
              icon={<Search size={18} color={colors.muted} />}
              label="Search"
              remaining={rateLimit.data.searchRemaining}
              limit={rateLimit.data.searchLimit}
              resetAt={rateLimit.data.searchResetAt}
            />
            <Separator inset={48} />
            <RateLimitRow
              icon={<Braces size={18} color={colors.muted} />}
              label="GraphQL"
              remaining={rateLimit.data.graphqlRemaining}
              limit={rateLimit.data.graphqlLimit}
            />
            <Separator inset={16} />
            <ListRow
              icon={
                <IconSquare>
                  <RefreshCw size={16} color={colors.secondary} />
                </IconSquare>
              }
              title={rateLimit.isRefetching ? "Checking again" : "Check again"}
              onPress={() => void rateLimit.refetch()}
              accessibilityLabel="Check GitHub allowance again"
            />
          </>
        ) : null}
      </Group>

      <Group
        index={3}
        header="What your keys can do"
        footer="Compare your key against this list if a permission fails."
      >
        {PERMISSION_ROWS.map((permission, index) => (
          <View key={permission.name}>
            {index > 0 ? <Separator inset={16} /> : null}
            <ListRow
              title={permission.name}
              subtitle={permission.why}
              value={permission.level}
            />
          </View>
        ))}
      </Group>

      <Group index={4} header="Limits to know">
        <ListRow
          icon={
            <IconSquare>
              <Bell size={16} color={colors.secondary} />
            </IconSquare>
          }
          title="Notifications need the classic key"
          subtitle="Fine-grained keys cannot read notifications. No second key, no inbox."
        />
        <Separator inset={48} />
        <ListRow
          icon={
            <IconSquare>
              <Info size={16} color={colors.secondary} />
            </IconSquare>
          }
          title="Gists and discussions are partial"
          subtitle="A fine-grained key may not cover them. Some actions need a classic key or the web."
        />
        <Separator inset={48} />
        <ListRow
          icon={
            <IconSquare>
              <Gauge size={16} color={colors.secondary} />
            </IconSquare>
          }
          title="Traffic needs push access"
          subtitle="Views and clones need push access. A valid key alone is not enough."
        />
        <Separator inset={48} />
        <ListRow
          icon={
            <IconSquare>
              <ShieldCheck size={16} color={colors.secondary} />
            </IconSquare>
          }
          title="Private repositories are opt in"
          subtitle="The main key sees only selected repositories. Org repos may need owner approval."
        />
      </Group>

      <Group
        index={6}
        header="Updates"
      >
        <UpdateSettingsRows />
      </Group>

      <Group index={7} header="About">
        <ListRow
          icon={
            <IconSquare tint={colors.wash}>
              <Info size={16} color={colors.secondary} />
            </IconSquare>
          }
          title="Heracles"
          value={getUpdateInfo().appVersion}
        />
        <Separator inset={58} />
        <ListRow
          icon={
            <IconSquare tint={colors.wash}>
              <Scale size={16} color={colors.secondary} />
            </IconSquare>
          }
          title="License"
          subtitle="MIT + NO CLAUDE License (MITNC-1.0)."
        />
        <Separator inset={58} />
        <ListRow
          icon={
            <IconSquare tint={colors.wash}>
              <ShieldCheck size={16} color={colors.secondary} />
            </IconSquare>
          }
          title="Not affiliated with GitHub"
          subtitle="Independent client."
        />
      </Group>

      <Group index={8}
        header="Session"
      >
        <Expandable expanded={confirmingSignOut}>
          <ConfirmRow
            message={
              isPreview
                ? "Exit preview and return to sign in?"
                : "Sign out of Heracles on this device?"
            }
            confirmLabel={isPreview ? "Exit preview" : "Sign out"}
            busy={signingOut}
            onConfirm={() => void handleSignOut()}
            onCancel={() => setConfirmingSignOut(false)}
          />
        </Expandable>
        {!confirmingSignOut ? (
          <ListRow
            icon={
              <IconSquare tint={colors.dangerSoft}>
                <LogOut size={16} color={colors.danger} />
              </IconSquare>
            }
            title={isPreview ? "Exit preview" : "Sign out"}
            destructive
            onPress={() => setConfirmingSignOut(true)}
          />
        ) : null}
      </Group>

      <View style={{ marginTop: 36, alignItems: "center" }}>
        <Mark size={26} color={colors.muted} />
        <Text
          style={{
            marginTop: 6, fontFamily: fonts.body,
            fontSize: 12.5, color: colors.faint,
          }}
        >
          Version {getUpdateInfo().appVersion}
        </Text>
      </View>
    </DetailScaffold>
  );
}

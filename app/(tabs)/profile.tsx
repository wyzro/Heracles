import { useMemo, useState } from "react";
import { Linking, Pressable, Share, Text, View } from "react-native";
import {
  BookMarked, Building2, FileCode2, GitPullRequest, MapPin, Moon,
  Pencil, Settings, Share2, Star, Sun,
} from "lucide-react-native";
import { useRouter, type Href } from "expo-router";

import {
  Avatar, ErrorState, Group, IconSquare, ListRow, PreviewBanner,
  ScreenScaffold, SegmentedControl, Separator,
} from "@/design/components";
import {
  ContributionGraph, RecentActivitySummary, RepoMiniRow,
  SectionEmpty, SectionPanel, SectionSkeleton,
} from "@/design/dashboard";
import { CountUp, Rise, hapticSelection } from "@/design/motion";
import { colors, fonts, mono, radius } from "@/design/theme";
import { topRepositories, useProfileGraph, useRecentActivity } from "@/lib/dashboard-data";
import { flattenPages, useOwnRepositories } from "@/lib/queries";
import { useTheme } from "@/lib/theme";
import { useCurrentUser, useSession } from "@/lib/session";

type ProfileSection = "repositories" | "activity";

function Stat({
  value, label, onPress,
}: {
  value: number; label: string; onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      onPress={() => {
        hapticSelection();
        onPress();
      }}
      style={({ pressed }) => ({
        flex: 1, alignItems: "center", justifyContent: "center",
        minHeight: 64, paddingVertical: 12,
        backgroundColor: pressed ? colors.wash : "transparent",
      })}
    >
      <CountUp
        value={value}
        style={{ ...mono, fontSize: 19, fontFamily: fonts.monoBold, color: colors.text }}
      />
      <Text style={{ marginTop: 3, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.muted }}>
        {label}
      </Text>
    </Pressable>
  );
}

function StatDivider() {
  return (
    <View
      style={{
        width: 1, alignSelf: "center", height: 36,
        backgroundColor: colors.line,
      }}
    />
  );
}

/** Plain 44px icon button aligned with the Edit action row. */
function ActionIconButton({
  label, onPress, children,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        hapticSelection();
        onPress();
      }}
      style={({ pressed }) => ({
        width: 48, height: 48, borderRadius: radius.md,
        alignItems: "center", justifyContent: "center",
        backgroundColor: pressed ? colors.washStrong : colors.panel,
      })}
    >
      {children}
    </Pressable>
  );
}

/**
 * Professional profile placement: a normal header row with the
 * title left and settings right, centered identity, one aligned
 * action row (Edit profile, share, appearance), a stats panel,
 * then one section at a time. Nothing floats in a corner and no
 * control is orphaned between blocks.
 */
export default function Profile() {
  const { scheme, toggleScheme } = useTheme();
  const router = useRouter();
  const user = useCurrentUser();
  const { isPreview } = useSession();
  const [section, setSection] = useState<ProfileSection>("repositories");
  const repositories = useOwnRepositories();
  const graph = useProfileGraph(user.login);
  const calendarUnavailable = graph.isSuccess && graph.data.calendar === null;
  const recentActivity = useRecentActivity(
    user.login,
    calendarUnavailable && section === "activity",
  );

  const repositoryEntries = flattenPages(repositories.data);
  const pinned = graph.data?.pinned ?? null;
  const showPinned = pinned !== null && pinned.length > 0;
  const profileRepos = useMemo(
    () => (showPinned ? pinned : topRepositories(repositoryEntries, 6)),
    [showPinned, pinned, repositoryEntries],
  );
  const refreshing =
    repositories.isRefetching || graph.isRefetching || recentActivity.isRefetching;

  const metaLine = [user.location, user.company].filter(Boolean).join("  ·  ");

  return (
    <ScreenScaffold
      title="Profile"
      header={
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center" }}>
          <Text
            style={{
              flex: 1, fontFamily: fonts.bodyBold, fontSize: 19,
              letterSpacing: -0.3, color: colors.text,
            }}
          >
            Profile
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open settings"
            hitSlop={4}
            onPress={() => {
              hapticSelection();
              router.push("/settings" as Href);
            }}
            style={({ pressed }) => ({
              width: 44, height: 44, borderRadius: 22,
              alignItems: "center", justifyContent: "center",
              backgroundColor: pressed ? colors.wash : "transparent",
            })}
          >
            <Settings size={21} color={colors.secondary} strokeWidth={1.9} />
          </Pressable>
        </View>
      }
      refreshing={refreshing}
      onRefresh={() => {
        void repositories.refetch();
        void graph.refetch();
        if (calendarUnavailable) void recentActivity.refetch();
      }}
    >
      {isPreview ? <PreviewBanner /> : null}

      <Rise index={0} style={{ paddingHorizontal: 24, alignItems: "center", marginTop: 10 }}>
        <Avatar uri={user.avatarUrl} login={user.login} size={88} />
        <Text
          numberOfLines={2}
          style={{
            marginTop: 16, fontFamily: fonts.bodyBold, fontSize: 25,
            letterSpacing: -0.4, color: colors.text, textAlign: "center",
          }}
        >
          {user.name ?? user.login}
        </Text>
        <Text style={{ ...mono, marginTop: 4, fontSize: 14, color: colors.muted, textAlign: "center" }}>
          @{user.login}
        </Text>
        {user.bio ? (
          <Text
            style={{
              marginTop: 12, maxWidth: 320, fontFamily: fonts.body,
              fontSize: 15, lineHeight: 21, color: colors.secondary, textAlign: "center",
            }}
          >
            {user.bio}
          </Text>
        ) : null}
        {metaLine || user.blog ? (
          <View
            style={{
              marginTop: 10, flexDirection: "row", alignItems: "center",
              justifyContent: "center", flexWrap: "wrap",
            }}
          >
            {metaLine ? (
              <>
                <MapPin size={13} color={colors.faint} />
                <Text numberOfLines={1} style={{ marginLeft: 5, fontFamily: fonts.body, fontSize: 13, color: colors.muted }}>
                  {metaLine}
                </Text>
              </>
            ) : null}
            {metaLine && user.blog ? (
              <Text style={{ marginHorizontal: 7, color: colors.faint }}>·</Text>
            ) : null}
            {user.blog ? (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`Open website ${user.blog}`}
                hitSlop={8}
                onPress={() =>
                  void Linking.openURL(
                    user.blog!.startsWith("http") ? user.blog! : `https://${user.blog}`,
                  )
                }
                style={({ pressed }) => ({ opacity: pressed ? 0.55 : 1 })}
              >
                <Text numberOfLines={1} style={{ fontFamily: fonts.body, fontSize: 13, color: colors.info }}>
                  {user.blog.replace(/^https?:\/\//, "")}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </Rise>

      <Rise
        index={1}
        style={{
          marginHorizontal: 16, marginTop: 22, flexDirection: "row",
          alignItems: "stretch", gap: 10,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Edit profile"
          onPress={() => {
            hapticSelection();
            void Linking.openURL("https://github.com/settings/profile");
          }}
          style={({ pressed }) => ({
            flex: 1, minHeight: 48, borderRadius: radius.md,
            flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
            backgroundColor: pressed ? colors.washStrong : colors.panel,
          })}
        >
          <Pencil size={16} color={colors.text} strokeWidth={2} />
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.text }}>
            Edit profile
          </Text>
        </Pressable>
        <ActionIconButton
          label="Share profile"
          onPress={() => void Share.share({ message: `https://github.com/${user.login}` })}
        >
          <Share2 size={19} color={colors.secondary} strokeWidth={1.9} />
        </ActionIconButton>
        <ActionIconButton
          label={scheme === "light" ? "Switch to dark mode" : "Switch to light mode"}
          onPress={toggleScheme}
        >
          {scheme === "light" ? (
            <Moon size={19} color={colors.secondary} strokeWidth={1.9} />
          ) : (
            <Sun size={19} color={colors.secondary} strokeWidth={1.9} />
          )}
        </ActionIconButton>
      </Rise>

      <Rise index={2} style={{ marginHorizontal: 16, marginTop: 14 }}>
        <View
          style={{
            flexDirection: "row", alignItems: "stretch",
            backgroundColor: colors.panel, borderRadius: radius.group,
            overflow: "hidden",
          }}
        >
          <Stat
            value={user.followers}
            label="Followers"
            onPress={() =>
              router.push(`/user/${encodeURIComponent(user.login)}/people?kind=followers` as Href)
            }
          />
          <StatDivider />
          <Stat
            value={user.following}
            label="Following"
            onPress={() =>
              router.push(`/user/${encodeURIComponent(user.login)}/people?kind=following` as Href)
            }
          />
          <StatDivider />
          <Stat
            value={user.publicRepos}
            label="Repos"
            onPress={() => router.navigate("/(tabs)/repositories" as Href)}
          />
        </View>
      </Rise>

      <View style={{ marginTop: 20 }}>
        <SegmentedControl
          options={[
            { value: "repositories", label: "Repositories" },
            { value: "activity", label: "Activity" },
          ]}
          value={section}
          onChange={setSection}
        />
      </View>

      {section === "repositories" ? (
        <>
          <View style={{ marginTop: 16 }}>
            {graph.isPending || (!showPinned && repositories.isPending) ? (
              <SectionSkeleton rows={3} />
            ) : profileRepos.length === 0 ? (
              <SectionEmpty icon={BookMarked} text="No repositories yet." />
            ) : (
              <SectionPanel>
                {profileRepos.map((repo, index) => (
                  <View key={repo.id}>
                    {index > 0 ? <Separator inset={16} /> : null}
                    <RepoMiniRow repo={repo} />
                  </View>
                ))}
              </SectionPanel>
            )}
          </View>

          <Group index={3} style={{ marginTop: 16 }}>
            <ListRow
              icon={<IconSquare><Star size={18} color={colors.star} /></IconSquare>}
              title="Starred"
              chevron
              onPress={() => router.push("/starred" as Href)}
            />
            <Separator inset={48} />
            <ListRow
              icon={<IconSquare><FileCode2 size={18} color={colors.secondary} /></IconSquare>}
              title="Gists"
              chevron
              onPress={() => router.push("/gists" as Href)}
            />
            <Separator inset={48} />
            <ListRow
              icon={<IconSquare><Building2 size={18} color={colors.secondary} /></IconSquare>}
              title="Organizations"
              chevron
              onPress={() => router.push("/orgs" as Href)}
            />
          </Group>
        </>
      ) : (
        <View style={{ marginTop: 16 }}>
          {graph.isPending ? (
            <SectionSkeleton rows={2} />
          ) : graph.data?.calendar ? (
            <ContributionGraph calendar={graph.data.calendar} compact />
          ) : recentActivity.isPending ? (
            <SectionSkeleton rows={2} />
          ) : recentActivity.isError || !recentActivity.data ? (
            <SectionEmpty
              icon={GitPullRequest}
              text="Contribution data is unavailable."
              onRetry={() => { void graph.refetch(); void recentActivity.refetch(); }}
            />
          ) : (
            <RecentActivitySummary activity={recentActivity.data} />
          )}
        </View>
      )}

      {repositories.isError ? (
        <ErrorState error={repositories.error} onRetry={() => void repositories.refetch()} />
      ) : null}
    </ScreenScaffold>
  );
}

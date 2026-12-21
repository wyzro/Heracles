import { useEffect, useRef, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  BadgeCheck, Check, ChevronRight, Copy, ExternalLink, GitCommitHorizontal,
} from "lucide-react-native";

import {
  Avatar, ErrorState, GlassSurface, Group, IconSquare,
  ListRow, PreviewBanner, Separator, ToolbarButton,
} from "@/design/components";
import { DiffFileView } from "@/design/diff-view";
import { DetailScaffold, StatGroup, haptic } from "@/design/detail";
import { PressableScale, Rise, Shimmer } from "@/design/motion";
import { firstParam } from "@/design/repo-shared";
import { colors, fonts, groupHeader, mono, rowSubtitle, rowTitle } from "@/design/theme";
import type { CommitDetail, CommitIdentity } from "@/github/types";
import { formatRelativeTime } from "@/lib/format";
import { useCommit } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-US", {
    month: "short", day: "numeric", year: "numeric",
    hour: "numeric", minute: "2-digit",
  });
}

function samePerson(a: CommitIdentity, b: CommitIdentity): boolean {
  if (a.login && b.login) return a.login === b.login;
  return a.name === b.name;
}

function IdentityRow({
  label, identity, onPress,
}: {
  label: string;
  identity: CommitIdentity;
  onPress?: () => void;
}) {
  const display = identity.login ? `@${identity.login}` : identity.name;
  const content = (
    <View
      style={{
        minHeight: 64, flexDirection: "row", alignItems: "center",
        paddingHorizontal: 16, paddingVertical: 10,
      }}
    >
      <Avatar uri={identity.avatarUrl ?? ""} login={identity.login ?? identity.name} size={40} />
      <View style={{ flex: 1, marginLeft: 12, paddingRight: 8 }}>
        <Text style={[rowTitle, { fontSize: 15.5 }]} numberOfLines={1}>
          {identity.name}
          {identity.login ? (
            <Text style={{ ...mono, fontSize: 12.5, color: colors.muted }}>
              {"  "}@{identity.login}
            </Text>
          ) : null}
        </Text>
        <Text style={[rowSubtitle, { marginTop: 2, fontSize: 12.5 }]} numberOfLines={1}>
          {label} · {formatRelativeTime(identity.date)} · {formatDate(identity.date)}
        </Text>
      </View>
      {onPress ? <ChevronRight size={16} color={colors.faint} /> : null}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`View profile of ${display}`}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.glassPressed : "transparent",
      })}
    >
      {content}
    </Pressable>
  );
}

function VerifiedBadge() {
  return (
    <View
      accessibilityLabel="Verified commit"
      style={{
        flexDirection: "row", alignItems: "center", gap: 4,
      }}
    >
      <BadgeCheck size={13} color={colors.accentText} />
      <Text style={{ fontFamily: fonts.bodySemi, fontSize: 11.5, color: colors.accentText }}>
        Verified
      </Text>
    </View>
  );
}

/** Shimmer bar centered in a fixed line box, so skeleton text rows
 * occupy exactly the height of the text lines they replace. */
function SkeletonLine({
  width, lineHeight, barHeight = 12, marginTop = 0,
}: {
  width: number | `${number}%`;
  lineHeight: number;
  barHeight?: number;
  marginTop?: number;
}) {
  return (
    <View style={{ height: lineHeight, marginTop, justifyContent: "center" }}>
      <Shimmer width={width} height={barHeight} radius={barHeight / 2} />
    </View>
  );
}

function SkeletonListRow({ iconSize = 34 }: { iconSize?: number }) {
  return (
    <View
      style={{
        minHeight: 52, flexDirection: "row", alignItems: "center",
        paddingHorizontal: 16, paddingVertical: 10,
      }}
    >
      <Shimmer width={iconSize} height={iconSize} radius={8} />
      <View style={{ flex: 1, marginLeft: 12, paddingRight: 12 }}>
        <SkeletonLine width="34%" lineHeight={21} barHeight={13} />
        <SkeletonLine width="52%" lineHeight={18} marginTop={2} />
      </View>
      <View style={{ marginLeft: 6, width: 20, alignItems: "center" }}>
        <Shimmer width={9} height={15} radius={4.5} />
      </View>
    </View>
  );
}

/** Mirrors the diff card geometry: radius 16 dark panel, 48px header
 * with 28px status square, gutter offset code lines at 18px. */
function SkeletonDiffCard({ lines }: { lines: `${number}%`[] }) {
  return (
    <View
      style={{
        borderRadius: 20, overflow: "hidden",
        backgroundColor: colors.codePanel,
        borderWidth: 1, borderColor: colors.separator,
      }}
    >
      <View
        style={{
          flexDirection: "row", alignItems: "center",
          paddingHorizontal: 12, paddingVertical: 10, minHeight: 48,
        }}
      >
        <Shimmer width={28} height={28} radius={8} style={{ marginRight: 10 }} />
        <View style={{ flex: 1 }}>
          <SkeletonLine width="58%" lineHeight={18} barHeight={12} />
        </View>
        <Shimmer width={54} height={13} radius={6.5} style={{ marginLeft: 10 }} />
        <View style={{ marginLeft: 6, width: 16, alignItems: "center" }}>
          <Shimmer width={9} height={15} radius={4.5} />
        </View>
      </View>
      <View style={{ paddingVertical: 8 }}>
        <View
          style={{
            minHeight: 24, justifyContent: "center",
            backgroundColor: colors.washFaint,
            paddingLeft: 70, paddingRight: 16,
          }}
        >
          <Shimmer width="46%" height={10} radius={5} />
        </View>
        {lines.map((width, index) => (
          <View key={index} style={{ paddingLeft: 70, paddingRight: 16 }}>
            <SkeletonLine width={width} lineHeight={18} barHeight={10} />
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * Loading state with the exact geometry of the loaded commit: message
 * card, people group, stat strip, parent group, changed files header,
 * and diff cards, all with the same insets, padding, and line boxes.
 * Known labels render as real text. Nothing moves on load.
 */
function CommitSkeleton() {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading commit">
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {/* Message card */}
        <Rise index={0} style={{ marginHorizontal: 16 }}>
          <GlassSurface>
            <View style={{ paddingHorizontal: 16, paddingVertical: 14 }}>
              <SkeletonLine width="84%" lineHeight={22} barHeight={14} />
              <View style={{ marginTop: 8 }}>
                <SkeletonLine width="96%" lineHeight={21} />
                <SkeletonLine width="71%" lineHeight={21} />
              </View>
              <View
                style={{
                  marginTop: 14, minHeight: 44, flexDirection: "row",
                  alignItems: "center", gap: 10,
                }}
              >
                <Shimmer width={62} height={15} radius={7.5} />
                <Shimmer width={44} height={44} radius={22} />
                <Shimmer width={86} height={24} radius={12} />
              </View>
            </View>
          </GlassSurface>
        </Rise>

        {/* People */}
        <Group index={1} header="People">
          <View
            style={{
              minHeight: 64, flexDirection: "row", alignItems: "center",
              paddingHorizontal: 16, paddingVertical: 10,
            }}
          >
            <Shimmer width={40} height={40} radius={20} />
            <View style={{ flex: 1, marginLeft: 12, paddingRight: 8 }}>
              <SkeletonLine width="48%" lineHeight={21} barHeight={13} />
              <SkeletonLine width="72%" lineHeight={18} marginTop={2} />
            </View>
            <Shimmer width={9} height={15} radius={4.5} />
          </View>
        </Group>

        {/* Stats */}
        <View style={{ marginTop: 22 }}>
          <Rise index={2} style={{ marginHorizontal: 16 }}>
            <GlassSurface>
              <View style={{ flexDirection: "row", paddingVertical: 16 }}>
                {["Files", "Additions", "Deletions"].map((label) => (
                  <View
                    key={label}
                    style={{
                      flex: 1, alignItems: "center", paddingHorizontal: 4,
                    }}
                  >
                    <View style={{ minHeight: 25, justifyContent: "center" }}>
                      <Shimmer width={36} height={16} radius={8} />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={{
                        marginTop: 3, fontFamily: fonts.bodyMedium,
                        fontSize: 12, color: colors.muted,
                      }}
                    >
                      {label}
                    </Text>
                  </View>
                ))}
              </View>
            </GlassSurface>
          </Rise>
        </View>

        {/* Parent */}
        <Group index={3} header="Parent">
          <SkeletonListRow />
        </Group>

        {/* Changed files */}
        <Rise index={4} style={{ marginHorizontal: 16, marginTop: 26 }}>
          <Text style={[groupHeader, { marginLeft: 4 }]}>Changed files</Text>
        </Rise>
        <Rise index={5} style={{ marginHorizontal: 16, marginTop: 14 }}>
          <SkeletonDiffCard lines={["88%", "64%", "76%", "52%"]} />
        </Rise>
        <Rise index={6} style={{ marginHorizontal: 16, marginTop: 14 }}>
          <SkeletonDiffCard lines={["70%", "92%", "58%"]} />
        </Rise>
      </View>
    </View>
  );
}

function NoFileChanges() {
  return (
    <Group index={5} style={{ marginTop: 14 }}>
      <View
        style={{
          minHeight: 68, flexDirection: "row", alignItems: "center",
          paddingHorizontal: 16, paddingVertical: 12,
        }}
      >
        <IconSquare tint={colors.wash} size={40}>
          <GitCommitHorizontal size={18} color={colors.muted} />
        </IconSquare>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={[rowTitle, { fontSize: 15.5 }]}>No file changes</Text>
          <Text style={[rowSubtitle, { marginTop: 2, fontSize: 12.5, lineHeight: 17 }]}>
            This commit does not change any files.
          </Text>
        </View>
      </View>
    </Group>
  );
}

export default function CommitScreen() {
  useThemeScheme();
  const params = useLocalSearchParams<{
    owner?: string | string[];
    name?: string | string[];
    sha?: string | string[];
  }>();
  const owner = firstParam(params.owner);
  const name = firstParam(params.name);
  const sha = firstParam(params.sha);
  const router = useRouter();
  const { isPreview } = useSession();
  const commitQuery = useCommit(owner, name, sha);
  const commit: CommitDetail | undefined = commitQuery.data;

  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
  }, []);

  const shortSha = sha.slice(0, 7);
  const firstLine = commit?.message.split("\n")[0]?.trim() || "Commit";
  const body = commit
    ? commit.message.split("\n").slice(1).join("\n").trim()
    : "";
  const htmlUrl = commit?.htmlUrl
    ?? `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/commit/${encodeURIComponent(sha)}`;
  const base = `/repo/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;

  async function copySha() {
    await Clipboard.setStringAsync(sha);
    haptic();
    setCopied(true);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(false), 1600);
  }

  const openProfile = (identity: CommitIdentity) => identity.login
    ? () => router.push(`/user/${encodeURIComponent(identity.login as string)}`)
    : undefined;

  return (
    <DetailScaffold
      title={commit ? firstLine : "Commit"}
      fragment={`${owner} / ${name} · ${shortSha}`}
      toolbar={(
        <View style={{ flexDirection: "row", gap: 8 }}>
          <ToolbarButton label={`Copy commit SHA ${shortSha}`} onPress={() => void copySha()}>
            {copied
              ? <Check size={17} color={colors.accentText} />
              : <Copy size={16} color={colors.text} />}
          </ToolbarButton>
          <ToolbarButton
            label={`Open commit ${shortSha} on GitHub`}
            onPress={() => void Linking.openURL(htmlUrl)}
          >
            <ExternalLink size={17} color={colors.text} />
          </ToolbarButton>
        </View>
      )}
      refreshing={commitQuery.isRefetching}
      onRefresh={() => void commitQuery.refetch()}
    >
      {isPreview ? <PreviewBanner /> : null}

      {commitQuery.isPending ? (
        <CommitSkeleton />
      ) : commitQuery.isError || !commit ? (
        <ErrorState error={commitQuery.error} onRetry={() => void commitQuery.refetch()} />
      ) : (
        <>
          {/* Full message */}
          <Rise index={0} style={{ marginHorizontal: 16 }}>
            <GlassSurface>
              <View style={{ paddingHorizontal: 16, paddingVertical: 14 }}>
                <Text
                  selectable
                  style={{
                    fontFamily: fonts.bodySemi, fontSize: 16.5, lineHeight: 22,
                    letterSpacing: -0.2, color: colors.text,
                  }}
                >
                  {firstLine}
                </Text>
                {body ? (
                  <Text
                    selectable
                    style={{
                      marginTop: 8, fontFamily: fonts.body, fontSize: 14.5,
                      lineHeight: 21, color: colors.secondary,
                    }}
                  >
                    {body}
                  </Text>
                ) : null}
                <View
                  style={{
                    marginTop: 14, minHeight: 44, flexDirection: "row",
                    alignItems: "center", flexWrap: "wrap", gap: 10,
                  }}
                >
                  <Text
                    selectable
                    accessibilityLabel={`Commit SHA ${commit.sha}`}
                    style={{ ...mono, fontSize: 13, color: colors.secondary }}
                  >
                    {shortSha}
                  </Text>
                  <PressableScale
                    accessibilityLabel={copied ? "Commit SHA copied" : `Copy full commit SHA ${commit.sha}`}
                    accessibilityState={{ selected: copied }}
                    onPress={() => void copySha()}
                    hitSlop={4}
                  >
                    <GlassSurface cornerRadius={14} intensity={45} style={{ width: 44, height: 44 }}>
                      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                        {copied
                          ? <Check size={17} color={colors.accentText} />
                          : <Copy size={16} color={colors.text} />}
                      </View>
                    </GlassSurface>
                  </PressableScale>
                  {commit.verified ? <VerifiedBadge /> : null}
                </View>
              </View>
            </GlassSurface>
          </Rise>

          {/* Author and committer */}
          <Group index={1} header="People">
            <IdentityRow
              label={samePerson(commit.author, commit.committer)
                ? "Author and committer"
                : "Author"}
              identity={commit.author}
              onPress={openProfile(commit.author)}
            />
            {!samePerson(commit.author, commit.committer) ? (
              <>
                <Separator inset={68} />
                <IdentityRow
                  label="Committer"
                  identity={commit.committer}
                  onPress={openProfile(commit.committer)}
                />
              </>
            ) : null}
          </Group>

          {/* Stats */}
          <View style={{ marginTop: 22 }}>
            <StatGroup
              index={2}
              stats={[
                { label: commit.files.length === 1 ? "File" : "Files", value: commit.files.length },
                { label: "Additions", value: commit.stats.additions, accent: true },
                { label: "Deletions", value: commit.stats.deletions },
              ]}
            />
          </View>

          {/* Parents */}
          {commit.parents.length > 0 ? (
            <Group
              index={3}
              header={commit.parents.length === 1 ? "Parent" : "Parents"}
            >
              {commit.parents.map((parent, index) => (
                <View key={parent}>
                  {index > 0 ? <Separator inset={62} /> : null}
                  <ListRow
                    icon={(
                      <IconSquare tint={colors.accentSoft} size={34}>
                        <GitCommitHorizontal size={17} color={colors.accentText} />
                      </IconSquare>
                    )}
                    title={parent.slice(0, 7)}
                    subtitle={index === 0 ? "Previous commit" : "Merged parent"}
                    chevron
                    accessibilityLabel={`Open parent commit ${parent.slice(0, 7)}`}
                    onPress={() => router.push(`${base}/commit/${encodeURIComponent(parent)}`)}
                  />
                </View>
              ))}
            </Group>
          ) : null}

          {/* Changed files */}
          <Rise index={4} style={{ marginHorizontal: 16, marginTop: 26 }}>
            <Text style={[groupHeader, { marginLeft: 4 }]}>
              Changed files · {commit.files.length}
            </Text>
            {commit.filesTruncated ? (
              <Text
                style={{
                  marginLeft: 4, marginTop: 6, fontFamily: fonts.body,
                  fontSize: 12.5, lineHeight: 17, color: colors.muted,
                }}
              >
                Showing the first {commit.files.length} files. Open on GitHub for the rest.
              </Text>
            ) : null}
          </Rise>

          {commit.files.length === 0 ? (
            <NoFileChanges />
          ) : (
            commit.files.map((file, index) => (
              <View
                key={`${file.filename}-${index}`}
                style={{ marginHorizontal: 16, marginTop: 14 }}
              >
                <DiffFileView file={file} />
              </View>
            ))
          )}
        </>
      )}
    </DetailScaffold>
  );
}

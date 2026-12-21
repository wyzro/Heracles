import { memo, useCallback, useMemo } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  BadgeCheck, ChevronRight, ExternalLink, GitCommitHorizontal,
} from "lucide-react-native";

import {
  Avatar, ErrorState, GlassSurface, Group, IconSquare, PreviewBanner,
  Separator, ToolbarButton,
} from "@/design/components";
import { Rise, Shimmer } from "@/design/motion";
import { DetailScaffold } from "@/design/detail";
import {
  loadNextPage, paginationProps, VirtualList, type GroupPosition,
} from "@/design/list";
import { firstParam } from "@/design/repo-shared";
import { colors, fonts, groupHeader, mono, rowSubtitle, rowTitle } from "@/design/theme";
import type { CommitSummary } from "@/github/types";
import { formatRelativeTime } from "@/lib/format";
import { flattenPages, useCommits } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

function monthLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Earlier";
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

interface CommitSection {
  label: string;
  commits: CommitSummary[];
}

function groupByMonth(commits: CommitSummary[]): CommitSection[] {
  const sections: CommitSection[] = [];
  for (const commit of commits) {
    const label = monthLabel(commit.date);
    const last = sections[sections.length - 1];
    if (last && last.label === label) last.commits.push(commit);
    else sections.push({ label, commits: [commit] });
  }
  return sections;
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

const SKELETON_ROWS: { title: `${number}%`; body: boolean; meta: `${number}%` }[] = [
  { title: "82%", body: true, meta: "46%" },
  { title: "64%", body: false, meta: "38%" },
  { title: "74%", body: false, meta: "52%" },
  { title: "58%", body: true, meta: "34%" },
  { title: "86%", body: false, meta: "44%" },
  { title: "68%", body: false, meta: "40%" },
];

/**
 * Loading state with the exact geometry of the loaded list: same group
 * inset and top margin, month header line box, row padding, avatar,
 * text line boxes, SHA chip, chevron slot, and separator inset.
 * Nothing moves when real commits replace it.
 */
function CommitsSkeleton() {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading commits">
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Rise index={0} style={{ marginHorizontal: 16, marginTop: 18 }}>
          <View style={{ minHeight: 20, marginLeft: 4, marginBottom: 8, justifyContent: "center" }}>
            <Shimmer width={118} height={11} radius={5.5} />
          </View>
          <GlassSurface>
            {SKELETON_ROWS.map((row, index) => (
              <View key={index}>
                {index > 0 ? <Separator inset={64} /> : null}
                <View
                  style={{
                    minHeight: 68, flexDirection: "row", alignItems: "center",
                    paddingHorizontal: 16, paddingVertical: 12,
                  }}
                >
                  <Shimmer width={40} height={40} radius={20} />
                  <View style={{ flex: 1, marginLeft: 12, paddingRight: 10 }}>
                    <SkeletonLine width={row.title} lineHeight={21} barHeight={13} />
                    {row.body ? (
                      <SkeletonLine width="92%" lineHeight={18} marginTop={2} />
                    ) : null}
                    <SkeletonLine width={row.meta} lineHeight={18} marginTop={4} />
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Shimmer width={62} height={24} radius={8} />
                    <View style={{ width: 15, height: 15, marginTop: 8, marginRight: 2 }} />
                  </View>
                </View>
              </View>
            ))}
          </GlassSurface>
        </Rise>
      </View>
    </View>
  );
}

function CommitsEmpty({ path }: { path: string }) {
  return (
    <Group index={0} style={{ marginTop: 18 }}>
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
          <Text style={[rowTitle, { fontSize: 15.5 }]}>No commits yet</Text>
          <Text style={[rowSubtitle, { marginTop: 2, fontSize: 12.5, lineHeight: 17 }]}>
            {path
              ? `No commit has touched ${path} so far.`
              : "This repository has no commit history to show."}
          </Text>
        </View>
      </View>
    </Group>
  );
}

const CommitRow = memo(function CommitRow({
  commit, onPressCommit,
}: {
  commit: CommitSummary;
  onPressCommit: (sha: string) => void;
}) {
  useThemeScheme();
  const firstLine = commit.message.split("\n")[0]?.trim() || "Commit";
  const bodyLines = commit.message.split("\n").slice(1).join(" ").trim();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open commit ${commit.sha.slice(0, 7)}${commit.verified ? ", verified" : ""}: ${firstLine}`}
      accessibilityHint="Shows the full message and changed files"
      onPress={() => onPressCommit(commit.sha)}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.glassPressed : "transparent",
      })}
    >
      <View
        style={{
          minHeight: 68, flexDirection: "row", alignItems: "center",
          paddingHorizontal: 16, paddingVertical: 12,
        }}
      >
        <Avatar
          uri={commit.authorAvatarUrl ?? ""}
          login={commit.authorLogin ?? commit.authorName}
          size={40}
        />
        <View style={{ flex: 1, marginLeft: 12, paddingRight: 10 }}>
          <Text style={[rowTitle, { fontSize: 15.5 }]} numberOfLines={2}>
            {firstLine}
          </Text>
          {bodyLines ? (
            <Text style={[rowSubtitle, { marginTop: 2, fontSize: 12.5 }]} numberOfLines={1}>
              {bodyLines}
            </Text>
          ) : null}
          <View style={{ marginTop: 4, flexDirection: "row", alignItems: "center" }}>
            <Text style={[rowSubtitle, { fontSize: 12.5, flexShrink: 1 }]} numberOfLines={1}>
              <Text style={{ ...mono, fontSize: 12, color: colors.secondary }}>
                {commit.authorLogin ? `@${commit.authorLogin}` : commit.authorName}
              </Text>
              {" \u00b7 "}
              {formatRelativeTime(commit.date)}
            </Text>
            {commit.verified ? (
              <View
                accessibilityLabel="Verified commit"
                style={{ marginLeft: 8, flexDirection: "row", alignItems: "center", gap: 3 }}
              >
                <BadgeCheck size={13} color={colors.accentText} />
                <Text style={{ fontFamily: fonts.bodySemi, fontSize: 11.5, color: colors.accentText }}>
                  Verified
                </Text>
              </View>
            ) : null}
          </View>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={{ ...mono, fontSize: 11.5, color: colors.accentText }}>
            {commit.sha.slice(0, 7)}
          </Text>
          <ChevronRight size={15} color={colors.faint} style={{ marginTop: 8, marginRight: 2 }} />
        </View>
      </View>
    </Pressable>
  );
});

type CommitItem =
  | { kind: "header"; key: string; label: string; first: boolean }
  | { kind: "row"; key: string; commit: CommitSummary; position: GroupPosition };

export default function CommitsScreen() {
  useThemeScheme();
  const params = useLocalSearchParams<{
    owner?: string | string[];
    name?: string | string[];
    path?: string | string[];
  }>();
  const owner = firstParam(params.owner);
  const name = firstParam(params.name);
  const path = firstParam(params.path).replace(/^\/+/, "");
  const router = useRouter();
  const { isPreview } = useSession();

  const commitsQuery = useCommits(owner, name, path || undefined);
  const commits = useMemo(() => flattenPages(commitsQuery.data), [commitsQuery.data]);
  const sections = useMemo(() => groupByMonth(commits), [commits]);
  const fileName = path ? (path.split("/").filter(Boolean).pop() ?? path) : "";

  function openOnGitHub() {
    const url = path
      ? `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/commits/HEAD/${path.split("/").map(encodeURIComponent).join("/")}`
      : `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/commits`;
    void Linking.openURL(url);
  }

  const listItems = useMemo<CommitItem[]>(() => {
    const flattened: CommitItem[] = [];
    sections.forEach((section, sectionIndex) => {
      flattened.push({
        kind: "header",
        key: `header-${section.label}-${sectionIndex}`,
        label: section.label,
        first: sectionIndex === 0,
      });
      section.commits.forEach((commit, index) => {
        flattened.push({
          kind: "row",
          key: commit.sha,
          commit,
          position:
            section.commits.length === 1 ? "single"
            : index === 0 ? "first"
            : index === section.commits.length - 1 ? "last"
            : "middle",
        });
      });
    });
    return flattened;
  }, [sections]);

  const openCommit = useCallback(
    (sha: string) => {
      router.push(
        `/repo/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/commit/${encodeURIComponent(sha)}`,
      );
    },
    [name, owner, router],
  );
  const renderItem = useCallback(
    ({ item: entry }: { item: CommitItem }) => {
      if (entry.kind === "header") {
        return (
          <Text
            style={[
              groupHeader,
              {
                marginHorizontal: 20,
                marginTop: entry.first ? 18 : 26,
                marginBottom: 8,
              },
            ]}
          >
            {entry.label}
          </Text>
        );
      }
      return <CommitRow commit={entry.commit} onPressCommit={openCommit} />;
    },
    [openCommit],
  );
  const showRows = !commitsQuery.isPending && commits.length > 0;

  return (
    <DetailScaffold
      title={path ? "File history" : "Commits"}
      fragment={path ? fileName : "History, commit by commit."}
      toolbar={(
        <ToolbarButton label="Open commit history on GitHub" onPress={openOnGitHub}>
          <ExternalLink size={17} color={colors.text} />
        </ToolbarButton>
      )}
      refreshing={commitsQuery.isRefetching && !commitsQuery.isFetchingNextPage}
      onRefresh={() => void commitsQuery.refetch()}
      virtualized
    >
      <VirtualList
        data={showRows ? listItems : []}
        renderItem={renderItem}
        keyExtractor={(entry) => entry.key}
        separatorInset={64}
        groupPosition={(entry) => (entry.kind === "row" ? entry.position : null)}
        onEndReached={() => loadNextPage(commitsQuery)}
        pagination={paginationProps(
          commitsQuery,
          `End of history \u00b7 ${commits.length} ${commits.length === 1 ? "commit" : "commits"}`,
        )}
        header={
          <>
            {isPreview ? <PreviewBanner /> : null}
            <View style={{ paddingHorizontal: 20 }}>
              <Text style={{ ...mono, fontSize: 12.5, color: colors.muted }} numberOfLines={1}>
                {owner} / {name}{path ? ` \u00b7 ${path}` : ""}
              </Text>
            </View>
          </>
        }
        empty={
          commitsQuery.isPending ? (
            <CommitsSkeleton />
          ) : commitsQuery.isError && commits.length === 0 ? (
            <ErrorState error={commitsQuery.error} onRetry={() => void commitsQuery.refetch()} />
          ) : (
            <CommitsEmpty path={path} />
          )
        }
      />
    </DetailScaffold>
  );
}

import { memo, useCallback, useMemo, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowUpRight, ChevronRight, GitMerge, GitPullRequest,
  GitPullRequestClosed, GitPullRequestDraft, MessageCircle,
} from "lucide-react-native";

import {
  EmptyState, ErrorState, PreviewBanner, SegmentedControl,
  SkeletonRows, ToolbarButton,
} from "@/design/components";
import { DetailScaffold, LabelChip, MonoText } from "@/design/detail";
import { loadNextPage, paginationProps, VirtualList } from "@/design/list";
import { firstParam } from "@/design/repo-shared";
import { pullStatePresentation } from "@/design/semantic";
import { colors, fonts, mono, rowTitle } from "@/design/theme";
import type { PullRequest } from "@/github/types";
import { formatCount, formatRelativeTime } from "@/lib/format";
import { flattenPages, usePulls } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

type StateFilter = "open" | "closed";

function StateIcon({ pull, color }: { pull: PullRequest; color: string }) {
  if (pull.merged) return <GitMerge size={18} color={color} />;
  if (pull.state === "closed") return <GitPullRequestClosed size={18} color={color} />;
  if (pull.draft) return <GitPullRequestDraft size={18} color={color} />;
  return <GitPullRequest size={18} color={color} />;
}

function StatePill({ pull }: { pull: PullRequest }) {
  const presentation = pullStatePresentation(pull);
  return (
    <View
      style={{
        
      }}
    >
      <Text style={{ fontFamily: fonts.bodySemi, fontSize: 11, color: presentation.color }}>
        {presentation.label}
      </Text>
    </View>
  );
}

const PullRow = memo(function PullRow({
  pull, onPressPull,
}: {
  pull: PullRequest;
  onPressPull: (number: number) => void;
}) {
  useThemeScheme();
  const presentation = pullStatePresentation(pull);
  const visibleLabels = pull.labels.slice(0, 2);
  const hiddenLabels = pull.labels.length - visibleLabels.length;
  const relative = formatRelativeTime(pull.updatedAt);
  const showPill = pull.merged || pull.draft || pull.state === "closed";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Pull request ${pull.number}, ${pull.title}, ${presentation.label.toLowerCase()}, ${pull.headRef} into ${pull.baseRef}, opened by ${pull.authorLogin}, ${pull.comments} comments`}
      accessibilityHint="Opens pull request details"
      onPress={() => onPressPull(pull.number)}
      style={({ pressed }) => ({ backgroundColor: pressed ? colors.glassPressed : "transparent" })}
    >
      <View style={{ flexDirection: "row", paddingHorizontal: 16, paddingVertical: 14, minHeight: 84 }}>
        <View
          style={{
            width: 20, height: 20, marginTop: 2,
            alignItems: "center", justifyContent: "center",
          }}
        >
          <StateIcon pull={pull} color={presentation.color} />
        </View>

        <View style={{ flex: 1, marginLeft: 12, paddingRight: 8 }}>
          <Text style={[rowTitle, { color: colors.text }, { color: colors.text }]} numberOfLines={2}>{pull.title}</Text>

          {showPill || visibleLabels.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 8 }}>
              {showPill ? <StatePill pull={pull} /> : null}
              {visibleLabels.map((label) => (
                <LabelChip key={label.name} name={label.name} color={label.color} />
              ))}
              {hiddenLabels > 0 ? (
                <Text style={{ ...mono, fontSize: 11.5, color: colors.faint }}>+{hiddenLabels}</Text>
              ) : null}
            </View>
          ) : null}

          <View style={{ flexDirection: "row", alignItems: "center", marginTop: 8 }}>
            <Text
              style={{ ...mono, fontSize: 12, color: colors.secondary, flexShrink: 1 }}
              numberOfLines={1}
            >
              {pull.headRef}
            </Text>
            <Text style={{ ...mono, fontSize: 12, color: colors.faint }}>{"  →  "}</Text>
            <Text
              style={{ ...mono, fontSize: 12, color: colors.muted, flexShrink: 1 }}
              numberOfLines={1}
            >
              {pull.baseRef}
            </Text>
          </View>

          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", marginTop: 5 }}>
            <MonoText size={12} color={colors.secondary}>#{pull.number}</MonoText>
            <Text style={{ ...mono, fontSize: 12, color: colors.faint }}>{"  ·  "}</Text>
            <MonoText size={12}>@{pull.authorLogin}</MonoText>
            {relative ? (
              <>
                <Text style={{ ...mono, fontSize: 12, color: colors.faint }}>{"  ·  "}</Text>
                <MonoText size={12} color={colors.faint}>{relative}</MonoText>
              </>
            ) : null}
          </View>
        </View>

        <View style={{ alignItems: "flex-end", justifyContent: "space-between", paddingVertical: 2 }}>
          {pull.comments > 0 ? (
            <View
              style={{
                flexDirection: "row", alignItems: "center", gap: 5,
              }}
            >
              <MessageCircle size={13} color={colors.secondary} />
              <Text style={{ ...mono, fontSize: 12, color: colors.secondary }}>
                {formatCount(pull.comments)}
              </Text>
            </View>
          ) : (
            <View style={{ height: 22 }} />
          )}
          <ChevronRight size={16} color={colors.faint} />
        </View>
      </View>
    </Pressable>
  );
});

export default function Pulls() {
  useThemeScheme();
  const params = useLocalSearchParams<{ owner?: string | string[]; name?: string | string[] }>();
  const owner = firstParam(params.owner);
  const name = firstParam(params.name);
  const router = useRouter();
  const { isPreview } = useSession();
  const [state, setState] = useState<StateFilter>("open");
  const query = usePulls(owner, name, state);
  const pulls = useMemo(() => flattenPages(query.data), [query.data]);

  const openOnGitHub = () => {
    void Linking.openURL(
      `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/pulls`,
    );
  };

  const openPull = useCallback(
    (number: number) => {
      router.push(
        `/repo/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/pulls/${number}`,
      );
    },
    [name, owner, router],
  );
  const renderPull = useCallback(
    ({ item: pull }: { item: PullRequest }) => (
      <PullRow pull={pull} onPressPull={openPull} />
    ),
    [openPull],
  );
  const showRows = !query.isPending && pulls.length > 0;

  return (
    <DetailScaffold
      title="Pull requests"
      fragment="Proposed, not yet proven."
      toolbar={
        <ToolbarButton label="Open pull requests on GitHub" onPress={openOnGitHub}>
          <ArrowUpRight size={19} color={colors.text} />
        </ToolbarButton>
      }
      refreshing={query.isRefetching && !query.isFetchingNextPage}
      onRefresh={() => void query.refetch()}
      bottomInset={56}
      virtualized
    >
      <VirtualList
        data={showRows ? pulls : []}
        renderItem={renderPull}
        keyExtractor={(pull) => String(pull.id)}
        separatorInset={62}
        groupHeader={state === "open" ? "Open pull requests" : "Closed and merged"}
        groupMarginTop={18}
        extraData={state}
        onEndReached={() => loadNextPage(query)}
        pagination={paginationProps(query, `${pulls.length} pull requests loaded`)}
        header={
          <>
            {isPreview ? <PreviewBanner /> : null}
            <View style={{ paddingHorizontal: 20, marginBottom: 12 }}>
              <MonoText size={12.5} color={colors.muted}>
                {owner}/{name}
              </MonoText>
            </View>
            <SegmentedControl<StateFilter>
              options={[
                { value: "open", label: "Open" },
                { value: "closed", label: "Closed" },
              ]}
              value={state}
              onChange={setState}
            />
          </>
        }
        empty={
          query.isPending ? (
            <SkeletonRows count={6} variant="row" />
          ) : query.isError && pulls.length === 0 ? (
            <ErrorState error={query.error} onRetry={() => void query.refetch()} context="repository" />
          ) : (
            <EmptyState
              title={state === "open" ? "No open pull requests" : "No closed pull requests"}
            />
          )
        }
      />
    </DetailScaffold>
  );
}

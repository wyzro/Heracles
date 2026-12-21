import { memo, useCallback, useMemo, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowUpRight, ChevronRight, CircleCheck, CircleDot, MessageCircle } from "lucide-react-native";

import {
  EmptyState, ErrorState, PreviewBanner, SegmentedControl,
  SkeletonRows, ToolbarButton,
} from "@/design/components";
import { DetailScaffold, LabelChip, MonoText } from "@/design/detail";
import { loadNextPage, paginationProps, VirtualList } from "@/design/list";
import { firstParam } from "@/design/repo-shared";
import { issueStatePresentation } from "@/design/semantic";
import { colors, mono, rowTitle } from "@/design/theme";
import type { Issue } from "@/github/types";
import { formatCount, formatRelativeTime } from "@/lib/format";
import { flattenPages, useIssues } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

type StateFilter = "open" | "closed";


const IssueRow = memo(function IssueRow({
  issue, onPressIssue,
}: {
  issue: Issue;
  onPressIssue: (number: number) => void;
}) {
  useThemeScheme();
  const open = issue.state === "open";
  const presentation = issueStatePresentation(issue.state);
  const stateColor = presentation.color;
  const visibleLabels = issue.labels.slice(0, 3);
  const hiddenLabels = issue.labels.length - visibleLabels.length;
  const relative = formatRelativeTime(issue.updatedAt);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Issue ${issue.number}, ${issue.title}, ${issue.state}, opened by ${issue.authorLogin}, ${issue.comments} comments`}
      accessibilityHint="Opens issue details"
      onPress={() => onPressIssue(issue.number)}
      style={({ pressed }) => ({ backgroundColor: pressed ? colors.glassPressed : "transparent" })}
    >
      <View style={{ flexDirection: "row", paddingHorizontal: 16, paddingVertical: 14, minHeight: 76 }}>
        <View
          style={{
            width: 34, height: 34, borderRadius: 14, marginTop: 1,
            alignItems: "center", justifyContent: "center",
            backgroundColor: presentation.soft,
            borderWidth: 1, borderColor: open ? colors.lineStrong : colors.lineStrong,
          }}
        >
          {open ? (
            <CircleDot size={18} color={stateColor} />
          ) : (
            <CircleCheck size={18} color={stateColor} />
          )}
        </View>

        <View style={{ flex: 1, marginLeft: 12, paddingRight: 8 }}>
          <Text style={[rowTitle, { color: colors.text }, { color: colors.text }]} numberOfLines={2}>{issue.title}</Text>

          {visibleLabels.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
              {visibleLabels.map((label) => (
                <LabelChip key={label.name} name={label.name} color={label.color} />
              ))}
              {hiddenLabels > 0 ? (
                <Text style={{ ...mono, fontSize: 11.5, color: colors.faint, alignSelf: "center" }}>
                  +{hiddenLabels}
                </Text>
              ) : null}
            </View>
          ) : null}

          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
            <MonoText size={12} color={colors.secondary}>#{issue.number}</MonoText>
            <Text style={{ ...mono, fontSize: 12, color: colors.faint }}>{"  ·  "}</Text>
            <MonoText size={12}>@{issue.authorLogin}</MonoText>
            {relative ? (
              <>
                <Text style={{ ...mono, fontSize: 12, color: colors.faint }}>{"  ·  "}</Text>
                <MonoText size={12} color={colors.faint}>{relative}</MonoText>
              </>
            ) : null}
          </View>
        </View>

        <View style={{ alignItems: "flex-end", justifyContent: "space-between", paddingVertical: 2 }}>
          {issue.comments > 0 ? (
            <View
              style={{
                flexDirection: "row", alignItems: "center", gap: 5,
              }}
            >
              <MessageCircle size={13} color={colors.secondary} />
              <Text style={{ ...mono, fontSize: 12, color: colors.secondary }}>
                {formatCount(issue.comments)}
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

export default function Issues() {
  useThemeScheme();
  const params = useLocalSearchParams<{ owner?: string | string[]; name?: string | string[] }>();
  const owner = firstParam(params.owner);
  const name = firstParam(params.name);
  const router = useRouter();
  const { isPreview } = useSession();
  const [state, setState] = useState<StateFilter>("open");
  const query = useIssues(owner, name, state);
  const issues = useMemo(() => flattenPages(query.data), [query.data]);

  const openOnGitHub = () => {
    void Linking.openURL(
      `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/issues`,
    );
  };

  const openIssue = useCallback(
    (number: number) => {
      router.push(
        `/repo/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/issues/${number}`,
      );
    },
    [name, owner, router],
  );
  const renderIssue = useCallback(
    ({ item: issue }: { item: Issue }) => (
      <IssueRow issue={issue} onPressIssue={openIssue} />
    ),
    [openIssue],
  );
  const showRows = !query.isPending && issues.length > 0;

  return (
    <DetailScaffold
      title="Issues"
      fragment="What remains unresolved."
      toolbar={
        <ToolbarButton label="Open issues on GitHub" onPress={openOnGitHub}>
          <ArrowUpRight size={19} color={colors.text} />
        </ToolbarButton>
      }
      refreshing={query.isRefetching && !query.isFetchingNextPage}
      onRefresh={() => void query.refetch()}
      bottomInset={56}
      virtualized
    >
      <VirtualList
        data={showRows ? issues : []}
        renderItem={renderIssue}
        keyExtractor={(issue) => String(issue.id)}
        separatorInset={62}
        groupHeader={state === "open" ? "Open issues" : "Closed issues"}
        groupMarginTop={18}
        extraData={state}
        onEndReached={() => loadNextPage(query)}
        pagination={paginationProps(query, `${issues.length} issues loaded`)}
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
          ) : query.isError && issues.length === 0 ? (
            <ErrorState error={query.error} onRetry={() => void query.refetch()} context="repository" />
          ) : (
            <EmptyState
              title={state === "open" ? "No open issues" : "No closed issues"}
            />
          )
        }
      />
    </DetailScaffold>
  );
}

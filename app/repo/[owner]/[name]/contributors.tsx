import { memo, useCallback, useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronRight } from "lucide-react-native";

import {
  Avatar, Badge, EmptyState, ErrorState, PreviewBanner, SkeletonRows,
} from "@/design/components";
import { DetailScaffold } from "@/design/detail";
import { loadNextPage, paginationProps, VirtualList } from "@/design/list";
import { firstParam } from "@/design/repo-shared";
import { colors, fonts, mono, rowSubtitle, rowTitle } from "@/design/theme";
import { formatCount } from "@/lib/format";
import type { Contributor } from "@/github/types";
import { flattenPages, useContributors } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

const ContributorRow = memo(function ContributorRow({
  contributor, index, share, onPressLogin,
}: {
  contributor: Contributor;
  index: number;
  share: number;
  onPressLogin: (login: string) => void;
}) {
  useThemeScheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Open ${contributor.login} profile, ${contributor.contributions} contributions`}
      onPress={() => onPressLogin(contributor.login)}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.glassPressed : "transparent",
      })}
    >
      <View
        style={{
          minHeight: 68, flexDirection: "row", alignItems: "center",
          paddingHorizontal: 16, paddingVertical: 11,
        }}
      >
        <Text
          style={{
            ...mono, width: 30, fontSize: 12.5,
            color: index === 0 ? colors.secondary : colors.faint,
          }}
        >
          {String(index + 1).padStart(2, "0")}
        </Text>
        <Avatar uri={contributor.avatarUrl} login={contributor.login} size={44} />
        <View style={{ flex: 1, marginLeft: 12, paddingRight: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text style={[rowTitle, { color: colors.text }, { flexShrink: 1 }]} numberOfLines={1}>
              {contributor.login}
            </Text>
            {index === 0 ? (
              <View style={{ marginLeft: 8 }}>
                <Badge label="Top" tone="accent" />
              </View>
            ) : null}
          </View>
          <Text style={[rowSubtitle, { color: colors.muted }, { marginTop: 3, fontSize: 12.5 }]} numberOfLines={1}>
            <Text style={{ ...mono, fontSize: 12, color: colors.muted }}>
              @{contributor.login}
            </Text>
            {share >= 1 ? ` \u00b7 ${share.toFixed(share >= 10 ? 0 : 1)}% of shown work` : ""}
          </Text>
          <View
            style={{
              marginTop: 8, height: 4, borderRadius: 2, overflow: "hidden",
              backgroundColor: colors.wash,
            }}
          >
            <View
              style={{
                width: `${Math.max(Math.min(share, 100), 2)}%` as never,
                height: 4, borderRadius: 2,
                backgroundColor: index === 0 ? colors.accent : colors.washBar,
              }}
            />
          </View>
        </View>
        <View style={{ alignItems: "flex-end", marginRight: 4 }}>
          <Text style={{ ...mono, fontSize: 16, color: colors.text }}>
            {formatCount(contributor.contributions)}
          </Text>
          <Text
            style={{
              marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 11,
              letterSpacing: 0.3, textTransform: "uppercase", color: colors.muted,
            }}
          >
            commits
          </Text>
        </View>
        <ChevronRight size={16} color={colors.faint} />
      </View>
    </Pressable>
  );
});

export default function ContributorsScreen() {
  useThemeScheme();
  const params = useLocalSearchParams<{ owner?: string | string[]; name?: string | string[] }>();
  const owner = firstParam(params.owner);
  const name = firstParam(params.name);
  const router = useRouter();
  const { isPreview } = useSession();

  const contributorsQuery = useContributors(owner, name);
  const contributors = useMemo(
    () => flattenPages(contributorsQuery.data),
    [contributorsQuery.data],
  );
  const totalContributions = contributors.reduce(
    (sum, contributor) => sum + contributor.contributions,
    0,
  );

  const openLogin = useCallback(
    (login: string) => {
      router.push(`/user/${encodeURIComponent(login)}`);
    },
    [router],
  );
  const renderContributor = useCallback(
    ({ item: contributor, index }: { item: Contributor; index: number }) => (
      <ContributorRow
        contributor={contributor}
        index={index}
        share={
          totalContributions > 0
            ? (contributor.contributions / totalContributions) * 100
            : 0
        }
        onPressLogin={openLogin}
      />
    ),
    [openLogin, totalContributions],
  );
  const showRows = !contributorsQuery.isPending && contributors.length > 0;

  return (
    <DetailScaffold
      title="Contributors"
      fragment="The hands behind the work."
      refreshing={contributorsQuery.isRefetching && !contributorsQuery.isFetchingNextPage}
      onRefresh={() => void contributorsQuery.refetch()}
      virtualized
    >
      <VirtualList
        data={showRows ? contributors : []}
        renderItem={renderContributor}
        keyExtractor={(contributor) => contributor.login}
        separatorInset={96}
        groupHeader="Contributors"
        groupMarginTop={16}
        extraData={totalContributions}
        onEndReached={() => loadNextPage(contributorsQuery)}
        pagination={paginationProps(
          contributorsQuery,
          `${contributors.length} contributors loaded`,
        )}
        header={
          <>
            {isPreview ? <PreviewBanner /> : null}
            <View style={{ paddingHorizontal: 20 }}>
              <Text style={{ ...mono, fontSize: 12.5, color: colors.muted }} numberOfLines={1}>
                {owner} / {name}
                {contributors.length > 0
                  ? ` \u00b7 ${formatCount(totalContributions)} contributions shown`
                  : ""}
              </Text>
            </View>
          </>
        }
        empty={
          contributorsQuery.isPending ? (
            <SkeletonRows count={8} variant="row" />
          ) : contributorsQuery.isError && contributors.length === 0 ? (
            <ErrorState
              error={contributorsQuery.error}
              onRetry={() => void contributorsQuery.refetch()}
              context="repository"
            />
          ) : (
            <EmptyState title="No contributors yet" />
          )
        }
      />
    </DetailScaffold>
  );
}

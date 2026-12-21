import { useCallback, useMemo } from "react";
import { Linking } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { ExternalLink, Package } from "lucide-react-native";

import {
  EmptyState, ErrorState, ListRow, SkeletonRows, ToolbarButton,
} from "@/design/components";
import { DetailScaffold } from "@/design/detail";
import { loadNextPage, paginationProps, VirtualList } from "@/design/list";
import { releasePresentation } from "@/design/semantic";
import { colors } from "@/design/theme";
import { formatRelativeTime } from "@/lib/format";
import type { Release } from "@/github/types";
import { flattenPages, useLatestRelease, useReleases } from "@/lib/queries";
import { RepoCaption, firstParam, githubRepoUrl, repoBase } from "@/design/repo-shared";
import { useThemeScheme } from "@/lib/theme";

export default function ReleasesScreen() {
  useThemeScheme();
  const params = useLocalSearchParams<{ owner?: string | string[]; name?: string | string[] }>();
  const owner = firstParam(params.owner);
  const name = firstParam(params.name);
  const router = useRouter();

  const releasesQuery = useReleases(owner, name);
  const latestQuery = useLatestRelease(owner, name);
  const releases = useMemo(() => flattenPages(releasesQuery.data), [releasesQuery.data]);
  const latestId = latestQuery.data?.id
    ?? releases.find((release) => !release.prerelease && !release.draft)?.id;

  const openRelease = useCallback(
    (id: number) => {
      router.push(`${repoBase(owner, name)}/releases/${id}` as Href);
    },
    [name, owner, router],
  );
  const renderRelease = useCallback(
    ({ item: release }: { item: Release }) => {
      const title = release.name.trim() || release.tag;
      const flags = [
        release.id === latestId ? "Latest" : null,
        release.prerelease ? "Pre-release" : null,
        release.draft ? "Draft" : null,
      ].filter(Boolean).join(" \u00b7 ");
      const when = release.publishedAt ?? release.createdAt;
      const subtitle = [
        release.tag !== title ? release.tag : null,
        when ? formatRelativeTime(when) : null,
        release.assets.length > 0
          ? `${release.assets.length} ${release.assets.length === 1 ? "asset" : "assets"}`
          : null,
      ].filter(Boolean).join(" \u00b7 ");
      return (
        <ListRow
          icon={<Package size={20} color={releasePresentation({ draft: release.draft, prerelease: release.prerelease, isLatest: release.id === latestId }).color} />}
          title={title}
          subtitle={subtitle || undefined}
          value={flags || undefined}
          chevron
          accessibilityLabel={`Open release ${title}${flags ? `, ${flags}` : ""}`}
          onPress={() => openRelease(release.id)}
        />
      );
    },
    [latestId, openRelease],
  );
  const showRows = !releasesQuery.isPending && releases.length > 0;

  return (
    <DetailScaffold
      title="Releases"
      toolbar={(
        <ToolbarButton
          label="Open releases on GitHub"
          onPress={() => void Linking.openURL(githubRepoUrl(owner, name, "/releases"))}
        >
          <ExternalLink size={20} color={colors.text} />
        </ToolbarButton>
      )}
      refreshing={releasesQuery.isRefetching && !releasesQuery.isFetchingNextPage}
      onRefresh={() => {
        void releasesQuery.refetch();
        void latestQuery.refetch();
      }}
      virtualized
    >
      <VirtualList
        data={showRows ? releases : []}
        renderItem={renderRelease}
        keyExtractor={(release) => String(release.id)}
        separatorInset={48}
        groupHeader="Releases"
        groupMarginTop={16}
        extraData={latestId}
        onEndReached={() => loadNextPage(releasesQuery)}
        pagination={paginationProps(
          releasesQuery,
          `${releases.length} ${releases.length === 1 ? "release" : "releases"}`,
        )}
        header={<RepoCaption owner={owner} name={name} />}
        empty={
          releasesQuery.isPending ? (
            <SkeletonRows count={5} variant="row" />
          ) : releasesQuery.isError && releases.length === 0 ? (
            <ErrorState
              error={releasesQuery.error}
              onRetry={() => void releasesQuery.refetch()}
              context="repository"
              onOpenExternal={() => void Linking.openURL(githubRepoUrl(owner, name, "/releases"))}
            />
          ) : (
            <EmptyState title="No releases" />
          )
        }
      />
    </DetailScaffold>
  );
}

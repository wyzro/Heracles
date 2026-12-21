import { useCallback, useMemo } from "react";
import { Linking } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { ExternalLink, GitCompare, Tag } from "lucide-react-native";

import {
  EmptyState, ErrorState, Group, ListRow, SkeletonRows, ToolbarButton,
} from "@/design/components";
import { DetailScaffold } from "@/design/detail";
import { loadNextPage, paginationProps, VirtualList } from "@/design/list";
import { colors } from "@/design/theme";
import type { Tag as GitTag } from "@/github/types";
import { flattenPages, useRepository, useTags } from "@/lib/queries";
import { RepoCaption, firstParam, githubRepoUrl, repoBase } from "@/design/repo-shared";
import { useThemeScheme } from "@/lib/theme";

export default function TagsScreen() {
  useThemeScheme();
  const params = useLocalSearchParams<{ owner?: string | string[]; name?: string | string[] }>();
  const owner = firstParam(params.owner);
  const name = firstParam(params.name);
  const router = useRouter();

  const tagsQuery = useTags(owner, name);
  const repoQuery = useRepository(owner, name);
  const tags = useMemo(() => flattenPages(tagsQuery.data), [tagsQuery.data]);
  const defaultBranch = repoQuery.data?.defaultBranch;

  const openTag = useCallback(
    (tagName: string) => {
      router.push(
        `${repoBase(owner, name)}/compare?base=${encodeURIComponent(tagName)}${defaultBranch ? `&head=${encodeURIComponent(defaultBranch)}` : ""}` as Href,
      );
    },
    [defaultBranch, name, owner, router],
  );
  const renderTag = useCallback(
    ({ item: tag }: { item: GitTag }) => (
      <ListRow
        icon={<Tag size={20} color={colors.secondary} />}
        title={tag.name}
        subtitle={defaultBranch
          ? `Compare ${tag.name} with ${defaultBranch}`
          : "Compare with default branch"}
        value={tag.sha.slice(0, 7)}
        valueMono
        chevron
        accessibilityLabel={`Compare tag ${tag.name} with ${defaultBranch ?? "the default branch"}, commit ${tag.sha.slice(0, 7)}`}
        onPress={() => openTag(tag.name)}
      />
    ),
    [defaultBranch, openTag],
  );
  const showRows = !tagsQuery.isPending && tags.length > 0;

  return (
    <DetailScaffold
      title="Tags"
      toolbar={(
        <ToolbarButton
          label="Open tags on GitHub"
          onPress={() => void Linking.openURL(githubRepoUrl(owner, name, "/tags"))}
        >
          <ExternalLink size={20} color={colors.text} />
        </ToolbarButton>
      )}
      refreshing={tagsQuery.isRefetching && !tagsQuery.isFetchingNextPage}
      onRefresh={() => {
        void tagsQuery.refetch();
        void repoQuery.refetch();
      }}
      virtualized
    >
      <VirtualList
        data={showRows ? tags : []}
        renderItem={renderTag}
        keyExtractor={(tag) => tag.name}
        separatorInset={48}
        groupHeader="Tags"
        onEndReached={() => loadNextPage(tagsQuery)}
        pagination={paginationProps(
          tagsQuery,
          `${tags.length} ${tags.length === 1 ? "tag" : "tags"}`,
        )}
        header={
          <>
            <RepoCaption
              owner={owner}
              name={name}
              suffix={defaultBranch ? `default ${defaultBranch}` : undefined}
            />
            <Group index={0} style={{ marginTop: 16 }}>
              <ListRow
                icon={<GitCompare size={20} color={colors.secondary} />}
                title="Compare"
                subtitle={defaultBranch ? `${defaultBranch} and a tag, branch, or commit` : "Two refs"}
                chevron
                accessibilityLabel="Compare two refs"
                onPress={() => router.push(`${repoBase(owner, name)}/compare` as Href)}
              />
            </Group>
          </>
        }
        empty={
          tagsQuery.isPending ? (
            <SkeletonRows count={6} variant="row" />
          ) : tagsQuery.isError && tags.length === 0 ? (
            <ErrorState
              error={tagsQuery.error}
              onRetry={() => void tagsQuery.refetch()}
              context="repository"
              onOpenExternal={() => void Linking.openURL(githubRepoUrl(owner, name, "/tags"))}
            />
          ) : (
            <EmptyState title="No tags" />
          )
        }
      />
    </DetailScaffold>
  );
}

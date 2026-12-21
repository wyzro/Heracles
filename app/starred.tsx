import { useCallback, useMemo } from "react";
import { useLocalSearchParams } from "expo-router";

import {
  EmptyState, ErrorState, PreviewBanner, SkeletonRows,
} from "@/design/components";
import { DetailScaffold } from "@/design/detail";
import { loadNextPage, paginationProps, VirtualList } from "@/design/list";
import { RepositoryRow } from "@/design/rows";
import type { GitHubRepository } from "@/github/types";
import { flattenPages, useStarred } from "@/lib/queries";
import { useCurrentUser, useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

export default function Starred() {
  useThemeScheme();
  const params = useLocalSearchParams<{ login?: string | string[] }>();
  const currentUser = useCurrentUser();
  const { isPreview } = useSession();
  const loginParam = Array.isArray(params.login) ? params.login[0] : params.login;
  const login = loginParam?.trim() ? loginParam.trim() : currentUser.login;
  const isSelf = login === currentUser.login;

  const starred = useStarred(login);
  const entries = useMemo(() => flattenPages(starred.data), [starred.data]);

  const renderRepo = useCallback(
    ({ item: repo }: { item: GitHubRepository }) => (
      <RepositoryRow repo={repo} showOwner />
    ),
    [],
  );
  const showRows = !starred.isPending && entries.length > 0;

  return (
    <DetailScaffold
      title="Starred"
      refreshing={starred.isRefetching && !starred.isFetchingNextPage}
      onRefresh={() => void starred.refetch()}
      virtualized
    >
      <VirtualList
        data={showRows ? entries : []}
        renderItem={renderRepo}
        keyExtractor={(repo) => String(repo.id)}
        separatorInset={64}
        groupHeader={isSelf ? undefined : `@${login}`}
        groupMarginTop={18}
        onEndReached={() => loadNextPage(starred)}
        pagination={paginationProps(starred, `${entries.length} starred repositories loaded`)}
        header={isPreview ? <PreviewBanner /> : null}
        empty={
          starred.isPending ? (
            <SkeletonRows count={6} variant="repository" />
          ) : starred.isError && entries.length === 0 ? (
            <ErrorState error={starred.error} onRetry={() => void starred.refetch()} />
          ) : (
            <EmptyState
              title="No starred repositories"
            />
          )
        }
      />
    </DetailScaffold>
  );
}

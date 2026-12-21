import { useCallback, useMemo } from "react";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";

import {
  Avatar, EmptyState, ErrorState, ListRow, PreviewBanner, SkeletonRows,
} from "@/design/components";
import { DetailScaffold } from "@/design/detail";
import { loadNextPage, paginationProps, VirtualList } from "@/design/list";
import type { Organization } from "@/github/types";
import { flattenPages, useOrganizations } from "@/lib/queries";
import { useCurrentUser, useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

export default function Organizations() {
  useThemeScheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ login?: string | string[] }>();
  const currentUser = useCurrentUser();
  const { isPreview } = useSession();
  const loginParam = Array.isArray(params.login) ? params.login[0] : params.login;
  const login = loginParam?.trim() ? loginParam.trim() : currentUser.login;
  const isSelf = login === currentUser.login;

  const organizations = useOrganizations(login);
  const entries = useMemo(() => flattenPages(organizations.data), [organizations.data]);

  const openOrg = useCallback(
    (orgLogin: string) => router.push(`/orgs/${encodeURIComponent(orgLogin)}` as Href),
    [router],
  );
  const renderOrg = useCallback(
    ({ item: org }: { item: Organization }) => (
      <ListRow
        icon={<Avatar uri={org.avatarUrl} login={org.login} size={20} />}
        title={org.login}
        subtitle={org.description ?? undefined}
        chevron
        onPress={() => openOrg(org.login)}
      />
    ),
    [openOrg],
  );
  const showRows = !organizations.isPending && entries.length > 0;

  return (
    <DetailScaffold
      title="Organizations"
      refreshing={organizations.isRefetching && !organizations.isFetchingNextPage}
      onRefresh={() => void organizations.refetch()}
      virtualized
    >
      <VirtualList
        data={showRows ? entries : []}
        renderItem={renderOrg}
        keyExtractor={(org) => String(org.id)}
        separatorInset={48}
        groupHeader={isSelf ? undefined : `@${login}`}
        groupMarginTop={18}
        onEndReached={() => loadNextPage(organizations)}
        pagination={paginationProps(organizations, `${entries.length} organizations loaded`)}
        header={isPreview ? <PreviewBanner /> : null}
        empty={
          organizations.isPending ? (
            <SkeletonRows count={5} variant="person" />
          ) : organizations.isError && entries.length === 0 ? (
            <ErrorState error={organizations.error} onRetry={() => void organizations.refetch()} />
          ) : (
            <EmptyState
              title="No organizations"
            />
          )
        }
      />
    </DetailScaffold>
  );
}

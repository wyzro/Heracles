import { useCallback, useMemo } from "react";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { FileCode2, Plus } from "lucide-react-native";

import {
  EmptyState, ErrorState, IconSquare, ListRow, PreviewBanner,
  SkeletonRows, ToolbarButton,
} from "@/design/components";
import { DetailScaffold } from "@/design/detail";
import { loadNextPage, paginationProps, VirtualList } from "@/design/list";
import { colors } from "@/design/theme";
import { formatRelativeTime } from "@/lib/format";
import type { Gist } from "@/github/types";
import { flattenPages, useGists } from "@/lib/queries";
import { useCurrentUser, useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

export default function Gists() {
  useThemeScheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ login?: string | string[] }>();
  const currentUser = useCurrentUser();
  const { isPreview } = useSession();
  const loginParam = Array.isArray(params.login) ? params.login[0] : params.login;
  const login = loginParam?.trim() ? loginParam.trim() : currentUser.login;
  const isSelf = login === currentUser.login;

  const gists = useGists(login);
  const entries = useMemo(() => flattenPages(gists.data), [gists.data]);

  const openGist = useCallback(
    (id: string) => router.push(`/gists/${encodeURIComponent(id)}` as Href),
    [router],
  );
  const renderGist = useCallback(
    ({ item: gist }: { item: Gist }) => {
      const firstFile = gist.files[0];
      const title = gist.description?.trim() || firstFile?.filename || "Untitled gist";
      const fileLabel = gist.files.length === 1 ? "1 file" : `${gist.files.length} files`;
      return (
        <ListRow
          icon={
            <IconSquare>
              <FileCode2 size={18} color={colors.secondary} />
            </IconSquare>
          }
          title={title}
          subtitle={`${fileLabel} · ${formatRelativeTime(gist.updatedAt)}`}
          value={gist.isPublic ? "Public" : "Secret"}
          chevron
          onPress={() => openGist(gist.id)}
        />
      );
    },
    [openGist],
  );
  const showRows = !gists.isPending && entries.length > 0;

  return (
    <DetailScaffold
      title="Gists"
      toolbar={
        isSelf ? (
          <ToolbarButton label="New gist" onPress={() => router.push("/gists/new" as Href)}>
            <Plus size={20} color={colors.text} />
          </ToolbarButton>
        ) : undefined
      }
      refreshing={gists.isRefetching && !gists.isFetchingNextPage}
      onRefresh={() => void gists.refetch()}
      virtualized
    >
      <VirtualList
        data={showRows ? entries : []}
        renderItem={renderGist}
        keyExtractor={(gist) => gist.id}
        separatorInset={48}
        groupHeader={isSelf ? undefined : `@${login}`}
        groupMarginTop={18}
        onEndReached={() => loadNextPage(gists)}
        pagination={paginationProps(gists, `${entries.length} gists loaded`)}
        header={isPreview ? <PreviewBanner /> : null}
        empty={
          gists.isPending ? (
            <SkeletonRows count={5} variant="row" />
          ) : gists.isError && entries.length === 0 ? (
            <ErrorState error={gists.error} onRetry={() => void gists.refetch()} />
          ) : (
            <EmptyState
              title="No gists"
            />
          )
        }
      />
    </DetailScaffold>
  );
}

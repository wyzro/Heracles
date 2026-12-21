import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { colors, fonts } from "@/design/theme";

import {
  EmptyState, ErrorState, PreviewBanner, ScreenScaffold,
  SearchField, SkeletonRows,
} from "@/design/components";
import { loadNextPage, paginationProps, VirtualList } from "@/design/list";
import { RepositoryRow } from "@/design/rows";
import type { GitHubRepository } from "@/github/types";
import { flattenPages, useOwnRepositories } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

export default function Repositories() {
  useThemeScheme();
  const { isPreview } = useSession();
  const repositories = useOwnRepositories();
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<"recent"|"stars"|"name">("recent");

  const all = useMemo(() => flattenPages(repositories.data), [repositories.data]);
  const visible = useMemo(() => {
    const term = filter.trim().toLowerCase();
    const sorted = [...all].sort((a,b)=> sort==="stars" ? b.stars-a.stars : sort==="name" ? a.name.localeCompare(b.name) : b.updatedAt.localeCompare(a.updatedAt));
    if (!term) return sorted;
    return sorted.filter(
      (repo) =>
        repo.name.toLowerCase().includes(term) ||
        (repo.description ?? "").toLowerCase().includes(term) ||
        (repo.language ?? "").toLowerCase().includes(term),
    );
  }, [all, filter, sort]);

  const renderRepo = useCallback(
    ({ item: repo }: { item: GitHubRepository }) => <RepositoryRow repo={repo} />,
    [],
  );
  const showRows = !repositories.isPending && visible.length > 0;

  return (
    <ScreenScaffold
      title="Repositories"
      refreshing={repositories.isRefetching && !repositories.isFetchingNextPage}
      onRefresh={() => void repositories.refetch()}
      virtualized
    >
      <VirtualList
        data={showRows ? visible : []}
        renderItem={renderRepo}
        keyExtractor={(repo) => String(repo.id)}
        separatorInset={64}
        groupHeader="Your repositories"
        groupMarginTop={18}
        onEndReached={() => loadNextPage(repositories)}
        pagination={paginationProps(repositories, `${all.length} repositories loaded`)}
        header={
          <>
            {isPreview ? <PreviewBanner /> : null}
            <SearchField value={filter} onChangeText={setFilter} placeholder="Filter repositories" />
            <View style={{ height: 12 }} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 2, gap: 8 }}>
              {(["recent","stars","name"] as const).map((value)=>(<Pressable key={value} accessibilityRole="button" accessibilityState={{selected:sort===value}} onPress={()=>setSort(value)} style={{minHeight:36,paddingHorizontal:14,borderRadius:18,alignItems:"center",justifyContent:"center",backgroundColor:sort===value?colors.raisedStrong:colors.panel}}><Text style={{fontFamily:fonts.bodySemi,fontSize:13,color:sort===value?colors.text:colors.muted,textTransform:"capitalize"}}>{value}</Text></Pressable>))}
            </ScrollView>
          </>
        }
        empty={
          repositories.isPending ? (
            <SkeletonRows variant="repository" />
          ) : repositories.isError && all.length === 0 ? (
            <ErrorState error={repositories.error} onRetry={() => void repositories.refetch()} />
          ) : (
            <EmptyState
              title={filter ? "No matches" : "No repositories yet"}
            />
          )
        }
      />
    </ScreenScaffold>
  );
}

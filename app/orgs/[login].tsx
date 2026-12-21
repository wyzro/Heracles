import { useCallback, useMemo } from "react";
import { Linking, Text } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { ExternalLink, UsersRound } from "lucide-react-native";

import {
  Avatar, EmptyState, ErrorState, Group, IconSquare, ListRow,
  PreviewBanner, Separator, SkeletonRows, ToolbarButton,
} from "@/design/components";
import { DetailScaffold } from "@/design/detail";
import { loadNextPage, paginationProps, VirtualList } from "@/design/list";
import { Rise } from "@/design/motion";
import { RepositoryRow } from "@/design/rows";
import { colors, fonts, mono } from "@/design/theme";
import type { GitHubRepository } from "@/github/types";
import { flattenPages, useOrgRepositories, useUser } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

export default function OrganizationDetail() {
  useThemeScheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ login?: string | string[] }>();
  const login = (Array.isArray(params.login) ? params.login[0] : params.login) ?? "";
  const { isPreview } = useSession();
  const org = useUser(login);
  const repositories = useOrgRepositories(login);
  const entries = useMemo(() => flattenPages(repositories.data), [repositories.data]);
  const htmlUrl = `https://github.com/${encodeURIComponent(login)}`;

  const renderRepo = useCallback(
    ({ item: repo }: { item: GitHubRepository }) => <RepositoryRow repo={repo} />,
    [],
  );
  const showRows = !repositories.isPending && entries.length > 0;

  return (
    <DetailScaffold
      title={login}
      toolbar={
        <ToolbarButton
          label={`Open ${login} on GitHub`}
          onPress={() => void Linking.openURL(htmlUrl)}
        >
          <ExternalLink size={17} color={colors.text} />
        </ToolbarButton>
      }
      refreshing={
        (repositories.isRefetching || org.isRefetching) && !repositories.isFetchingNextPage
      }
      onRefresh={() => {
        void repositories.refetch();
        void org.refetch();
      }}
      virtualized
    >
      <VirtualList
        data={showRows ? entries : []}
        renderItem={renderRepo}
        keyExtractor={(repo) => String(repo.id)}
        separatorInset={64}
        groupHeader="Repositories"
        onEndReached={() => loadNextPage(repositories)}
        pagination={paginationProps(repositories, `${entries.length} repositories loaded`)}
        header={
          <>
            {isPreview ? <PreviewBanner /> : null}
            <Rise index={0} style={{ paddingHorizontal: 24, alignItems: "center", marginTop: 6 }}>
              <Avatar uri={org.data?.avatarUrl ?? ""} login={login} size={72} />
              <Text
                style={{
                  marginTop: 14, fontFamily: fonts.bodyBold, fontSize: 24,
                  letterSpacing: -0.4, color: colors.text, textAlign: "center",
                }}
                numberOfLines={2}
              >
                {org.data?.name ?? login}
              </Text>
              <Text style={{ ...mono, marginTop: 4, fontSize: 13.5, color: colors.muted }}>
                @{login}
              </Text>
              {org.data?.bio ? (
                <Text
                  style={{
                    marginTop: 10, fontFamily: fonts.body, fontSize: 14.5,
                    lineHeight: 20, color: colors.secondary, textAlign: "center",
                  }}
                >
                  {org.data.bio}
                </Text>
              ) : null}
            </Rise>
            <Group index={1} style={{ marginTop: 22 }}>
              <ListRow
                icon={
                  <IconSquare>
                    <UsersRound size={18} color={colors.secondary} />
                  </IconSquare>
                }
                title="Profile"
                chevron
                onPress={() => router.push(`/user/${encodeURIComponent(login)}` as Href)}
              />
              <Separator inset={48} />
              <ListRow
                icon={
                  <IconSquare>
                    <ExternalLink size={18} color={colors.secondary} />
                  </IconSquare>
                }
                title="Open on GitHub"
                chevron
                onPress={() => void Linking.openURL(htmlUrl)}
              />
            </Group>
          </>
        }
        empty={
          repositories.isPending ? (
            <SkeletonRows count={5} variant="repository" />
          ) : repositories.isError && entries.length === 0 ? (
            <ErrorState error={repositories.error} onRetry={() => void repositories.refetch()} />
          ) : (
            <EmptyState title="No repositories" />
          )
        }
      />
    </DetailScaffold>
  );
}

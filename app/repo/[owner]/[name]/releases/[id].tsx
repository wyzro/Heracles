import { Linking, Pressable, Text, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { Download, ExternalLink, Package, Tag } from "lucide-react-native";

import {
  Avatar, EmptyState, ErrorState, Group, ListRow, Separator, SkeletonRows, ToolbarButton,
} from "@/design/components";
import { DetailScaffold } from "@/design/detail";
import { Markdown } from "@/design/markdown";
import { colors, fonts, mono, rowSubtitle } from "@/design/theme";
import { formatCount, formatRelativeTime } from "@/lib/format";
import { useLatestRelease, useRelease } from "@/lib/queries";
import {
  RepoCaption, SectionEmpty, firstParam, formatBytes, formatDate, repoBase,
} from "@/design/repo-shared";
import { useThemeScheme } from "@/lib/theme";

export default function ReleaseDetailScreen() {
  useThemeScheme();
  const params = useLocalSearchParams<{
    owner?: string | string[];
    name?: string | string[];
    id?: string | string[];
  }>();
  const owner = firstParam(params.owner);
  const name = firstParam(params.name);
  const id = Number(firstParam(params.id));
  const router = useRouter();

  const releaseQuery = useRelease(owner, name, id);
  const latestQuery = useLatestRelease(owner, name);
  const release = releaseQuery.data;
  const isLatest = release !== undefined && latestQuery.data?.id === release.id;

  const title = release ? (release.name.trim() || release.tag) : "Release";
  const flags = release
    ? [
        isLatest ? "Latest" : null,
        release.prerelease ? "Pre-release" : null,
        release.draft ? "Draft" : null,
      ].filter(Boolean).join(" · ")
    : "";
  const when = release?.publishedAt ?? release?.createdAt;

  return (
    <DetailScaffold
      title={title}
      toolbar={release ? (
        <ToolbarButton
          label="Open release on GitHub"
          onPress={() => void Linking.openURL(release.htmlUrl)}
        >
          <ExternalLink size={20} color={colors.text} />
        </ToolbarButton>
      ) : undefined}
      refreshing={releaseQuery.isRefetching}
      onRefresh={() => {
        void releaseQuery.refetch();
        void latestQuery.refetch();
      }}
    >
      <RepoCaption owner={owner} name={name} suffix="release" />

      {!Number.isFinite(id) || id === 0 ? (
        <EmptyState title="Release not found" body="Check the release link." />
      ) : releaseQuery.isPending ? (
        <SkeletonRows count={5} variant="row" />
      ) : releaseQuery.isError || !release ? (
        <ErrorState
          error={releaseQuery.error}
          onRetry={() => void releaseQuery.refetch()}
          context="repository"
        />
      ) : (
        <>
          <Group index={0} style={{ marginTop: 16 }}>
            <View style={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 14 }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Tag size={20} color={colors.secondary} />
                <Text style={{ ...mono, marginLeft: 12, fontSize: 14, color: colors.text }} numberOfLines={1}>
                  {release.tag}
                </Text>
                {flags ? (
                  <View style={{ marginLeft: 12, flexDirection: "row", alignItems: "center" }}>
                    {isLatest ? (
                      <View style={{
                        width: 6, height: 6, borderRadius: 3,
                        backgroundColor: colors.whisper, marginRight: 7,
                      }} />
                    ) : null}
                    <Text style={{ fontFamily: fonts.bodySemi, fontSize: 12.5, color: colors.secondary }}>
                      {flags}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={{
                marginTop: 14, fontFamily: fonts.bodyBold, fontSize: 22,
                lineHeight: 27, letterSpacing: -0.3, color: colors.text,
              }}>
                {title}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open profile of ${release.authorLogin}`}
                onPress={() => router.push(`/user/${encodeURIComponent(release.authorLogin)}` as Href)}
                style={({ pressed }) => ({
                  marginTop: 12, minHeight: 44, flexDirection: "row",
                  alignItems: "center", opacity: pressed ? 0.55 : 1,
                })}
              >
                <Avatar uri={release.authorAvatarUrl} login={release.authorLogin} size={28} />
                <Text style={{ ...mono, marginLeft: 10, fontSize: 13, color: colors.secondary }} numberOfLines={1}>
                  @{release.authorLogin}
                </Text>
                {when ? (
                  <Text style={{ marginLeft: 8, fontFamily: fonts.body, fontSize: 13.5, color: colors.muted }}>
                    {formatDate(when)} · {formatRelativeTime(when)}
                  </Text>
                ) : null}
              </Pressable>
            </View>
          </Group>

          <Group index={1} header="Notes">
            {release.body?.trim() ? (
              <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
                <Markdown source={release.body.trim()} />
              </View>
            ) : (
              <SectionEmpty text="No release notes." />
            )}
          </Group>

          <Group index={2} header="Assets">
            {release.assets.length === 0 ? (
              <SectionEmpty text="No assets attached." />
            ) : (
              release.assets.map((asset, index) => (
                <View key={`${asset.name}-${index}`}>
                  {index > 0 ? <Separator inset={48} /> : null}
                  <ListRow
                    icon={<Package size={20} color={colors.secondary} />}
                    title={asset.name}
                    subtitle={`${formatBytes(asset.size)} · ${formatCount(asset.downloads)} downloads`}
                    trailing={<Download size={20} color={colors.muted} />}
                    accessibilityLabel={`Download ${asset.name}, ${formatBytes(asset.size)}`}
                    onPress={() => void Linking.openURL(asset.downloadUrl ?? release.htmlUrl)}
                  />
                </View>
              ))
            )}
          </Group>

          <Group index={3}>
            <ListRow
              icon={<ExternalLink size={20} color={colors.secondary} />}
              title="Open on GitHub"
              chevron
              accessibilityLabel={`Open release ${release.tag} on GitHub`}
              onPress={() => void Linking.openURL(release.htmlUrl)}
            />
            <Separator inset={48} />
            <ListRow
              icon={<Tag size={20} color={colors.secondary} />}
              title="Compare with default branch"
              subtitle={release.tag}
              chevron
              accessibilityLabel={`Compare ${release.tag} with the default branch`}
              onPress={() => router.push(
                `${repoBase(owner, name)}/compare?base=${encodeURIComponent(release.tag)}` as Href,
              )}
            />
          </Group>

          <Text style={[rowSubtitle, { color: colors.muted }, { marginTop: 18, paddingHorizontal: 20, fontSize: 12.5 }]}>
            Source archives are on GitHub.
          </Text>
        </>
      )}
    </DetailScaffold>
  );
}

import { useEffect, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, Share, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  Archive, BookOpen, ChevronRight, CircleDot, Clock, CodeXml, ExternalLink,
  GitBranch, GitCommitHorizontal, GitPullRequest, Globe, HardDrive, Link2,
  Lock, MessagesSquare, Package, Play, Scale, Share as ShareIcon, Star, Tag, Users, ChartColumn,
} from "lucide-react-native";

import {
  Avatar, Badge, Banner, ButtonStatusIcon, EmptyState, ErrorState, Group, IconSquare, ListRow,
  PreviewBanner, Separator, SkeletonRows, SkeletonStatStrip, ToolbarButton,
} from "@/design/components";
import { Burst, DisclosureChevron, Expandable, PressableScale, ProportionBar, Rise, Shimmer } from "@/design/motion";
import { DetailScaffold, MonoText, StatGroup, haptic } from "@/design/detail";
import { Markdown } from "@/design/markdown";
import { firstParam, formatDate } from "@/design/repo-shared";
import { colors, fonts, mono, rowSubtitle, rowTitle } from "@/design/theme";
import { formatCount, formatRelativeTime, languageColor } from "@/lib/format";
import {
  useIsStarred, useLanguages, useReadme, useRepository, useStarMutation,
} from "@/lib/queries";
import { useSession } from "@/lib/session";
import { GitHubApiError } from "@/github/errors";
import { useThemeScheme } from "@/lib/theme";

function formatSizeKb(kb: number): string {
  if (kb < 1024) return `${kb.toLocaleString("en-US")} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

function SkeletonBar({ width, height = 12, marginTop = 0 }: { width: string; height?: number; marginTop?: number }) {
  return <Shimmer width={width as `${number}%`} height={height} radius={6} style={{ marginTop }} />;
}

export default function RepositoryDetailScreen() {
  useThemeScheme();
  const params = useLocalSearchParams<{ owner?: string | string[]; name?: string | string[] }>();
  const owner = firstParam(params.owner);
  const name = firstParam(params.name);
  const router = useRouter();
  const { isPreview } = useSession();

  const repository = useRepository(owner, name);
  const starred = useIsStarred(owner, name);
  const starMutation = useStarMutation(owner, name);
  const readme = useReadme(owner, name);
  const languages = useLanguages(owner, name);

  const repo = repository.data;
  const [starOverride, setStarOverride] = useState<boolean | null>(null);
  const [starError, setStarError] = useState<string | null>(null);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [aboutExpanded, setAboutExpanded] = useState(false);
  const isStarred = starOverride ?? starred.data ?? false;

  // Baseline star state, so the displayed count can move with the
  // optimistic toggle before the repository itself refetches.
  const baselineStarred = useRef<boolean | null>(null);
  useEffect(() => {
    if (baselineStarred.current === null && starred.data !== undefined) {
      baselineStarred.current = starred.data;
    }
  }, [starred.data]);
  const starDelta = baselineStarred.current === null || baselineStarred.current === isStarred
    ? 0
    : isStarred ? 1 : -1;

  const base = `/repo/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
  const refreshing = repository.isRefetching || readme.isRefetching || languages.isRefetching;

  function refresh() {
    void repository.refetch();
    void starred.refetch();
    void readme.refetch();
    void languages.refetch();
  }

  function toggleStar() {
    if (starMutation.isPending) return;
    const next = !isStarred;
    haptic();
    setStarError(null);
    setStarOverride(next);
    starMutation.mutate(next, {
      onSuccess: () => setStarOverride(null),
      onError: (error) => {
        setStarOverride(null);
        const kind = error instanceof GitHubApiError ? error.detail.kind : null;
        setStarError(
          kind === "forbidden" || kind === "not-found"
            ? "Star not saved. Your token needs Starring read and write, and access to this repository."
            : kind === "unauthorized"
              ? "Star not saved. GitHub rejected the token. Check it in Settings."
              : "Star not saved. Check your connection and try again.",
        );
      },
    });
  }

  function share() {
    if (!repo) return;
    void Share.share({
      title: repo.fullName,
      message: `${repo.fullName}\n${repo.htmlUrl}`,
      url: repo.htmlUrl,
    }).catch(() => undefined);
  }

  const toolbar = repo ? (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <ToolbarButton label={`Share ${repo.fullName}`} onPress={share}>
        <ShareIcon size={17} color={colors.text} />
      </ToolbarButton>
      <View style={{ width: 8 }} />
      <ToolbarButton
        label={`Open ${repo.fullName} on GitHub`}
        onPress={() => void Linking.openURL(repo.htmlUrl)}
      >
        <ExternalLink size={17} color={colors.text} />
      </ToolbarButton>
    </View>
  ) : undefined;

  if (repository.isPending) {
    return (
      <DetailScaffold title={name || "Repository"} fragment="The work, inspected.">
        {isPreview ? <PreviewBanner /> : null}
        <View accessibilityLabel="Loading repository" style={{ marginHorizontal: 20, minHeight: 56, flexDirection: "row", alignItems: "center" }}>
          <Shimmer width={36} height={36} radius={18} />
          <Shimmer width="38%" height={15} radius={6} style={{ marginLeft: 12 }} />
        </View>
        <View style={{ marginTop: 20 }}>
          <SkeletonStatStrip cells={4} />
        </View>
        <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
          <Shimmer width="100%" height={52} radius={999} />
        </View>
        <SkeletonRows count={5} variant="row" />
      </DetailScaffold>
    );
  }

  if (repository.isError || !repo) {
    return (
      <DetailScaffold
        title={name || "Repository"}
        fragment="The work, inspected."
        refreshing={refreshing}
        onRefresh={refresh}
      >
        {isPreview ? <PreviewBanner /> : null}
        <ErrorState
          error={repository.error}
          onRetry={() => void repository.refetch()}
          context="repository"
          onOpenExternal={() => void Linking.openURL(
            `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`,
          )}
        />
      </DetailScaffold>
    );
  }

  const languageSlices = languages.data ?? [];

  return (
    <DetailScaffold
      title={repo.name}
      fragment="The work, inspected."
      toolbar={toolbar}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {isPreview ? <PreviewBanner /> : null}

      {/* Owner */}
      <Rise index={0}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`Open ${repo.ownerLogin} profile`}
        onPress={() => router.push(`/user/${encodeURIComponent(repo.ownerLogin)}`)}
        android_ripple={{ color: colors.glassPressed }}
        style={{
          minHeight: 56, marginHorizontal: 16, paddingHorizontal: 4, paddingVertical: 6, borderRadius: 20,
          flexDirection: "row", alignItems: "center",
        }}
      >
        <Avatar uri={repo.ownerAvatarUrl} login={repo.ownerLogin} size={36} />
        <View style={{ flex: 1, minWidth: 0, marginLeft: 12, paddingRight: 8 }}>
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15.5, color: colors.text }} numberOfLines={1}>
            {repo.ownerLogin}
          </Text>
          <Text style={{ ...mono, marginTop: 1, fontSize: 12.5, color: colors.muted }} numberOfLines={1}>
            {repo.fullName}
          </Text>
        </View>
        {repo.archived ? (
          <View style={{ marginRight: 4, flexShrink: 0 }}><Badge label="Archived" tone="danger" /></View>
        ) : repo.isPrivate ? (
          <View style={{ marginRight: 4, flexShrink: 0 }}><Badge label="Private" tone="danger" /></View>
        ) : repo.isFork ? (
          <View style={{ marginRight: 4, flexShrink: 0 }}><Badge label="Fork" /></View>
        ) : null}
        <View style={{ width: 24, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <ChevronRight size={17} color={colors.faint} />
        </View>
      </Pressable>
      </Rise>

      {repo.description ? (
        <Rise index={1} style={{ paddingHorizontal: 20, marginTop: 10 }}>
          <Text
            numberOfLines={descriptionExpanded ? undefined : 3}
            style={{
              fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: colors.secondary,
            }}
          >
            {repo.description}
          </Text>
          {repo.description.length > 140 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={descriptionExpanded ? "Show less description" : "Read more description"}
              accessibilityState={{ expanded: descriptionExpanded }}
              onPress={() => setDescriptionExpanded((value) => !value)}
              style={({ pressed }) => ({
                minHeight: 44, alignSelf: "flex-start", justifyContent: "center",
                opacity: pressed ? 0.55 : 1,
              })}
            >
              <Text style={{ fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accentText }}>
                {descriptionExpanded ? "Show less" : "Read more"}
              </Text>
            </Pressable>
          ) : null}
        </Rise>
      ) : null}

      {repo.topics.length > 0 ? (
        <Rise index={2} style={{ marginTop: 12 }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            accessibilityLabel={`Topics: ${repo.topics.join(", ")}`}
            contentContainerStyle={{ paddingHorizontal: 20, paddingRight: 12 }}
          >
            {repo.topics.map((topic, topicIndex) => (
              <Text key={topic} style={{ ...mono, fontSize: 12, color: colors.muted }}>
                {topicIndex > 0 ? "  \u00b7  " : ""}{topic}
              </Text>
            ))}
          </ScrollView>
        </Rise>
      ) : null}

      {/* Stats and star */}
      <View style={{ marginTop: 20 }}>
        <StatGroup index={3}
          stats={[
            { label: "Stars", value: Math.max(0, repo.stars + starDelta), accent: isStarred },
            { label: "Forks", value: repo.forks },
            { label: "Watchers", value: repo.watchers },
            { label: "Issues", value: repo.openIssues },
          ]}
        />
      </View>

      <Rise index={4} style={{ paddingHorizontal: 16, marginTop: 14 }}>
        <PressableScale
          accessibilityLabel={isStarred ? `Unstar ${repo.fullName}` : `Star ${repo.fullName}`}
          accessibilityState={{ selected: isStarred, busy: starMutation.isPending, disabled: starMutation.isPending }}
          disabled={starMutation.isPending}
          onPress={toggleStar}
          hapticOnPress
          containerStyle={{ alignSelf: "stretch" }}
          style={{
            minHeight: 52, borderRadius: 999, paddingHorizontal: 20,
            flexDirection: "row", alignItems: "center", justifyContent: "center",
            backgroundColor: isStarred ? colors.wash : colors.accent,
            borderWidth: 1,
            borderColor: isStarred ? colors.glassBorder : colors.accentBorder,
          }}
        >
          <View style={{ width: 18, height: 18, alignItems: "center", justifyContent: "center" }}>
            {starMutation.isPending ? (
              <ButtonStatusIcon
                loading
                size={18}
                color={isStarred ? colors.text : colors.onAccent}
              />
            ) : (
              <Burst active={isStarred}>
                <Star
                  size={18}
                  color={isStarred ? colors.bronze : colors.onAccent}
                  fill={isStarred ? colors.bronze : "transparent"}
                />
              </Burst>
            )}
          </View>
          <Text
            style={{
              marginLeft: 9, fontFamily: fonts.bodySemi, fontSize: 16, letterSpacing: -0.2,
              color: isStarred ? colors.text : colors.onAccent,
            }}
          >
            {isStarred ? "Starred" : "Star"}
          </Text>
        </PressableScale>
      </Rise>
      <View style={{ marginTop: starError ? 14 : 0 }}>
        <Banner tone="error" message={starError} onDismiss={() => setStarError(null)} />
      </View>

      {repo.archived ? (
        <Group index={10} style={{ marginTop: 18 }}>
          <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 14, minHeight: 56 }}>
            <IconSquare tint={colors.dangerSoft} size={34}>
              <Archive size={16} color={colors.danger} />
            </IconSquare>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={rowTitle}>Archived</Text>
              <Text style={[rowSubtitle, { marginTop: 2 }]}>
                Read only.
              </Text>
            </View>
          </View>
        </Group>
      ) : null}

      {/* About */}
      <Group index={6} header="About">
        <ListRow
          icon={(
            <IconSquare tint={repo.isPrivate ? colors.dangerSoft : colors.wash}>
              {repo.isPrivate
                ? <Lock size={15} color={colors.danger} />
                : <Globe size={15} color={colors.secondary} />}
            </IconSquare>
          )}
          title={repo.isPrivate ? "Private" : "Public"}
          accessibilityLabel={`Visibility: ${repo.isPrivate ? "Private" : "Public"}`}
        />
        <Separator inset={58} />
        <ListRow
          icon={(
            <IconSquare tint={colors.wash}>
              <View
                style={{
                  width: 11, height: 11, borderRadius: 6,
                  backgroundColor: languageColor(repo.language),
                }}
              />
            </IconSquare>
          )}
          title={repo.language ?? "No language"}
          accessibilityLabel={`Language: ${repo.language ?? "none"}`}
        />
        <Separator inset={58} />
        <ListRow
          icon={(
            <IconSquare tint={colors.washStrong}>
              <Scale size={15} color={colors.bronze} />
            </IconSquare>
          )}
          title={repo.license ?? "No license"}
          accessibilityLabel={`License: ${repo.license ?? "none"}`}
        />
        <Separator inset={58} />
        <ListRow
          icon={(
            <IconSquare tint={colors.accentSoft}>
              <GitBranch size={15} color={colors.accentText} />
            </IconSquare>
          )}
          title={repo.defaultBranch}
          accessibilityLabel={`Default branch: ${repo.defaultBranch}`}
        />
        {repo.homepage ? (
          <>
            <Separator inset={58} />
            <ListRow
              icon={(
                <IconSquare tint={colors.wash}>
                  <Link2 size={15} color={colors.secondary} />
                </IconSquare>
              )}
              title={repo.homepage.replace(/^https?:\/\//, "")}
              trailing={<ExternalLink size={15} color={colors.faint} />}
              accessibilityLabel={`Open homepage ${repo.homepage}`}
              onPress={() => void Linking.openURL(
                /^https?:\/\//i.test(repo.homepage ?? "")
                  ? (repo.homepage ?? "")
                  : `https://${repo.homepage ?? ""}`,
              )}
            />
          </>
        ) : null}
        <Separator inset={58} />
        <ListRow
          title="Details"
          trailing={(
            <DisclosureChevron expanded={aboutExpanded}>
              <ChevronRight size={17} color={colors.faint} />
            </DisclosureChevron>
          )}
          accessibilityLabel={aboutExpanded ? "Hide more details" : "Show more details"}
          onPress={() => setAboutExpanded((value) => !value)}
        />
        <Expandable expanded={aboutExpanded}>
          <Separator inset={58} />
          <ListRow
            icon={(
              <IconSquare tint={colors.wash}>
                <HardDrive size={15} color={colors.secondary} />
              </IconSquare>
            )}
            title={formatSizeKb(repo.sizeKb)}
            subtitle={formatDate(repo.createdAt)}
            accessibilityLabel={`Size ${formatSizeKb(repo.sizeKb)}, created ${formatDate(repo.createdAt)}`}
          />
          <Separator inset={58} />
          <ListRow
            icon={(
              <IconSquare tint={colors.wash}>
                <Clock size={15} color={colors.secondary} />
              </IconSquare>
            )}
            title={formatRelativeTime(repo.pushedAt)}
            accessibilityLabel={`Last push ${formatRelativeTime(repo.pushedAt)}`}
          />
        </Expandable>
      </Group>

      <Group index={7}>
        {[
          { key: "code", icon: <CodeXml size={20} color={colors.secondary} />, title: "Code", href: `${base}/files` },
          { key: "issues", icon: <CircleDot size={20} color={colors.secondary} />, title: "Issues", value: formatCount(repo.openIssues), href: `${base}/issues` },
          { key: "pulls", icon: <GitPullRequest size={20} color={colors.secondary} />, title: "Pull requests", href: `${base}/pulls` },
          { key: "actions", icon: <Play size={20} color={colors.secondary} />, title: "Actions", href: `${base}/actions` },
          { key: "discussions", icon: <MessagesSquare size={20} color={colors.secondary} />, title: "Discussions", href: `${base}/discussions` },
          { key: "releases", icon: <Package size={20} color={colors.secondary} />, title: "Releases", href: `${base}/releases` },
          { key: "tags", icon: <Tag size={20} color={colors.secondary} />, title: "Tags", href: `${base}/tags` },
          { key: "branches", icon: <GitBranch size={20} color={colors.secondary} />, title: "Branches", value: repo.defaultBranch, href: `${base}/branches` },
          { key: "commits", icon: <GitCommitHorizontal size={20} color={colors.secondary} />, title: "Commits", href: `${base}/commits` },
          { key: "contributors", icon: <Users size={20} color={colors.secondary} />, title: "Contributors", href: `${base}/contributors` },
          { key: "audience", icon: <Star size={20} color={colors.secondary} />, title: "Stars, forks, watchers", href: `${base}/audience` },
          { key: "insights", icon: <ChartColumn size={20} color={colors.secondary} />, title: "Insights", href: `${base}/insights` },
        ].map((row, index) => (
          <View key={row.key}>
            {index > 0 ? <Separator inset={48} /> : null}
            <ListRow icon={row.icon} title={row.title} value={row.value} chevron
              accessibilityLabel={`Open ${row.title}`} onPress={() => router.push(row.href)} />
          </View>
        ))}
      </Group>

      {/* README */}
      <Group index={8} header="README">
        {readme.isPending ? (
          <View accessibilityLabel="Loading README" style={{ padding: 18 }}>
            <SkeletonBar width="46%" height={22} />
            <SkeletonBar width="92%" marginTop={16} />
            <SkeletonBar width="84%" marginTop={10} />
            <SkeletonBar width="64%" marginTop={10} />
            <SkeletonBar width="38%" height={16} marginTop={22} />
            <SkeletonBar width="88%" marginTop={14} />
            <SkeletonBar width="76%" marginTop={10} />
          </View>
        ) : readme.isError ? (
          <View style={{ padding: 18 }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <IconSquare tint={colors.dangerSoft} size={34}>
                <BookOpen size={16} color={colors.danger} />
              </IconSquare>
              <Text style={[rowTitle, { marginLeft: 12, flex: 1 }]}>README could not load</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry loading README"
              onPress={() => void readme.refetch()}
              style={({ pressed }) => ({
                marginTop: 14, alignSelf: "flex-start", minHeight: 44, paddingHorizontal: 20,
                borderRadius: 14, alignItems: "center", justifyContent: "center",
                backgroundColor: pressed ? colors.accentPressed : colors.accent,
                transform: [{ scale: pressed ? 0.97 : 1 }],
              })}
            >
              <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.onAccent }}>
                Retry
              </Text>
            </Pressable>
          </View>
        ) : readme.data ? (
          <View style={{ paddingHorizontal: 18, paddingVertical: 14 }}>
            <Markdown source={readme.data} />
          </View>
        ) : (
          <View style={{ paddingHorizontal: 18, paddingVertical: 8 }}>
            <EmptyState
              title="No README"
              body=""
            />
          </View>
        )}
      </Group>

      {/* Inspection */}
      <Group index={5} header="Languages">
        <View style={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={rowTitle}>Breakdown</Text>
            {languageSlices.length > 0 ? (
              <MonoText size={12}>{languageSlices.length}</MonoText>
            ) : null}
          </View>
          {languages.isPending ? (
            <View accessibilityLabel="Loading languages" style={{ marginTop: 14 }}>
              <SkeletonBar width="100%" height={10} />
              <SkeletonBar width="58%" marginTop={14} />
            </View>
          ) : languages.isError ? (
            <View style={{ marginTop: 10, flexDirection: "row", alignItems: "center" }}>
              <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 14, color: colors.muted }}>
                Could not load.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Retry loading languages"
                onPress={() => void languages.refetch()}
                style={({ pressed }) => ({
                  minHeight: 44, paddingHorizontal: 14, justifyContent: "center",
                  opacity: pressed ? 0.55 : 1,
                })}
              >
                <Text style={{ fontFamily: fonts.bodySemi, fontSize: 14.5, color: colors.accentText }}>
                  Retry
                </Text>
              </Pressable>
            </View>
          ) : languageSlices.length === 0 ? (
            <Text style={{ marginTop: 8, fontFamily: fonts.body, fontSize: 14, color: colors.muted }}>
              No language data.
            </Text>
          ) : (
            <>
              <View style={{ marginTop: 14 }}>
                <ProportionBar
                  segments={languageSlices.map((slice) => ({
                    percent: slice.percent,
                    color: languageColor(slice.name),
                    label: slice.name,
                  }))}
                />
              </View>
              <View style={{ marginTop: 14, flexDirection: "row", flexWrap: "wrap" }}>
                {languageSlices.map((slice) => (
                  <View key={slice.name}                    style={{
                      width: "50%", flexDirection: "row", alignItems: "center",
                      paddingRight: 12, marginBottom: 9,
                    }}>
                    <View
                      style={{
                        width: 9, height: 9, borderRadius: 5,
                        backgroundColor: languageColor(slice.name),
                      }}
                    />
                    <Text
                      style={{
                        flex: 1, marginLeft: 8, fontFamily: fonts.bodyMedium,
                        fontSize: 13.5, color: colors.secondary,
                      }}
                      numberOfLines={1}
                    >
                      {slice.name}
                    </Text>
                    <Text style={{ ...mono, fontSize: 12, color: colors.muted }}>
                      {slice.percent.toFixed(1)}%
                    </Text>
                  </View>
                ))}
              </View>
            </>
          )}
        </View>
      </Group>
    </DetailScaffold>
  );
}

import { memo, useCallback, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import {
  ChevronRight, CircleCheck, ExternalLink, MessageCircle, MessagesSquare,
} from "lucide-react-native";

import {
  Avatar, EmptyState, Group, ListRow, Separator, SkeletonRows, ToolbarButton,
} from "@/design/components";
import { DisclosureChevron, Expandable } from "@/design/motion";
import { DetailScaffold } from "@/design/detail";
import { VirtualList } from "@/design/list";
import { Markdown } from "@/design/markdown";
import { colors, fonts, mono, rowSubtitle, rowTitle } from "@/design/theme";
import { describeError } from "@/github/errors";
import type { Discussion } from "@/github/types";
import { formatCount, formatRelativeTime } from "@/lib/format";
import { useDiscussions } from "@/lib/queries";
import { RepoCaption, firstParam, githubRepoUrl } from "@/design/repo-shared";
import { useThemeScheme } from "@/lib/theme";

const DiscussionRow = memo(function DiscussionRow({
  discussion, expanded, onToggle,
}: {
  discussion: Discussion;
  expanded: boolean;
  onToggle: (id: string) => void;
}) {
  useThemeScheme();
  const router = useRouter();
  const meta = [
    discussion.category || null,
    discussion.answered ? "Answered" : null,
    `#${discussion.number}`,
    formatRelativeTime(discussion.updatedAt),
  ].filter(Boolean).join(" · ");

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${discussion.title}, ${discussion.comments} comments. ${expanded ? "Hide" : "Show"} discussion`}
        accessibilityState={{ expanded }}
        onPress={() => onToggle(discussion.id)}
        style={({ pressed }) => ({
          backgroundColor: pressed ? colors.glassPressed : "transparent",
        })}
      >
        <View style={{
          minHeight: 60, flexDirection: "row", alignItems: "center",
          paddingHorizontal: 16, paddingVertical: 11,
        }}>
          {discussion.answered
            ? <CircleCheck size={20} color={colors.text} />
            : <MessagesSquare size={20} color={colors.secondary} />}
          <View style={{ flex: 1, marginLeft: 12, paddingRight: 10 }}>
            <Text style={rowTitle} numberOfLines={2}>{discussion.title}</Text>
            <Text style={[rowSubtitle, { marginTop: 3 }]} numberOfLines={1}>{meta}</Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", flexShrink: 0 }}>
            <MessageCircle size={16} color={colors.muted} />
            <Text style={{ ...mono, marginLeft: 5, fontSize: 12.5, color: colors.muted }}>
              {formatCount(discussion.comments)}
            </Text>
          </View>
          <View style={{ marginLeft: 8 }}>
            <DisclosureChevron expanded={expanded}>
              <ChevronRight size={17} color={colors.faint} />
            </DisclosureChevron>
          </View>
        </View>
      </Pressable>
      <Expandable expanded={expanded}>
        <View style={{ paddingLeft: 48, paddingRight: 16, paddingBottom: 12 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open profile of ${discussion.authorLogin}`}
            onPress={() => router.push(`/user/${encodeURIComponent(discussion.authorLogin)}` as Href)}
            style={({ pressed }) => ({
              minHeight: 44, flexDirection: "row", alignItems: "center",
              opacity: pressed ? 0.55 : 1,
            })}
          >
            <Avatar uri={discussion.authorAvatarUrl} login={discussion.authorLogin} size={26} />
            <Text style={{ ...mono, marginLeft: 10, fontSize: 13, color: colors.secondary }} numberOfLines={1}>
              @{discussion.authorLogin}
            </Text>
            <Text style={{ marginLeft: 8, fontFamily: fonts.body, fontSize: 13, color: colors.muted }}>
              {formatRelativeTime(discussion.createdAt)}
            </Text>
          </Pressable>
          {discussion.body.trim() ? (
            <Markdown source={discussion.body.trim()} />
          ) : (
            <Text style={{ fontFamily: fonts.body, fontSize: 14.5, color: colors.muted, paddingVertical: 6 }}>
              No body text.
            </Text>
          )}
          <View style={{ marginTop: 8, flexDirection: "row", alignItems: "center" }}>
            <MessageCircle size={18} color={colors.muted} />
            <Text style={{ marginLeft: 8, fontFamily: fonts.body, fontSize: 14, color: colors.muted }}>
              {formatCount(discussion.comments)} {discussion.comments === 1 ? "comment" : "comments"}
            </Text>
            <View style={{ flex: 1 }} />
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`Open discussion ${discussion.number} on GitHub`}
              onPress={() => void Linking.openURL(discussion.url)}
              style={({ pressed }) => ({
                minHeight: 44, paddingHorizontal: 10, flexDirection: "row",
                alignItems: "center", opacity: pressed ? 0.55 : 1,
              })}
            >
              <ExternalLink size={18} color={colors.secondary} />
              <Text style={{ marginLeft: 8, fontFamily: fonts.bodySemi, fontSize: 14.5, color: colors.text }}>
                GitHub
              </Text>
            </Pressable>
          </View>
        </View>
      </Expandable>
    </View>
  );
});

export default function DiscussionsScreen() {
  useThemeScheme();
  const params = useLocalSearchParams<{ owner?: string | string[]; name?: string | string[] }>();
  const owner = firstParam(params.owner);
  const name = firstParam(params.name);

  const discussionsQuery = useDiscussions(owner, name);
  const discussions = discussionsQuery.data ?? [];
  // Expansion lives in the screen so recycled rows keep their state
  // by discussion id while scrolling.
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const toggleDiscussion = useCallback((id: string) => {
    setExpandedId((current) => (current === id ? null : id));
  }, []);
  const renderDiscussion = useCallback(
    ({ item: discussion }: { item: Discussion }) => (
      <DiscussionRow
        discussion={discussion}
        expanded={expandedId === discussion.id}
        onToggle={toggleDiscussion}
      />
    ),
    [expandedId, toggleDiscussion],
  );
  const showRows = !discussionsQuery.isPending && discussions.length > 0;

  return (
    <DetailScaffold
      title="Discussions"
      toolbar={(
        <ToolbarButton
          label="Open discussions on GitHub"
          onPress={() => void Linking.openURL(githubRepoUrl(owner, name, "/discussions"))}
        >
          <ExternalLink size={20} color={colors.text} />
        </ToolbarButton>
      )}
      refreshing={discussionsQuery.isRefetching}
      onRefresh={() => void discussionsQuery.refetch()}
      virtualized
    >
      <VirtualList
        data={showRows ? discussions : []}
        renderItem={renderDiscussion}
        keyExtractor={(discussion) => discussion.id}
        separatorInset={48}
        groupHeader="Discussions"
        groupMarginTop={16}
        extraData={expandedId}
        header={<RepoCaption owner={owner} name={name} />}
        empty={
          discussionsQuery.isPending ? (
            <SkeletonRows count={5} variant="row" />
          ) : discussionsQuery.isError && discussions.length === 0 ? (
            <Group index={0} style={{ marginTop: 16 }}>
              <View style={{ paddingHorizontal: 16, paddingVertical: 14 }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <MessagesSquare size={20} color={colors.secondary} />
                  <Text style={{
                    marginLeft: 12, flex: 1, fontFamily: fonts.bodySemi,
                    fontSize: 15.5, color: colors.text,
                  }}>
                    Discussions unavailable
                  </Text>
                </View>
                <Text style={{
                  marginTop: 8, marginLeft: 32, fontFamily: fonts.body,
                  fontSize: 14, lineHeight: 20, color: colors.muted,
                }}>
                  {describeError(discussionsQuery.error).body} Discussions load through the
                  GitHub GraphQL API, so this can also mean discussions are disabled for
                  this repository or the token cannot read them.
                </Text>
              </View>
              <Separator inset={48} />
              <ListRow
                icon={<MessagesSquare size={20} color={colors.secondary} />}
                title="Retry"
                chevron
                accessibilityLabel="Retry loading discussions"
                onPress={() => void discussionsQuery.refetch()}
              />
              <Separator inset={48} />
              <ListRow
                icon={<ExternalLink size={20} color={colors.secondary} />}
                title="Open on GitHub"
                chevron
                accessibilityLabel="Open discussions on GitHub"
                onPress={() => void Linking.openURL(githubRepoUrl(owner, name, "/discussions"))}
              />
            </Group>
          ) : (
            <EmptyState title="No discussions" />
          )
        }
      />
    </DetailScaffold>
  );
}

import { memo, useState, type ReactNode } from "react";
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Platform,
  Pressable, Text, TextInput, View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ArrowUp, ArrowUpRight, ChevronRight, CircleCheck, CircleDot, Eye, Heart,
  MessageCircle, Milestone, Rocket, RotateCcw, Tag, ThumbsUp, TriangleAlert,
  UserCheck,
} from "lucide-react-native";

import {
  Avatar, ButtonStatusIcon, EmptyState, ErrorState, GlassSurface, Group, PreviewBanner,
  Separator, SkeletonRows, ToolbarButton,
} from "@/design/components";
import { DetailScaffold, LoadMoreFooter, MonoText, haptic } from "@/design/detail";
import { paginationProps } from "@/design/list";
import { Markdown } from "@/design/markdown";
import { firstParam } from "@/design/repo-shared";
import { issueStatePresentation } from "@/design/semantic";
import { colors, fonts, mono } from "@/design/theme";
import { describeError, GitHubApiError } from "@/github/errors";
import { addReaction } from "@/github/api";
import type { IssueComment, Milestone as MilestoneInfo, ReactionSummary } from "@/github/types";
import { formatRelativeTime } from "@/lib/format";
import {
  flattenPages, useAddComment, useIssue, useIssueComments, useSetIssueState,
} from "@/lib/queries";
import { useCurrentUser, useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

function StateText({ state }: { state: "open" | "closed" }) {
  const open = state === "open";
  const color = issueStatePresentation(state).color;
  return (
    <View
      accessibilityLabel={open ? "Open issue" : "Closed issue"}
      style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
    >
      {open ? <CircleDot size={15} color={color} /> : <CircleCheck size={15} color={color} />}
      <Text style={{ fontFamily: fonts.bodySemi, fontSize: 13, color }}>
        {open ? "Open" : "Closed"}
      </Text>
    </View>
  );
}

function AuthorRow({
  login, avatarUrl, caption, onPress,
}: {
  login: string;
  avatarUrl: string;
  caption: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`View ${login} profile`}
      accessibilityHint="Opens the author profile"
      onPress={onPress}
      style={({ pressed }) => ({ backgroundColor: pressed ? colors.glassPressed : "transparent" })}
    >
      <View
        style={{
          minHeight: 64, flexDirection: "row", alignItems: "center",
          paddingHorizontal: 16, paddingVertical: 10,
        }}
      >
        <Avatar uri={avatarUrl} login={login} size={44} />
        <View style={{ flex: 1, marginLeft: 12, paddingRight: 8 }}>
          <Text style={{ ...mono, fontSize: 15, color: colors.text }} numberOfLines={1}>
            @{login}
          </Text>
          <Text
            style={{ marginTop: 2, fontFamily: fonts.body, fontSize: 13.5, color: colors.muted }}
            numberOfLines={1}
          >
            {caption}
          </Text>
        </View>
        <ChevronRight size={17} color={colors.faint} />
      </View>
    </Pressable>
  );
}

function DetailRow({
  icon, label, value, onPress, accessibilityLabel,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const content = (
    <View
      style={{
        minHeight: 52, flexDirection: "row", alignItems: "center",
        paddingHorizontal: 16, paddingVertical: 10, gap: 12,
      }}
    >
      <View style={{ width: 20, alignItems: "center", justifyContent: "center" }}>{icon}</View>
      <Text style={{ width: 92, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.muted }}>
        {label}
      </Text>
      <Text
        style={{ flex: 1, fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: colors.text }}
      >
        {value}
      </Text>
      {onPress ? <ChevronRight size={17} color={colors.faint} /> : null}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? `${label}: ${value}`}
      onPress={onPress}
      style={({ pressed }) => ({ backgroundColor: pressed ? colors.glassPressed : "transparent" })}
    >
      {content}
    </Pressable>
  );
}

function milestoneText(milestone: MilestoneInfo | null | undefined): string {
  if (!milestone) return "None";
  const due = milestone.dueOn
    ? `, due ${new Date(milestone.dueOn).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`
    : "";
  return `${milestone.title} (${milestone.state}, ${milestone.openIssues} open, ${milestone.closedIssues} closed${due})`;
}

type ReactionKey = "plusOne" | "heart" | "rocket" | "eyes";

const REACTIONS: {
  key: ReactionKey; content: string; label: string;
  Icon: typeof ThumbsUp;
}[] = [
  { key: "plusOne", content: "+1", label: "thumbs up", Icon: ThumbsUp },
  { key: "heart", content: "heart", label: "heart", Icon: Heart },
  { key: "rocket", content: "rocket", label: "rocket", Icon: Rocket },
  { key: "eyes", content: "eyes", label: "eyes", Icon: Eye },
];

/**
 * Tap to react. The count moves at once, then reconciles with a refetch.
 * A failure rolls the count back and says why, in place.
 */
function ReactionRow({
  owner, name, number, reactions, onReacted,
}: {
  owner: string;
  name: string;
  number: number;
  reactions: ReactionSummary | null | undefined;
  onReacted: () => Promise<unknown>;
}) {
  const { client, isPreview } = useSession();
  const [deltas, setDeltas] = useState<Partial<Record<ReactionKey, number>>>({});
  const [added, setAdded] = useState<Partial<Record<ReactionKey, boolean>>>({});
  const [pending, setPending] = useState<ReactionKey | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function react(key: ReactionKey, content: string) {
    if (pending || added[key]) return;
    setPending(key);
    setError(null);
    setDeltas((current) => ({ ...current, [key]: (current[key] ?? 0) + 1 }));
    try {
      if (!isPreview) {
        if (!client) throw new Error("Sign in to react.");
        await addReaction(client, owner, name, number, content);
        await onReacted();
        setDeltas((current) => ({ ...current, [key]: 0 }));
      }
      setAdded((current) => ({ ...current, [key]: true }));
      haptic();
    } catch (caught) {
      setDeltas((current) => ({ ...current, [key]: 0 }));
      const described = describeError(caught);
      setError(`Reaction not saved. ${described.title}. ${described.body}`);
    } finally {
      setPending(null);
    }
  }

  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {REACTIONS.map(({ key, content, label, Icon }) => {
          const count = (reactions?.[key] ?? 0) + (deltas[key] ?? 0);
          const mine = Boolean(added[key]);
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={
                mine ? `You reacted with ${label}, ${count} total` : `React with ${label}, ${count} so far`
              }
              accessibilityState={{ disabled: pending !== null || mine, busy: pending === key, selected: mine }}
              disabled={pending !== null || mine}
              onPress={() => void react(key, content)}
              style={({ pressed }) => ({
                minHeight: 44, minWidth: 72, borderRadius: 14,
                flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7,
                paddingHorizontal: 12,
                backgroundColor: pressed ? colors.glassPressed : colors.glass,
                borderWidth: 1,
                borderColor: mine ? colors.whisperSoft : colors.separator,
                opacity: pending !== null && pending !== key ? 0.55 : 1,
              })}
            >
              {pending === key ? (
                <ActivityIndicator size="small" color={colors.muted} />
              ) : (
                <Icon size={17} color={mine ? colors.whisper : colors.secondary} />
              )}
              <Text style={{ ...mono, fontSize: 13.5, color: colors.text }}>{count}</Text>
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", gap: 7, marginTop: 10 }}>
          <TriangleAlert size={15} color={colors.danger} style={{ marginTop: 2 }} />
          <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted }}>
            {error}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const CommentRow = memo(function CommentRow({
  comment, onAuthorPress,
}: {
  comment: IssueComment;
  onAuthorPress: (login: string) => void;
}) {
  useThemeScheme();
  const relative = formatRelativeTime(comment.createdAt);
  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 14 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`View ${comment.authorLogin} profile`}
        onPress={() => onAuthorPress(comment.authorLogin)}
        hitSlop={4}
        style={({ pressed }) => ({
          flexDirection: "row", alignItems: "center", minHeight: 44,
          opacity: pressed ? 0.6 : 1, alignSelf: "flex-start", maxWidth: "100%",
        })}
      >
        <Avatar uri={comment.authorAvatarUrl} login={comment.authorLogin} size={36} />
        <View style={{ marginLeft: 10, flexShrink: 1 }}>
          <Text style={{ ...mono, fontSize: 13.5, color: colors.text }} numberOfLines={1}>
            @{comment.authorLogin}
          </Text>
          {relative ? (
            <Text style={{ marginTop: 1, fontFamily: fonts.body, fontSize: 12.5, color: colors.faint }}>
              {relative}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <View style={{ marginTop: 6, paddingLeft: 46 }}>
        <Markdown source={comment.body} />
      </View>
    </View>
  );
});
/**
 * Floating composer. It lives outside the scroll view so it is
 * never buried under the thread or the tab bar, and the scaffold
 * reserves bottom space so the last comment can scroll clear of it.
 */
function Composer({
  owner, name, number,
}: {
  owner: string;
  name: string;
  number: number;
}) {
  const insets = useSafeAreaInsets();
  const user = useCurrentUser();
  const addComment = useAddComment(owner, name, number);
  const [draft, setDraft] = useState("");
  const trimmed = draft.trim();
  const canPost = trimmed.length > 0 && !addComment.isPending;
  const error = addComment.isError ? describeError(addComment.error) : null;

  const post = () => {
    if (!canPost) return;
    addComment.mutate(trimmed, {
      onSuccess: () => {
        setDraft("");
        haptic();
      },
    });
  };

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute", left: 0, right: 0, bottom: 0,
        paddingHorizontal: 12, paddingBottom: Math.max(insets.bottom, 12),
      }}
    >
      <GlassSurface cornerRadius={14} intensity={60}>
        <View style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 10 }}>
          {error ? (
            <View
              accessibilityLiveRegion="polite"
              style={{ flexDirection: "row", alignItems: "flex-start", gap: 7, paddingHorizontal: 4, paddingBottom: 8 }}
            >
              <TriangleAlert size={15} color={colors.danger} style={{ marginTop: 2 }} />
              <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.danger }}>
                {error.title}. {error.body}
              </Text>
            </View>
          ) : null}

          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10 }}>
            <View style={{ paddingBottom: 6 }}>
              <Avatar uri={user.avatarUrl} login={user.login} size={32} />
            </View>
            <TextInput
              accessibilityLabel="Write a comment"
              value={draft}
              onChangeText={(next) => {
                setDraft(next);
                if (addComment.isError || addComment.isSuccess) addComment.reset();
              }}
              placeholder="Add a comment"
              placeholderTextColor={colors.faint}
              multiline
              editable={!addComment.isPending}
              returnKeyType="default"
              style={[
                {
                  flex: 1, minHeight: 44, maxHeight: 120,
                  paddingTop: 11, paddingBottom: 11, paddingHorizontal: 4,
                  fontFamily: fonts.body, fontSize: 16, lineHeight: 21, color: colors.text,
                },
                { outlineStyle: "none" } as never,
              ]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={addComment.isPending ? "Posting comment" : "Post comment"}
              accessibilityState={{ disabled: !canPost, busy: addComment.isPending }}
              disabled={!canPost}
              onPress={post}
              style={({ pressed }) => ({
                minWidth: 88, minHeight: 44, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 14,
                flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
                backgroundColor: canPost
                  ? pressed ? colors.accentPressed : colors.accent
                  : colors.washStrong,
                borderWidth: 1,
                borderColor: canPost ? colors.accentBorder : colors.glassBorder,
                transform: [{ scale: pressed && canPost ? 0.96 : 1 }],
              })}
            >
              <View style={{ width: 16, height: 16, alignItems: "center", justifyContent: "center" }}>
                {addComment.isPending ? (
                  <ButtonStatusIcon loading size={16} color={colors.onAccent} />
                ) : addComment.isSuccess && !trimmed ? (
                  <ButtonStatusIcon success size={16} color={colors.secondary} />
                ) : (
                  <ArrowUp size={16} color={canPost ? colors.onAccent : colors.faint} />
                )}
              </View>
              <Text
                style={{
                  fontFamily: fonts.bodySemi, fontSize: 15,
                  color: canPost ? colors.onAccent : colors.faint,
                }}
              >
                {addComment.isPending ? "Posting" : addComment.isSuccess && !trimmed ? "Posted" : "Post"}
              </Text>
            </Pressable>
          </View>

          <Text
            style={{
              marginTop: 2, paddingLeft: 46,
              fontFamily: fonts.body, fontSize: 11.5, color: colors.faint,
            }}
          >
            Markdown supported. Posting as @{user.login}.
          </Text>
        </View>
      </GlassSurface>
    </View>
  );
}

export default function IssueDetail() {
  useThemeScheme();
  const params = useLocalSearchParams<{
    owner?: string | string[];
    name?: string | string[];
    number?: string | string[];
  }>();
  const owner = firstParam(params.owner);
  const name = firstParam(params.name);
  const parsed = Number.parseInt(firstParam(params.number), 10);
  const validNumber = Number.isInteger(parsed) && parsed > 0;
  const number = validNumber ? parsed : 1;

  const router = useRouter();
  const { isPreview } = useSession();
  const issueQuery = useIssue(owner, name, number);
  const commentsQuery = useIssueComments(owner, name, number);
  const setState = useSetIssueState(owner, name, number);

  const issue = issueQuery.data;
  const comments = flattenPages(commentsQuery.data);
  const openAuthor = (login: string) => router.push(`/user/${encodeURIComponent(login)}`);

  const htmlUrl = issue?.htmlUrl
    ?? `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/issues/${number}`;

  const confirmStateChange = () => {
    if (!issue || setState.isPending) return;
    const next = issue.state === "open" ? "closed" : "open";
    const verb = next === "closed" ? "Close" : "Reopen";
    const message = next === "closed"
      ? `Close issue #${issue.number} in ${owner}/${name}? It stays readable and can be reopened.`
      : `Reopen issue #${issue.number} in ${owner}/${name}?`;
    const run = () => {
      setState.mutate(next, { onSuccess: () => haptic() });
    };
    if (Platform.OS === "web") {
      // React Native Web Alert cannot report which button was pressed.
      const confirm = (globalThis as { confirm?: (text: string) => boolean }).confirm;
      if (confirm ? confirm(`${verb} issue?\n\n${message}`) : true) run();
      return;
    }
    Alert.alert(`${verb} issue?`, message, [
      { text: "Cancel", style: "cancel" },
      { text: verb, style: next === "closed" ? "destructive" : "default", onPress: run },
    ]);
  };

  const stateError = setState.isError
    ? setState.error instanceof GitHubApiError && setState.error.detail.kind === "forbidden"
      ? {
          title: "You cannot change this issue",
          body: `Closing or reopening needs write access to ${owner}/${name}, or being the issue author. Your token may also lack the Issues permission for this repository. Nothing was changed.`,
        }
      : describeError(setState.error)
    : null;

  const refreshing =
    (issueQuery.isRefetching || commentsQuery.isRefetching) && !commentsQuery.isFetchingNextPage;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={{ flex: 1 }}>
        <DetailScaffold
          title={validNumber ? `Issue #${number}` : "Issue"}
          fragment="One thread, held to account."
          toolbar={
            <ToolbarButton
              label="Open issue on GitHub"
              onPress={() => void Linking.openURL(htmlUrl)}
            >
              <ArrowUpRight size={19} color={colors.text} />
            </ToolbarButton>
          }
          refreshing={refreshing}
          onRefresh={() => {
            void issueQuery.refetch();
            void commentsQuery.refetch();
          }}
          onEndReached={() => {
            if (commentsQuery.hasNextPage && !commentsQuery.isFetchingNextPage) {
              void commentsQuery.fetchNextPage();
            }
          }}
          bottomInset={190}
        >
          {isPreview ? <PreviewBanner /> : null}

          {!validNumber ? (
            <EmptyState
              title="Invalid issue number"
              body="This link does not name an issue. Go back and pick one from the list."
            />
          ) : issueQuery.isPending ? (
            <SkeletonRows count={5} />
          ) : issueQuery.isError ? (
            <ErrorState error={issueQuery.error} onRetry={() => void issueQuery.refetch()} />
          ) : issue ? (
            <>
              <View style={{ paddingHorizontal: 20 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <StateText state={issue.state} />
                  <MonoText size={12.5} color={colors.muted}>
                    {owner}/{name}
                  </MonoText>
                  <MonoText size={12.5} color={colors.faint}>
                    {formatRelativeTime(issue.createdAt)}
                  </MonoText>
                </View>
                <Text
                  style={{
                    marginTop: 14, fontFamily: fonts.bodySemi, fontSize: 22,
                    lineHeight: 31, letterSpacing: -0.4, color: colors.text,
                  }}
                >
                  {issue.title}
                </Text>
              </View>

              <Group index={0} header="Opened by" style={{ marginTop: 20 }}>
                <AuthorRow
                  login={issue.authorLogin}
                  avatarUrl={issue.authorAvatarUrl}
                  caption={`Opened ${formatRelativeTime(issue.createdAt)} · updated ${formatRelativeTime(issue.updatedAt)}`}
                  onPress={() => openAuthor(issue.authorLogin)}
                />
              </Group>

              <Group index={1} header="Details" style={{ marginTop: 16 }}>
                <DetailRow
                  icon={<UserCheck size={18} color={colors.muted} />}
                  label="Assignees"
                  value={
                    issue.assignees && issue.assignees.length > 0
                      ? issue.assignees.map((login) => `@${login}`).join(", ")
                      : "None"
                  }
                  onPress={
                    issue.assignees && issue.assignees.length === 1
                      ? () => openAuthor(issue.assignees?.[0] ?? "")
                      : undefined
                  }
                  accessibilityLabel={
                    issue.assignees && issue.assignees.length === 1
                      ? `View assignee ${issue.assignees[0]} profile`
                      : undefined
                  }
                />
                <Separator inset={48} />
                <DetailRow
                  icon={<Milestone size={18} color={colors.muted} />}
                  label="Milestone"
                  value={milestoneText(issue.milestone)}
                />
                <Separator inset={48} />
                <DetailRow
                  icon={<Tag size={18} color={colors.muted} />}
                  label="Labels"
                  value={
                    issue.labels.length > 0
                      ? issue.labels.map((label) => label.name).join(" \u00b7 ")
                      : "None"
                  }
                />
              </Group>

              <Group index={2} header="Description" style={{ marginTop: 16 }}>
                <View style={{ paddingHorizontal: 16, paddingVertical: 14 }}>
                  {issue.body?.trim() ? (
                    <Markdown source={issue.body} />
                  ) : (
                    <Text
                      style={{
                        fontFamily: fonts.bodyMedium, fontStyle: "italic", fontSize: 15,
                        lineHeight: 22, color: colors.muted,
                      }}
                    >
                      No description provided.
                    </Text>
                  )}
                </View>
              </Group>

              <Group index={3} header="Reactions" style={{ marginTop: 16 }}>
                <ReactionRow
                  owner={owner}
                  name={name}
                  number={number}
                  reactions={issue.reactions}
                  onReacted={() => issueQuery.refetch()}
                />
              </Group>

              <Group index={4}
                header={`Conversation · ${commentsQuery.isPending ? issue.comments : comments.length}`}
              >
                {commentsQuery.isPending ? (
                  <View style={{ paddingVertical: 28, alignItems: "center" }}>
                    <ActivityIndicator color={colors.accent} />
                    <Text style={{ marginTop: 10, fontFamily: fonts.body, fontSize: 13.5, color: colors.muted }}>
                      Loading comments
                    </Text>
                  </View>
                ) : commentsQuery.isError ? (
                  <View style={{ padding: 16 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <TriangleAlert size={16} color={colors.danger} />
                      <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.text }}>
                        {describeError(commentsQuery.error).title}
                      </Text>
                    </View>
                    <Text style={{ marginTop: 8, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted }}>
                      {describeError(commentsQuery.error).body}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Retry loading comments"
                      onPress={() => void commentsQuery.refetch()}
                      style={({ pressed }) => ({
                        marginTop: 14, alignSelf: "flex-start", minHeight: 44,
                        paddingHorizontal: 22, borderRadius: 14,
                        alignItems: "center", justifyContent: "center",
                        backgroundColor: pressed ? colors.accentPressed : colors.accent,
                        transform: [{ scale: pressed ? 0.97 : 1 }],
                      })}
                    >
                      <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.onAccent }}>
                        Retry
                      </Text>
                    </Pressable>
                  </View>
                ) : comments.length === 0 ? (
                  <View
                    style={{
                      minHeight: 72, flexDirection: "row", alignItems: "center",
                      paddingHorizontal: 16, paddingVertical: 14, gap: 12,
                    }}
                  >
                    <MessageCircle size={20} color={colors.faint} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.text }}>
                        No comments yet
                      </Text>
                      <Text style={{ marginTop: 2, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18, color: colors.muted }}>
                      </Text>
                    </View>
                  </View>
                ) : (
                  comments.map((comment, index) => (
                    <View key={comment.id}>
                      {index > 0 ? <Separator inset={62} /> : null}
                      <CommentRow comment={comment} onAuthorPress={openAuthor} />
                    </View>
                  ))
                )}
              </Group>

              <LoadMoreFooter {...paginationProps(commentsQuery, `${comments.length} comments loaded`)} />

              <Group index={5}
                header="Issue actions"
                footer={
                  issue.state === "open"
                    ? "Closing keeps the thread readable. Anyone with access can reopen it."
                    : "Reopening puts this issue back in the open list."
                }
              >
                {stateError ? (
                  <>
                    <View
                      accessibilityLiveRegion="polite"
                      style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 }}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <TriangleAlert size={16} color={colors.danger} />
                        <Text style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 15, color: colors.text }}>
                          {stateError.title}
                        </Text>
                      </View>
                      <Text style={{ marginTop: 8, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted }}>
                        {stateError.body}
                      </Text>
                    </View>
                    <Separator inset={16} />
                  </>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    setState.isPending
                      ? issue.state === "open" ? "Closing issue" : "Reopening issue"
                      : issue.state === "open" ? "Close issue" : "Reopen issue"
                  }
                  accessibilityState={{ disabled: setState.isPending, busy: setState.isPending }}
                  disabled={setState.isPending}
                  onPress={confirmStateChange}
                  style={({ pressed }) => ({
                    minHeight: 54, flexDirection: "row", alignItems: "center",
                    justifyContent: "center", gap: 8, paddingHorizontal: 16,
                    backgroundColor: pressed ? colors.glassPressed : "transparent",
                    opacity: setState.isPending ? 0.55 : 1,
                  })}
                >
                  {setState.isPending ? (
                    <ActivityIndicator
                      size="small"
                      color={issue.state === "open" ? colors.merged : colors.open}
                    />
                  ) : issue.state === "open" ? (
                    <CircleCheck size={18} color={colors.merged} />
                  ) : (
                    <RotateCcw size={18} color={colors.accentText} />
                  )}
                  <Text
                    style={{
                      fontFamily: fonts.bodySemi, fontSize: 16,
                      color: issue.state === "open" ? colors.merged : colors.open,
                    }}
                  >
                    {setState.isPending
                      ? issue.state === "open" ? "Closing" : "Reopening"
                      : issue.state === "open" ? "Close issue" : "Reopen issue"}
                  </Text>
                </Pressable>
              </Group>
            </>
          ) : null}
        </DetailScaffold>

        {validNumber && issue ? (
          <Composer owner={owner} name={name} number={number} />
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

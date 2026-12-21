import { memo, useState, type ReactNode } from "react";
import {
  ActivityIndicator, KeyboardAvoidingView, Linking, Platform,
  Pressable, Text, TextInput, View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ArrowRight, ArrowUp, ArrowUpRight, Ban, Check, ChevronRight, CircleCheck,
  CircleDot, CircleX, Clock, Eye, FileDiff, GitCommitHorizontal, GitMerge,
  GitPullRequest, GitPullRequestClosed, GitPullRequestDraft, Heart,
  MessageCircle, Milestone, Rocket, RotateCcw, Tag, ThumbsUp, TriangleAlert,
  UserCheck, Users, X,
} from "lucide-react-native";
import { useQueryClient } from "@tanstack/react-query";

import {
  Avatar, ButtonStatusIcon, EmptyState, ErrorState, GlassSurface, Group, PreviewBanner,
  SegmentedControl, Separator, SkeletonRows, ToolbarButton,
} from "@/design/components";
import { DiffFileView } from "@/design/diff-view";
import { DetailScaffold, LoadMoreFooter, MonoText, haptic } from "@/design/detail";
import { paginationProps } from "@/design/list";
import { Markdown } from "@/design/markdown";
import { firstParam } from "@/design/repo-shared";
import { checkPresentation, pullStatePresentation } from "@/design/semantic";
import { colors, fonts, mono } from "@/design/theme";
import { addReaction } from "@/github/api";
import { describeError, GitHubApiError } from "@/github/errors";
import type {
  CheckRun, CommitSummary, IssueComment, Milestone as MilestoneInfo,
  PullRequest, PullReview, ReactionSummary,
} from "@/github/types";
import { formatCount, formatRelativeTime } from "@/lib/format";
import {
  flattenPages, useAddComment, useIssueComments, usePull, usePullChecks,
  usePullCommits, usePullFiles, usePullReviews, useSetIssueState,
} from "@/lib/queries";
import { useCurrentUser, useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

function StateText({ pull }: { pull: PullRequest }) {
  const presentation = pullStatePresentation(pull);
  const icon = pull.merged ? (
    <GitMerge size={15} color={presentation.color} />
  ) : pull.state === "closed" ? (
    <GitPullRequestClosed size={15} color={presentation.color} />
  ) : pull.draft ? (
    <GitPullRequestDraft size={15} color={presentation.color} />
  ) : (
    <GitPullRequest size={15} color={presentation.color} />
  );
  return (
    <View
      accessibilityLabel={`${presentation.label} pull request`}
      style={{
        flexDirection: "row", alignItems: "center", gap: 6,
        
      }}
    >
      {icon}
      <Text style={{ fontFamily: fonts.bodySemi, fontSize: 13, color: presentation.color }}>
        {presentation.label}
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

function RefText({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text
        style={{
          fontFamily: fonts.bodySemi, fontSize: 11, letterSpacing: 0.4,
          textTransform: "uppercase", color: colors.faint,
        }}
      >
        {label}
      </Text>
      <Text
        style={{ ...mono, marginTop: 6, fontSize: 13, color: colors.text }}
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );
}

function DiffStats({ pull }: { pull: PullRequest }) {
  const stats: { label: string; value: string; color: string }[] = [
    { label: "Commits", value: formatCount(pull.commits), color: colors.text },
    { label: "Files", value: formatCount(pull.changedFiles), color: colors.text },
    { label: "Additions", value: `+${formatCount(pull.additions)}`, color: colors.accentText },
    { label: "Deletions", value: `-${formatCount(pull.deletions)}`, color: colors.danger },
  ];
  return (
    <Group index={0} header="Change" style={{ marginTop: 16 }}>
      <View style={{ flexDirection: "row", paddingVertical: 16 }}>
        {stats.map((stat) => (
          <View
            key={stat.label}
            accessibilityLabel={`${stat.label}: ${stat.value}`}
            style={{
              flex: 1, alignItems: "center", paddingHorizontal: 4,
            }}
          >
            <Text
              style={{ ...mono, fontSize: 19, color: stat.color }}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {stat.value}
            </Text>
            <Text style={{ marginTop: 4, fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.muted }}>
              {stat.label}
            </Text>
          </View>
        ))}
      </View>
    </Group>
  );
}

function MergeStatusRow({ pull }: { pull: PullRequest }) {
  const status = pull.merged
    ? {
        icon: <GitMerge size={19} color={colors.merged} />,
        tint: colors.washStrong,
        title: `Merged into ${pull.baseRef}`,
        body: "This change is part of the base branch.",
      }
    : pull.state === "closed"
      ? {
          icon: <Ban size={19} color={colors.danger} />,
          tint: colors.dangerSoft,
          title: "Closed without merging",
          body: `Nothing from ${pull.headRef} landed in ${pull.baseRef}.`,
        }
      : pull.mergeable === false
        ? {
            icon: <CircleX size={19} color={colors.danger} />,
            tint: colors.dangerSoft,
            title: "Conflicts need resolving",
            body: `${pull.headRef} cannot merge cleanly into ${pull.baseRef} yet.`,
          }
        : pull.mergeable === true
          ? {
              icon: <CircleCheck size={19} color={colors.accentText} />,
              tint: colors.accentSoft,
              title: pull.draft ? "Draft, no conflicts" : "No conflicts",
              body: pull.draft
                ? "Marked as draft. It can merge cleanly when it is ready."
                : `${pull.headRef} merges cleanly into ${pull.baseRef}.`,
            }
          : {
              icon: <Clock size={19} color={colors.bronze} />,
              tint: colors.washStrong,
              title: "Checking mergeability",
              body: "GitHub has not finished computing whether this merges cleanly.",
            };

  return (
    <View
      accessibilityLabel={`${status.title}. ${status.body}`}
      style={{
        minHeight: 68, flexDirection: "row", alignItems: "center",
        paddingHorizontal: 16, paddingVertical: 12, gap: 12,
      }}
    >
      <View
        style={{
          width: 20, height: 20,
          alignItems: "center", justifyContent: "center",
        }}
      >
        {status.icon}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15.5, color: colors.text }}>
          {status.title}
        </Text>
        <Text style={{ marginTop: 2, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18, color: colors.muted }}>
          {status.body}
        </Text>
      </View>
    </View>
  );
}

const CheckRow = memo(function CheckRow({ check }: { check: CheckRun }) {
  useThemeScheme();
  const presentation = checkPresentation(check);
  const conclusion = (check.conclusion ?? "").toLowerCase();
  const icon = conclusion === "success" ? (
    <CircleCheck size={19} color={presentation.color} />
  ) : ["failure", "timed_out", "action_required", "startup_failure"].includes(conclusion) ? (
    <CircleX size={19} color={presentation.color} />
  ) : conclusion === "cancelled" ? (
    <Ban size={18} color={presentation.color} />
  ) : conclusion === "skipped" || conclusion === "neutral" ? (
    <CircleDot size={19} color={presentation.color} />
  ) : (
    <Clock size={19} color={presentation.color} />
  );

  return (
    <View
      accessibilityLabel={`Check ${check.name}: ${presentation.label}`}
      style={{
        minHeight: 52, flexDirection: "row", alignItems: "center",
        paddingHorizontal: 16, paddingVertical: 10, gap: 12,
      }}
    >
      {icon}
      <Text
        style={{ flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.text }}
        numberOfLines={2}
      >
        {check.name}
      </Text>
      <Text style={{ ...mono, fontSize: 12, color: presentation.color }}>
        {presentation.label}
      </Text>
    </View>
  );
});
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
      <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: colors.text }}>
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

const REACTIONS: { key: ReactionKey; content: string; label: string; Icon: typeof ThumbsUp }[] = [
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

function SectionMessage({
  icon, title, body, loading = false, onRetry,
}: {
  icon: ReactNode;
  title: string;
  body?: string;
  loading?: boolean;
  onRetry?: () => void;
}) {
  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 18 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {loading ? <ActivityIndicator color={colors.accent} /> : icon}
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.text }}>{title}</Text>
          {body ? <Text style={{ marginTop: 2, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18, color: colors.muted }}>{body}</Text> : null}
        </View>
      </View>
      {onRetry ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Retry: ${title}`}
          onPress={onRetry}
          style={({ pressed }) => ({
            marginTop: 14, alignSelf: "flex-start", minHeight: 44,
            paddingHorizontal: 22, borderRadius: 14,
            alignItems: "center", justifyContent: "center",
            backgroundColor: pressed ? colors.accentPressed : colors.accent,
          })}
        >
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.onAccent }}>Retry</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const CommitRow = memo(function CommitRow({ commit, onPress }: { commit: CommitSummary; onPress: () => void }) {
  useThemeScheme();
  const subject = commit.message.split("\n")[0] ?? commit.message;
  const author = commit.authorLogin ? `@${commit.authorLogin}` : commit.authorName;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Commit ${commit.sha.slice(0, 7)}: ${subject}`}
      accessibilityHint="Opens the commit"
      onPress={onPress}
      style={({ pressed }) => ({ backgroundColor: pressed ? colors.glassPressed : "transparent" })}
    >
      <View
        style={{
          minHeight: 56, flexDirection: "row", alignItems: "center",
          paddingHorizontal: 16, paddingVertical: 10, gap: 12,
        }}
      >
        <GitCommitHorizontal size={19} color={colors.muted} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={{ fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 20, color: colors.text }}
            numberOfLines={2}
          >
            {subject}
          </Text>
          <Text style={{ marginTop: 2, fontFamily: fonts.body, fontSize: 13, color: colors.muted }} numberOfLines={1}>
            {author} · {formatRelativeTime(commit.date)}
          </Text>
        </View>
        <Text style={{ ...mono, fontSize: 12.5, color: colors.faint }}>{commit.sha.slice(0, 7)}</Text>
        <ChevronRight size={17} color={colors.faint} />
      </View>
    </Pressable>
  );
});
function reviewPresentation(state: string): { label: string; icon: ReactNode } {
  switch (state.toUpperCase()) {
    case "APPROVED":
      return { label: "Approved", icon: <CircleCheck size={17} color={colors.text} /> };
    case "CHANGES_REQUESTED":
      return { label: "Changes requested", icon: <CircleX size={17} color={colors.secondary} /> };
    case "COMMENTED":
      return { label: "Commented", icon: <MessageCircle size={17} color={colors.muted} /> };
    case "DISMISSED":
      return { label: "Dismissed", icon: <Ban size={16} color={colors.faint} /> };
    case "PENDING":
      return { label: "Pending", icon: <Clock size={17} color={colors.muted} /> };
    default:
      return { label: state.toLowerCase().replace(/_/g, " "), icon: <MessageCircle size={17} color={colors.muted} /> };
  }
}

const ReviewRow = memo(function ReviewRow({
  review, onAuthorPress,
}: {
  review: PullReview;
  onAuthorPress: (login: string) => void;
}) {
  useThemeScheme();
  const presentation = reviewPresentation(review.state);
  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`View ${review.authorLogin} profile`}
          onPress={() => onAuthorPress(review.authorLogin)}
          hitSlop={4}
          style={({ pressed }) => ({
            flexDirection: "row", alignItems: "center", minHeight: 44, gap: 10,
            opacity: pressed ? 0.6 : 1, flexShrink: 1,
          })}
        >
          <Avatar uri={review.authorAvatarUrl} login={review.authorLogin} size={36} />
          <View style={{ flexShrink: 1 }}>
            <Text style={{ ...mono, fontSize: 13.5, color: colors.text }} numberOfLines={1}>
              @{review.authorLogin}
            </Text>
            {review.submittedAt ? (
              <Text style={{ marginTop: 1, fontFamily: fonts.body, fontSize: 12.5, color: colors.faint }}>
                {formatRelativeTime(review.submittedAt)}
              </Text>
            ) : null}
          </View>
        </Pressable>
        <View style={{ flex: 1 }} />
        {presentation.icon}
        <Text style={{ fontFamily: fonts.bodySemi, fontSize: 13.5, color: colors.secondary }}>
          {presentation.label}
        </Text>
      </View>
      {review.body?.trim() ? (
        <View style={{ marginTop: 6, paddingLeft: 46 }}>
          <Markdown source={review.body} />
        </View>
      ) : null}
    </View>
  );
});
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
 * Floating composer, shared in spirit with the issue thread.
 * Pull request conversation uses the issue comments API on GitHub,
 * so the same hooks post here. It floats outside the scroll view so
 * the tab bar and the thread can never bury it.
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
              accessibilityLabel="Write a comment on this pull request"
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

export default function PullDetail() {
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
  const queryClient = useQueryClient();
  const { isPreview } = useSession();
  const pullQuery = usePull(owner, name, number);
  const checksQuery = usePullChecks(owner, name, number);
  const commentsQuery = useIssueComments(owner, name, number);
  const filesQuery = usePullFiles(owner, name, number);
  const commitsQuery = usePullCommits(owner, name, number);
  const reviewsQuery = usePullReviews(owner, name, number);
  const setState = useSetIssueState(owner, name, number);
  const [tab, setTab] = useState<"chat" | "files" | "commits" | "reviews" | "checks">("chat");
  const [confirmingState, setConfirmingState] = useState(false);
  const [stateOverride, setStateOverride] = useState<"open" | "closed" | null>(null);

  const pull = pullQuery.data;
  const pullState = stateOverride ?? pull?.state ?? "open";
  const checks = checksQuery.data ?? [];
  const comments = flattenPages(commentsQuery.data);
  const files = flattenPages(filesQuery.data);
  const pullCommits = flattenPages(commitsQuery.data);
  const reviews = flattenPages(reviewsQuery.data);
  const openAuthor = (login: string) => router.push(`/user/${encodeURIComponent(login)}`);

  const htmlUrl = pull?.htmlUrl
    ?? `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/pull/${number}`;

  const checksSummary = checksQuery.isPending
    ? undefined
    : checks.length === 0
      ? "No checks were reported for the head commit."
      : `${checks.filter((check) => (check.conclusion ?? "").toLowerCase() === "success").length} of ${checks.length} checks passed.`;

  const activeQuery =
    tab === "files" ? filesQuery
    : tab === "commits" ? commitsQuery
    : tab === "reviews" ? reviewsQuery
    : commentsQuery;
  const refreshing =
    (pullQuery.isRefetching || checksQuery.isRefetching || activeQuery.isRefetching) &&
    !activeQuery.isFetchingNextPage;

  const changeState = () => {
    if (!pull || pull.merged || setState.isPending) return;
    const next = pullState === "open" ? "closed" : "open";
    setState.mutate(next, {
      onSuccess: () => {
        setStateOverride(next);
        setConfirmingState(false);
        haptic();
        void pullQuery.refetch().then(() => {
          if (!isPreview) setStateOverride(null);
        });
        void queryClient.invalidateQueries({ queryKey: ["pulls", owner, name] });
      },
    });
  };

  const stateError = setState.isError
    ? setState.error instanceof GitHubApiError && setState.error.detail.kind === "forbidden"
      ? {
          title: "You cannot change this pull request",
          body: `Closing or reopening needs write access to ${owner}/${name}, or being the author. Your token may also lack the Pull requests permission for this repository. Nothing was changed.`,
        }
      : describeError(setState.error)
    : null;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={{ flex: 1 }}>
        <DetailScaffold
          title={validNumber ? `Pull request #${number}` : "Pull request"}
          fragment="A change, asking permission."
          toolbar={
            <ToolbarButton
              label="Open pull request on GitHub"
              onPress={() => void Linking.openURL(htmlUrl)}
            >
              <ArrowUpRight size={19} color={colors.text} />
            </ToolbarButton>
          }
          refreshing={refreshing}
          onRefresh={() => {
            void pullQuery.refetch();
            void checksQuery.refetch();
            void activeQuery.refetch();
          }}
          onEndReached={() => {
            if (tab !== "checks" && activeQuery.hasNextPage && !activeQuery.isFetchingNextPage) {
              void activeQuery.fetchNextPage();
            }
          }}
          bottomInset={190}
        >
          {isPreview ? <PreviewBanner /> : null}

          {!validNumber ? (
            <EmptyState
              title="Invalid pull request number"
              body="This link does not name a pull request. Go back and pick one from the list."
            />
          ) : pullQuery.isPending ? (
            <SkeletonRows count={5} />
          ) : pullQuery.isError ? (
            <ErrorState error={pullQuery.error} onRetry={() => void pullQuery.refetch()} />
          ) : pull ? (
            <>
              <View style={{ paddingHorizontal: 20 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <StateText pull={{ ...pull, state: pullState }} />
                  <MonoText size={12.5} color={colors.muted}>
                    {owner}/{name}
                  </MonoText>
                  <MonoText size={12.5} color={colors.faint}>
                    {formatRelativeTime(pull.createdAt)}
                  </MonoText>
                </View>
                <Text
                  style={{
                    marginTop: 14, fontFamily: fonts.bodySemi, fontSize: 22,
                    lineHeight: 31, letterSpacing: -0.4, color: colors.text,
                  }}
                >
                  {pull.title}
                </Text>
              </View>

              <Group index={1} header="Opened by" style={{ marginTop: 20 }}>
                <AuthorRow
                  login={pull.authorLogin}
                  avatarUrl={pull.authorAvatarUrl}
                  caption={`Opened ${formatRelativeTime(pull.createdAt)} · updated ${formatRelativeTime(pull.updatedAt)}`}
                  onPress={() => openAuthor(pull.authorLogin)}
                />
                <Separator inset={72} />
                <View
                  accessibilityLabel={`From branch ${pull.headRef} into branch ${pull.baseRef}`}
                  style={{
                    flexDirection: "row", alignItems: "flex-start",
                    paddingHorizontal: 16, paddingVertical: 14, gap: 10,
                  }}
                >
                  <RefText label="From" value={pull.headRef} />
                  <ArrowRight size={17} color={colors.faint} style={{ marginTop: 30 }} />
                  <RefText label="Into" value={pull.baseRef} />
                </View>
              </Group>


              <Group index={2} header="Details" style={{ marginTop: 16 }}>
                <DetailRow
                  icon={<Users size={18} color={colors.muted} />}
                  label="Reviewers"
                  value={
                    pull.requestedReviewers && pull.requestedReviewers.length > 0
                      ? pull.requestedReviewers.map((login) => `@${login}`).join(", ")
                      : "None requested"
                  }
                  onPress={
                    pull.requestedReviewers && pull.requestedReviewers.length === 1
                      ? () => openAuthor(pull.requestedReviewers?.[0] ?? "")
                      : undefined
                  }
                  accessibilityLabel={
                    pull.requestedReviewers && pull.requestedReviewers.length === 1
                      ? `View reviewer ${pull.requestedReviewers[0]} profile`
                      : undefined
                  }
                />
                <Separator inset={48} />
                <DetailRow
                  icon={<UserCheck size={18} color={colors.muted} />}
                  label="Assignees"
                  value={
                    pull.assignees && pull.assignees.length > 0
                      ? pull.assignees.map((login) => `@${login}`).join(", ")
                      : "None"
                  }
                  onPress={
                    pull.assignees && pull.assignees.length === 1
                      ? () => openAuthor(pull.assignees?.[0] ?? "")
                      : undefined
                  }
                  accessibilityLabel={
                    pull.assignees && pull.assignees.length === 1
                      ? `View assignee ${pull.assignees[0]} profile`
                      : undefined
                  }
                />
                <Separator inset={48} />
                <DetailRow
                  icon={<Milestone size={18} color={colors.muted} />}
                  label="Milestone"
                  value={milestoneText(pull.milestone)}
                />
                <Separator inset={48} />
                <DetailRow
                  icon={<Tag size={18} color={colors.muted} />}
                  label="Labels"
                  value={
                    pull.labels.length > 0
                      ? pull.labels.map((label) => label.name).join(" \u00b7 ")
                      : "None"
                  }
                />
              </Group>

              <DiffStats pull={pull} />

              <Group index={3} header="Merge status" style={{ marginTop: 16 }}>
                <MergeStatusRow pull={{ ...pull, state: pullState }} />
              </Group>

              <Group index={4} header="Description" style={{ marginTop: 16 }}>
                <View style={{ paddingHorizontal: 16, paddingVertical: 14 }}>
                  {pull.body?.trim() ? (
                    <Markdown source={pull.body} />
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


              <Group index={5} header="Reactions" style={{ marginTop: 16 }}>
                <ReactionRow
                  owner={owner}
                  name={name}
                  number={number}
                  reactions={pull.reactions}
                  onReacted={() => pullQuery.refetch()}
                />
              </Group>

              <View style={{ marginTop: 22 }}>
                <SegmentedControl
                  value={tab}
                  onChange={setTab}
                  options={[
                    { value: "chat", label: "Chat" },
                    { value: "files", label: "Files" },
                    { value: "commits", label: "Commits" },
                    { value: "reviews", label: "Reviews" },
                    { value: "checks", label: "Checks" },
                  ]}
                />
              </View>

              {tab === "chat" ? (
              <Group index={7}
                header={`Conversation · ${commentsQuery.isPending ? pull.comments : comments.length}`}
                style={{ marginTop: 16 }}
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
                        Review starts with a sentence. Add one below.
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

              ) : tab === "checks" ? (
              <Group index={7} header="Checks" footer={checksSummary} style={{ marginTop: 16 }}>
                {checksQuery.isPending ? (
                  <View style={{ paddingVertical: 24, alignItems: "center" }}>
                    <ActivityIndicator color={colors.accent} />
                    <Text style={{ marginTop: 10, fontFamily: fonts.body, fontSize: 13.5, color: colors.muted }}>
                      Loading checks
                    </Text>
                  </View>
                ) : checksQuery.isError ? (
                  <View style={{ padding: 16 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <TriangleAlert size={16} color={colors.danger} />
                      <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.text }}>
                        {describeError(checksQuery.error).title}
                      </Text>
                    </View>
                    <Text style={{ marginTop: 8, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted }}>
                      Checks could not be loaded. {describeError(checksQuery.error).body}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Retry loading checks"
                      onPress={() => void checksQuery.refetch()}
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
                ) : checks.length === 0 ? (
                  <View
                    style={{
                      minHeight: 64, flexDirection: "row", alignItems: "center",
                      paddingHorizontal: 16, paddingVertical: 12, gap: 12,
                    }}
                  >
                    <CircleDot size={20} color={colors.faint} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.text }}>
                        No checks reported
                      </Text>
                      <Text style={{ marginTop: 2, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18, color: colors.muted }}>
                        The head commit has no check runs on GitHub.
                      </Text>
                    </View>
                  </View>
                ) : (
                  checks.map((check, index) => (
                    <View key={`${check.name}-${index}`}>
                      {index > 0 ? <Separator inset={47} /> : null}
                      <CheckRow check={check} />
                    </View>
                  ))
                )}
              </Group>

              ) : tab === "files" ? (
                <Group
                  index={7}
                  header={`Files \u00b7 ${filesQuery.isPending ? pull.changedFiles : files.length}`}
                 
                  style={{ marginTop: 16 }}
                >
                  {filesQuery.isPending ? (
                    <SectionMessage icon={<FileDiff size={20} color={colors.faint} />} title="Loading files" loading />
                  ) : filesQuery.isError ? (
                    <SectionMessage
                      icon={<TriangleAlert size={20} color={colors.danger} />}
                      title={describeError(filesQuery.error).title}
                      body={`Files could not be loaded. ${describeError(filesQuery.error).body}`}
                      onRetry={() => void filesQuery.refetch()}
                    />
                  ) : files.length === 0 ? (
                    <SectionMessage icon={<FileDiff size={20} color={colors.faint} />} title="No files changed" />
                  ) : (
                    <View style={{ padding: 12, gap: 12 }}>
                      {files.map((file) => (
                        <DiffFileView
                          key={`${file.previousFilename ?? ""}:${file.filename}`}
                          file={file}
                          defaultExpanded={files.length <= 5}
                          style={{ borderRadius: 14 }}
                        />
                      ))}
                    </View>
                  )}
                </Group>
              ) : tab === "commits" ? (
                <Group
                  index={7}
                  header={`Commits \u00b7 ${commitsQuery.isPending ? pull.commits : pullCommits.length}`}
                 
                  style={{ marginTop: 16 }}
                >
                  {commitsQuery.isPending ? (
                    <SectionMessage icon={<GitCommitHorizontal size={20} color={colors.faint} />} title="Loading commits" loading />
                  ) : commitsQuery.isError ? (
                    <SectionMessage
                      icon={<TriangleAlert size={20} color={colors.danger} />}
                      title={describeError(commitsQuery.error).title}
                      body={`Commits could not be loaded. ${describeError(commitsQuery.error).body}`}
                      onRetry={() => void commitsQuery.refetch()}
                    />
                  ) : pullCommits.length === 0 ? (
                    <SectionMessage icon={<GitCommitHorizontal size={20} color={colors.faint} />} title="No commits" />
                  ) : (
                    pullCommits.map((commit, index) => (
                      <View key={commit.sha}>
                        {index > 0 ? <Separator inset={48} /> : null}
                        <CommitRow
                          commit={commit}
                          onPress={() =>
                            router.push(
                              `/repo/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/commit/${encodeURIComponent(commit.sha)}`,
                            )
                          }
                        />
                      </View>
                    ))
                  )}
                </Group>
              ) : (
                <Group
                  index={7}
                  header={`Reviews \u00b7 ${reviews.length}`}
                 
                  style={{ marginTop: 16 }}
                >
                  {reviewsQuery.isPending ? (
                    <SectionMessage icon={<Users size={20} color={colors.faint} />} title="Loading reviews" loading />
                  ) : reviewsQuery.isError ? (
                    <SectionMessage
                      icon={<TriangleAlert size={20} color={colors.danger} />}
                      title={describeError(reviewsQuery.error).title}
                      body={`Reviews could not be loaded. ${describeError(reviewsQuery.error).body}`}
                      onRetry={() => void reviewsQuery.refetch()}
                    />
                  ) : reviews.length === 0 ? (
                    <SectionMessage icon={<Users size={20} color={colors.faint} />} title="No reviews yet" />
                  ) : (
                    reviews.map((review, index) => (
                      <View key={review.id}>
                        {index > 0 ? <Separator inset={62} /> : null}
                        <ReviewRow review={review} onAuthorPress={openAuthor} />
                      </View>
                    ))
                  )}
                </Group>
              )}

              {tab !== "checks" ? <LoadMoreFooter {...paginationProps(activeQuery)} /> : null}

              {!pull.merged ? (
                <Group
                  index={8}
                  header="Pull request actions"
                  footer={
                    pullState === "open"
                      ? "Closing does not merge anything. The branch stays, and this can be reopened."
                      : "Reopening puts this back in the open list. Nothing merges until someone merges it on GitHub."
                  }
                  style={{ marginTop: 16 }}
                >
                  {stateError ? (
                    <>
                      <View accessibilityLiveRegion="polite" style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 }}>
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
                  {confirmingState ? (
                    <View style={{ paddingHorizontal: 16, paddingVertical: 14 }}>
                      <Text style={{ fontFamily: fonts.body, fontSize: 14.5, lineHeight: 20, color: colors.text }}>
                        {pullState === "open"
                          ? `Close pull request #${pull.number} without merging?`
                          : `Reopen pull request #${pull.number}?`}
                      </Text>
                      <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={
                            setState.isPending
                              ? pullState === "open" ? "Closing pull request" : "Reopening pull request"
                              : pullState === "open" ? "Confirm close pull request" : "Confirm reopen pull request"
                          }
                          accessibilityState={{ disabled: setState.isPending, busy: setState.isPending }}
                          disabled={setState.isPending}
                          onPress={changeState}
                          style={({ pressed }) => ({
                            flex: 1, minHeight: 46, borderRadius: 14,
                            flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7,
                            backgroundColor: pressed ? colors.accentPressed : colors.accent,
                            opacity: setState.isPending ? 0.55 : 1,
                          })}
                        >
                          {setState.isPending ? (
                            <ActivityIndicator size="small" color={colors.onAccent} />
                          ) : (
                            <Check size={17} color={colors.onAccent} />
                          )}
                          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.onAccent }}>
                            {setState.isPending
                              ? pullState === "open" ? "Closing" : "Reopening"
                              : pullState === "open" ? "Close pull request" : "Reopen pull request"}
                          </Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Cancel"
                          disabled={setState.isPending}
                          onPress={() => setConfirmingState(false)}
                          style={({ pressed }) => ({
                            width: 46, minHeight: 46, borderRadius: 14,
                            alignItems: "center", justifyContent: "center",
                            backgroundColor: pressed ? colors.glassPressed : colors.glass,
                            borderWidth: 1, borderColor: colors.separator,
                            opacity: setState.isPending ? 0.55 : 1,
                          })}
                        >
                          <X size={18} color={colors.text} />
                        </Pressable>
                      </View>
                    </View>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={pullState === "open" ? "Close pull request" : "Reopen pull request"}
                      onPress={() => {
                        setState.reset();
                        setConfirmingState(true);
                      }}
                      style={({ pressed }) => ({
                        minHeight: 54, flexDirection: "row", alignItems: "center",
                        justifyContent: "center", gap: 8, paddingHorizontal: 16,
                        backgroundColor: pressed ? colors.glassPressed : "transparent",
                      })}
                    >
                      {pullState === "open" ? (
                        <GitPullRequestClosed size={18} color={colors.secondary} />
                      ) : (
                        <RotateCcw size={18} color={colors.text} />
                      )}
                      <Text style={{ fontFamily: fonts.bodySemi, fontSize: 16, color: colors.text }}>
                        {pullState === "open" ? "Close pull request" : "Reopen pull request"}
                      </Text>
                    </Pressable>
                  )}
                </Group>
              ) : null}


              <Text
                style={{
                  marginTop: 16, paddingHorizontal: 32, textAlign: "center",
                  fontFamily: fonts.body, fontSize: 12.5, lineHeight: 17, color: colors.faint,
                }}
              >
                Merging stays on GitHub. Heracles reads, discusses, and reports.
              </Text>
            </>
          ) : null}
        </DetailScaffold>

        {validNumber && pull ? (
          <Composer owner={owner} name={name} number={number} />
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

import { memo, useEffect } from "react";
import { Pressable, Share, Text, View } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,

  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useRouter, type Href } from "expo-router";
import { BookMarked, Check, ChevronRight, GitFork, Star } from "lucide-react-native";

import type { GitHubPerson, GitHubRepository } from "@/github/types";
import { Avatar, Badge, ButtonStatusIcon, IconSquare } from "@/design/components";
import { haptic } from "@/design/detail";
import { springs, useReducedMotion } from "@/design/motion";
import { colors, fonts, mono, rowSubtitle, rowTitle } from "@/design/theme";
import { formatCount, formatRelativeTime, languageColor } from "@/lib/format";
import { useThemeScheme } from "@/lib/theme";

/**
 * Repository as a grouped list row: tinted icon square or owner avatar,
 * semibold name, quiet description, mono metadata, stars and chevron
 * on the right. Separator is owned by the group.
 */
export const RepositoryRow = memo(function RepositoryRow({
  repo,
  showOwner = false,
}: {
  repo: GitHubRepository;
  showOwner?: boolean;
}) {
  useThemeScheme();
  const router = useRouter();
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const highlight = useSharedValue(0);
  const pressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    backgroundColor: interpolateColor(
      highlight.value,
      [0, 1],
      [colors.fadeFrom, colors.wash],
    ),
  }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open repository ${repo.fullName}`}
      onLongPress={() => { haptic(); void Share.share({ message: repo.htmlUrl, url: repo.htmlUrl }); }}
      onPress={() =>
        router.push(
          `/repo/${encodeURIComponent(repo.ownerLogin)}/${encodeURIComponent(repo.name)}` as Href,
        )
      }
      onPressIn={() => {
        if (reduced) return;
        scale.value = withSpring(0.985, springs.snappy);
        highlight.value = withSpring(1, springs.snappy);
      }}
      onPressOut={() => {
        if (reduced) return;
        scale.value = withSpring(1, springs.snappy);
        highlight.value = withSpring(0, springs.snappy);
      }}
    >
      <Animated.View style={pressStyle}>
      <View style={{ flexDirection: "row", paddingHorizontal: 16, paddingVertical: 13, minHeight: 64 }}>
        {showOwner ? (
          <Avatar uri={repo.ownerAvatarUrl} login={repo.ownerLogin} size={36} />
        ) : (
          <IconSquare size={36} tint={colors.wash}>
            <BookMarked size={17} color={colors.muted} />
          </IconSquare>
        )}
        <View style={{ flex: 1, marginLeft: 12, paddingRight: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text style={[rowTitle, { flexShrink: 1 }]} numberOfLines={1}>
              {showOwner ? repo.fullName : repo.name}
            </Text>
            {repo.isPrivate ? (
              <View style={{ marginLeft: 8 }}><Badge label="Private" tone="danger" /></View>
            ) : repo.isFork ? (
              <View style={{ marginLeft: 8 }}><Badge label="Fork" /></View>
            ) : null}
          </View>
          {repo.description ? (
            <Text style={[rowSubtitle, { marginTop: 3 }]} numberOfLines={2}>{repo.description}</Text>
          ) : null}
          <View style={{ marginTop: 7, flexDirection: "row", alignItems: "center", flexWrap: "wrap" }}>
            {repo.language ? (
              <View style={{ flexDirection: "row", alignItems: "center", marginRight: 14 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: languageColor(repo.language) }} />
                <Text style={{ ...mono, marginLeft: 6, fontSize: 12, color: colors.muted }}>{repo.language}</Text>
              </View>
            ) : null}
            <View style={{ flexDirection: "row", alignItems: "center", marginRight: 14 }}>
              <GitFork size={13} color={colors.faint} />
              <Text style={{ ...mono, marginLeft: 5, fontSize: 12, color: colors.muted }}>{formatCount(repo.forks)}</Text>
            </View>
            <Text style={{ ...mono, fontSize: 12, color: colors.faint }}>{formatRelativeTime(repo.updatedAt)}</Text>
          </View>
        </View>
        <View style={{ alignItems: "flex-end", justifyContent: "center", flexShrink: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Star size={13} color={colors.star} />
            <Text style={{ ...mono, marginLeft: 5, fontSize: 12.5, color: colors.secondary }}>{formatCount(repo.stars)}</Text>
          </View>
          <View style={{ marginTop: 8, minHeight: 20, justifyContent: "center" }}>
            <ChevronRight size={16} color={colors.faint} />
          </View>
        </View>
      </View>
      </Animated.View>
    </Pressable>
  );
});

/**
 * Person as a grouped list row: circular avatar, name, mono username,
 * mutual label, small glass follow pill with a 44px touch target.
 * The pill morphs between Follow and Following: background and border
 * colors interpolate, width springs through layout, the check pops in.
 */
export const PersonRow = memo(function PersonRow({
  person,
  isMutual,
  isFollowing,
  onToggleFollow,
  followBusy,
  showFollow = true,
}: {
  person: GitHubPerson;
  isMutual: boolean;
  isFollowing: boolean;
  /**
   * Stable id-based handler shared by every row. It receives the
   * person and the current following state, so parents pass one
   * useCallback instead of a fresh closure per row and memoization
   * holds while scrolling.
   */
  onToggleFollow: (person: GitHubPerson, isFollowing: boolean) => void;
  /** True only for the row whose follow action is in flight. */
  followBusy: boolean;
  showFollow?: boolean;
}) {
  useThemeScheme();
  const router = useRouter();
  const reduced = useReducedMotion();
  const followingProgress = useSharedValue(isFollowing ? 1 : 0);
  const pillScale = useSharedValue(1);
  const profileScale = useSharedValue(1);

  useEffect(() => {
    followingProgress.value = reduced
      ? isFollowing ? 1 : 0
      : withSpring(isFollowing ? 1 : 0, springs.indicator);
  }, [followingProgress, isFollowing, reduced]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pillScale.value }],
    backgroundColor: interpolateColor(
      followingProgress.value,
      [0, 1],
      [colors.accent, colors.washStrong],
    ),
    borderColor: interpolateColor(
      followingProgress.value,
      [0, 1],
      [colors.accentBorder, colors.washStrong],
    ),
  }));
  const profileStyle = useAnimatedStyle(() => ({
    transform: [{ scale: profileScale.value }],
  }));

  return (
    <View style={{ minHeight: 68, flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 10 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open profile of ${person.login}`}
        onLongPress={() => { haptic(); void Share.share({ message: person.htmlUrl, url: person.htmlUrl }); }}
        onPress={() => router.push(`/user/${encodeURIComponent(person.login)}` as Href)}
        onPressIn={() => {
          if (!reduced) profileScale.value = withSpring(0.97, springs.snappy);
        }}
        onPressOut={() => {
          if (!reduced) profileScale.value = withSpring(1, springs.snappy);
        }}
        style={{ flex: 1 }}
      >
        <Animated.View style={[{ flexDirection: "row", alignItems: "center" }, profileStyle]}>
          <Avatar uri={person.avatarUrl} login={person.login} size={44} />
          <View style={{ marginLeft: 12, flex: 1, paddingRight: 8 }}>
            <Text style={rowTitle} numberOfLines={1}>{person.login}</Text>
            <View style={{ marginTop: 2, flexDirection: "row", alignItems: "center" }}>
              <Text style={{ ...mono, fontSize: 12, color: colors.muted }} numberOfLines={1}>@{person.login}</Text>
              {isMutual ? (
                <Text style={{ marginLeft: 8, fontFamily: fonts.bodySemi, fontSize: 12, color: colors.accentText }}>
                  Mutual
                </Text>
              ) : null}
            </View>
          </View>
        </Animated.View>
      </Pressable>
      {!showFollow ? (
        <Badge label="You" tone="accent" />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isFollowing ? `Unfollow ${person.login}` : `Follow ${person.login}`}
          accessibilityState={{ disabled: followBusy, busy: followBusy, selected: isFollowing }}
          disabled={followBusy}
          onPress={() => {
            haptic();
            onToggleFollow(person, isFollowing);
          }}
          onPressIn={() => {
            if (!reduced && !followBusy) pillScale.value = withSpring(0.94, springs.snappy);
          }}
          onPressOut={() => {
            if (!reduced) pillScale.value = withSpring(1, springs.snappy);
          }}
          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
        >
          <Animated.View
            layout={
              reduced
                ? undefined
                : LinearTransition.springify()
                    .damping(springs.indicator.damping)
                    .stiffness(springs.indicator.stiffness)
            }
            style={[
              {
                minWidth: 96, minHeight: 38, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 14,
                flexDirection: "row", alignItems: "center", justifyContent: "center",
                borderWidth: 1,
              },
              pillStyle,
            ]}
          >
            {followBusy ? (
              <View style={{ marginRight: 5 }}>
                <ButtonStatusIcon
                  loading
                  size={13}
                  color={isFollowing ? colors.secondary : colors.onAccent}
                />
              </View>
            ) : isFollowing ? (
              <Animated.View
                entering={reduced ? undefined : FadeIn.duration(180)}
                exiting={reduced ? undefined : FadeOut.duration(120)}
                style={{ marginRight: 5 }}
              >
                <Check size={13} color={colors.secondary} />
              </Animated.View>
            ) : null}
            <Animated.Text
              key={isFollowing ? "following" : "follow"}
              entering={reduced ? undefined : FadeIn.duration(180)}
              style={{
                fontFamily: fonts.bodySemi, fontSize: 13.5, letterSpacing: -0.1,
                color: isFollowing ? colors.secondary : colors.onAccent,
              }}
            >
              {isFollowing ? "Following" : "Follow"}
            </Animated.Text>
          </Animated.View>
        </Pressable>
      )}
    </View>
  );
});

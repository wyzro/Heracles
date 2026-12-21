import { useCallback, useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";

import {
  EmptyState, ErrorState, Group, PreviewBanner, SegmentedControl,
  SkeletonRows,
} from "@/design/components";
import { DetailScaffold } from "@/design/detail";
import { loadNextPage, paginationProps, VirtualList } from "@/design/list";
import { PersonRow } from "@/design/rows";
import { colors, fonts } from "@/design/theme";
import { describeError } from "@/github/errors";
import type { GitHubPerson } from "@/github/types";
import {
  flattenPages, useFollowers, useFollowing, useFollowMutation, usePeople, useUser,
} from "@/lib/queries";
import { useCurrentUser, useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

type Segment = "followers" | "following";

export default function UserPeople() {
  useThemeScheme();
  const params = useLocalSearchParams<{ login: string; kind?: string }>();
  const login = typeof params.login === "string" ? params.login : "";
  const initialKind: Segment = params.kind === "following" ? "following" : "followers";
  const [segment, setSegment] = useState<Segment>(initialKind);
  const [actionError, setActionError] = useState<string | null>(null);

  const currentUser = useCurrentUser();
  const { isPreview } = useSession();
  const userQuery = useUser(login);
  // Both sides load their first page; only the visible list grows on
  // scroll. Own connections stay at their first page and only feed
  // the mutual and following labels.
  const followers = usePeople(login, "followers");
  const following = usePeople(login, "following");
  const ownFollowers = useFollowers();
  const ownFollowing = useFollowing();
  const followMutation = useFollowMutation();

  // A deep link or a new profile can change the requested kind while
  // this screen stays mounted. Follow the param when it changes.
  useEffect(() => {
    setSegment(initialKind);
  }, [initialKind, login]);

  const people = segment === "followers" ? followers : following;
  const entries = useMemo(
    () => flattenPages(people.data),
    [people.data],
  );
  const ownFollowingLogins = useMemo(
    () => new Set(flattenPages(ownFollowing.data).map((person) => person.login)),
    [ownFollowing.data],
  );
  const ownFollowerLogins = useMemo(
    () => new Set(flattenPages(ownFollowers.data).map((person) => person.login)),
    [ownFollowers.data],
  );
  const busyLogin = followMutation.isPending
    ? followMutation.variables?.person.login
    : undefined;

  const refreshing =
    (people.isRefetching || userQuery.isRefetching) &&
    !people.isFetchingNextPage;

  const toggleFollow = useCallback(
    (person: GitHubPerson, isFollowing: boolean) => {
      setActionError(null);
      followMutation.mutate(
        { person, follow: !isFollowing },
        {
          onError: (error) => {
            const described = describeError(error);
            setActionError(`${described.title}. ${described.body}`);
          },
        },
      );
    },
    [followMutation],
  );

  const renderPerson = useCallback(
    ({ item: person }: { item: GitHubPerson }) => {
      const isFollowing = ownFollowingLogins.has(person.login);
      return (
        <PersonRow
          person={person}
          isMutual={isFollowing && ownFollowerLogins.has(person.login)}
          isFollowing={isFollowing}
          showFollow={person.login !== currentUser.login}
          followBusy={busyLogin === person.login}
          onToggleFollow={toggleFollow}
        />
      );
    },
    [busyLogin, currentUser.login, ownFollowerLogins, ownFollowingLogins, toggleFollow],
  );

  const showRows = !people.isPending && entries.length > 0;

  return (
    <DetailScaffold
      title={`@${login}`}
      refreshing={refreshing}
      onRefresh={() => {
        void people.refetch();
        void userQuery.refetch();
      }}
      virtualized
    >
      <VirtualList
        data={showRows ? entries : []}
        renderItem={renderPerson}
        keyExtractor={(person) => String(person.id)}
        itemHeight={68}
        separatorInset={72}
        groupHeader={segment === "followers" ? "Followers" : "Following"}
        groupMarginTop={18}
        extraData={[segment, busyLogin]}
        onEndReached={() => loadNextPage(people)}
        pagination={paginationProps(people, `${entries.length} ${segment} loaded`)}
        header={
          <>
            {isPreview ? <PreviewBanner /> : null}
            <SegmentedControl
              options={[
                { value: "followers", label: "Followers", count: userQuery.data?.followers },
                { value: "following", label: "Following", count: userQuery.data?.following },
              ]}
              value={segment}
              onChange={setSegment}
            />
            {actionError ? (
              <Group index={0} style={{ marginTop: 16 }}>
                <View style={{ padding: 16, backgroundColor: colors.dangerSoft }}>
                  <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.text }}>
                    {actionError}
                  </Text>
                </View>
              </Group>
            ) : null}
          </>
        }
        empty={
          people.isPending ? (
            <SkeletonRows />
          ) : people.isError && entries.length === 0 ? (
            <ErrorState error={people.error} onRetry={() => void people.refetch()} />
          ) : (
            <EmptyState
              title={segment === "followers" ? "No followers yet" : "Not following anyone yet"}
            />
          )
        }
      />
    </DetailScaffold>
  );
}

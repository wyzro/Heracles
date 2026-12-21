import { memo, useCallback, useMemo, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { ExternalLink, GitBranch, GitCompare, ShieldCheck, Tag } from "lucide-react-native";

import {
  Badge, EmptyState, ErrorState, Group, IconSquare, ListRow, PreviewBanner,
  SegmentedControl, SkeletonRows, ToolbarButton,
} from "@/design/components";
import { DetailScaffold } from "@/design/detail";
import { loadNextPage, paginationProps, VirtualList } from "@/design/list";
import { firstParam } from "@/design/repo-shared";
import { colors, fonts, mono, rowSubtitle } from "@/design/theme";
import type { Branch, Tag as GitTag } from "@/github/types";
import { flattenPages, useBranches, useTags } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

type Tab = "branches" | "tags";

const BranchRow = memo(function BranchRow({
  branch, onPressRef,
}: {
  branch: Branch;
  onPressRef: (kind: Tab, ref: string) => void;
}) {
  useThemeScheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Open branch ${branch.name} on GitHub${branch.isDefault ? ", default branch" : ""}${branch.protected ? ", protected" : ""}`}
      onPress={() => onPressRef("branches", branch.name)}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.glassPressed : "transparent",
      })}
    >
      <View
        style={{
          minHeight: 62, flexDirection: "row", alignItems: "center",
          paddingHorizontal: 16, paddingVertical: 11,
        }}
      >
        <IconSquare tint={branch.isDefault ? colors.wash : colors.washStrong} size={34}>
          <GitBranch size={17} color={branch.isDefault ? colors.secondary : colors.bronze} />
        </IconSquare>
        <View style={{ flex: 1, marginLeft: 12, paddingRight: 10 }}>
          <Text style={{ ...mono, fontSize: 14.5, color: colors.text }} numberOfLines={2}>
            {branch.name}
          </Text>
          {(branch.isDefault || branch.protected) ? (
            <View style={{ marginTop: 6, flexDirection: "row", flexWrap: "wrap" }}>
              {branch.isDefault ? (
                <View style={{ marginRight: 6, marginBottom: 2 }}>
                  <Badge label="Default" tone="accent" />
                </View>
              ) : null}
              {branch.protected ? (
                <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 2 }}>
                  <ShieldCheck size={11} color={colors.secondary} />
                  <Text
                    style={{
                      marginLeft: 5, fontFamily: fonts.bodySemi,
                      fontSize: 11, color: colors.secondary,
                    }}
                  >
                    Protected
                  </Text>
                </View>
              ) : null}
            </View>
          ) : (
            <Text style={[rowSubtitle, { color: colors.muted }, { marginTop: 3, fontSize: 12.5 }]}>
              Branch
            </Text>
          )}
        </View>
        <View style={{ backgroundColor: colors.wash, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 }}>
          <Text style={{ ...mono, fontSize: 11.5, color: colors.secondary }}>
            {branch.sha.slice(0, 7)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
});

const TagRow = memo(function TagRow({
  tag, onPressRef,
}: {
  tag: GitTag;
  onPressRef: (kind: Tab, ref: string) => void;
}) {
  useThemeScheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Open tag ${tag.name} on GitHub`}
      onPress={() => onPressRef("tags", tag.name)}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.glassPressed : "transparent",
      })}
    >
      <View
        style={{
          minHeight: 62, flexDirection: "row", alignItems: "center",
          paddingHorizontal: 16, paddingVertical: 11,
        }}
      >
        <IconSquare tint={colors.washStrong} size={34}>
          <Tag size={17} color={colors.bronze} />
        </IconSquare>
        <View style={{ flex: 1, marginLeft: 12, paddingRight: 10 }}>
          <Text style={{ ...mono, fontSize: 14.5, color: colors.text }} numberOfLines={2}>
            {tag.name}
          </Text>
          <Text style={[rowSubtitle, { color: colors.muted }, { marginTop: 3, fontSize: 12.5 }]}>
            Tag
          </Text>
        </View>
        <View style={{ backgroundColor: colors.wash, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 }}>
          <Text style={{ ...mono, fontSize: 11.5, color: colors.secondary }}>
            {tag.sha.slice(0, 7)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
});

type RefItem =
  | { kind: "branches"; key: string; branch: Branch }
  | { kind: "tags"; key: string; tag: GitTag };

export default function BranchesScreen() {
  useThemeScheme();
  const params = useLocalSearchParams<{
    owner?: string | string[];
    name?: string | string[];
    tab?: string | string[];
  }>();
  const owner = firstParam(params.owner);
  const name = firstParam(params.name);
  const [tab, setTab] = useState<Tab>(firstParam(params.tab) === "tags" ? "tags" : "branches");
  const { isPreview } = useSession();
  const router = useRouter();

  const branchesQuery = useBranches(owner, name);
  const tagsQuery = useTags(owner, name);

  const branches = useMemo(() => {
    const all = flattenPages(branchesQuery.data);
    return [...all].sort((a, b) => {
      if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    });
  }, [branchesQuery.data]);
  const tags = useMemo(() => flattenPages(tagsQuery.data), [tagsQuery.data]);

  const active = tab === "branches" ? branchesQuery : tagsQuery;
  const defaultBranch = branches.find((branch) => branch.isDefault);

  const openRef = useCallback(
    (kind: Tab, ref: string) => {
      const encodedRef = ref.split("/").map(encodeURIComponent).join("/");
      const url = kind === "branches"
        ? `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/tree/${encodedRef}`
        : `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/releases/tag/${encodedRef}`;
      void Linking.openURL(url);
    },
    [name, owner],
  );
  const items = useMemo<RefItem[]>(
    () =>
      tab === "branches"
        ? branches.map((branch) => ({ kind: "branches" as const, key: branch.name, branch }))
        : tags.map((tag) => ({ kind: "tags" as const, key: tag.name, tag })),
    [branches, tab, tags],
  );
  const renderItem = useCallback(
    ({ item }: { item: RefItem }) =>
      item.kind === "branches" ? (
        <BranchRow branch={item.branch} onPressRef={openRef} />
      ) : (
        <TagRow tag={item.tag} onPressRef={openRef} />
      ),
    [openRef],
  );
  const showRows = !active.isPending && items.length > 0;

  return (
    <DetailScaffold
      title="Branches"
      fragment="Lines of work, marks of release."
      toolbar={(
        <ToolbarButton
          label={`Open ${tab} on GitHub`}
          onPress={() => void Linking.openURL(
            `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/${tab}`,
          )}
        >
          <ExternalLink size={17} color={colors.text} />
        </ToolbarButton>
      )}
      refreshing={active.isRefetching && !active.isFetchingNextPage}
      onRefresh={() => {
        void branchesQuery.refetch();
        void tagsQuery.refetch();
      }}
      virtualized
    >
      <VirtualList
        data={showRows ? items : []}
        renderItem={renderItem}
        keyExtractor={(item) => `${item.kind}-${item.key}`}
        separatorInset={62}
        groupHeader={tab === "branches" ? "Branches" : "Tags"}
        groupMarginTop={16}
        extraData={tab}
        onEndReached={() => loadNextPage(active)}
        pagination={paginationProps(
          active,
          tab === "branches"
            ? `${branches.length} ${branches.length === 1 ? "branch" : "branches"}`
            : `${tags.length} ${tags.length === 1 ? "tag" : "tags"}`,
        )}
        header={
          <>
            {isPreview ? <PreviewBanner /> : null}
            <SegmentedControl
              options={[
                { value: "branches", label: "Branches", count: branches.length },
                { value: "tags", label: "Tags", count: tags.length },
              ]}
              value={tab}
              onChange={setTab}
            />
            <View style={{ paddingHorizontal: 20, marginTop: 14 }}>
              <Text style={{ ...mono, fontSize: 12.5, color: colors.muted }} numberOfLines={1}>
                {owner} / {name}
                {defaultBranch ? ` \u00b7 default ${defaultBranch.name}` : ""}
              </Text>
            </View>
            <Group index={0} style={{ marginTop: 16 }}>
              <ListRow
                icon={<GitCompare size={20} color={colors.secondary} />}
                title="Compare"
                subtitle={defaultBranch ? `${defaultBranch.name} and a tag, branch, or commit` : "Two refs"}
                chevron
                accessibilityLabel="Compare two refs"
                onPress={() => router.push(
                  `/repo/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/compare` as Href,
                )}
              />
            </Group>
          </>
        }
        empty={
          active.isPending ? (
            <SkeletonRows count={7} variant="row" />
          ) : active.isError && items.length === 0 ? (
            <ErrorState error={active.error} onRetry={() => void active.refetch()} context="repository" />
          ) : (
            <EmptyState
              title={tab === "branches" ? "No branches" : "No tags"}
            />
          )
        }
      />
    </DetailScaffold>
  );
}

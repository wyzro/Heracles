import { useEffect, useMemo, useRef, useState } from "react";
import { Linking, Pressable, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import {
  ArrowLeftRight, ExternalLink, GitCommitHorizontal, GitCompare,
} from "lucide-react-native";

import {
  EmptyState, Group, ListRow, Separator, ToolbarButton,
} from "@/design/components";
import { DetailScaffold, StatGroup } from "@/design/detail";
import { DiffFileView } from "@/design/diff-view";
import { colors, fonts, mono } from "@/design/theme";
import { formatRelativeTime } from "@/lib/format";
import {
  flattenPages, useCompare, useLatestRelease, useRepository, useTags,
} from "@/lib/queries";
import {
  ActionButton, RepoCaption, SectionEmpty, SectionError, SectionLoading,
  firstParam, githubRepoUrl,
} from "@/design/repo-shared";
import { useThemeScheme } from "@/lib/theme";

function RefInput({ label, value, placeholder, onChangeText }: {
  label: string;
  value: string;
  placeholder: string;
  onChangeText: (value: string) => void;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ flex: 1 }}>
      <Text style={{
        fontFamily: fonts.bodySemi, fontSize: 11, letterSpacing: 0.8,
        textTransform: "uppercase", color: colors.muted, marginBottom: 7,
      }}>
        {label}
      </Text>
      <View style={{
        minHeight: 50, borderRadius: 14, borderWidth: 1,
        borderColor: focused ? colors.whisperSoft : colors.separator,
        backgroundColor: colors.raised,
        justifyContent: "center", paddingHorizontal: 12,
      }}>
        <TextInput
          accessibilityLabel={`${label} ref`}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          placeholderTextColor={colors.faint}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="done"
          style={[
            { ...mono, fontSize: 14, color: colors.text, paddingVertical: 10 },
            { outlineStyle: "none" } as never,
          ]}
        />
      </View>
    </View>
  );
}

export default function CompareScreen() {
  useThemeScheme();
  const params = useLocalSearchParams<{
    owner?: string | string[];
    name?: string | string[];
    base?: string | string[];
    head?: string | string[];
  }>();
  const owner = firstParam(params.owner);
  const name = firstParam(params.name);
  const router = useRouter();

  const repoQuery = useRepository(owner, name);
  const tagsQuery = useTags(owner, name);
  const latestQuery = useLatestRelease(owner, name);
  const tags = useMemo(() => flattenPages(tagsQuery.data), [tagsQuery.data]);

  const [baseText, setBaseText] = useState(firstParam(params.base));
  const [headText, setHeadText] = useState(firstParam(params.head));
  const [applied, setApplied] = useState<{ base: string; head: string } | null>(null);
  const touched = useRef(false);
  const autoApplied = useRef(false);

  const defaultBranch = repoQuery.data?.defaultBranch ?? "";
  const latestTag = latestQuery.data?.tag ?? tags[0]?.name ?? "";

  // Prefill once: latest tag as base, default branch as head, unless the
  // route already named a ref or the user started typing.
  useEffect(() => {
    if (touched.current) return;
    if (!baseText && latestTag) setBaseText(latestTag);
    if (!headText && defaultBranch) setHeadText(defaultBranch);
  }, [baseText, headText, latestTag, defaultBranch]);

  useEffect(() => {
    if (autoApplied.current) return;
    const base = baseText.trim();
    const head = headText.trim();
    if (base && head && base !== head) {
      autoApplied.current = true;
      setApplied({ base, head });
    }
  }, [baseText, headText]);

  const compareQuery = useCompare(
    owner, name, applied?.base ?? "", applied?.head ?? "",
  );
  const result = compareQuery.data;
  const sameRef = baseText.trim() !== "" && baseText.trim() === headText.trim();
  const canCompare = baseText.trim() !== "" && headText.trim() !== "" && !sameRef;
  const dirty = applied !== null
    && (applied.base !== baseText.trim() || applied.head !== headText.trim());

  const additions = result?.files.reduce((sum, file) => sum + file.additions, 0) ?? 0;
  const deletions = result?.files.reduce((sum, file) => sum + file.deletions, 0) ?? 0;

  function apply() {
    if (!canCompare) return;
    autoApplied.current = true;
    setApplied({ base: baseText.trim(), head: headText.trim() });
  }

  function swap() {
    touched.current = true;
    setBaseText(headText);
    setHeadText(baseText);
    if (applied) setApplied({ base: applied.head, head: applied.base });
  }

  return (
    <DetailScaffold
      title="Compare"
      toolbar={(
        <ToolbarButton
          label="Open compare on GitHub"
          onPress={() => void Linking.openURL(
            result?.htmlUrl
              || githubRepoUrl(
                owner, name,
                applied
                  ? `/compare/${encodeURIComponent(applied.base)}...${encodeURIComponent(applied.head)}`
                  : "/compare",
              ),
          )}
        >
          <ExternalLink size={20} color={colors.text} />
        </ToolbarButton>
      )}
      refreshing={compareQuery.isRefetching}
      onRefresh={() => void compareQuery.refetch()}
    >
      <RepoCaption owner={owner} name={name} />

      <Group index={0} style={{ marginTop: 16 }}>
        <View style={{ paddingHorizontal: 16, paddingVertical: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-end" }}>
            <RefInput
              label="Base"
              value={baseText}
              placeholder={latestTag || "tag or branch"}
              onChangeText={(value) => {
                touched.current = true;
                setBaseText(value);
              }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Swap base and head"
              onPress={swap}
              style={({ pressed }) => ({
                width: 44, height: 50, marginHorizontal: 4,
                alignItems: "center", justifyContent: "center",
                opacity: pressed ? 0.55 : 1,
              })}
            >
              <ArrowLeftRight size={20} color={colors.secondary} />
            </Pressable>
            <RefInput
              label="Head"
              value={headText}
              placeholder={defaultBranch || "branch"}
              onChangeText={(value) => {
                touched.current = true;
                setHeadText(value);
              }}
            />
          </View>
          {sameRef ? (
            <Text style={{
              marginTop: 10, fontFamily: fonts.body, fontSize: 13.5, color: colors.muted,
            }}>
              Base and head are the same ref.
            </Text>
          ) : null}
          <View style={{ marginTop: 14 }}>
            <ActionButton
              label={dirty || !applied ? "Compare" : "Compared"}
              icon={<GitCompare size={18} color={colors.onAccent} />}
              filled
              disabled={!canCompare || (!dirty && applied !== null)}
              loading={compareQuery.isFetching && applied !== null}
              success={!dirty && applied !== null && !compareQuery.isFetching}
              onPress={apply}
            />
          </View>
        </View>
      </Group>

      {!applied ? (
        repoQuery.isPending || tagsQuery.isPending ? (
          <Group index={1}><SectionLoading /></Group>
        ) : (
          <EmptyState
            title="Pick two refs"
            body="A tag, branch, or commit on each side."
          />
        )
      ) : compareQuery.isPending ? (
        <Group index={1}><SectionLoading /></Group>
      ) : compareQuery.isError ? (
        <Group index={1}>
          <SectionError
            error={compareQuery.error}
            onRetry={() => void compareQuery.refetch()}
            note={`Comparing ${applied.base} with ${applied.head} failed. Check both refs exist in this repository.`}
          />
        </Group>
      ) : !result ? (
        <EmptyState title="No comparison" body="Try two different refs." />
      ) : (
        <>
          <Group index={1} header={`${applied.base} ... ${applied.head}`}>
            <View style={{
              minHeight: 56, flexDirection: "row", alignItems: "center",
              paddingHorizontal: 16, paddingVertical: 10,
            }}>
              <GitCompare size={20} color={colors.secondary} />
              <Text style={{
                marginLeft: 12, flex: 1, fontFamily: fonts.bodySemi,
                fontSize: 15.5, color: colors.text, textTransform: "capitalize",
              }}>
                {result.status}
              </Text>
              <Text style={{ ...mono, fontSize: 12.5, color: colors.muted }}>
                +{additions} -{deletions}
              </Text>
            </View>
            <View style={{ paddingBottom: 8 }}>
              <StatGroup
                index={0}
                stats={[
                  { label: "Ahead", value: result.aheadBy },
                  { label: "Behind", value: result.behindBy },
                  { label: "Commits", value: result.totalCommits },
                  { label: "Files", value: result.files.length },
                ]}
              />
            </View>
          </Group>

          <Group index={2} header="Commits">
            {result.commits.length === 0 ? (
              <SectionEmpty text="No commits between these refs." />
            ) : (
              result.commits.map((commit, index) => (
                <View key={commit.sha}>
                  {index > 0 ? <Separator inset={48} /> : null}
                  <ListRow
                    icon={<GitCommitHorizontal size={20} color={colors.secondary} />}
                    title={commit.message.split("\n")[0] ?? commit.sha.slice(0, 7)}
                    subtitle={`${commit.authorName} · ${formatRelativeTime(commit.date)}`}
                    value={commit.sha.slice(0, 7)}
                    valueMono
                    chevron
                    accessibilityLabel={`Open commit ${commit.sha.slice(0, 7)}: ${commit.message.split("\n")[0] ?? ""}`}
                    onPress={() => router.push(
                      `/repo/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/commit/${encodeURIComponent(commit.sha)}` as Href,
                    )}
                  />
                </View>
              ))
            )}
          </Group>

          <Group index={3} header="Files">
            {result.files.length === 0 ? (
              <SectionEmpty text="No file changes." />
            ) : (
              <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
                {result.files.map((file, index) => (
                  <View
                    key={`${file.filename}-${index}`}
                    style={{ marginTop: index > 0 ? 10 : 0 }}
                  >
                    <DiffFileView file={file} defaultExpanded={false} />
                  </View>
                ))}
              </View>
            )}
          </Group>

          {result.htmlUrl ? (
            <Group index={4}>
              <ListRow
                icon={<ExternalLink size={20} color={colors.secondary} />}
                title="Open on GitHub"
                chevron
                accessibilityLabel="Open comparison on GitHub"
                onPress={() => void Linking.openURL(result.htmlUrl)}
              />
            </Group>
          ) : null}
        </>
      )}
    </DetailScaffold>
  );
}

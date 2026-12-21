import { useMemo } from "react";
import { Linking, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import {
  BookOpen, Check, ExternalLink, GitPullRequest, HeartHandshake,
  ListChecks, MessageSquare, Milestone, Scale, Tag, X,
} from "lucide-react-native";

import {
  Group, ListRow, Separator, ToolbarButton,
} from "@/design/components";
import { ProportionBar, } from "@/design/motion";
import { DetailScaffold, StatGroup } from "@/design/detail";
import { colors, fonts, mono, rowSubtitle, rowTitle } from "@/design/theme";
import { formatCount, languageColor } from "@/lib/format";
import {
  flattenPages, useCommitActivity, useCommunity, useLabels,
  useLanguages, useMilestones, useTraffic,
} from "@/lib/queries";
import {
  RepoCaption, SectionEmpty, SectionError, SectionLoading,
  firstParam, formatDate, githubRepoUrl,
} from "@/design/repo-shared";
import { useThemeScheme } from "@/lib/theme";

export default function InsightsScreen() {
  useThemeScheme();
  const params = useLocalSearchParams<{ owner?: string | string[]; name?: string | string[] }>();
  const owner = firstParam(params.owner);
  const name = firstParam(params.name);

  const languagesQuery = useLanguages(owner, name);
  const activityQuery = useCommitActivity(owner, name);
  const communityQuery = useCommunity(owner, name);
  const trafficQuery = useTraffic(owner, name);
  const labelsQuery = useLabels(owner, name);
  const milestonesQuery = useMilestones(owner, name);

  const languages = languagesQuery.data ?? [];
  const weeks = useMemo(() => (activityQuery.data ?? []).slice(-12), [activityQuery.data]);
  const maxWeek = Math.max(1, ...weeks.map((week) => week.total));
  const totalCommits = weeks.reduce((sum, week) => sum + week.total, 0);
  const labels = useMemo(() => flattenPages(labelsQuery.data), [labelsQuery.data]);
  const milestones = useMemo(() => flattenPages(milestonesQuery.data), [milestonesQuery.data]);
  const community = communityQuery.data;
  const traffic = trafficQuery.data;

  const checklist = community
    ? [
        { label: "README", ok: community.hasReadme, icon: <BookOpen size={20} color={colors.secondary} /> },
        { label: "License", ok: community.hasLicense, icon: <Scale size={20} color={colors.secondary} /> },
        { label: "Code of conduct", ok: community.hasCodeOfConduct, icon: <HeartHandshake size={20} color={colors.secondary} /> },
        { label: "Contributing guide", ok: community.hasContributing, icon: <ListChecks size={20} color={colors.secondary} /> },
        { label: "Issue template", ok: community.hasIssueTemplate, icon: <MessageSquare size={20} color={colors.secondary} /> },
        { label: "Pull request template", ok: community.hasPullRequestTemplate, icon: <GitPullRequest size={20} color={colors.secondary} /> },
      ]
    : [];

  const refreshing = [
    languagesQuery, activityQuery, communityQuery,
    trafficQuery, labelsQuery, milestonesQuery,
  ].some((query) => query.isRefetching);

  function refreshAll() {
    void languagesQuery.refetch();
    void activityQuery.refetch();
    void communityQuery.refetch();
    void trafficQuery.refetch();
    void labelsQuery.refetch();
    void milestonesQuery.refetch();
  }

  return (
    <DetailScaffold
      title="Insights"
      toolbar={(
        <ToolbarButton
          label="Open insights on GitHub"
          onPress={() => void Linking.openURL(githubRepoUrl(owner, name, "/graphs"))}
        >
          <ExternalLink size={20} color={colors.text} />
        </ToolbarButton>
      )}
      refreshing={refreshing}
      onRefresh={refreshAll}
    >
      <RepoCaption owner={owner} name={name} />

      <Group index={0} header="Languages" style={{ marginTop: 16 }}>
        {languagesQuery.isPending ? (
          <SectionLoading />
        ) : languagesQuery.isError ? (
          <SectionError error={languagesQuery.error} onRetry={() => void languagesQuery.refetch()} />
        ) : languages.length === 0 ? (
          <SectionEmpty text="No language data." />
        ) : (
          <View style={{ paddingHorizontal: 16, paddingVertical: 14 }}>
            <ProportionBar
              segments={languages.map((slice) => ({
                percent: slice.percent,
                color: languageColor(slice.name),
                label: slice.name,
              }))}
            />
            <View style={{ marginTop: 14 }}>
              {languages.map((slice) => (
                <View key={slice.name}                  style={{
                    minHeight: 36, flexDirection: "row", alignItems: "center",
                  }}>
                  <View style={{
                    width: 9, height: 9, borderRadius: 5,
                    backgroundColor: languageColor(slice.name),
                  }} />
                  <Text style={{
                    flex: 1, marginLeft: 10, fontFamily: fonts.bodyMedium,
                    fontSize: 14.5, color: colors.secondary,
                  }} numberOfLines={1}>
                    {slice.name}
                  </Text>
                  <Text style={{ ...mono, fontSize: 12.5, color: colors.muted }}>
                    {slice.percent.toFixed(1)}%
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </Group>

      <Group index={1} header="Commits, last 12 weeks">
        {activityQuery.isPending ? (
          <SectionLoading />
        ) : activityQuery.isError ? (
          <SectionError
            error={activityQuery.error}
            onRetry={() => void activityQuery.refetch()}
            note="Commit activity could not load. GitHub sometimes needs a moment to compute it for a repository."
          />
        ) : weeks.length === 0 ? (
          <SectionEmpty text="No commit activity reported." />
        ) : (
          <View style={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12 }}>
            <View
              accessible
              accessibilityLabel={`${totalCommits} commits in the last ${weeks.length} weeks. Weekly totals: ${weeks.map((week) => week.total).join(", ")}`}
              style={{ height: 96, flexDirection: "row", alignItems: "flex-end" }}
            >
              {weeks.map((week, index) => (
                <View
                  key={`${week.week}-${index}`}
                  style={{ flex: 1, alignItems: "center", justifyContent: "flex-end", height: "100%" }}
                >
                  <Text style={{ ...mono, fontSize: 10.5, color: colors.faint, marginBottom: 5 }}>
                    {week.total > 0 ? week.total : ""}
                  </Text>
                  <View style={{
                    width: "62%",
                    height: Math.max(3, (week.total / maxWeek) * 68),
                    borderRadius: 3,
                    backgroundColor: index === weeks.length - 1
                      ? colors.text
                      : colors.washBar,
                  }} />
                </View>
              ))}
            </View>
            <View style={{
              marginTop: 10, flexDirection: "row", justifyContent: "space-between",
            }}>
              <Text style={{ ...mono, fontSize: 11.5, color: colors.faint }}>
                {weeks[0]?.week ? formatDate(new Date(weeks[0].week * 1000).toISOString()) : "12 weeks ago"}
              </Text>
              <Text style={{ fontFamily: fonts.bodySemi, fontSize: 13, color: colors.secondary }}>
                {formatCount(totalCommits)} commits
              </Text>
              <Text style={{ ...mono, fontSize: 11.5, color: colors.faint }}>now</Text>
            </View>
          </View>
        )}
      </Group>

      <Group index={2} header="Community">
        {communityQuery.isPending ? (
          <SectionLoading />
        ) : communityQuery.isError ? (
          <SectionError error={communityQuery.error} onRetry={() => void communityQuery.refetch()} />
        ) : !community ? (
          <SectionEmpty text="No community profile." />
        ) : (
          <>
            <View style={{
              minHeight: 56, flexDirection: "row", alignItems: "center",
              paddingHorizontal: 16, paddingVertical: 10,
            }}>
              <Text style={[rowTitle, { color: colors.text }, { flex: 1 }]}>Health</Text>
              <Text style={{ ...mono, fontSize: 16, color: colors.text }}>
                {community.healthPercentage}%
              </Text>
            </View>
            <View style={{
              marginHorizontal: 16, marginBottom: 12, height: 5, borderRadius: 3,
              overflow: "hidden", backgroundColor: colors.wash,
            }}>
              <View style={{
                width: `${Math.max(0, Math.min(100, community.healthPercentage))}%`,
                height: 5, borderRadius: 3, backgroundColor: colors.text,
              }} />
            </View>
            {checklist.map((item) => (
              <View key={item.label}>
                <Separator inset={48} />
                <ListRow
                  icon={item.icon}
                  title={item.label}
                  trailing={item.ok
                    ? <Check size={20} color={colors.text} />
                    : <X size={20} color={colors.faint} />}
                  accessibilityLabel={`${item.label}: ${item.ok ? "present" : "missing"}`}
                />
              </View>
            ))}
          </>
        )}
      </Group>

      <Group index={3} header="Traffic, 14 days">
        {trafficQuery.isPending ? (
          <SectionLoading />
        ) : trafficQuery.isError ? (
          <SectionError
            error={trafficQuery.error}
            onRetry={() => void trafficQuery.refetch()}
            note="Traffic needs push access to this repository. Without it, GitHub does not share views or clones."
          />
        ) : !traffic ? (
          <SectionEmpty text="No traffic data." />
        ) : (
          <>
            <View style={{ paddingTop: 6 }}>
              <StatGroup
                index={0}
                stats={[
                  { label: "Views", value: traffic.viewsCount },
                  { label: "Unique", value: traffic.viewsUniques },
                  { label: "Clones", value: traffic.clonesCount },
                  { label: "Unique", value: traffic.clonesUniques },
                ]}
              />
            </View>
            {traffic.topPaths.length > 0 ? (
              <>
                <Separator inset={16} />
                <Text style={{
                  paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4,
                  fontFamily: fonts.bodySemi, fontSize: 12, letterSpacing: 0.5,
                  textTransform: "uppercase", color: colors.muted,
                }}>
                  Top paths
                </Text>
                {traffic.topPaths.slice(0, 5).map((path, index) => (
                  <View key={`${path.path}-${index}`}>
                    {index > 0 ? <Separator inset={16} /> : null}
                    <View style={{
                      minHeight: 48, flexDirection: "row", alignItems: "center",
                      paddingHorizontal: 16, paddingVertical: 8,
                    }}>
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Text style={{ ...mono, fontSize: 13, color: colors.text }} numberOfLines={1}>
                          {path.path}
                        </Text>
                        {path.title ? (
                          <Text style={[rowSubtitle, { color: colors.muted }, { marginTop: 2, fontSize: 12.5 }]} numberOfLines={1}>
                            {path.title}
                          </Text>
                        ) : null}
                      </View>
                      <Text style={{ ...mono, fontSize: 12.5, color: colors.muted }}>
                        {formatCount(path.count)} · {formatCount(path.uniques)} unique
                      </Text>
                    </View>
                  </View>
                ))}
              </>
            ) : null}
            {traffic.topReferrers.length > 0 ? (
              <>
                <Separator inset={16} />
                <Text style={{
                  paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4,
                  fontFamily: fonts.bodySemi, fontSize: 12, letterSpacing: 0.5,
                  textTransform: "uppercase", color: colors.muted,
                }}>
                  Referrers
                </Text>
                {traffic.topReferrers.slice(0, 5).map((referrer, index) => (
                  <View key={`${referrer.referrer}-${index}`}>
                    {index > 0 ? <Separator inset={16} /> : null}
                    <View style={{
                      minHeight: 48, flexDirection: "row", alignItems: "center",
                      paddingHorizontal: 16, paddingVertical: 8,
                    }}>
                      <Text style={[rowTitle, { color: colors.text }, { flex: 1, fontSize: 15 }]} numberOfLines={1}>
                        {referrer.referrer}
                      </Text>
                      <Text style={{ ...mono, fontSize: 12.5, color: colors.muted }}>
                        {formatCount(referrer.count)} · {formatCount(referrer.uniques)} unique
                      </Text>
                    </View>
                  </View>
                ))}
              </>
            ) : null}
          </>
        )}
      </Group>

      <Group index={4} header="Milestones">
        {milestonesQuery.isPending ? (
          <SectionLoading />
        ) : milestonesQuery.isError ? (
          <SectionError error={milestonesQuery.error} onRetry={() => void milestonesQuery.refetch()} />
        ) : milestones.length === 0 ? (
          <SectionEmpty text="No milestones." />
        ) : (
          milestones.map((milestone, index) => {
            const total = milestone.openIssues + milestone.closedIssues;
            const done = total > 0 ? Math.round((milestone.closedIssues / total) * 100) : 0;
            return (
              <View key={milestone.number}>
                {index > 0 ? <Separator inset={48} /> : null}
                <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <Milestone size={20} color={colors.secondary} />
                    <Text style={[rowTitle, { color: colors.text }, { flex: 1, marginLeft: 12 }]} numberOfLines={1}>
                      {milestone.title}
                    </Text>
                    <Text style={{ fontFamily: fonts.bodySemi, fontSize: 12.5, color: colors.secondary }}>
                      {milestone.state}
                    </Text>
                  </View>
                  <Text style={[rowSubtitle, { color: colors.muted }, { marginTop: 6, marginLeft: 32 }]} numberOfLines={1}>
                    {milestone.openIssues} open · {milestone.closedIssues} closed
                    {milestone.dueOn ? ` · due ${formatDate(milestone.dueOn)}` : ""}
                  </Text>
                  <View style={{
                    marginTop: 9, marginLeft: 32, height: 5, borderRadius: 3,
                    overflow: "hidden", backgroundColor: colors.wash,
                  }}>
                    <View style={{
                      width: `${done}%`, height: 5, borderRadius: 3,
                      backgroundColor: colors.text,
                    }} />
                  </View>
                </View>
              </View>
            );
          })
        )}
      </Group>

      <Group index={5} header="Labels">
        {labelsQuery.isPending ? (
          <SectionLoading />
        ) : labelsQuery.isError ? (
          <SectionError error={labelsQuery.error} onRetry={() => void labelsQuery.refetch()} />
        ) : labels.length === 0 ? (
          <SectionEmpty text="No labels." />
        ) : (
          labels.map((label, index) => (
            <View key={label.name}>
              {index > 0 ? <Separator inset={48} /> : null}
              <ListRow
                icon={<Tag size={20} color={colors.secondary} />}
                title={label.name}
                accessibilityLabel={`Label ${label.name}`}
              />
            </View>
          ))
        )}
      </Group>
    </DetailScaffold>
  );
}

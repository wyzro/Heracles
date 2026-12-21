import { memo, useMemo, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import {
  Ban, ChevronRight, ExternalLink, GitBranch,
  GitCommitHorizontal, RotateCcw, Square, UserRound,
} from "lucide-react-native";

import {
  Avatar, Banner, EmptyState, ErrorState, Group, ListRow, Separator,
  SkeletonRows, ToolbarButton,
} from "@/design/components";
import { DisclosureChevron, Expandable } from "@/design/motion";
import { DetailScaffold, LoadMoreFooter } from "@/design/detail";
import { paginationProps } from "@/design/list";
import { colors, fonts, mono, rowSubtitle, rowTitle } from "@/design/theme";
import { describeError } from "@/github/errors";
import type { WorkflowJob } from "@/github/types";
import { formatRelativeTime } from "@/lib/format";
import { flattenPages, useRunAction, useRunJobs, useWorkflowRun } from "@/lib/queries";
import {
  ActionButton, RepoCaption, SectionEmpty, SectionError, SectionLoading,
  StatusIcon, firstParam, formatDate, isRunActive, statusLabel,
} from "@/design/repo-shared";
import { useThemeScheme } from "@/lib/theme";

function duration(start: string | null, end: string | null): string {
  if (!start) return "";
  const from = new Date(start).getTime();
  const to = end ? new Date(end).getTime() : Date.now();
  if (Number.isNaN(from) || Number.isNaN(to) || to < from) return "";
  const seconds = Math.round((to - from) / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

const JobRow = memo(function JobRow({ job, index }: { job: WorkflowJob; index: number }) {
  useThemeScheme();
  const [expanded, setExpanded] = useState(false);
  const label = statusLabel(job.status, job.conclusion);
  const took = duration(job.startedAt, job.completedAt);
  const subtitle = [label, took || null, `${job.steps.length} steps`].filter(Boolean).join(" · ");

  return (
    <View>
      {index > 0 ? <Separator inset={48} /> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${job.name}, ${label}. ${expanded ? "Hide" : "Show"} steps`}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((value) => !value)}
        style={({ pressed }) => ({
          backgroundColor: pressed ? colors.glassPressed : "transparent",
        })}
      >
        <View style={{
          minHeight: 56, flexDirection: "row", alignItems: "center",
          paddingHorizontal: 16, paddingVertical: 10,
        }}>
          <StatusIcon status={job.status} conclusion={job.conclusion} />
          <View style={{ flex: 1, marginLeft: 12, paddingRight: 10 }}>
            <Text style={[rowTitle, { color: colors.text }, { color: colors.text }]} numberOfLines={1}>{job.name}</Text>
            <Text style={[rowSubtitle, { color: colors.muted }, { marginTop: 2 }]} numberOfLines={1}>{subtitle}</Text>
          </View>
          <DisclosureChevron expanded={expanded}>
            <ChevronRight size={17} color={colors.faint} />
          </DisclosureChevron>
        </View>
      </Pressable>
      <Expandable expanded={expanded}>
        <View style={{ paddingLeft: 48, paddingRight: 16, paddingBottom: 10 }}>
          {job.steps.length === 0 ? (
            <Text style={{ fontFamily: fonts.body, fontSize: 14, color: colors.muted, paddingVertical: 6 }}>
              No steps reported.
            </Text>
          ) : (
            job.steps.map((step) => (
              <View
                key={step.number}
                accessible
                accessibilityLabel={`Step ${step.number}: ${step.name}, ${statusLabel(step.status, step.conclusion)}`}
                style={{
                  minHeight: 44, flexDirection: "row", alignItems: "center", paddingVertical: 6,
                }}
              >
                <StatusIcon status={step.status} conclusion={step.conclusion} size={18} />
                <Text style={{
                  flex: 1, marginLeft: 10, fontFamily: fonts.body, fontSize: 14.5, color: colors.secondary,
                }} numberOfLines={2}>
                  {step.name}
                </Text>
                <Text style={{ marginLeft: 10, fontFamily: fonts.bodySemi, fontSize: 12.5, color: colors.muted }}>
                  {statusLabel(step.status, step.conclusion)}
                </Text>
              </View>
            ))
          )}
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Open job ${job.name} logs on GitHub`}
            onPress={() => void Linking.openURL(job.htmlUrl)}
            style={({ pressed }) => ({
              minHeight: 44, flexDirection: "row", alignItems: "center",
              opacity: pressed ? 0.55 : 1,
            })}
          >
            <ExternalLink size={18} color={colors.secondary} />
            <Text style={{ marginLeft: 10, fontFamily: fonts.bodySemi, fontSize: 14.5, color: colors.text }}>
              Logs on GitHub
            </Text>
          </Pressable>
        </View>
      </Expandable>
    </View>
  );
});

export default function WorkflowRunScreen() {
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

  const runQuery = useWorkflowRun(owner, name, id);
  const jobsQuery = useRunJobs(owner, name, id);
  const runAction = useRunAction(owner, name, id);
  const jobs = useMemo(() => flattenPages(jobsQuery.data), [jobsQuery.data]);
  const run = runQuery.data;

  const [confirming, setConfirming] = useState<"rerun" | "cancel" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const active = run ? isRunActive(run.status) : false;
  const canRerun = run?.status === "completed";
  const canCancel = active;

  function perform(action: "rerun" | "cancel") {
    setActionError(null);
    setNotice(null);
    runAction.mutate(action, {
      onSuccess: () => {
        setConfirming(null);
        setNotice(action === "rerun"
          ? "Re-run requested. Status updates on refresh."
          : "Cancel requested. Status updates on refresh.");
        void runQuery.refetch();
        void jobsQuery.refetch();
      },
      onError: (error) => {
        setConfirming(null);
        const described = describeError(error);
        setActionError(
          `${described.title}. ${described.body} Re-running or cancelling needs Actions write access on this repository.`,
        );
      },
    });
  }

  function loadMore() {
    if (jobsQuery.hasNextPage && !jobsQuery.isFetchingNextPage) {
      void jobsQuery.fetchNextPage();
    }
  }

  return (
    <DetailScaffold
      title={run ? `${run.name} #${run.runNumber}` : "Run"}
      toolbar={run ? (
        <ToolbarButton
          label="Open run on GitHub"
          onPress={() => void Linking.openURL(run.htmlUrl)}
        >
          <ExternalLink size={20} color={colors.text} />
        </ToolbarButton>
      ) : undefined}
      refreshing={runQuery.isRefetching || (jobsQuery.isRefetching && !jobsQuery.isFetchingNextPage)}
      onRefresh={() => {
        void runQuery.refetch();
        void jobsQuery.refetch();
      }}
      onEndReached={loadMore}
    >
      <RepoCaption owner={owner} name={name} suffix="actions" />

      {!Number.isFinite(id) || id === 0 ? (
        <EmptyState title="Run not found" body="Check the run link." />
      ) : runQuery.isPending ? (
        <SkeletonRows count={5} variant="row" />
      ) : runQuery.isError || !run ? (
        <ErrorState
          error={runQuery.error}
          onRetry={() => void runQuery.refetch()}
          context="repository"
        />
      ) : (
        <>
          <View style={{ marginTop: 16 }}>
            <Banner tone="success" message={notice} onDismiss={() => setNotice(null)} />
            <Banner tone="error" message={actionError} onDismiss={() => setActionError(null)} />
          </View>

          <Group index={0} style={{ marginTop: notice || actionError ? 4 : 16 }}>
            <View style={{
              minHeight: 64, flexDirection: "row", alignItems: "center",
              paddingHorizontal: 16, paddingVertical: 12,
            }}>
              <StatusIcon status={run.status} conclusion={run.conclusion} />
              <View style={{ flex: 1, marginLeft: 12, paddingRight: 10 }}>
                <Text style={[rowTitle, { color: colors.text }, { color: colors.text }]} numberOfLines={1}>
                  {run.name} #{run.runNumber}
                </Text>
                <Text style={[rowSubtitle, { color: colors.muted }, { marginTop: 2 }]} numberOfLines={1}>
                  {statusLabel(run.status, run.conclusion)} · {run.event.replace(/_/g, " ")}
                </Text>
              </View>
              <Text style={{ ...mono, fontSize: 12.5, color: colors.muted }}>
                {formatRelativeTime(run.createdAt)}
              </Text>
            </View>
            <Separator inset={48} />
            <ListRow
              icon={<GitBranch size={20} color={colors.secondary} />}
              title={run.branch}
              subtitle="Branch"
              value={run.sha.slice(0, 7)}
              valueMono
              accessibilityLabel={`Branch ${run.branch}, commit ${run.sha.slice(0, 7)}`}
            />
            <Separator inset={48} />
            <ListRow
              icon={<GitCommitHorizontal size={20} color={colors.secondary} />}
              title={run.sha.slice(0, 7)}
              subtitle={`${formatDate(run.createdAt)} · updated ${formatRelativeTime(run.updatedAt)}`}
              valueMono
              chevron
              accessibilityLabel={`Open commit ${run.sha.slice(0, 7)}`}
              onPress={() => router.push(
                `/repo/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/commit/${encodeURIComponent(run.sha)}` as Href,
              )}
            />
            <Separator inset={48} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open profile of ${run.actorLogin}`}
              onPress={() => router.push(`/user/${encodeURIComponent(run.actorLogin)}` as Href)}
              style={({ pressed }) => ({
                backgroundColor: pressed ? colors.glassPressed : "transparent",
              })}
            >
              <View style={{
                minHeight: 56, flexDirection: "row", alignItems: "center",
                paddingHorizontal: 16, paddingVertical: 10,
              }}>
                <UserRound size={20} color={colors.secondary} />
                <View style={{ marginLeft: 12 }}><Avatar uri={run.actorAvatarUrl} login={run.actorLogin} size={28} /></View>
                <Text style={{ ...mono, marginLeft: 10, fontSize: 13.5, color: colors.secondary }} numberOfLines={1}>
                  @{run.actorLogin}
                </Text>
                <View style={{ flex: 1 }} />
                <ChevronRight size={17} color={colors.faint} />
              </View>
            </Pressable>
          </Group>

          {canRerun || canCancel ? (
            <Group index={1} header="Run">
              {confirming ? (
                <View style={{ paddingHorizontal: 16, paddingVertical: 14 }}>
                  <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15.5, color: colors.text }}>
                    {confirming === "rerun" ? "Re-run all jobs?" : "Cancel this run?"}
                  </Text>
                  <Text style={{ marginTop: 6, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted }}>
                    {confirming === "rerun"
                      ? "GitHub starts a new attempt of this run."
                      : "GitHub stops jobs that have not finished."}
                  </Text>
                  <View style={{ marginTop: 14, flexDirection: "row" }}>
                    <View style={{ flex: 1 }}>
                      <ActionButton
                        label={confirming === "rerun" ? "Re-run" : "Cancel run"}
                        icon={confirming === "rerun"
                          ? <RotateCcw size={18} color={colors.onAccent} />
                          : <Ban size={18} color={colors.onAccent} />}
                        filled
                        loading={runAction.isPending}
                        success={runAction.isSuccess}
                        onPress={() => perform(confirming)}
                      />
                    </View>
                    <View style={{ width: 10 }} />
                    <View style={{ flex: 1 }}>
                      <ActionButton
                        label="Keep"
                        disabled={runAction.isPending}
                        onPress={() => setConfirming(null)}
                      />
                    </View>
                  </View>
                </View>
              ) : (
                <View style={{ paddingHorizontal: 16, paddingVertical: 14, flexDirection: "row" }}>
                  {canRerun ? (
                    <View style={{ flex: 1 }}>
                      <ActionButton
                        label="Re-run"
                        icon={<RotateCcw size={18} color={colors.text} />}
                        onPress={() => setConfirming("rerun")}
                      />
                    </View>
                  ) : null}
                  {canRerun && canCancel ? <View style={{ width: 10 }} /> : null}
                  {canCancel ? (
                    <View style={{ flex: 1 }}>
                      <ActionButton
                        label="Cancel run"
                        icon={<Square size={18} color={colors.text} />}
                        onPress={() => setConfirming("cancel")}
                      />
                    </View>
                  ) : null}
                </View>
              )}
            </Group>
          ) : null}

          <Group index={2} header="Jobs">
            {jobsQuery.isPending ? (
              <SectionLoading />
            ) : jobsQuery.isError ? (
              <SectionError
                error={jobsQuery.error}
                onRetry={() => void jobsQuery.refetch()}
                note="Jobs could not load. The token may lack Actions read access for this repository."
              />
            ) : jobs.length === 0 ? (
              <SectionEmpty text="No jobs reported." />
            ) : (
              jobs.map((job, index) => <JobRow key={job.id} job={job} index={index} />)
            )}
          </Group>
          <LoadMoreFooter {...paginationProps(jobsQuery, `${jobs.length} jobs loaded`)} />

          <Group index={3}>
            <ListRow
              icon={<ExternalLink size={20} color={colors.secondary} />}
              title="Open on GitHub"
              chevron
              accessibilityLabel="Open run on GitHub"
              onPress={() => void Linking.openURL(run.htmlUrl)}
            />
          </Group>

        </>
      )}
    </DetailScaffold>
  );
}

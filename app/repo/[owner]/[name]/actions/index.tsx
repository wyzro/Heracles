import { useCallback, useMemo } from "react";
import { Linking, Text } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { ExternalLink, Play } from "lucide-react-native";

import {
  EmptyState, ListRow, ToolbarButton,
} from "@/design/components";
import { DetailScaffold } from "@/design/detail";
import {
  loadNextPage, paginationProps, VirtualList, type GroupPosition,
} from "@/design/list";
import { colors, groupHeader } from "@/design/theme";
import { formatRelativeTime } from "@/lib/format";
import type { Workflow, WorkflowRun } from "@/github/types";
import { flattenPages, useWorkflowRuns, useWorkflows } from "@/lib/queries";
import {
  RepoCaption, SectionEmpty, SectionError, SectionLoading, StatusIcon,
  firstParam, githubRepoUrl, repoBase, statusLabel,
} from "@/design/repo-shared";
import { useThemeScheme } from "@/lib/theme";

type ActionItem =
  | { kind: "header"; key: string; label: string; first: boolean }
  | { kind: "workflow"; key: string; workflow: Workflow; position: GroupPosition }
  | { kind: "run"; key: string; run: WorkflowRun; position: GroupPosition }
  | { kind: "placeholder"; key: string; section: "workflows" | "runs"; position: GroupPosition };

function positionIn(index: number, total: number): GroupPosition {
  if (total <= 1) return "single";
  if (index === 0) return "first";
  if (index === total - 1) return "last";
  return "middle";
}

export default function ActionsScreen() {
  useThemeScheme();
  const params = useLocalSearchParams<{ owner?: string | string[]; name?: string | string[] }>();
  const owner = firstParam(params.owner);
  const name = firstParam(params.name);
  const router = useRouter();

  const workflowsQuery = useWorkflows(owner, name);
  const runsQuery = useWorkflowRuns(owner, name);
  const workflows = useMemo(() => flattenPages(workflowsQuery.data), [workflowsQuery.data]);
  const runs = useMemo(() => flattenPages(runsQuery.data), [runsQuery.data]);

  // Workflows and runs flatten into one virtualized list. Runs grow
  // on scroll; workflows stay at their first page above them.
  const items = useMemo<ActionItem[]>(() => {
    const flattened: ActionItem[] = [
      { kind: "header", key: "header-workflows", label: "Workflows", first: true },
    ];
    if (workflowsQuery.isPending || workflowsQuery.isError || workflows.length === 0) {
      flattened.push({
        kind: "placeholder", key: "workflows-placeholder",
        section: "workflows", position: "single",
      });
    } else {
      workflows.forEach((workflow, index) => {
        flattened.push({
          kind: "workflow", key: `workflow-${workflow.id}`, workflow,
          position: positionIn(index, workflows.length),
        });
      });
    }
    flattened.push({ kind: "header", key: "header-runs", label: "Runs", first: false });
    if (runsQuery.isPending || runsQuery.isError || runs.length === 0) {
      flattened.push({
        kind: "placeholder", key: "runs-placeholder",
        section: "runs", position: "single",
      });
    } else {
      runs.forEach((run, index) => {
        flattened.push({
          kind: "run", key: `run-${run.id}`, run,
          position: positionIn(index, runs.length),
        });
      });
    }
    return flattened;
  }, [runs, runsQuery.isError, runsQuery.isPending, workflows, workflowsQuery.isError, workflowsQuery.isPending]);

  const openRun = useCallback(
    (id: number) => {
      router.push(`${repoBase(owner, name)}/actions/${id}` as Href);
    },
    [name, owner, router],
  );

  const renderItem = useCallback(
    ({ item }: { item: ActionItem }) => {
      switch (item.kind) {
        case "header":
          return (
            <Text
              style={[
                groupHeader,
                {
                  marginHorizontal: 20,
                  marginTop: item.first ? 16 : 22,
                  marginBottom: 8,
                },
              ]}
            >
              {item.label}
            </Text>
          );
        case "workflow":
          return (
            <ListRow
              icon={<Play size={20} color={colors.secondary} />}
              title={item.workflow.name}
              subtitle={item.workflow.path}
              value={item.workflow.state === "active" ? undefined : item.workflow.state.replace(/_/g, " ")}
              chevron
              accessibilityLabel={`Open workflow ${item.workflow.name} on GitHub`}
              onPress={() => void Linking.openURL(item.workflow.htmlUrl)}
            />
          );
        case "run": {
          const label = statusLabel(item.run.status, item.run.conclusion);
          return (
            <ListRow
              icon={<StatusIcon status={item.run.status} conclusion={item.run.conclusion} />}
              title={`${item.run.name} #${item.run.runNumber}`}
              subtitle={`${item.run.branch} · ${item.run.sha.slice(0, 7)} · ${formatRelativeTime(item.run.createdAt)}`}
              value={label}
              chevron
              accessibilityLabel={`Open run ${item.run.name} number ${item.run.runNumber}, ${label}, branch ${item.run.branch}`}
              onPress={() => openRun(item.run.id)}
            />
          );
        }
        case "placeholder":
          if (item.section === "workflows") {
            if (workflowsQuery.isPending) return <SectionLoading />;
            if (workflowsQuery.isError) {
              return (
                <SectionError
                  error={workflowsQuery.error}
                  onRetry={() => void workflowsQuery.refetch()}
                  note="Workflows could not load. The token may lack Actions read access for this repository."
                />
              );
            }
            return <SectionEmpty text="No workflows." />;
          }
          if (runsQuery.isPending) return <SectionLoading />;
          if (runsQuery.isError && runs.length === 0) {
            return (
              <SectionError
                error={runsQuery.error}
                onRetry={() => void runsQuery.refetch()}
                note="Runs could not load. The token may lack Actions read access for this repository."
              />
            );
          }
          return <EmptyState title="No runs" />;
      }
    },
    [openRun, runs.length, runsQuery, workflowsQuery],
  );

  return (
    <DetailScaffold
      title="Actions"
      toolbar={(
        <ToolbarButton
          label="Open Actions on GitHub"
          onPress={() => void Linking.openURL(githubRepoUrl(owner, name, "/actions"))}
        >
          <ExternalLink size={20} color={colors.text} />
        </ToolbarButton>
      )}
      refreshing={
        (runsQuery.isRefetching && !runsQuery.isFetchingNextPage)
        || (workflowsQuery.isRefetching && !workflowsQuery.isFetchingNextPage)
      }
      onRefresh={() => {
        void runsQuery.refetch();
        void workflowsQuery.refetch();
      }}
      virtualized
    >
      <VirtualList
        data={items}
        renderItem={renderItem}
        keyExtractor={(item) => item.key}
        separatorInset={48}
        groupPosition={(item) => (item.kind === "header" ? null : item.position)}
        onEndReached={() => loadNextPage(runsQuery)}
        pagination={runs.length > 0
          ? paginationProps(runsQuery, `${runs.length} runs loaded`)
          : undefined}
        header={<RepoCaption owner={owner} name={name} />}
      />
    </DetailScaffold>
  );
}

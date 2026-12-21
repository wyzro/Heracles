import { colors } from "@/design/theme";

/**
 * Semantic state colors, shared by every screen that shows a state.
 *
 * The palette itself lives in theme.ts (open, merged, closed, draft,
 * pending, info, added, removed). This module only maps domain states
 * to those tokens, so an open pull request, a passing check, and a
 * successful workflow run always read as the same green, and meaning
 * is never carried by color alone: callers pair these with an icon
 * and the label returned here.
 *
 * Pure functions with no React Native imports, so they are unit
 * tested directly under the Node test runner.
 */

export interface StatePresentation {
  label: string;
  /** Foreground color for the state icon and label text. */
  color: string;
  /** Translucent tint of the same hue for icon tiles and row washes. */
  soft: string;
}

/**
 * Pull request state. Merged is a different fact from merely closed,
 * so it keeps the purple; closed without merging is the red.
 */
export function pullStatePresentation(pull: {
  state: "open" | "closed";
  merged: boolean;
  draft: boolean;
}): StatePresentation {
  if (pull.merged) return { label: "Merged", color: colors.merged, soft: colors.mergedSoft };
  if (pull.state === "closed") return { label: "Closed", color: colors.closed, soft: colors.closedSoft };
  if (pull.draft) return { label: "Draft", color: colors.draft, soft: colors.glass };
  return { label: "Open", color: colors.open, soft: colors.openSoft };
}

/**
 * Issue state. A closed issue is purple, matching the convention that
 * closing an issue is a resolution, not a rejection.
 */
export function issueStatePresentation(state: "open" | "closed"): StatePresentation {
  if (state === "open") return { label: "Open", color: colors.open, soft: colors.openSoft };
  return { label: "Closed", color: colors.merged, soft: colors.mergedSoft };
}

const FAILED_CONCLUSIONS = ["failure", "timed_out", "action_required", "startup_failure"];

/** Check run state, as shown on a pull request. */
export function checkPresentation(check: {
  status: string;
  conclusion: string | null;
}): { label: string; color: string } {
  const conclusion = (check.conclusion ?? "").toLowerCase();
  const status = check.status.toLowerCase();
  if (conclusion === "success") return { label: "Passed", color: colors.open };
  if (FAILED_CONCLUSIONS.includes(conclusion)) return { label: "Failed", color: colors.closed };
  if (conclusion === "cancelled") return { label: "Cancelled", color: colors.muted };
  if (conclusion === "skipped") return { label: "Skipped", color: colors.muted };
  if (conclusion === "neutral") return { label: "Neutral", color: colors.secondary };
  if (status === "in_progress") return { label: "Running", color: colors.pending };
  if (status === "completed") return { label: "Completed", color: colors.secondary };
  return { label: "Pending", color: colors.pending };
}

/**
 * Workflow run, job, or step color for the shared status icon.
 * Active runs are amber, success green, failure red, and the
 * no-verdict conclusions stay gray.
 */
export function runStatusColor(status: string, conclusion: string | null): string {
  if (status !== "completed") return colors.pending;
  switch (conclusion) {
    case "success":
      return colors.open;
    case "cancelled":
      return colors.muted;
    case "skipped":
    case "neutral":
      return colors.faint;
    default:
      return colors.closed;
  }
}

/** Release flag color: draft gray, pre-release amber, latest blue. */
export function releasePresentation(release: {
  draft: boolean;
  prerelease: boolean;
  isLatest: boolean;
}): { label: string | null; color: string } {
  if (release.draft) return { label: "Draft", color: colors.draft };
  if (release.prerelease) return { label: "Pre-release", color: colors.pending };
  if (release.isLatest) return { label: "Latest", color: colors.info };
  return { label: null, color: colors.secondary };
}

/**
 * GitHub label color as a dot. The API sends bare hex without a
 * leading hash; anything malformed falls back to muted gray instead
 * of producing an invalid style value.
 */
export function labelDotColor(color: string): string {
  return /^[0-9a-fA-F]{6}$/.test(color) ? `#${color}` : colors.muted;
}

import { colors } from "@/design/theme";

export interface StatePresentation {
  label: string;
  color: string;
  soft: string;
}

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

export function issueStatePresentation(state: "open" | "closed"): StatePresentation {
  if (state === "open") return { label: "Open", color: colors.open, soft: colors.openSoft };
  return { label: "Closed", color: colors.merged, soft: colors.mergedSoft };
}

const FAILED_CONCLUSIONS = ["failure", "timed_out", "action_required", "startup_failure"];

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

export function labelDotColor(color: string): string {
  return /^[0-9a-fA-F]{6}$/.test(color) ? `#${color}` : colors.muted;
}

import type { CapabilityReport } from "@/github/capabilities";
import {
  clearCapabilityReport, loadCapabilityReportJson, saveCapabilityReportJson,
} from "@/lib/secure-storage";

export async function loadCachedReport(): Promise<CapabilityReport | null> {
  try {
    const json = await loadCapabilityReportJson();
    if (!json) return null;
    const parsed = JSON.parse(json) as CapabilityReport;
    if (!parsed || !Array.isArray(parsed.results) || typeof parsed.checkedAt !== "string") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function cacheReport(report: CapabilityReport): Promise<void> {
  await saveCapabilityReportJson(JSON.stringify(report)).catch(() => undefined);
}

export async function clearCachedReport(): Promise<void> {
  await clearCapabilityReport().catch(() => undefined);
}

export function isReportStale(report: CapabilityReport | null, maxAgeMs = 24 * 60 * 60 * 1000): boolean {
  if (!report) return true;
  const checked = new Date(report.checkedAt).getTime();
  return Number.isNaN(checked) || Date.now() - checked > maxAgeMs;
}

export function reportIsIncomplete(report: CapabilityReport | null): boolean {
  return Boolean(report && report.results.some((entry) => entry.status !== "ready"));
}

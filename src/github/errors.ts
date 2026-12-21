export type GitHubError =
  | { kind: "unauthorized"; message: string }
  | { kind: "forbidden"; message: string }
  | { kind: "rate-limited"; message: string; resetAt: Date | null }
  | { kind: "not-found"; message: string }
  | { kind: "validation"; message: string }
  | { kind: "network"; message: string }
  | { kind: "unknown"; message: string; status: number | null };

export class GitHubApiError extends Error {
  readonly detail: GitHubError;

  constructor(detail: GitHubError) {
    super(detail.message);
    this.name = "GitHubApiError";
    this.detail = detail;
  }
}

export function describeError(error: unknown): { title: string; body: string } {
  if (error instanceof GitHubApiError) {
    switch (error.detail.kind) {
      case "unauthorized":
        return {
          title: "Token rejected",
          body: "GitHub did not accept this token. It may be expired, revoked, or copied incompletely. Create a new token and try again.",
        };
      case "forbidden":
        return {
          title: "Missing permission",
          body: "This token does not have the permission this action needs. Check the token permissions in GitHub settings.",
        };
      case "rate-limited": {
        const reset = error.detail.resetAt
          ? ` Try again after ${error.detail.resetAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`
          : "";
        return {
          title: "Rate limit reached",
          body: `GitHub is limiting requests for this account right now.${reset}`,
        };
      }
      case "not-found":
        return { title: "Not found", body: "GitHub could not find that resource, or this token cannot see it." };
      case "validation":
        return { title: "Request rejected", body: error.detail.message };
      case "network":
        return { title: "No connection", body: "Heracles could not reach api.github.com. Check your connection and retry." };
      case "unknown":
        return { title: "Something went wrong", body: error.detail.message };
    }
  }
  return { title: "Something went wrong", body: "An unexpected error occurred. Retry in a moment." };
}

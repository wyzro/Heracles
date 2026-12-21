import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { GitHubClient } from "@/github/client";
import { GitHubApiError } from "@/github/errors";
import type { GitHubUser } from "@/github/types";
import { sampleUser } from "@/lib/sample-data";
import { clearTokens, loadTokens, saveTokens } from "@/lib/secure-storage";
import { detectTokenKind, type TokenKind } from "@/github/capabilities";
import { clearCachedReport } from "@/lib/capability-cache";

export type SessionState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "preview"; user: GitHubUser }
  | { status: "signed-in"; user: GitHubUser; hasNotificationsToken: boolean };

interface SessionContextValue {
  state: SessionState;
  client: GitHubClient | null;
  notificationsClient: GitHubClient | null;
  primaryTokenKind: TokenKind;
  notificationsTokenKind: TokenKind | null;
  isPreview: boolean;
  setNotificationsToken: (token: string | null) => Promise<void>;
  replacePrimaryToken: (token: string) => Promise<void>;
  signIn: (primaryToken: string, notificationsToken: string | null) => Promise<void>;
  enterPreview: () => void;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export class AccountMismatchError extends Error {
  constructor() {
    super("The two tokens belong to different GitHub accounts.");
    this.name = "AccountMismatchError";
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<SessionState>({ status: "loading" });
  const clientRef = useRef<GitHubClient | null>(null);
  const notificationsClientRef = useRef<GitHubClient | null>(null);
  const primaryTokenRef = useRef<string | null>(null);
  const notificationsTokenRef = useRef<string | null>(null);
  const [, setClientVersion] = useState(0);

  const setClient = useCallback((client: GitHubClient | null) => {
    clientRef.current = client;
    setClientVersion((version) => version + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const tokens = await loadTokens();
        if (!tokens) {
          if (!cancelled) setState({ status: "signed-out" });
          return;
        }
        const client = new GitHubClient(tokens.primaryToken);
        primaryTokenRef.current = tokens.primaryToken;
        notificationsTokenRef.current = tokens.notificationsToken;
        notificationsClientRef.current = tokens.notificationsToken
          ? new GitHubClient(tokens.notificationsToken)
          : null;
        const user = await client.getAuthenticatedUser();
        if (cancelled) return;
        setClient(client);
        setState({ status: "signed-in", user, hasNotificationsToken: Boolean(tokens.notificationsToken) });
      } catch (error) {
        if (cancelled) return;
        if (error instanceof GitHubApiError && error.detail.kind === "unauthorized") {
          await clearTokens().catch(() => undefined);
        }
        setState({ status: "signed-out" });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [setClient]);

  const signIn = useCallback(
    async (primaryToken: string, notificationsToken: string | null) => {
      const client = new GitHubClient(primaryToken.trim());
      const user = await client.getAuthenticatedUser();

      if (notificationsToken) {
        const notificationsClient = new GitHubClient(notificationsToken.trim());
        const notificationsUser = await notificationsClient.getAuthenticatedUser();
        if (notificationsUser.id !== user.id) {
          throw new AccountMismatchError();
        }
      }

      await saveTokens({
        primaryToken: primaryToken.trim(),
        notificationsToken: notificationsToken ? notificationsToken.trim() : null,
      });
      queryClient.clear();
      primaryTokenRef.current = primaryToken.trim();
      notificationsTokenRef.current = notificationsToken ? notificationsToken.trim() : null;
      notificationsClientRef.current = notificationsToken
        ? new GitHubClient(notificationsToken.trim())
        : null;
      setClient(client);
      setState({ status: "signed-in", user, hasNotificationsToken: Boolean(notificationsToken) });
    },
    [queryClient, setClient],
  );

  const enterPreview = useCallback(() => {
    queryClient.clear();
    primaryTokenRef.current = null;
    notificationsTokenRef.current = null;
    notificationsClientRef.current = null;
    setClient(null);
    setState({ status: "preview", user: sampleUser });
  }, [queryClient, setClient]);

  const signOut = useCallback(async () => {
    try {
      await Promise.allSettled([clearTokens(), clearCachedReport()]);
    } finally {
      await queryClient.cancelQueries().catch(() => undefined);
      queryClient.clear();
      primaryTokenRef.current = null;
      notificationsTokenRef.current = null;
      notificationsClientRef.current = null;
      setClient(null);
      setState({ status: "signed-out" });
    }
  }, [queryClient, setClient]);

  const setNotificationsToken = useCallback(
    async (token: string | null) => {
      if (state.status !== "signed-in" || !primaryTokenRef.current) {
        throw new Error("Sign in before managing the notifications token.");
      }
      if (token) {
        const candidate = new GitHubClient(token.trim());
        const candidateUser = await candidate.getAuthenticatedUser();
        if (candidateUser.id !== state.user.id) throw new AccountMismatchError();
        notificationsClientRef.current = candidate;
        notificationsTokenRef.current = token.trim();
      } else {
        notificationsClientRef.current = null;
        notificationsTokenRef.current = null;
      }
      await saveTokens({
        primaryToken: primaryTokenRef.current,
        notificationsToken: token ? token.trim() : null,
      });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      setState({ ...state, hasNotificationsToken: Boolean(token) });
    },
    [queryClient, state],
  );

  const replacePrimaryToken = useCallback(
    async (token: string) => {
      if (state.status !== "signed-in") {
        throw new Error("Sign in before replacing the main token.");
      }
      const candidate = new GitHubClient(token.trim());
      const candidateUser = await candidate.getAuthenticatedUser();
      if (candidateUser.id !== state.user.id) throw new AccountMismatchError();
      await saveTokens({
        primaryToken: token.trim(),
        notificationsToken: notificationsTokenRef.current,
      });
      primaryTokenRef.current = token.trim();
      setClient(candidate);
      queryClient.clear();
      setState({ ...state, user: candidateUser });
    },
    [queryClient, setClient, state],
  );

  const value = useMemo<SessionContextValue>(
    () => ({
      state,
      client: clientRef.current,
      notificationsClient: notificationsClientRef.current,
      primaryTokenKind: primaryTokenRef.current
        ? detectTokenKind(primaryTokenRef.current)
        : "unknown",
      notificationsTokenKind: notificationsTokenRef.current
        ? detectTokenKind(notificationsTokenRef.current)
        : null,
      isPreview: state.status === "preview",
      setNotificationsToken,
      replacePrimaryToken,
      signIn,
      enterPreview,
      signOut,
    }),
    [state, signIn, enterPreview, signOut, setNotificationsToken, replacePrimaryToken],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) throw new Error("useSession must be used inside SessionProvider.");
  return context;
}

export function useCurrentUser(): GitHubUser {
  const { state } = useSession();
  if (state.status === "signed-in" || state.status === "preview") return state.user;
  throw new Error("useCurrentUser requires an active session.");
}

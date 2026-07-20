// Phase 6 · M1 — V2 request context bootstrap.
// Resolves the caller's identity from api_read.v_me and the single active
// academic session from api_read.v_sessions_current. Per the pilot decision
// there is NO tenant or session picker: if no active session exists we render
// a hard blocking state and never silently fall back.
import { createContext, useContext, ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRead, MeRow, SessionRow } from "./apiRead";
import { useAuth } from "@/lib/auth";

export interface V2Ctx {
  me: MeRow;
  session: SessionRow;
}

const Ctx = createContext<V2Ctx | undefined>(undefined);

async function fetchMe(): Promise<MeRow | null> {
  const { data, error } = await apiRead().from("v_me").select("*").maybeSingle();
  if (error) throw error;
  return (data as MeRow) ?? null;
}

async function fetchActiveSession(): Promise<SessionRow | null> {
  const { data, error } = await apiRead()
    .from("v_sessions_current")
    .select("session_id, tenant_id, orgunit_id, code, state")
    .eq("state", "active")
    .maybeSingle();
  if (error) throw error;
  return (data as SessionRow) ?? null;
}

export function useMe() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["v2", "me", user?.id],
    queryFn: fetchMe,
    enabled: !!user,
    staleTime: 60_000,
  });
}

export function useActiveSession() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["v2", "session", "active", user?.id],
    queryFn: fetchActiveSession,
    enabled: !!user,
    staleTime: 60_000,
  });
}

export function V2ContextProvider({
  children,
  fallback,
}: {
  children: (ctx: V2Ctx) => ReactNode;
  fallback: (state: {
    loading: boolean;
    error: Error | null;
    missingSession: boolean;
    missingIdentity: boolean;
  }) => ReactNode;
}) {
  const meQ = useMe();
  const sessionQ = useActiveSession();

  const loading = meQ.isLoading || sessionQ.isLoading;
  const error = (meQ.error as Error) ?? (sessionQ.error as Error) ?? null;
  const missingIdentity = !loading && !error && !meQ.data;
  const missingSession = !loading && !error && !!meQ.data && !sessionQ.data;

  if (loading || error || missingIdentity || missingSession) {
    return <>{fallback({ loading, error, missingIdentity, missingSession })}</>;
  }
  const ctx: V2Ctx = { me: meQ.data!, session: sessionQ.data! };
  return <Ctx.Provider value={ctx}>{children(ctx)}</Ctx.Provider>;
}

export function useV2() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useV2 must be used inside V2ContextProvider children");
  return c;
}

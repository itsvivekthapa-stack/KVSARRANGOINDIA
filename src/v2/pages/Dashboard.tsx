// Phase 6 · M2 — v2 Admin Dashboard.
// Reads exclusively from api_read views. No mock data, no legacy tables.
// Parallel route at /v2/admin per the Phase 6 kickoff decision.
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Link } from "react-router-dom";
import { AdminLayout } from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { parseDateOnly } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import {
  V2ContextProvider,
  useV2,
} from "@/v2/lib/context";
import { apiRead, ArrangementRow, NotificationRow, SessionHealthRow } from "@/v2/lib/apiRead";
import {
  BlockedBlock,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
} from "@/v2/components/StateViews";

function useDashboardData(sessionId: string) {
  const arrangementsQ = useQuery({
    queryKey: ["v2", "dashboard", "arrangements", sessionId],
    queryFn: async () => {
      const { data, error } = await apiRead()
        .from("v_arrangements_current")
        .select("arrangement_id, arrangement_date, title, status, published_at")
        .eq("session_id", sessionId)
        .order("arrangement_date", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as ArrangementRow[];
    },
  });

  const notificationsQ = useQuery({
    queryKey: ["v2", "dashboard", "notifications", sessionId],
    queryFn: async () => {
      const { data, error } = await apiRead()
        .from("v_notifications_self")
        .select("id, kind, subject, state, created_at, read_at")
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return (data ?? []) as NotificationRow[];
    },
  });

  const healthQ = useQuery({
    queryKey: ["v2", "dashboard", "health", sessionId],
    queryFn: async () => {
      const { data, error } = await apiRead()
        .from("v_session_health")
        .select("check_name, passed, detail")
        .eq("session_id", sessionId);
      if (error) throw error;
      return (data ?? []) as SessionHealthRow[];
    },
  });

  return { arrangementsQ, notificationsQ, healthQ };
}

function DashboardInner() {
  const { session, me } = useV2();
  const { profile } = useAuth();
  const { arrangementsQ, notificationsQ, healthQ } = useDashboardData(session.session_id);

  const firstName = (profile?.name || "Administration").split(" ")[0];
  const arrangements = arrangementsQ.data ?? [];
  const active = arrangements.find((a) => a.status === "active" || a.status === "published");
  const totalCount = arrangements.length;
  const activeCount = arrangements.filter(
    (a) => a.status === "active" || a.status === "published",
  ).length;

  const unread = (notificationsQ.data ?? []).filter((n) => !n.read_at).length;

  const healthRows = healthQ.data ?? [];
  const healthFailing = healthRows.filter((h) => !h.passed);

  return (
    <div className="upload-page relative -mx-4 -mt-4 min-h-full px-3 pb-10 pt-3 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6 lg:-mx-8 lg:-mt-8 lg:px-8 lg:pt-8">
      <div className="mx-auto w-full max-w-[1280px] space-y-4 sm:space-y-6">
        {/* HERO */}
        <section className="upload-panel rounded-lg p-6 sm:p-8">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[hsl(var(--upload-muted))]">
            v2 · Session {session.code}
          </p>
          <h1 className="font-serif text-3xl font-semibold text-[hsl(var(--upload-ink))] sm:text-4xl">
            Hello, {firstName}.
          </h1>
          <p className="mt-2 text-sm text-[hsl(var(--upload-muted))]">
            Signed in as{" "}
            <span className="font-mono">{me.role_keys?.join(", ") || "no roles"}</span>
          </p>
        </section>

        {/* STATS */}
        <section className="upload-panel rounded-lg p-6 sm:p-8">
          <h2 className="font-serif text-xl font-semibold text-[hsl(var(--upload-ink))] sm:text-2xl">
            Overview
          </h2>
          {arrangementsQ.isLoading ? (
            <div className="mt-6"><LoadingBlock label="Loading stats…" /></div>
          ) : arrangementsQ.error ? (
            <div className="mt-6">
              <ErrorBlock error={arrangementsQ.error as Error} onRetry={() => arrangementsQ.refetch()} />
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-3 divide-x divide-[hsl(var(--upload-border))]">
              <Stat value={totalCount} label="Arrangements" />
              <Stat value={activeCount} label="Active" accent />
              <Stat value={unread} label="Unread" />
            </div>
          )}
        </section>

        {/* ACTIVE ARRANGEMENT */}
        <section className="upload-panel rounded-lg p-6 sm:p-8">
          <h2 className="font-serif text-xl font-semibold text-[hsl(var(--upload-ink))] sm:text-2xl">
            Active arrangement
          </h2>
          <div className="mt-5">
            {arrangementsQ.isLoading ? (
              <LoadingBlock />
            ) : arrangementsQ.error ? (
              <ErrorBlock error={arrangementsQ.error as Error} onRetry={() => arrangementsQ.refetch()} />
            ) : active ? (
              <div className="rounded-lg border border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-field))] p-5">
                <p className="font-serif text-lg font-semibold text-[hsl(var(--upload-ink))]">{active.title}</p>
                <p className="mt-1 text-sm text-[hsl(var(--upload-muted))]">
                  {format(parseDateOnly(active.arrangement_date), "EEEE, d MMMM yyyy")}
                </p>
                {active.published_at ? (
                  <p className="mt-1 text-xs text-[hsl(var(--upload-muted))]">
                    Published {format(new Date(active.published_at), "d MMM yyyy, HH:mm")}
                  </p>
                ) : null}
              </div>
            ) : (
              <EmptyBlock
                title="No active arrangement"
                description="Generate a draft from ArrangoGen and publish it to see it here."
                action={
                  <Button asChild size="sm">
                    <Link to="/admin/arrango-gen">Open ArrangoGen</Link>
                  </Button>
                }
              />
            )}
          </div>
        </section>

        {/* SESSION HEALTH */}
        <section className="upload-panel rounded-lg p-6 sm:p-8">
          <h2 className="font-serif text-xl font-semibold text-[hsl(var(--upload-ink))] sm:text-2xl">
            Session health
          </h2>
          <div className="mt-5">
            {healthQ.isLoading ? (
              <LoadingBlock />
            ) : healthQ.error ? (
              <ErrorBlock error={healthQ.error as Error} onRetry={() => healthQ.refetch()} />
            ) : healthRows.length === 0 ? (
              <EmptyBlock title="No health checks recorded yet" />
            ) : (
              <ul className="divide-y divide-[hsl(var(--upload-border))] rounded-lg border border-[hsl(var(--upload-border))]">
                {healthRows.map((h) => (
                  <li key={h.check_name} className="flex items-start justify-between gap-4 px-4 py-3">
                    <div>
                      <p className="text-sm font-semibold text-[hsl(var(--upload-ink))]">{h.check_name}</p>
                      {h.detail ? (
                        <p className="text-xs text-[hsl(var(--upload-muted))]">{h.detail}</p>
                      ) : null}
                    </div>
                    <span
                      className={
                        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold " +
                        (h.passed
                          ? "bg-emerald-500/10 text-emerald-700"
                          : "bg-destructive/10 text-destructive")
                      }
                    >
                      {h.passed ? "OK" : "Fail"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {healthFailing.length > 0 ? (
              <p className="mt-3 text-xs text-destructive">
                {healthFailing.length} check(s) failing — rollover blocked until resolved.
              </p>
            ) : null}
          </div>
        </section>

        {/* NOTIFICATIONS */}
        <section className="upload-panel rounded-lg p-6 sm:p-8">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl font-semibold text-[hsl(var(--upload-ink))] sm:text-2xl">
              Recent activity
            </h2>
            {unread > 0 ? (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                {unread} unread
              </span>
            ) : null}
          </div>
          <div className="mt-5">
            {notificationsQ.isLoading ? (
              <LoadingBlock />
            ) : notificationsQ.error ? (
              <ErrorBlock error={notificationsQ.error as Error} onRetry={() => notificationsQ.refetch()} />
            ) : (notificationsQ.data ?? []).length === 0 ? (
              <EmptyBlock title="Nothing yet" description="System events and arrangement notifications will appear here." />
            ) : (
              <ul className="divide-y divide-[hsl(var(--upload-border))] rounded-lg border border-[hsl(var(--upload-border))]">
                {notificationsQ.data!.map((n) => (
                  <li key={n.id} className="flex items-start justify-between gap-4 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[hsl(var(--upload-ink))]">
                        {n.subject}
                      </p>
                      <p className="text-xs text-[hsl(var(--upload-muted))]">
                        {n.kind} · {format(new Date(n.created_at), "d MMM, HH:mm")}
                      </p>
                    </div>
                    {!n.read_at ? (
                      <span className="mt-1 h-2 w-2 flex-none rounded-full bg-primary" aria-label="unread" />
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function Stat({ value, label, accent }: { value: number; label: string; accent?: boolean }) {
  return (
    <div className={label === "Active" ? "px-3 sm:px-5" : "pr-3 sm:pr-5 last:pl-3 last:pr-0 last:sm:pl-5"}>
      <p
        className={
          "font-serif text-[36px] font-semibold leading-none tabular-nums sm:text-[48px] " +
          (accent ? "text-[hsl(var(--upload-accent))]" : "text-[hsl(var(--upload-ink))]")
        }
      >
        {value}
      </p>
      <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[hsl(var(--upload-muted))] sm:text-xs">
        {label}
      </p>
    </div>
  );
}

export default function V2AdminDashboard() {
  useDocumentTitle("Dashboard (v2)");
  return (
    <AdminLayout fullWidth>
      <V2ContextProvider
        fallback={({ loading, error, missingSession, missingIdentity }) => (
          <div className="mx-auto w-full max-w-[720px] p-6 sm:p-10">
            {loading ? (
              <LoadingBlock label="Resolving your workspace…" />
            ) : error ? (
              <ErrorBlock title="Could not load workspace" error={error} />
            ) : missingIdentity ? (
              <BlockedBlock
                title="No identity mapped"
                description="Your account is signed in but not linked to a person in this tenant. Ask a Primary Administrator to provision your access."
              />
            ) : missingSession ? (
              <BlockedBlock
                title="No active academic session"
                description="An administrator must activate an academic session before this dashboard can be used. Contact a Primary Administrator."
              />
            ) : null}
          </div>
        )}
      >
        {() => <DashboardInner />}
      </V2ContextProvider>
    </AdminLayout>
  );
}

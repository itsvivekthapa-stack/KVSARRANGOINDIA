// Phase 6 · M2 — v2 Admin Dashboard (rebuilt around V2Shell).
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Link } from "react-router-dom";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { parseDateOnly } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { useV2 } from "@/v2/lib/context";
import {
  apiRead,
  ArrangementRow,
  NotificationRow,
  SessionHealthRow,
  IngestionBatchRow,
} from "@/v2/lib/apiRead";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "@/v2/components/StateViews";
import { V2Shell, PageHeader, Card, CardTitle } from "@/v2/components/V2Layout";
import { Button } from "@/components/ui/button";
import { Wand2, Upload, ClipboardCheck, ArrowUpRight, CheckCircle2, XCircle } from "lucide-react";

function useDashboardData(sessionId: string) {
  const arrangementsQ = useQuery({
    queryKey: ["v2", "dashboard", "arrangements", sessionId],
    queryFn: async () => {
      const { data, error } = await apiRead()
        .from("v_arrangements_current")
        .select("arrangement_id, arrangement_date, title, status, published_at, run_id")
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
        .limit(8);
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

  const pendingQ = useQuery({
    queryKey: ["v2", "dashboard", "pending", sessionId],
    queryFn: async () => {
      const { data, error } = await apiRead()
        .from("v_ingestion_batch_summary")
        .select("batch_id, batch_state, candidates_new, candidates_invalid, findings_errors")
        .eq("session_id", sessionId)
        .in("batch_state", ["validated", "reviewing", "submitted"])
        .limit(20);
      if (error) throw error;
      return (data ?? []) as IngestionBatchRow[];
    },
  });

  return { arrangementsQ, notificationsQ, healthQ, pendingQ };
}

export default function V2AdminDashboard() {
  useDocumentTitle("Dashboard · v2");
  return (
    <V2Shell title="Dashboard">
      <DashboardInner />
    </V2Shell>
  );
}

function DashboardInner() {
  const { session } = useV2();
  const { profile } = useAuth();
  const { arrangementsQ, notificationsQ, healthQ, pendingQ } = useDashboardData(session.session_id);

  const firstName = (profile?.name || "Administrator").split(" ")[0];
  const arrangements = arrangementsQ.data ?? [];
  const today = new Date().toISOString().slice(0, 10);
  const todays = arrangements.filter((a) => a.arrangement_date === today);
  const active = arrangements.find((a) => a.status === "active" || a.status === "published");
  const unread = (notificationsQ.data ?? []).filter((n) => !n.read_at).length;
  const health = healthQ.data ?? [];
  const failing = health.filter((h) => !h.passed).length;
  const pending = pendingQ.data ?? [];
  const pendingReviews = pending.reduce((n, b) => n + (b.candidates_new ?? 0), 0);

  return (
    <>
      <PageHeader
        eyebrow={`Session ${session.code}`}
        title={`Good day, ${firstName}.`}
        description="Live snapshot of arrangements, health, and pending work in your school."
        actions={
          <>
            <Button asChild variant="outline"><Link to="/v2/admin/ingestion"><Upload className="mr-1.5 h-4 w-4" />Upload</Link></Button>
            <Button asChild><Link to="/v2/admin/arrangements"><Wand2 className="mr-1.5 h-4 w-4" />Generate</Link></Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Arrangements" value={arrangements.length} sub="in session" />
        <Metric label="Today" value={todays.length} sub={format(new Date(), "d MMM yyyy")} />
        <Metric label="Pending review" value={pendingReviews} sub={`${pending.length} batch(es)`} highlight={pendingReviews > 0} />
        <Metric label="Unread" value={unread} sub="notifications" highlight={unread > 0} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardTitle aside={<Link to="/v2/admin/arrangements" className="text-xs font-semibold text-primary hover:underline">All →</Link>}>
            Recent arrangements
          </CardTitle>
          {arrangementsQ.isLoading ? (
            <LoadingBlock />
          ) : arrangementsQ.error ? (
            <ErrorBlock error={arrangementsQ.error as Error} onRetry={() => arrangementsQ.refetch()} />
          ) : arrangements.length === 0 ? (
            <EmptyBlock
              title="No arrangements yet"
              description="Generate your first draft to see it here."
              action={<Button asChild size="sm"><Link to="/v2/admin/arrangements">Generate</Link></Button>}
            />
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {arrangements.slice(0, 8).map((a) => (
                <li key={a.arrangement_id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{a.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {format(parseDateOnly(a.arrangement_date), "EEE, d MMM yyyy")} · {a.status}
                    </p>
                  </div>
                  {a.run_id ? (
                    <Link
                      to={`/v2/admin/arrangements/${a.run_id}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                      Open <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardTitle>Active arrangement</CardTitle>
          {active ? (
            <div className="rounded-md border border-border bg-muted/30 p-4">
              <p className="font-serif text-base font-semibold text-foreground">{active.title}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {format(parseDateOnly(active.arrangement_date), "EEEE, d MMMM yyyy")}
              </p>
              {active.published_at ? (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Published {format(new Date(active.published_at), "d MMM, HH:mm")}
                </p>
              ) : null}
            </div>
          ) : (
            <EmptyBlock title="None active" description="Publish a draft to activate it." />
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle
            aside={
              failing > 0 ? (
                <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-semibold text-destructive">
                  {failing} failing
                </span>
              ) : (
                <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  Healthy
                </span>
              )
            }
          >
            Session health
          </CardTitle>
          {healthQ.isLoading ? <LoadingBlock /> : healthQ.error ? (
            <ErrorBlock error={healthQ.error as Error} onRetry={() => healthQ.refetch()} />
          ) : health.length === 0 ? (
            <EmptyBlock title="No health checks recorded" />
          ) : (
            <ul className="space-y-2">
              {health.map((h) => (
                <li key={h.check_name} className="flex items-start gap-3 rounded-md border border-border px-3 py-2">
                  {h.passed ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600" aria-hidden />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 text-destructive" aria-hidden />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">{h.check_name}</p>
                    {h.detail ? <p className="text-xs text-muted-foreground">{h.detail}</p> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardTitle aside={<Link to="/v2/admin/notifications" className="text-xs font-semibold text-primary hover:underline">Inbox →</Link>}>
            Recent activity
          </CardTitle>
          {notificationsQ.isLoading ? <LoadingBlock /> : notificationsQ.error ? (
            <ErrorBlock error={notificationsQ.error as Error} onRetry={() => notificationsQ.refetch()} />
          ) : (notificationsQ.data ?? []).length === 0 ? (
            <EmptyBlock title="Nothing yet" description="Events will appear here as they occur." />
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {notificationsQ.data!.map((n) => (
                <li key={n.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{n.subject}</p>
                    <p className="text-xs text-muted-foreground">
                      {n.kind} · {format(new Date(n.created_at), "d MMM, HH:mm")}
                    </p>
                  </div>
                  {!n.read_at ? <span className="mt-1 h-2 w-2 flex-none rounded-full bg-primary" aria-label="unread" /> : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {pending.length > 0 ? (
        <Card className="mt-6">
          <CardTitle
            aside={<Link to="/v2/admin/review" className="text-xs font-semibold text-primary hover:underline">Open review →</Link>}
          >
            Pending review
          </CardTitle>
          <ul className="grid gap-3 sm:grid-cols-2">
            {pending.slice(0, 6).map((b) => (
              <li key={b.batch_id} className="rounded-md border border-border p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-muted-foreground">{b.batch_id.slice(0, 8)}</span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase">{b.batch_state}</span>
                </div>
                <p className="mt-2 text-sm text-foreground">
                  <span className="font-semibold">{b.candidates_new}</span> new ·{" "}
                  <span className="text-destructive">{b.findings_errors} errors</span>
                </p>
                <Link
                  to={`/v2/admin/review/${b.batch_id}`}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  <ClipboardCheck className="h-3 w-3" /> Review
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}

function Metric({
  label,
  value,
  sub,
  highlight,
}: {
  label: string;
  value: number;
  sub?: string;
  highlight?: boolean;
}) {
  return (
    <Card className="!p-5">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p
        className={
          "mt-2 font-serif text-3xl font-semibold tabular-nums " +
          (highlight ? "text-primary" : "text-foreground")
        }
      >
        {value}
      </p>
      {sub ? <p className="mt-1 text-xs text-muted-foreground">{sub}</p> : null}
    </Card>
  );
}

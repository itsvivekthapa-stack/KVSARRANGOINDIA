// Phase 6 · M10 — Operations: jobs, shadow mode, system version.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useV2 } from "@/v2/lib/context";
import { apiRead, JobRunRow, ShadowParityRow } from "@/v2/lib/apiRead";
import { invokeEdge } from "@/v2/lib/edge";
import { V2Shell, PageHeader, Card, CardTitle } from "@/v2/components/V2Layout";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "@/v2/components/StateViews";
import { Button } from "@/components/ui/button";
import { Play, CheckCircle2, XCircle } from "lucide-react";

const JOBS = [
  "publish-due-arrangements",
  "ingestion-sweep-stale",
  "session-health-recheck",
  "ledger-integrity-scan",
  "audit-partition-ensure",
];

export default function OperationsPage() {
  useDocumentTitle("Operations · v2");
  return (
    <V2Shell title="Operations">
      <Inner />
    </V2Shell>
  );
}

function Inner() {
  const qc = useQueryClient();
  const { session } = useV2();

  const versionQ = useQuery({
    queryKey: ["v2", "ops", "version"],
    queryFn: async () => await invokeEdge<any>("system-version", {}, { method: "GET" }),
  });

  const jobsQ = useQuery({
    queryKey: ["v2", "ops", "jobs"],
    queryFn: async () => {
      const { data, error } = await apiRead()
        .from("v_job_runs").select("*").order("start_time", { ascending: false }).limit(50);
      if (error) throw error;
      return (data ?? []) as JobRunRow[];
    },
  });

  const shadowQ = useQuery({
    queryKey: ["v2", "ops", "shadow", session.session_id],
    queryFn: async () => {
      const { data, error } = await apiRead()
        .from("v_shadow_parity_summary").select("*").eq("session_id", session.session_id).maybeSingle();
      if (error) throw error;
      return data as ShadowParityRow | null;
    },
  });

  const runJob = async (job: string) => {
    try {
      await invokeEdge("system-jobs-run", { job });
      toast.success(`${job} triggered`);
      qc.invalidateQueries({ queryKey: ["v2", "ops", "jobs"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Job failed");
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Platform"
        title="Operations"
        description="Background jobs, shadow-mode parity metrics, and system version."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Card className="!p-5">
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">System version</p>
          <p className="mt-2 font-mono text-lg font-semibold text-foreground">
            {versionQ.data?.schema_version ?? versionQ.data?.version ?? "—"}
          </p>
        </Card>
        <Card className="!p-5">
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Session</p>
          <p className="mt-2 font-mono text-lg font-semibold text-foreground">{session.code}</p>
          <p className="text-xs text-muted-foreground">{session.state}</p>
        </Card>
        <Card className="!p-5">
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Shadow parity</p>
          {shadowQ.data ? (
            <>
              <p className="mt-2 font-mono text-lg font-semibold text-foreground">
                {(Number(shadowQ.data.exact_match_rate) * 100).toFixed(2)}%
              </p>
              <p className="text-xs text-muted-foreground">
                {shadowQ.data.school_days} school days · {shadowQ.data.divergence_total} divergences
              </p>
            </>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">No shadow data</p>
          )}
        </Card>
      </div>

      <Card className="mb-6">
        <CardTitle>Job queue</CardTitle>
        <div className="mb-4 flex flex-wrap gap-2">
          {JOBS.map((j) => (
            <Button key={j} size="sm" variant="outline" onClick={() => runJob(j)}>
              <Play className="mr-1.5 h-3 w-3" /> {j}
            </Button>
          ))}
        </div>
        {jobsQ.isLoading ? <LoadingBlock /> : jobsQ.error ? (
          <ErrorBlock error={jobsQ.error as Error} onRetry={() => jobsQ.refetch()} />
        ) : (jobsQ.data ?? []).length === 0 ? (
          <EmptyBlock title="No job runs recorded" description="Trigger one above to see history." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                  <th className="py-2 pr-4">Job</th>
                  <th className="py-2 pr-4">Started</th>
                  <th className="py-2 pr-4">Ended</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Message</th>
                </tr>
              </thead>
              <tbody>
                {jobsQ.data!.map((r) => (
                  <tr key={r.jobid} className="border-b border-border/60">
                    <td className="py-2 pr-4 font-mono text-xs">{r.job_key}</td>
                    <td className="py-2 pr-4 text-xs">
                      {r.start_time ? format(new Date(r.start_time), "d MMM, HH:mm:ss") : "—"}
                    </td>
                    <td className="py-2 pr-4 text-xs">
                      {r.end_time ? format(new Date(r.end_time), "d MMM, HH:mm:ss") : "—"}
                    </td>
                    <td className="py-2 pr-4">
                      {r.status === "succeeded" ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" /> {r.status}
                        </span>
                      ) : r.status === "failed" ? (
                        <span className="inline-flex items-center gap-1 text-destructive">
                          <XCircle className="h-3 w-3" /> {r.status}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">{r.status ?? "—"}</span>
                      )}
                    </td>
                    <td className="py-2 pr-4 text-xs text-muted-foreground">
                      {r.return_message ?? ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <CardTitle>Shadow mode summary</CardTitle>
        {shadowQ.isLoading ? <LoadingBlock /> : shadowQ.error ? (
          <ErrorBlock error={shadowQ.error as Error} onRetry={() => shadowQ.refetch()} />
        ) : !shadowQ.data ? (
          <EmptyBlock title="No shadow runs recorded" description="Parity metrics appear once shadow mode is engaged." />
        ) : (
          <dl className="grid gap-3 sm:grid-cols-2">
            <Row k="School days" v={shadowQ.data.school_days} />
            <Row k="Exact matches" v={shadowQ.data.exact_match_total} />
            <Row k="Substitution events" v={shadowQ.data.substitution_events_total} />
            <Row k="Divergences" v={shadowQ.data.divergence_total} />
            <Row k="Open v2 bugs" v={shadowQ.data.v2_bug_open} />
            <Row
              k="Last updated"
              v={format(new Date(shadowQ.data.last_updated), "d MMM yyyy, HH:mm")}
            />
          </dl>
        )}
      </Card>
    </>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="font-semibold text-foreground">{v ?? "—"}</dd>
    </div>
  );
}

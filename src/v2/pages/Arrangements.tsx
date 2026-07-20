// Phase 6 · M5 — Arrangement workspace: list of runs + generate new.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useV2 } from "@/v2/lib/context";
import { apiRead, ArrangementRunRow } from "@/v2/lib/apiRead";
import { invokeEdge } from "@/v2/lib/edge";
import { V2Shell, PageHeader, Card, CardTitle } from "@/v2/components/V2Layout";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "@/v2/components/StateViews";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseDateOnly } from "@/lib/utils";
import { Wand2, RefreshCw } from "lucide-react";

export default function ArrangementsPage() {
  const { runId } = useParams<{ runId?: string }>();
  useDocumentTitle(runId ? "Arrangement · v2" : "Arrangements · v2");
  return (
    <V2Shell title={runId ? "Arrangement run" : "Arrangements"}>
      {runId ? <RunDetail runId={runId} /> : <RunList />}
    </V2Shell>
  );
}

function RunList() {
  const qc = useQueryClient();
  const { session, me } = useV2();
  const orgunitId = me.orgunit_scope?.[0] ?? session.orgunit_id;
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);

  const runsQ = useQuery({
    queryKey: ["v2", "runs", session.session_id],
    queryFn: async () => {
      const { data, error } = await apiRead()
        .from("v_arrangement_run")
        .select("*")
        .eq("session_id", session.session_id)
        .order("arrangement_date", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as ArrangementRunRow[];
    },
  });

  const generate = async () => {
    if (!date) return;
    setBusy(true);
    try {
      const res = await invokeEdge<{ run_id: string }>("arrangement-draft-generate", {
        orgunit_id: orgunitId,
        session_id: session.session_id,
        arrangement_date: date,
      });
      toast.success("Draft generated");
      qc.invalidateQueries({ queryKey: ["v2", "runs", session.session_id] });
      if (res?.run_id) window.location.assign(`/v2/admin/arrangements/${res.run_id}`);
    } catch (e: any) {
      toast.error(e?.message ?? "Generation failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Deterministic engine"
        title="Arrangements"
        description="Every run is reproducible from a seed and input hash. Draft → Review → Publish."
        actions={
          <Button variant="outline" onClick={() => runsQ.refetch()}>
            <RefreshCw className="mr-1.5 h-4 w-4" /> Refresh
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <Card>
          <CardTitle>Generate draft</CardTitle>
          <div className="space-y-3">
            <div>
              <Label htmlFor="date">Arrangement date</Label>
              <Input
                id="date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1"
              />
            </div>
            <Button className="w-full" onClick={generate} disabled={busy}>
              <Wand2 className="mr-1.5 h-4 w-4" /> {busy ? "Generating…" : "Generate"}
            </Button>
            <p className="text-[11px] text-muted-foreground">
              Uses the current session's canonical timetable, weekly caps, and rule set.
            </p>
          </div>
        </Card>

        <Card>
          <CardTitle>Recent runs</CardTitle>
          {runsQ.isLoading ? (
            <LoadingBlock />
          ) : runsQ.error ? (
            <ErrorBlock error={runsQ.error as Error} onRetry={() => runsQ.refetch()} />
          ) : (runsQ.data ?? []).length === 0 ? (
            <EmptyBlock title="No runs yet" description="Generate your first draft on the left." />
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {runsQ.data!.map((r) => (
                <li key={r.run_id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {format(parseDateOnly(r.arrangement_date), "EEE, d MMM yyyy")} · {r.day_label}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {r.period_count} periods · engine {r.engine_version} · seed{" "}
                      <span className="font-mono">{r.seed.slice(0, 8)}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase">
                      {r.status}
                    </span>
                    <Button asChild size="sm" variant="outline">
                      <Link to={`/v2/admin/arrangements/${r.run_id}`}>Open</Link>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

function RunDetail({ runId }: { runId: string }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const runQ = useQuery({
    queryKey: ["v2", "run", runId],
    queryFn: async () => {
      const data = await invokeEdge<any>("arrangement-run-get", { run_id: runId });
      return data;
    },
  });

  const [publishing, setPublishing] = useState(false);

  const doPublish = async () => {
    setPublishing(true);
    try {
      await invokeEdge("arrangement-publish", { run_id: runId });
      toast.success("Published");
      qc.invalidateQueries({ queryKey: ["v2", "run", runId] });
      navigate("/v2/admin/publish");
    } catch (e: any) {
      toast.error(e?.message ?? "Publish failed");
    } finally {
      setPublishing(false);
    }
  };

  if (runQ.isLoading) return <LoadingBlock />;
  if (runQ.error) return <ErrorBlock error={runQ.error as Error} onRetry={() => runQ.refetch()} />;
  const run = runQ.data;
  if (!run) return <EmptyBlock title="Run not found" />;

  const meta = run.run ?? run;
  const allocations: any[] = run.allocations ?? run.entries ?? [];
  const diagnostics = meta.diagnostics ?? {};

  return (
    <>
      <PageHeader
        eyebrow={`Run ${runId.slice(0, 8)}`}
        title={
          meta.arrangement_date
            ? format(parseDateOnly(meta.arrangement_date), "EEEE, d MMMM yyyy")
            : "Arrangement run"
        }
        description={`Status: ${meta.status ?? "—"} · Engine ${meta.engine_version ?? "?"}`}
        actions={
          <>
            <Button variant="outline" asChild><Link to="/v2/admin/arrangements">← All runs</Link></Button>
            <Button onClick={doPublish} disabled={publishing || meta.status === "published"}>
              {publishing ? "Publishing…" : meta.status === "published" ? "Published" : "Publish"}
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardTitle>Seed & hashes</CardTitle>
          <dl className="space-y-2 text-xs">
            <Row k="Seed" v={<span className="font-mono">{meta.seed}</span>} />
            <Row k="Input hash" v={<span className="font-mono">{meta.input_hash?.slice(0, 16)}…</span>} />
            <Row k="Output hash" v={<span className="font-mono">{meta.output_hash?.slice(0, 16)}…</span>} />
            <Row k="Periods" v={meta.period_count} />
          </dl>
        </Card>
        <Card className="lg:col-span-2">
          <CardTitle>Diagnostics</CardTitle>
          {Object.keys(diagnostics).length === 0 ? (
            <EmptyBlock title="No diagnostics" />
          ) : (
            <pre className="max-h-64 overflow-auto rounded-md bg-muted/40 p-3 text-xs">
              {JSON.stringify(diagnostics, null, 2)}
            </pre>
          )}
        </Card>
      </div>

      <Card className="mt-6">
        <CardTitle
          aside={
            <span className="text-xs text-muted-foreground">{allocations.length} allocations</span>
          }
        >
          Allocations
        </CardTitle>
        {allocations.length === 0 ? (
          <EmptyBlock title="No allocations recorded" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                  <th className="py-2 pr-4">Period</th>
                  <th className="py-2 pr-4">Class</th>
                  <th className="py-2 pr-4">Absent</th>
                  <th className="py-2 pr-4">Substitute</th>
                  <th className="py-2 pr-4">Reason</th>
                </tr>
              </thead>
              <tbody>
                {allocations.map((a: any, i: number) => (
                  <tr key={i} className="border-b border-border/60">
                    <td className="py-2 pr-4 tabular-nums">{a.period ?? a.period_index ?? "—"}</td>
                    <td className="py-2 pr-4">{a.class_label ?? a.class_code ?? "—"}</td>
                    <td className="py-2 pr-4">{a.absent_name ?? a.absent_person_id ?? "—"}</td>
                    <td className="py-2 pr-4 font-medium">{a.substitute_name ?? a.substitute_person_id ?? "—"}</td>
                    <td className="py-2 pr-4 text-xs text-muted-foreground">{a.reason ?? a.rule ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-border/50 py-1.5">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="text-foreground">{v ?? "—"}</dd>
    </div>
  );
}

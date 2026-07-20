// Phase 6 · M4 — Ingestion review & promotion.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { useMemo, useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useV2 } from "@/v2/lib/context";
import { apiRead, CandidateRow, FindingRow, IngestionBatchRow } from "@/v2/lib/apiRead";
import { invokeEdge } from "@/v2/lib/edge";
import { V2Shell, PageHeader, Card, CardTitle } from "@/v2/components/V2Layout";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "@/v2/components/StateViews";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CheckCircle2, XCircle, AlertTriangle, Info, Filter } from "lucide-react";

export default function ReviewPage() {
  const { batchId } = useParams<{ batchId?: string }>();
  useDocumentTitle(batchId ? "Review batch · v2" : "Review · v2");
  return (
    <V2Shell title={batchId ? "Review batch" : "Review queue"}>
      {batchId ? <BatchReview batchId={batchId} /> : <QueueList />}
    </V2Shell>
  );
}

function QueueList() {
  const { session } = useV2();
  const q = useQuery({
    queryKey: ["v2", "review", "queue", session.session_id],
    queryFn: async () => {
      const { data, error } = await apiRead()
        .from("v_ingestion_batch_summary")
        .select("*")
        .eq("session_id", session.session_id)
        .limit(50);
      if (error) throw error;
      return (data ?? []) as IngestionBatchRow[];
    },
  });

  return (
    <>
      <PageHeader
        eyebrow="Human-in-the-loop"
        title="Review queue"
        description="All ingestion batches awaiting or completed review."
      />
      {q.isLoading ? <LoadingBlock /> : q.error ? (
        <ErrorBlock error={q.error as Error} onRetry={() => q.refetch()} />
      ) : (q.data ?? []).length === 0 ? (
        <EmptyBlock title="Nothing to review" description="Submit files from the Ingestion page." />
      ) : (
        <Card>
          <ul className="divide-y divide-border">
            {q.data!.map((b) => (
              <li key={b.batch_id} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-muted-foreground">{b.batch_id}</p>
                  <p className="mt-0.5 text-sm text-foreground">
                    {b.candidates_total} candidates · {b.candidates_promoted} promoted ·{" "}
                    <span className="text-destructive">{b.findings_errors} errors</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase">{b.batch_state}</span>
                  <Button asChild size="sm"><Link to={`/v2/admin/review/${b.batch_id}`}>Open</Link></Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

function BatchReview({ batchId }: { batchId: string }) {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"all" | "errors" | "new">("all");
  const [search, setSearch] = useState("");

  const summaryQ = useQuery({
    queryKey: ["v2", "batch-summary", batchId],
    queryFn: async () => {
      const { data, error } = await apiRead()
        .from("v_ingestion_batch_summary").select("*").eq("batch_id", batchId).maybeSingle();
      if (error) throw error;
      return data as IngestionBatchRow | null;
    },
  });

  const candidatesQ = useQuery({
    queryKey: ["v2", "candidates", batchId],
    queryFn: async () => {
      const { data, error } = await apiRead()
        .from("v_ingestion_candidates_open")
        .select("*")
        .limit(500);
      if (error) throw error;
      return (data ?? []) as CandidateRow[];
    },
  });

  const findingsQ = useQuery({
    queryKey: ["v2", "findings", batchId],
    queryFn: async () => {
      const { data, error } = await apiRead()
        .from("v_ingestion_findings")
        .select("*")
        .eq("batch_id", batchId)
        .limit(1000);
      if (error) throw error;
      return (data ?? []) as FindingRow[];
    },
  });

  const findingsByCandidate = useMemo(() => {
    const m = new Map<string, FindingRow[]>();
    for (const f of findingsQ.data ?? []) {
      const list = m.get(f.candidate_id) ?? [];
      list.push(f);
      m.set(f.candidate_id, list);
    }
    return m;
  }, [findingsQ.data]);

  const candidates = useMemo(() => {
    let list = candidatesQ.data ?? [];
    if (filter === "errors") {
      list = list.filter((c) => (findingsByCandidate.get(c.candidate_id) ?? []).some((f) => f.severity === "error"));
    } else if (filter === "new") {
      list = list.filter((c) => c.state === "new" || c.state === "validated");
    }
    if (search) {
      const s = search.toLowerCase();
      list = list.filter(
        (c) => c.external_key?.toLowerCase().includes(s) || c.candidate_type.toLowerCase().includes(s),
      );
    }
    return list;
  }, [candidatesQ.data, filter, search, findingsByCandidate]);

  const doAction = async (
    candidateId: string,
    action: "approve" | "reject",
    reasonCode?: string,
  ) => {
    try {
      await invokeEdge("ingestion-review-decide", {
        candidate_id: candidateId,
        action,
        reason_code: reasonCode ?? null,
      });
      if (action === "approve") {
        try {
          await invokeEdge("ingestion-candidate-promote", { candidate_id: candidateId });
        } catch (e: any) {
          toast.warning(`Approved but promotion deferred: ${e?.message ?? "unknown"}`);
        }
      }
      toast.success(action === "approve" ? "Approved & promoted" : "Rejected");
      qc.invalidateQueries({ queryKey: ["v2", "candidates", batchId] });
      qc.invalidateQueries({ queryKey: ["v2", "batch-summary", batchId] });
    } catch (e: any) {
      toast.error(e?.message ?? "Action failed");
    }
  };

  return (
    <>
      <PageHeader
        eyebrow={`Batch ${batchId.slice(0, 8)}`}
        title="Review candidates"
        description="Approve to promote into the canonical dataset. Reject to discard with an audit trail."
        actions={<Button asChild variant="outline"><Link to="/v2/admin/review">← Queue</Link></Button>}
      />

      {summaryQ.data ? (
        <div className="mb-6 grid gap-3 sm:grid-cols-4">
          <Metric label="Total" value={summaryQ.data.candidates_total} />
          <Metric label="Errors" value={summaryQ.data.findings_errors} accent="destructive" />
          <Metric label="Warnings" value={summaryQ.data.findings_warnings} accent="warning" />
          <Metric label="Promoted" value={summaryQ.data.candidates_promoted} accent="success" />
        </div>
      ) : null}

      <Card>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-md border border-border p-0.5">
            {(["all", "errors", "new"] as const).map((k) => (
              <button
                key={k}
                onClick={() => setFilter(k)}
                className={
                  "rounded px-3 py-1 text-xs font-medium capitalize " +
                  (filter === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")
                }
              >
                {k}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search key or type…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 w-56"
            />
          </div>
        </div>

        {candidatesQ.isLoading || findingsQ.isLoading ? (
          <LoadingBlock />
        ) : candidatesQ.error ? (
          <ErrorBlock error={candidatesQ.error as Error} onRetry={() => candidatesQ.refetch()} />
        ) : candidates.length === 0 ? (
          <EmptyBlock title="No candidates match" description="Adjust filters or search." />
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border">
            {candidates.map((c) => {
              const fs = findingsByCandidate.get(c.candidate_id) ?? [];
              const errs = fs.filter((f) => f.severity === "error");
              const warns = fs.filter((f) => f.severity === "warning");
              return (
                <li key={c.candidate_id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono uppercase">{c.candidate_type}</span>
                        {c.external_key ? (
                          <span className="truncate font-mono text-xs text-foreground">{c.external_key}</span>
                        ) : null}
                        <span className="text-[10px] uppercase text-muted-foreground">{c.state}</span>
                        {c.confidence != null ? (
                          <span className="text-[10px] text-muted-foreground">
                            conf {(Number(c.confidence) * 100).toFixed(0)}%
                          </span>
                        ) : null}
                      </div>
                      {fs.length > 0 ? (
                        <ul className="mt-2 space-y-1">
                          {fs.slice(0, 3).map((f) => (
                            <li key={f.finding_id} className="flex items-start gap-2 text-xs">
                              {f.severity === "error" ? (
                                <XCircle className="mt-0.5 h-3 w-3 flex-none text-destructive" />
                              ) : f.severity === "warning" ? (
                                <AlertTriangle className="mt-0.5 h-3 w-3 flex-none text-amber-600" />
                              ) : (
                                <Info className="mt-0.5 h-3 w-3 flex-none text-muted-foreground" />
                              )}
                              <span className="text-muted-foreground">
                                <span className="font-mono text-foreground">{f.rule_key}</span>
                                {f.detail?.message ? ` — ${f.detail.message}` : ""}
                              </span>
                            </li>
                          ))}
                          {fs.length > 3 ? (
                            <li className="text-[11px] text-muted-foreground">+{fs.length - 3} more</li>
                          ) : null}
                        </ul>
                      ) : null}
                    </div>
                    <div className="flex flex-none gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => doAction(c.candidate_id, "reject", "manual_review")}
                      >
                        Reject
                      </Button>
                      <Button
                        size="sm"
                        disabled={errs.length > 0}
                        onClick={() => doAction(c.candidate_id, "approve")}
                      >
                        {errs.length > 0 ? "Fix errors" : "Approve"}
                      </Button>
                    </div>
                  </div>
                  {warns.length > 0 && errs.length === 0 ? (
                    <p className="mt-1 text-[11px] text-amber-700">Warnings present but approval allowed.</p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}

function Metric({
  label,
  value,
  accent,
}: {
  label: string;
  value: number;
  accent?: "destructive" | "warning" | "success";
}) {
  const cls =
    accent === "destructive"
      ? "text-destructive"
      : accent === "warning"
      ? "text-amber-700"
      : accent === "success"
      ? "text-emerald-700"
      : "text-foreground";
  return (
    <Card className="!p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={"mt-1 font-serif text-2xl font-semibold tabular-nums " + cls}>{value}</p>
    </Card>
  );
}

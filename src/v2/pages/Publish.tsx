// Phase 6 · M6 — Publish workspace.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useV2 } from "@/v2/lib/context";
import { apiRead, ArrangementRow } from "@/v2/lib/apiRead";
import { invokeEdge } from "@/v2/lib/edge";
import { V2Shell, PageHeader, Card, CardTitle } from "@/v2/components/V2Layout";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "@/v2/components/StateViews";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseDateOnly } from "@/lib/utils";
import { Calendar, Send, X } from "lucide-react";

export default function PublishPage() {
  useDocumentTitle("Publish · v2");
  return (
    <V2Shell title="Publish">
      <Inner />
    </V2Shell>
  );
}

function Inner() {
  const qc = useQueryClient();
  const { session } = useV2();

  const q = useQuery({
    queryKey: ["v2", "publish", session.session_id],
    queryFn: async () => {
      const { data, error } = await apiRead()
        .from("v_arrangements_current")
        .select("*")
        .eq("session_id", session.session_id)
        .order("arrangement_date", { ascending: false })
        .limit(30);
      if (error) throw error;
      return (data ?? []) as ArrangementRow[];
    },
  });

  const active = (q.data ?? []).filter((a) => a.status === "active" || a.status === "published");
  const others = (q.data ?? []).filter((a) => a.status !== "active" && a.status !== "published");

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["v2", "publish", session.session_id] });
  };

  return (
    <>
      <PageHeader
        eyebrow="Distribution"
        title="Publish"
        description="Publish drafts immediately, schedule for later, or rollback an active arrangement."
      />

      <Card className="mb-6">
        <CardTitle>Active</CardTitle>
        {q.isLoading ? <LoadingBlock /> : q.error ? (
          <ErrorBlock error={q.error as Error} onRetry={() => q.refetch()} />
        ) : active.length === 0 ? (
          <EmptyBlock title="Nothing published" description="Publish a draft below." />
        ) : (
          <ul className="space-y-3">
            {active.map((a) => (
              <RunRow key={a.arrangement_id} row={a} onChange={refresh} activeState />
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <CardTitle>Other arrangements</CardTitle>
        {others.length === 0 ? (
          <EmptyBlock title="No other arrangements" />
        ) : (
          <ul className="space-y-3">
            {others.map((a) => (
              <RunRow key={a.arrangement_id} row={a} onChange={refresh} />
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

function RunRow({
  row,
  onChange,
  activeState,
}: {
  row: ArrangementRow;
  onChange: () => void;
  activeState?: boolean;
}) {
  const [schedAt, setSchedAt] = useState("");
  const [busy, setBusy] = useState(false);

  const call = async (fn: string, body: any, ok: string) => {
    if (!row.run_id) {
      toast.error("Run id missing for this arrangement");
      return;
    }
    setBusy(true);
    try {
      await invokeEdge(fn, { run_id: row.run_id, ...body });
      toast.success(ok);
      onChange();
    } catch (e: any) {
      toast.error(e?.message ?? "Failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="rounded-md border border-border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-serif text-base font-semibold text-foreground">{row.title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {format(parseDateOnly(row.arrangement_date), "EEEE, d MMMM yyyy")} · {row.status}
          </p>
          {row.published_at ? (
            <p className="text-[11px] text-muted-foreground">
              Published {format(new Date(row.published_at), "d MMM yyyy, HH:mm")}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {row.run_id ? (
            <Button asChild size="sm" variant="ghost">
              <Link to={`/v2/admin/arrangements/${row.run_id}`}>Preview</Link>
            </Button>
          ) : null}
          {!activeState ? (
            <>
              <Button size="sm" onClick={() => call("arrangement-publish", {}, "Published")} disabled={busy}>
                <Send className="mr-1.5 h-3 w-3" /> Publish now
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              variant="destructive"
              onClick={() => call("arrangement-unschedule", {}, "Rolled back")}
              disabled={busy}
            >
              <X className="mr-1.5 h-3 w-3" /> Rollback
            </Button>
          )}
        </div>
      </div>

      {!activeState ? (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <div className="flex-1">
            <label className="mb-1 block text-[11px] uppercase tracking-wider text-muted-foreground">
              Schedule for
            </label>
            <Input
              type="datetime-local"
              value={schedAt}
              onChange={(e) => setSchedAt(e.target.value)}
              className="h-9"
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={!schedAt || busy}
            onClick={() =>
              call(
                "arrangement-schedule",
                { publish_at: new Date(schedAt).toISOString() },
                "Scheduled",
              )
            }
          >
            <Calendar className="mr-1.5 h-3 w-3" /> Schedule
          </Button>
        </div>
      ) : null}
    </li>
  );
}

// Phase 6 · M8 — Exports history & re-download.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useV2 } from "@/v2/lib/context";
import { apiRead, ExportRow } from "@/v2/lib/apiRead";
import { invokeEdge } from "@/v2/lib/edge";
import { V2Shell, PageHeader, Card } from "@/v2/components/V2Layout";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "@/v2/components/StateViews";
import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";

export default function ExportsPage() {
  useDocumentTitle("Exports · v2");
  return (
    <V2Shell title="Exports">
      <Inner />
    </V2Shell>
  );
}

function humanBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function Inner() {
  const qc = useQueryClient();
  const { session } = useV2();
  const q = useQuery({
    queryKey: ["v2", "exports", session.session_id],
    queryFn: async () => {
      const { data, error } = await apiRead()
        .from("v_arrangement_exports")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as ExportRow[];
    },
  });

  const download = async (id: string) => {
    try {
      const res = await invokeEdge<{ url: string }>("arrangement-export-get", { export_id: id });
      if (res?.url) window.open(res.url, "_blank");
      else toast.error("No URL returned");
    } catch (e: any) {
      toast.error(e?.message ?? "Failed");
    }
  };

  const regenerate = async (runId: string) => {
    try {
      await invokeEdge("arrangement-export", { run_id: runId });
      toast.success("Export queued");
      qc.invalidateQueries({ queryKey: ["v2", "exports", session.session_id] });
    } catch (e: any) {
      toast.error(e?.message ?? "Failed");
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Rendered artifacts"
        title="Exports"
        description="Every published arrangement produces a deterministic PDF. Reissue signed URLs at any time."
      />

      <Card>
        {q.isLoading ? <LoadingBlock /> : q.error ? (
          <ErrorBlock error={q.error as Error} onRetry={() => q.refetch()} />
        ) : (q.data ?? []).length === 0 ? (
          <EmptyBlock title="No exports yet" description="Publish an arrangement to generate the first export." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                  <th className="py-2 pr-4">Created</th>
                  <th className="py-2 pr-4">Renderer</th>
                  <th className="py-2 pr-4">Layout</th>
                  <th className="py-2 pr-4">Size</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {q.data!.map((e) => (
                  <tr key={e.id} className="border-b border-border/60">
                    <td className="py-2 pr-4">
                      {format(new Date(e.created_at), "d MMM yyyy, HH:mm")}
                    </td>
                    <td className="py-2 pr-4 font-mono text-xs">{e.renderer_version}</td>
                    <td className="py-2 pr-4 font-mono text-xs">{e.layout_version}</td>
                    <td className="py-2 pr-4 tabular-nums">{humanBytes(e.byte_size)}</td>
                    <td className="py-2 pr-4">
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase">
                        {e.dedupe_status}
                      </span>
                    </td>
                    <td className="py-2 pr-4">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => regenerate(e.run_id)}>
                          Regenerate
                        </Button>
                        <Button size="sm" onClick={() => download(e.id)}>
                          <Download className="mr-1.5 h-3 w-3" /> Download
                        </Button>
                      </div>
                    </td>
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

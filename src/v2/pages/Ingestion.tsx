// Phase 6 · M3 — Ingestion workspace: submit + list batches.
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useV2 } from "@/v2/lib/context";
import { apiRead, IngestionBatchRow } from "@/v2/lib/apiRead";
import { invokeEdge } from "@/v2/lib/edge";
import { V2Shell, PageHeader, Card, CardTitle } from "@/v2/components/V2Layout";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "@/v2/components/StateViews";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UploadCloud, RefreshCw, XCircle } from "lucide-react";

export default function IngestionPage() {
  useDocumentTitle("Ingestion · v2");
  return (
    <V2Shell title="Ingestion">
      <Inner />
    </V2Shell>
  );
}

function Inner() {
  const { session, me } = useV2();
  const orgunitId = me.orgunit_scope?.[0] ?? session.orgunit_id;

  const batchesQ = useQuery({
    queryKey: ["v2", "ingestion", "batches", session.session_id],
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
        eyebrow="Data pipeline"
        title="Ingestion"
        description="Upload timetable, teacher, or class data. AI extracts candidates, deterministic rules validate, then you review."
        actions={
          <Button variant="outline" onClick={() => batchesQ.refetch()}>
            <RefreshCw className="mr-1.5 h-4 w-4" /> Refresh
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <SubmitCard orgunitId={orgunitId} onSubmitted={() => batchesQ.refetch()} />
        <Card>
          <CardTitle>Batches</CardTitle>
          {batchesQ.isLoading ? (
            <LoadingBlock />
          ) : batchesQ.error ? (
            <ErrorBlock error={batchesQ.error as Error} onRetry={() => batchesQ.refetch()} />
          ) : (batchesQ.data ?? []).length === 0 ? (
            <EmptyBlock title="No batches yet" description="Submit a file to create your first batch." />
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {batchesQ.data!.map((b) => (
                <li key={b.batch_id} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs text-muted-foreground">{b.batch_id}</p>
                    <p className="mt-0.5 text-sm text-foreground">
                      <span className="font-semibold">{b.candidates_total}</span> candidates ·{" "}
                      <span className={b.findings_errors > 0 ? "text-destructive" : "text-muted-foreground"}>
                        {b.findings_errors} errors
                      </span>{" "}
                      · <span className="text-muted-foreground">{b.findings_warnings} warnings</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase">
                      {b.batch_state}
                    </span>
                    <Button asChild size="sm" variant="outline">
                      <Link to={`/v2/admin/review/${b.batch_id}`}>Review</Link>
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

function SubmitCard({
  orgunitId,
  onSubmitted,
}: {
  orgunitId: string;
  onSubmitted: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [kind, setKind] = useState<"timetable" | "teachers" | "classes">("timetable");
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);

  const artifactKind = (): string => {
    if (!file) return "unknown";
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext === "pdf") return "pdf";
    if (["xlsx", "xls", "xlsm"].includes(ext ?? "")) return "excel";
    if (["png", "jpg", "jpeg", "webp"].includes(ext ?? "")) return "image";
    if (ext === "csv") return "csv";
    return "unknown";
  };

  const handleSubmit = async () => {
    if (!file) {
      toast.error("Choose a file first");
      return;
    }
    setBusy(true);
    try {
      // Step 1: request signed upload URL
      const init = await invokeEdge<{
        upload_url: string;
        artifact_path: string;
        ingestion_request_id: string;
      }>("ingestion-upload-init", {
        orgunit_id: orgunitId,
        filename: file.name,
        content_type: file.type || "application/octet-stream",
        source_kind: kind,
      });

      // Step 2: upload file to storage
      const up = await fetch(init.upload_url, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!up.ok) throw new Error(`Upload failed (${up.status})`);

      // Step 3: submit for ingestion
      const submitted = await invokeEdge<{ batch_id: string }>("ingestion-submit", {
        ingestion_request_id: init.ingestion_request_id,
        orgunit_id: orgunitId,
        artifact_path: init.artifact_path,
        artifact_kind: artifactKind(),
        source_kind: kind,
      });
      toast.success("Submitted — validation queued");
      // Optional: kick off validation
      try {
        await invokeEdge("ingestion-validate-batch", { batch_id: submitted.batch_id });
      } catch (_) {
        /* validation may run asynchronously via job */
      }
      setFile(null);
      onSubmitted();
    } catch (e: any) {
      toast.error(e?.message ?? "Ingestion failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardTitle>New submission</CardTitle>
      <div className="space-y-4">
        <div>
          <Label htmlFor="kind">Source kind</Label>
          <Select value={kind} onValueChange={(v) => setKind(v as any)}>
            <SelectTrigger id="kind" className="mt-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="timetable">Timetable</SelectItem>
              <SelectItem value="teachers">Teachers</SelectItem>
              <SelectItem value="classes">Classes</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label>File</Label>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) setFile(f);
            }}
            className={
              "mt-1 flex flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed p-6 text-center transition " +
              (dragOver
                ? "border-primary bg-primary/5"
                : "border-border bg-muted/20 hover:bg-muted/40")
            }
          >
            <UploadCloud className="h-8 w-8 text-muted-foreground" aria-hidden />
            <p className="text-sm text-foreground">
              {file ? file.name : "Drag a file here, or click to browse"}
            </p>
            <p className="text-xs text-muted-foreground">Excel, PDF, image or CSV — up to 20 MB.</p>
            <Input
              type="file"
              className="hidden"
              id="file-input"
              accept=".pdf,.xlsx,.xls,.csv,image/*"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            <div className="mt-2 flex gap-2">
              <Button variant="outline" size="sm" onClick={() => document.getElementById("file-input")?.click()}>
                Browse
              </Button>
              {file ? (
                <Button variant="ghost" size="sm" onClick={() => setFile(null)}>
                  <XCircle className="mr-1 h-3 w-3" /> Clear
                </Button>
              ) : null}
            </div>
          </div>
        </div>

        <Button className="w-full" onClick={handleSubmit} disabled={!file || busy}>
          {busy ? "Submitting…" : "Submit for ingestion"}
        </Button>
      </div>
    </Card>
  );
}

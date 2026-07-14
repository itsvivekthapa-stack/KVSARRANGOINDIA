import { useState, useRef, useCallback } from "react";
import { Navigate, Link } from "react-router-dom";
import * as tus from "tus-js-client";
import { UploadCloud, CheckCircle2, XCircle, Film, ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { AdminLayout } from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { toast } from "@/hooks/use-toast";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

type Status = "idle" | "uploading" | "success" | "error";

export default function TutorialUpload() {
  useDocumentTitle("Tutorial · Upload");
  const { isSuperAdmin, loading } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  if (loading) return null;
  if (!isSuperAdmin) return <Navigate to="/admin" replace />;

  const pick = useCallback((f: File | null | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("video/")) {
      toast({ title: "Not a video", description: "Please choose an MP4 or WebM file.", variant: "destructive" });
      return;
    }
    setFile(f);
    setStatus("idle");
    setProgress(0);
    setError(null);
  }, []);

  const upload = async () => {
    if (!file) return;
    setStatus("uploading");
    setProgress(0);
    setError(null);

    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    const supaUrl = import.meta.env.VITE_SUPABASE_URL as string;
    const objectName = `admin-tutorial-${Date.now()}.mp4`;

    if (!token) {
      setStatus("error");
      setError("Not signed in.");
      return;
    }

    const uploader = new tus.Upload(file, {
      endpoint: `${supaUrl}/storage/v1/upload/resumable`,
      retryDelays: [0, 1000, 3000, 5000, 10000],
      headers: {
        authorization: `Bearer ${token}`,
        "x-upsert": "true",
      },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      metadata: {
        bucketName: "tutorials",
        objectName,
        contentType: file.type || "video/mp4",
        cacheControl: "3600",
      },
      chunkSize: 6 * 1024 * 1024,
      onError: (err) => {
        setStatus("error");
        setError(err.message || "Upload failed");
      },
      onProgress: (sent, total) => setProgress(Math.round((sent / total) * 100)),
      onSuccess: async () => {
        const { error: upsertErr } = await supabase
          .from("app_settings")
          .upsert({ key: "admin_tutorial", value: { path: objectName, uploaded_at: new Date().toISOString(), size: file.size } as any });
        if (upsertErr) {
          setStatus("error");
          setError(upsertErr.message);
          return;
        }
        setStatus("success");
        setProgress(100);
        toast({ title: "Tutorial uploaded", description: "Now live on the Admin Dashboard." });
      },
    });

    uploader.start();
  };

  return (
    <AdminLayout>
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="sm"><Link to="/admin"><ArrowLeft className="h-4 w-4 mr-1.5" />Dashboard</Link></Button>
        </div>

        <header>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground mb-2">Primary Administration</p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-foreground">Upload tutorial video</h1>
          <p className="mt-2 text-sm text-muted-foreground max-w-xl">
            Any size, streams directly from your backend. Replacing the file automatically updates the dashboard.
          </p>
        </header>

        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); pick(e.dataTransfer.files?.[0]); }}
          onClick={() => inputRef.current?.click()}
          className={`rounded-2xl border-2 border-dashed transition p-10 sm:p-14 text-center cursor-pointer ${
            dragOver ? "border-primary bg-primary/5" : "border-border bg-card hover:bg-muted/40"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={(e) => pick(e.target.files?.[0])}
          />
          <div className="mx-auto h-14 w-14 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-4">
            <UploadCloud className="h-6 w-6" />
          </div>
          {file ? (
            <>
              <p className="font-serif text-lg font-semibold text-foreground flex items-center justify-center gap-2">
                <Film className="h-4 w-4" /> {file.name}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {(file.size / (1024 * 1024)).toFixed(1)} MB · Click to change
              </p>
            </>
          ) : (
            <>
              <p className="font-serif text-lg font-semibold text-foreground">Drop video here</p>
              <p className="text-xs text-muted-foreground mt-1">MP4 or WebM · resumable · no size limit</p>
            </>
          )}
        </div>

        {status !== "idle" && (
          <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-semibold flex items-center gap-2">
                {status === "success" && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                {status === "error" && <XCircle className="h-4 w-4 text-destructive" />}
                {status === "uploading" && "Uploading…"}
                {status === "success" && "Uploaded"}
                {status === "error" && "Upload failed"}
              </p>
              <span className="text-sm tabular-nums text-muted-foreground">{progress}%</span>
            </div>
            <Progress value={progress} className="h-2" />
            {error && <p className="text-xs text-destructive mt-3">{error}</p>}
            {status === "success" && (
              <Button asChild variant="outline" size="sm" className="mt-4"><Link to="/admin">Back to dashboard</Link></Button>
            )}
          </div>
        )}

        <Button
          size="lg"
          className="w-full h-12 text-sm font-semibold"
          disabled={!file || status === "uploading"}
          onClick={upload}
        >
          {status === "uploading" ? "Uploading…" : "Publish tutorial"}
        </Button>
      </div>
    </AdminLayout>
  );
}

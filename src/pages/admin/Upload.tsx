import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Upload as UploadIcon, FileText, X, Loader2 } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { AdminLayout } from "@/components/AdminLayout";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

const schema = z.object({
  title: z.string().trim().min(2, "Title is required").max(200),
  notes: z.string().trim().max(1000).optional(),
  date: z.string().min(1, "Date is required"),
});

export default function Upload() {
  useDocumentTitle("Upload");
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [setActive, setSetActive] = useState(true);
  const [scheduleLater, setScheduleLater] = useState(false);
  const [scheduleDate, setScheduleDate] = useState(new Date().toISOString().slice(0, 10));
  const [scheduleTime, setScheduleTime] = useState("07:30");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);

  const onPick = (f: File | null) => {
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) {
      toast({ title: "File too large", description: "Maximum size is 20MB.", variant: "destructive" });
      return;
    }
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, ""));
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      toast({ title: "Select a file", description: "Please choose a PDF or image to upload.", variant: "destructive" });
      return;
    }
    const parsed = schema.safeParse({ title, notes, date });
    if (!parsed.success) {
      toast({ title: "Check your details", description: parsed.error.issues[0].message, variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      const ext = file.name.split(".").pop();
      const path = `${user!.id}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("arrangements").upload(path, file, {
        contentType: file.type, upsert: false,
      });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from("arrangements").getPublicUrl(path);

      let publishAt: string | null = null;
      let statusVal: string = setActive ? "active" : "archived";
      if (scheduleLater) {
        const local = new Date(`${scheduleDate}T${scheduleTime}:00`);
        if (isNaN(local.getTime()) || local.getTime() <= Date.now()) {
          throw new Error("Schedule must be a future date/time.");
        }
        publishAt = local.toISOString();
        statusVal = "scheduled";
      }

      const { error: insErr } = await supabase.from("arrangements").insert({
        title: title.trim(),
        file_url: pub.publicUrl,
        file_type: file.type || "application/pdf",
        notes: notes.trim() || null,
        arrangement_date: date,
        status: statusVal,
        scheduled_publish_at: publishAt,
        uploaded_by: user!.id,
        uploaded_by_name: profile?.name || user!.email,
      });
      if (insErr) throw insErr;
      await logActivity("Arrangement uploaded", `${title.trim()} (${statusVal})`);
      toast({
        title: scheduleLater ? "Scheduled" : "Uploaded",
        description: scheduleLater
          ? `Will publish on ${new Date(publishAt!).toLocaleString()}.`
          : setActive ? "This is now the active arrangement." : "Saved to archive.",
      });
      navigate("/admin/arrangements");
    } catch (err: any) {
      toast({ title: "Upload failed", description: err.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminLayout>
      <PageHeader title="Upload arrangement" />


      <form onSubmit={onSubmit} className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 institutional-card p-6 sm:p-7 space-y-5">
          <div>
            <Label className="mb-2 block">Document</Label>
            <div
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); onPick(e.dataTransfer.files?.[0] ?? null); }}
              className={`border-2 border-dashed rounded-md p-8 text-center transition-colors cursor-pointer ${
                drag ? "border-primary bg-primary-soft" : "border-border hover:border-primary/50 hover:bg-muted/40"
              }`}
              onClick={() => fileInput.current?.click()}
            >
              <input ref={fileInput} type="file" className="hidden" accept="application/pdf,image/*"
                onChange={(e) => onPick(e.target.files?.[0] ?? null)} />
              {file ? (
                <div className="flex items-center justify-center gap-3">
                  <FileText className="h-8 w-8 text-primary" />
                  <div className="text-left">
                    <p className="font-medium text-sm">{file.name}</p>
                    <p className="text-xs text-muted-foreground">{(file.size / 1024).toFixed(0)} KB</p>
                  </div>
                  <Button type="button" variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); setFile(null); }}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <>
                  <UploadIcon className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm font-medium">Click to choose, or drag a file here</p>
                  <p className="text-xs text-muted-foreground mt-1">PDF or image · up to 20MB</p>
                </>
              )}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="title">Title</Label>
              <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Arrangement for 28 April 2026" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="date">Date</Label>
              <Input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notes">Notes (optional)</Label>
            <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={1000} placeholder="Any additional remarks visible to students…" />
          </div>
        </div>

        <div className="space-y-6">
          <div className="institutional-card p-6 space-y-5">
            <h3 className="font-serif text-lg font-semibold">Publishing</h3>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium">Set as active</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  The previously active arrangement will be archived automatically.
                </p>
              </div>
              <Switch checked={setActive} onCheckedChange={setSetActive} disabled={scheduleLater} />
            </div>

            <div className="h-px bg-border" />

            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-medium">Schedule for later</p>
                  <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-accent-soft text-accent border border-accent/30 font-semibold">Beta</span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Auto-publishes at the chosen time when any visitor loads the page.
                </p>
              </div>
              <Switch checked={scheduleLater} onCheckedChange={setScheduleLater} />
            </div>

            {scheduleLater && (
              <div className="grid grid-cols-2 gap-3 fade-in-up">
                <div className="space-y-1.5">
                  <Label htmlFor="sch-date" className="text-xs">Publish date</Label>
                  <Input id="sch-date" type="date" value={scheduleDate} onChange={(e) => setScheduleDate(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sch-time" className="text-xs">Time (24h)</Label>
                  <Input id="sch-time" type="time" value={scheduleTime} onChange={(e) => setScheduleTime(e.target.value)} />
                </div>
              </div>
            )}
          </div>

          <Button type="submit" size="lg" className="w-full gap-2" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadIcon className="h-4 w-4" />}
            {busy ? "Uploading…" : scheduleLater ? "Schedule arrangement" : "Publish arrangement"}
          </Button>
        </div>
      </form>
    </AdminLayout>
  );
}

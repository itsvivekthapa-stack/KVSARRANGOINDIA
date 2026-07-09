import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Upload as UploadIcon, FileText, X, Loader2, CalendarDays, StickyNote, FileSignature } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { AdminLayout } from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import uploadHero from "@/assets/upload-hero.png";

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

      const publishAt: string | null = null;
      const statusVal: string = setActive ? "active" : "archived";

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
        title: "Uploaded",
        description: setActive ? "This is now the active arrangement." : "Saved to archive.",
      });
      navigate("/admin/arrangements");
    } catch (err: any) {
      toast({ title: "Upload failed", description: err.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminLayout fullWidth>
      <div className="min-h-full bg-background">
        <div className="mx-auto w-full max-w-[1280px] px-3 pb-10 pt-3 sm:px-6 sm:pt-5 lg:px-8">
          <section className="overflow-hidden rounded-[26px] sm:rounded-[34px] shadow-[var(--shadow-lg)] bg-[#fdf3ec]">
            <img
              src={uploadHero}
              alt="Upload an arrangement — share today's plan with teachers and students in seconds"
              className="mx-auto block w-full select-none object-contain object-center h-[200px] sm:h-[280px] md:h-[360px] lg:h-[440px] xl:h-[500px]"
              draggable={false}
              loading="eager"
              decoding="async"
            />
          </section>

          <form onSubmit={onSubmit} className="mt-5 grid gap-4 sm:mt-6 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_390px]">
            <div className="rounded-[24px] border border-border bg-card p-4 shadow-[var(--shadow-md)] sm:rounded-[28px] sm:p-6 lg:p-7">
              <div>
                <Label className="mb-2 block text-sm font-semibold text-foreground">Document</Label>
                <div
                  onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => { e.preventDefault(); setDrag(false); onPick(e.dataTransfer.files?.[0] ?? null); }}
                  className={`cursor-pointer rounded-[22px] border border-dashed p-7 text-center transition-all sm:p-9 ${
                    drag
                      ? "border-primary bg-primary/10"
                      : "border-border bg-secondary/45 hover:border-primary/50 hover:bg-primary/5"
                  }`}
                  onClick={() => fileInput.current?.click()}
                >
                  <input
                    ref={fileInput}
                    type="file"
                    className="hidden"
                    accept="application/pdf,image/*"
                    onChange={(e) => onPick(e.target.files?.[0] ?? null)}
                  />
                  {file ? (
                    <div className="mx-auto flex max-w-full items-center justify-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 text-left">
                        <p className="truncate text-sm font-semibold text-foreground">{file.name}</p>
                        <p className="text-xs text-muted-foreground">{(file.size / 1024).toFixed(0)} KB</p>
                      </div>
                      <Button type="button" variant="ghost" size="icon" className="shrink-0 rounded-full" onClick={(e) => { e.stopPropagation(); setFile(null); }}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-card text-primary shadow-[var(--shadow-sm)]">
                        <UploadIcon className="h-5 w-5" />
                      </div>
                      <p className="text-sm font-semibold text-foreground">Click to choose, or drag a file here</p>
                      <p className="mt-1 text-xs text-muted-foreground">PDF or image · up to 20MB</p>
                    </>
                  )}
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2 sm:gap-5">
                <div className="space-y-1.5">
                  <Label htmlFor="title" className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <FileSignature className="h-3.5 w-3.5 text-muted-foreground" /> Title
                  </Label>
                  <Input
                    id="title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={200}
                    placeholder="Arrangement for 28 April 2026"
                    required
                    className="h-11 rounded-xl border-border bg-secondary/45 focus-visible:ring-primary/30"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="date" className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <CalendarDays className="h-3.5 w-3.5 text-muted-foreground" /> Date
                  </Label>
                  <Input
                    id="date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="h-11 rounded-xl border-border bg-secondary/45 focus-visible:ring-primary/30"
                  />
                </div>
              </div>

              <div className="mt-5 space-y-1.5">
                <Label htmlFor="notes" className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <StickyNote className="h-3.5 w-3.5 text-muted-foreground" /> Notes <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Textarea
                  id="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={4}
                  maxLength={1000}
                  placeholder="Any additional remarks visible to students…"
                  className="min-h-[104px] rounded-xl border-border bg-secondary/45 focus-visible:ring-primary/30"
                />
              </div>
            </div>

            <div className="space-y-4 lg:sticky lg:top-5 lg:self-start">
              <div className="rounded-[24px] border border-border bg-card p-4 shadow-[var(--shadow-md)] sm:rounded-[28px] sm:p-6">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Publishing</p>
                <h3 className="mt-1.5 font-sans text-xl font-extrabold leading-tight text-foreground sm:text-[22px]">
                  Go live <span className="text-primary">instantly.</span>
                </h3>

                <div className="mt-5 flex items-start justify-between gap-4 rounded-2xl bg-secondary/55 p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">Set as active</p>
                    <p className="mt-0.5 text-xs leading-snug text-muted-foreground">Students see this right away.</p>
                  </div>
                  <Switch checked={setActive} onCheckedChange={setSetActive} />
                </div>

                <div className="relative mt-3 rounded-2xl bg-secondary/55 p-4 select-none" aria-disabled="true">
                  <span className="absolute right-3 top-3 rounded-full border border-border bg-card px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Soon</span>
                  <div className="pointer-events-none opacity-70">
                    <div className="flex items-start justify-between gap-4 pr-16">
                      <p className="text-sm font-semibold text-foreground">Schedule for later</p>
                      <Switch checked={false} disabled />
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <Label className="text-[10.5px] font-medium text-muted-foreground">Publish date</Label>
                        <Input type="date" value={scheduleDate} onChange={(e) => setScheduleDate(e.target.value)} disabled className="h-9 rounded-lg border-border bg-card text-xs" />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10.5px] font-medium text-muted-foreground">Time (24h)</Label>
                        <Input type="time" value={scheduleTime} onChange={(e) => setScheduleTime(e.target.value)} disabled className="h-9 rounded-lg border-border bg-card text-xs" />
                      </div>
                    </div>
                  </div>
                  <p className="mt-2.5 text-[11px] text-muted-foreground">Scheduling arrives in a future update.</p>
                </div>
              </div>

              <Button type="submit" disabled={busy} size="lg" className="h-12 w-full rounded-full text-sm font-semibold shadow-[var(--shadow-lg)]">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadIcon className="h-4 w-4" />}
                {busy ? "Uploading…" : "Publish arrangement"}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </AdminLayout>
  );
}

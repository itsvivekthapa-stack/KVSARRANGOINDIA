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
import uploadHero from "@/assets/upload-hero-v2.png.asset.json";
import uploadChecklist from "@/assets/upload-checklist.png.asset.json";
import { assetUrl } from "@/lib/assetUrl";

const schema = z.object({
  title: z.string().trim().min(2, "Title is required").max(200),
  notes: z.string().trim().max(1000).optional(),
  date: z.string().min(1, "Date is required"),
});

export default function Upload() {
  useDocumentTitle("Upload");
  const navigate = useNavigate();
  const user = { id: "temporary-bridge-user", email: "administration@arrango.cloud" };
  const profile = { name: "Arrango Administration" };
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState(() => {
    const dt = new Date();
    return `Arrangement – ${dt.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" })}`;
  });
  const [titleEdited, setTitleEdited] = useState(false);
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [setActive, setSetActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);

  const autoTitleFor = (d: string) => {
    const dt = d ? new Date(d + "T00:00:00") : new Date();
    return `Arrangement – ${dt.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" })}`;
  };
  const onPick = (f: File | null) => {
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) {
      toast({ title: "File too large", description: "Maximum size is 20MB.", variant: "destructive" });
      return;
    }
    setFile(f);
    if (!titleEdited) setTitle(autoTitleFor(date));
  };

  const onDateChange = (d: string) => {
    setDate(d);
    if (!titleEdited) setTitle(autoTitleFor(d));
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

      const statusVal: string = setActive ? "active" : "archived";

      // Link to structured payload if Arrango Gen was already saved for this date.
      const { data: runRow } = await supabase
        .from("arrangement_runs")
        .select("id")
        .eq("arrangement_date", date)
        .maybeSingle();

      const { error: insErr } = await supabase.from("arrangements").insert({
        title: title.trim(),
        file_url: pub.publicUrl,
        file_type: file.type || "application/pdf",
        notes: notes.trim() || null,
        arrangement_date: date,
        status: statusVal,
        scheduled_publish_at: null,
        uploaded_by: user!.id,
        uploaded_by_name: profile?.name || user!.email,
        run_id: (runRow as any)?.id ?? null,
      } as any);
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
      <div className="upload-page relative -mx-4 -mt-4 min-h-full px-3 pb-10 pt-3 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6 lg:-mx-8 lg:-mt-8 lg:px-8 lg:pt-8">
        <div className="mx-auto w-full max-w-[1280px]">
          <section className="upload-hero relative h-[210px] overflow-hidden rounded-lg sm:h-[280px] lg:h-[330px]">
            <img
              src={assetUrl(uploadHero)}
              alt="A school team preparing an arrangement schedule"
              className="absolute inset-0 h-full w-full object-cover object-[56%_50%] sm:object-center"
              draggable={false}
              loading="eager"
              decoding="async"
            />
            <div className="upload-hero-shade absolute inset-0" aria-hidden />
            <div className="relative z-10 flex h-full items-end p-5 sm:p-8 lg:p-10">
              <h1 className="max-w-[11ch] font-serif text-[32px] font-semibold leading-[0.98] text-[hsl(var(--upload-on-dark))] sm:text-[48px] lg:text-[56px]">
                Upload arrangement
              </h1>
            </div>
          </section>

          <form onSubmit={onSubmit} className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_350px]">
            <div className="upload-panel rounded-lg p-4 sm:p-6 lg:p-8">
              <div className="mb-5 flex items-center gap-3 sm:mb-6">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--upload-soft))] text-[hsl(var(--upload-accent))]">
                  <FileText className="h-[18px] w-[18px]" />
                </span>
                <h2 className="font-serif text-xl font-semibold text-[hsl(var(--upload-ink))] sm:text-2xl">Arrangement details</h2>
              </div>

              <div>
                <Label className="mb-2 block text-sm font-semibold text-[hsl(var(--upload-ink))]">Document</Label>
                <div
                  onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => { e.preventDefault(); setDrag(false); onPick(e.dataTransfer.files?.[0] ?? null); }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      fileInput.current?.click();
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label="Choose arrangement document"
                  className={`upload-dropzone flex min-h-[190px] cursor-pointer items-center justify-center rounded-lg border border-dashed p-6 text-center transition-colors sm:min-h-[220px] sm:p-8 ${
                    drag
                      ? "border-[hsl(var(--upload-accent))] bg-[hsl(var(--upload-soft))]"
                      : "border-[hsl(var(--upload-border-strong))] bg-[hsl(var(--upload-field))] hover:border-[hsl(var(--upload-accent))] hover:bg-[hsl(var(--upload-soft))]"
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
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--upload-soft-strong))] text-[hsl(var(--upload-accent))]">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 text-left">
                        <p className="truncate text-sm font-semibold text-[hsl(var(--upload-ink))]">{file.name}</p>
                        <p className="text-xs text-[hsl(var(--upload-muted))]">{(file.size / 1024).toFixed(0)} KB</p>
                      </div>
                      <Button type="button" variant="ghost" size="icon" className="shrink-0 rounded-lg" aria-label="Remove selected file" onClick={(e) => { e.stopPropagation(); setFile(null); }}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <div>
                      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-[hsl(var(--upload-panel))] text-[hsl(var(--upload-accent))] shadow-sm ring-1 ring-[hsl(var(--upload-border))]">
                        <UploadIcon className="h-5 w-5" strokeWidth={1.8} />
                      </div>
                      <p className="text-sm font-semibold text-[hsl(var(--upload-ink))] sm:text-base">Drop a file or browse</p>
                      <p className="mt-1.5 text-xs text-[hsl(var(--upload-muted))]">PDF or image · maximum 20MB</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:mt-6 sm:grid-cols-2 sm:gap-5">
                <div className="space-y-1.5">
                  <Label htmlFor="title" className="flex items-center gap-1.5 text-sm font-semibold text-[hsl(var(--upload-ink))]">
                    <FileSignature className="h-3.5 w-3.5 text-[hsl(var(--upload-muted))]" /> Title
                  </Label>
                  <Input
                    id="title"
                    value={title}
                    onChange={(e) => { setTitle(e.target.value); setTitleEdited(true); }}
                    maxLength={200}
                    placeholder="Arrangement for 28 April 2026"
                    required
                    className="h-11 rounded-lg border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-field))] text-[hsl(var(--upload-ink))] focus-visible:ring-[hsl(var(--upload-accent))]/30"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="date" className="flex items-center gap-1.5 text-sm font-semibold text-[hsl(var(--upload-ink))]">
                    <CalendarDays className="h-3.5 w-3.5 text-[hsl(var(--upload-muted))]" /> Date
                  </Label>
                  <Input
                    id="date"
                    type="date"
                    value={date}
                    onChange={(e) => onDateChange(e.target.value)}
                    required
                    className="h-11 rounded-lg border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-field))] text-[hsl(var(--upload-ink))] focus-visible:ring-[hsl(var(--upload-accent))]/30"
                  />
                </div>
              </div>

              <div className="mt-5 space-y-1.5">
                <Label htmlFor="notes" className="flex items-center gap-1.5 text-sm font-semibold text-[hsl(var(--upload-ink))]">
                  <StickyNote className="h-3.5 w-3.5 text-[hsl(var(--upload-muted))]" /> Notes <span className="font-normal text-[hsl(var(--upload-muted))]">(optional)</span>
                </Label>
                <Textarea
                  id="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={4}
                  maxLength={1000}
                  placeholder="Any additional remarks visible to students…"
                  className="min-h-[104px] resize-y rounded-lg border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-field))] text-[hsl(var(--upload-ink))] focus-visible:ring-[hsl(var(--upload-accent))]/30"
                />
              </div>
            </div>

            <aside className="xl:sticky xl:top-6 xl:self-start">
              <div className="upload-panel overflow-hidden rounded-lg">
                <div className="upload-checklist-visual relative h-[190px] overflow-hidden sm:h-[220px] xl:h-[210px]">
                  <img
                    src={assetUrl(uploadChecklist)}
                    alt="Checklist and calendar illustration"
                    className="h-full w-full object-cover object-center"
                    draggable={false}
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <div className="p-4 sm:p-6">
                  <h2 className="font-serif text-xl font-semibold text-[hsl(var(--upload-ink))] sm:text-2xl">Publishing</h2>
                  <div className="mt-4 flex items-center justify-between gap-4 border-y border-[hsl(var(--upload-border))] py-4">
                  <div className="min-w-0">
                     <p className="text-sm font-semibold text-[hsl(var(--upload-ink))]">Set as active</p>
                     <p className="mt-1 text-xs leading-snug text-[hsl(var(--upload-muted))]">Students see it immediately.</p>
                  </div>
                  <Switch checked={setActive} onCheckedChange={setSetActive} />
                  </div>
                  <Button type="submit" disabled={busy} size="lg" className="upload-submit mt-5 h-12 w-full rounded-lg text-sm font-semibold">
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadIcon className="h-4 w-4" />}
                    {busy ? "Uploading…" : "Publish arrangement"}
                  </Button>
                </div>
              </div>
            </aside>
          </form>
        </div>
      </div>
    </AdminLayout>
  );
}

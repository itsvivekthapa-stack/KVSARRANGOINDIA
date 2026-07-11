import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Upload as UploadIcon, FileText, X, Loader2, CalendarDays, StickyNote, FileSignature, Sparkles } from "lucide-react";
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

      const statusVal: string = setActive ? "active" : "archived";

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
      {/* Blue–lavender ambient */}
      <div className="relative -mx-4 sm:-mx-6 lg:-mx-8 -mt-4 sm:-mt-6 lg:-mt-8 min-h-full bg-gradient-to-b from-[#eaf0fb] via-[#f2f5fc] to-[#f7f9fd] px-3 pb-10 pt-4 sm:px-6 sm:pt-6 lg:px-8">
        {/* soft blobs */}
        <div aria-hidden className="pointer-events-none absolute -top-16 -left-10 h-72 w-72 rounded-full bg-[#cfdcfa]/50 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute top-40 -right-10 h-80 w-80 rounded-full bg-[#e2d8fb]/50 blur-3xl" />

        <div className="mx-auto w-full max-w-[1280px]">
          {/* HERO BANNER */}
          <section className="relative overflow-hidden rounded-[22px] sm:rounded-[30px] bg-[linear-gradient(120deg,#eef3ff_0%,#f3efff_55%,#eaf1ff_100%)] ring-1 ring-black/[0.04] shadow-[0_20px_60px_-30px_rgba(80,100,180,0.28)]">
            <div className="grid grid-cols-1 md:grid-cols-[1.05fr_1fr] items-center gap-4 sm:gap-6 p-5 sm:p-8">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 ring-1 ring-black/5 px-3 py-1 text-[11px] font-medium text-neutral-600 backdrop-blur">
                  <Sparkles className="h-3 w-3 text-[#6b7fe0]" /> Publish
                </span>
                <h1 className="mt-3 font-sans text-[26px] leading-[1.05] sm:text-[44px] sm:leading-[1.02] font-extrabold tracking-[-0.02em] text-neutral-900">
                  Upload arrangement.
                </h1>
                <p className="mt-2 max-w-md text-[13px] sm:text-[14.5px] text-neutral-600">
                  A minute here saves a morning tomorrow.
                </p>
              </div>
              <div className="relative flex items-center justify-center md:justify-end">
                <img
                  src={uploadHero.url}
                  alt=""
                  className="block w-full max-w-[320px] sm:max-w-[400px] md:max-w-[460px] h-auto select-none"
                  draggable={false}
                  loading="eager"
                  decoding="async"
                />
              </div>
            </div>
          </section>

          {/* FORM */}
          <form onSubmit={onSubmit} className="mt-5 grid gap-4 sm:mt-6 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_390px]">
            <div className="rounded-[22px] bg-white/95 ring-1 ring-black/5 shadow-[0_12px_36px_-24px_rgba(80,100,180,0.22)] p-4 sm:rounded-[26px] sm:p-6 lg:p-7">
              <div>
                <Label className="mb-2 block text-sm font-semibold text-neutral-800">Document</Label>
                <div
                  onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => { e.preventDefault(); setDrag(false); onPick(e.dataTransfer.files?.[0] ?? null); }}
                  className={`cursor-pointer rounded-2xl border border-dashed p-7 text-center transition-all sm:p-9 ${
                    drag
                      ? "border-[#6b7fe0] bg-[#eef3ff]"
                      : "border-[#c9d5ee] bg-[#f4f7fd] hover:border-[#6b7fe0]/60 hover:bg-[#eef3ff]"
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
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e2e9fb] text-[#4c6ad4]">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 text-left">
                        <p className="truncate text-sm font-semibold text-neutral-900">{file.name}</p>
                        <p className="text-xs text-neutral-500">{(file.size / 1024).toFixed(0)} KB</p>
                      </div>
                      <Button type="button" variant="ghost" size="icon" className="shrink-0 rounded-full" onClick={(e) => { e.stopPropagation(); setFile(null); }}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#4c6ad4] ring-1 ring-[#c9d5ee] shadow-sm">
                        <UploadIcon className="h-5 w-5" />
                      </div>
                      <p className="text-sm font-semibold text-neutral-900">Drop a file, or click to browse</p>
                      <p className="mt-1 text-xs text-neutral-500">PDF or image · up to 20MB</p>
                    </>
                  )}
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2 sm:gap-5">
                <div className="space-y-1.5">
                  <Label htmlFor="title" className="flex items-center gap-1.5 text-sm font-semibold text-neutral-800">
                    <FileSignature className="h-3.5 w-3.5 text-neutral-500" /> Title
                  </Label>
                  <Input
                    id="title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={200}
                    placeholder="Arrangement for 28 April 2026"
                    required
                    className="h-11 rounded-xl border-[#dfe6f4] bg-[#f4f7fd] focus-visible:ring-[#6b7fe0]/30"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="date" className="flex items-center gap-1.5 text-sm font-semibold text-neutral-800">
                    <CalendarDays className="h-3.5 w-3.5 text-neutral-500" /> Date
                  </Label>
                  <Input
                    id="date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="h-11 rounded-xl border-[#dfe6f4] bg-[#f4f7fd] focus-visible:ring-[#6b7fe0]/30"
                  />
                </div>
              </div>

              <div className="mt-5 space-y-1.5">
                <Label htmlFor="notes" className="flex items-center gap-1.5 text-sm font-semibold text-neutral-800">
                  <StickyNote className="h-3.5 w-3.5 text-neutral-500" /> Notes <span className="font-normal text-neutral-500">(optional)</span>
                </Label>
                <Textarea
                  id="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={4}
                  maxLength={1000}
                  placeholder="Any additional remarks visible to students…"
                  className="min-h-[104px] rounded-xl border-[#dfe6f4] bg-[#f4f7fd] focus-visible:ring-[#6b7fe0]/30"
                />
              </div>
            </div>

            {/* SIDEBAR */}
            <div className="space-y-4 lg:sticky lg:top-5 lg:self-start">
              {/* Quote card with checklist illustration */}
              <div className="relative overflow-hidden rounded-[22px] bg-[linear-gradient(140deg,#eef3ff_0%,#f2ecff_100%)] ring-1 ring-black/5 shadow-[0_12px_36px_-24px_rgba(80,100,180,0.22)] p-5 sm:rounded-[26px] sm:p-6">
                <div className="flex items-start gap-4">
                  <img
                    src={uploadChecklist.url}
                    alt=""
                    className="h-20 w-20 sm:h-24 sm:w-24 shrink-0 select-none object-contain"
                    draggable={false}
                    loading="lazy"
                  />
                  <div className="min-w-0">
                    <p className="font-serif text-[15px] leading-snug text-neutral-800 italic">
                      "Small acts, done on time, keep a school running."
                    </p>
                    <p className="mt-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[#6b7fe0]">Daily ritual</p>
                  </div>
                </div>
              </div>

              <div className="rounded-[22px] bg-white/95 ring-1 ring-black/5 shadow-[0_12px_36px_-24px_rgba(80,100,180,0.22)] p-4 sm:rounded-[26px] sm:p-6">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500">Publishing</p>
                <h3 className="mt-1.5 font-sans text-xl font-extrabold leading-tight text-neutral-900 sm:text-[22px]">
                  Go live <span className="text-[#6b7fe0]">instantly.</span>
                </h3>

                <div className="mt-5 flex items-start justify-between gap-4 rounded-2xl bg-[#f4f7fd] p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-neutral-900">Set as active</p>
                    <p className="mt-0.5 text-xs leading-snug text-neutral-500">Students see this right away.</p>
                  </div>
                  <Switch checked={setActive} onCheckedChange={setSetActive} />
                </div>
              </div>

              <Button type="submit" disabled={busy} size="lg" className="h-12 w-full rounded-full bg-neutral-900 text-white text-sm font-semibold shadow-[0_12px_28px_-14px_rgba(0,0,0,0.5)] hover:bg-neutral-800">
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

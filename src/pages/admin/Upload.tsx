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
      <div className="min-h-full bg-white">
        <div className="px-3 sm:px-8 pt-4 sm:pt-6 pb-10 space-y-5 sm:space-y-6">
          {/* Cream hero */}
          <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-[linear-gradient(135deg,#faf3ea_0%,#f6ebe0_55%,#f3e2d1_100%)] ring-1 ring-black/[0.04] shadow-[0_10px_32px_-22px_rgba(80,50,30,0.18)] px-5 sm:px-10 py-6 sm:py-9">
            <div aria-hidden className="pointer-events-none absolute -top-20 -left-16 h-64 w-64 rounded-full bg-[#f2d4c0]/45 blur-3xl" />
            <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-16 h-72 w-72 rounded-full bg-[#efc9d3]/35 blur-3xl" />
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
              <div className="max-w-xl">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 ring-1 ring-black/5 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8a5a6e]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#8a5a6e]" /> New upload
                </span>
                <h1 className="mt-3 font-sans text-[24px] leading-[1.12] sm:text-[36px] sm:leading-[1.05] font-extrabold tracking-[-0.02em] text-neutral-900">
                  Upload an <span className="text-[#8a5a6e]">arrangement.</span>
                </h1>
                <p className="mt-2.5 text-[12.5px] sm:text-[14px] leading-relaxed text-neutral-600 max-w-md">
                  Share today's substitution plan with teachers and students in seconds.
                </p>
              </div>
              <div aria-hidden className="hidden sm:flex shrink-0 h-16 w-16 items-center justify-center rounded-2xl bg-white/80 ring-1 ring-black/[0.06] shadow-[0_10px_24px_-16px_rgba(80,50,30,0.35)]">
                <UploadIcon className="h-6 w-6 text-[#8a5a6e]" strokeWidth={2.2} />
              </div>
            </div>
          </section>

          <form onSubmit={onSubmit} className="grid lg:grid-cols-3 gap-4 sm:gap-6">
            {/* Left: document + fields */}
            <div className="lg:col-span-2 rounded-2xl sm:rounded-3xl bg-white ring-1 ring-black/5 shadow-sm p-5 sm:p-7 space-y-6">
              <div>
                <Label className="mb-2 block text-sm font-medium text-neutral-800">Document</Label>
                <div
                  onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => { e.preventDefault(); setDrag(false); onPick(e.dataTransfer.files?.[0] ?? null); }}
                  className={`rounded-2xl p-8 text-center transition-all cursor-pointer ${
                    drag
                      ? "bg-[#f6ebe0] ring-2 ring-[#8a5a6e]/40"
                      : "bg-[#faf6f1] ring-1 ring-dashed ring-neutral-300 hover:ring-[#8a5a6e]/50 hover:bg-[#f6ebe0]/70"
                  }`}
                  onClick={() => fileInput.current?.click()}
                >
                  <input ref={fileInput} type="file" className="hidden" accept="application/pdf,image/*"
                    onChange={(e) => onPick(e.target.files?.[0] ?? null)} />
                  {file ? (
                    <div className="flex items-center justify-center gap-3">
                      <div className="h-11 w-11 rounded-full bg-[#E8DEFF] flex items-center justify-center">
                        <FileText className="h-5 w-5 text-[#4b3ea8]" />
                      </div>
                      <div className="text-left">
                        <p className="font-medium text-sm text-neutral-900 truncate max-w-[220px] sm:max-w-none">{file.name}</p>
                        <p className="text-xs text-neutral-500">{(file.size / 1024).toFixed(0)} KB</p>
                      </div>
                      <Button type="button" variant="ghost" size="icon" className="rounded-full" onClick={(e) => { e.stopPropagation(); setFile(null); }}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="mx-auto mb-3 h-12 w-12 rounded-full bg-white ring-1 ring-black/5 shadow-sm flex items-center justify-center">
                        <UploadIcon className="h-5 w-5 text-[#8a5a6e]" />
                      </div>
                      <p className="text-sm font-medium text-neutral-900">Click to choose, or drag a file here</p>
                      <p className="text-xs text-neutral-500 mt-1">PDF or image · up to 20MB</p>
                    </>
                  )}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="title" className="text-sm font-medium text-neutral-800 flex items-center gap-1.5">
                    <FileSignature className="h-3.5 w-3.5 text-neutral-500" /> Title
                  </Label>
                  <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Arrangement for 28 April 2026" required className="rounded-xl bg-[#faf6f1] border-neutral-200 focus-visible:ring-[#8a5a6e]/30" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="date" className="text-sm font-medium text-neutral-800 flex items-center gap-1.5">
                    <CalendarDays className="h-3.5 w-3.5 text-neutral-500" /> Date
                  </Label>
                  <Input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required className="rounded-xl bg-[#faf6f1] border-neutral-200 focus-visible:ring-[#8a5a6e]/30" />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="notes" className="text-sm font-medium text-neutral-800 flex items-center gap-1.5">
                  <StickyNote className="h-3.5 w-3.5 text-neutral-500" /> Notes <span className="text-neutral-400 font-normal">(optional)</span>
                </Label>
                <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={1000} placeholder="Any additional remarks visible to students…" className="rounded-xl bg-[#faf6f1] border-neutral-200 focus-visible:ring-[#8a5a6e]/30" />
              </div>
            </div>

            {/* Right: publishing */}
            <div className="space-y-4 sm:space-y-5">
              <div className="rounded-2xl sm:rounded-3xl bg-white ring-1 ring-black/5 shadow-sm p-5 sm:p-6 space-y-5">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.18em] font-semibold text-neutral-500">Publishing</p>
                  <h3 className="mt-1.5 font-sans text-xl sm:text-[22px] font-extrabold tracking-[-0.01em] text-neutral-900 leading-tight">
                    Go live <span className="text-[#8a5a6e]">instantly.</span>
                  </h3>
                </div>

                <div className="rounded-2xl bg-[#faf6f1] ring-1 ring-black/[0.04] p-4 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-neutral-900">Set as active</p>
                    <p className="text-[11.5px] text-neutral-500 mt-0.5 leading-snug">Students see this right away.</p>
                  </div>
                  <Switch checked={setActive} onCheckedChange={setSetActive} />
                </div>

                <div className="relative rounded-2xl bg-[#faf6f1] ring-1 ring-black/[0.04] p-4 select-none" aria-disabled="true">
                  <span className="absolute top-2.5 right-2.5 text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-white ring-1 ring-black/5 text-neutral-500 font-semibold">Soon</span>
                  <div className="opacity-70 pointer-events-none">
                    <div className="flex items-start justify-between gap-4 pr-14">
                      <p className="text-sm font-semibold text-neutral-900">Schedule for later</p>
                      <Switch checked={false} disabled />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 mt-3">
                      <div className="space-y-1">
                        <Label className="text-[10.5px] text-neutral-500 font-medium">Publish date</Label>
                        <Input type="date" value={scheduleDate} onChange={(e) => setScheduleDate(e.target.value)} disabled className="rounded-lg bg-white border-neutral-200 h-9 text-xs" />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10.5px] text-neutral-500 font-medium">Time (24h)</Label>
                        <Input type="time" value={scheduleTime} onChange={(e) => setScheduleTime(e.target.value)} disabled className="rounded-lg bg-white border-neutral-200 h-9 text-xs" />
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-neutral-500 mt-2.5">Scheduling arrives in a future update.</p>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-neutral-900 text-white h-12 px-5 text-sm font-medium shadow-[0_10px_24px_-14px_rgba(0,0,0,0.55)] hover:bg-neutral-800 transition-colors disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadIcon className="h-4 w-4" />}
                {busy ? "Uploading…" : "Publish arrangement"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </AdminLayout>
  );
}

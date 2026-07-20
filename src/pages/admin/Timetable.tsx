import { useEffect, useRef, useState } from "react";
import { Upload as UploadIcon, FileSpreadsheet, AlertTriangle, CheckCircle2, Loader2, Trash2, Check, Sparkles } from "lucide-react";
import { AdminLayout } from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useTimetableSync } from "@/hooks/useTimetableSync";
import { logActivity } from "@/lib/activity";
import { parseTimetableFile, parseLooksClean, mergeAiResult, ImportResult } from "@/lib/timetableImport";
import { ArrangoAiStatus } from "@/components/ArrangoAiStatus";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface VersionRow {
  id: string;
  label: string;
  period_count: number;
  days: string[];
  is_active: boolean;
  uploaded_at: string;
  uploaded_by_name: string | null;
  notes: string | null;
}

export default function Timetable() {
  useDocumentTitle("Manage Timetable");
  useTimetableSync();
  const { user, profile } = useAuth();
  const fileInput = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [label, setLabel] = useState(String(new Date().getFullYear()));
  const [notes, setNotes] = useState("");
  const [parsing, setParsing] = useState(false);
  const [parsed, setParsed] = useState<ImportResult | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [versions, setVersions] = useState<VersionRow[]>([]);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [aiChecking, setAiChecking] = useState(false);

  const loadVersions = async () => {
    const { data } = await supabase
      .from("timetable_versions")
      .select("id,label,period_count,days,is_active,uploaded_at,uploaded_by_name,notes")
      .order("uploaded_at", { ascending: false });
    setVersions((data ?? []) as VersionRow[]);
  };

  useEffect(() => { loadVersions(); }, []);

  const onPick = async (f: File | null) => {
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) {
      toast({ title: "File too large", description: "Maximum size is 10MB.", variant: "destructive" });
      return;
    }
    setFile(f);
    setParsing(true);
    setParsed(null);
    try {
      const result = await parseTimetableFile(f, label || f.name.replace(/\.[^.]+$/, ""));
      setParsed(result);
      toast({ title: "File read", description: `${result.teachers.length} teachers detected — Arrango AI is now reviewing…` });
      // Vision: user uploads, Arrango AI understands everything automatically.
      // Auto-run AI whenever the deterministic parse isn't clean OR there are warnings/errors.
      const shouldRunAi = result.errors.length > 0 || result.warnings.length > 0 || !parseLooksClean(result);
      if (shouldRunAi) {
        // Fire and forget — runAiCheck reads `parsed` from state closure via ref;
        // pass the freshly-parsed result directly so we don't race React state.
        void runAiCheck(result);
      }
    } catch (e: any) {
      toast({ title: "Could not read file", description: e?.message ?? String(e), variant: "destructive" });
    } finally {
      setParsing(false);
    }
  };

  const doPublish = async () => {
    if (!parsed) return;
    setPublishing(true);
    try {
      // 1. Deactivate any current active version
      await supabase.from("timetable_versions").update({ is_active: false }).eq("is_active", true);

      // 2. Insert new version
      const { data: vRow, error: vErr } = await supabase.from("timetable_versions").insert({
        label: label.trim() || parsed.label,
        period_count: parsed.periodCount,
        days: parsed.days,
        raw_sheets: parsed.rawSheets as any,
        is_active: true,
        uploaded_by: user?.id ?? null,
        uploaded_by_name: profile?.name ?? user?.email ?? null,
        notes: notes.trim() || null,
      }).select("id").single();
      if (vErr) throw vErr;

      // 3. Insert teachers in chunks of 20 to keep payload size sane and to allow retry.
      if (parsed.teachers.length > 0) {
        const rows = parsed.teachers.map((t, i) => ({
          version_id: vRow.id,
          honorific: t.honorific || null,
          name: t.name,
          designation: t.designation || null,
          schedule: t.schedule as any,
          sort_order: i,
        }));
        const CHUNK = 20;
        for (let i = 0; i < rows.length; i += CHUNK) {
          const slice = rows.slice(i, i + CHUNK);
          let attempt = 0;
          // Retry up to 3 times on transient network errors.
          // eslint-disable-next-line no-constant-condition
          while (true) {
            const { error: tErr } = await supabase.from("teachers").insert(slice);
            if (!tErr) break;
            attempt++;
            if (attempt >= 3) throw tErr;
            await new Promise((r) => setTimeout(r, 400 * attempt));
          }
        }
      }

      await logActivity("timetable.publish", `Published ${parsed.teachers.length} teachers (${label})`);
      toast({ title: "Published", description: "Timetable is now active." });
      setFile(null); setParsed(null); setNotes("");
      if (fileInput.current) fileInput.current.value = "";
      loadVersions();
    } catch (e: any) {
      toast({ title: "Publish failed", description: e?.message ?? String(e), variant: "destructive" });
    } finally {
      setPublishing(false);
      setConfirmPublish(false);
    }
  };

  const activate = async (id: string) => {
    await supabase.from("timetable_versions").update({ is_active: false }).eq("is_active", true);
    const { error } = await supabase.from("timetable_versions").update({ is_active: true }).eq("id", id);
    if (error) { toast({ title: "Failed", description: error.message, variant: "destructive" }); return; }
    await logActivity("timetable.activate", `Activated version ${id}`);
    toast({ title: "Activated" });
    loadVersions();
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("timetable_versions").delete().eq("id", id);
    if (error) { toast({ title: "Failed", description: error.message, variant: "destructive" }); return; }
    await logActivity("timetable.delete", `Deleted version ${id}`);
    toast({ title: "Deleted" });
    loadVersions();
  };

  // Run Arrango AI ONLY on sheets the deterministic parser could not handle.
  // The deterministic parser is instant and produces perfect results when the
  // sheet structure matches the KV template; AI is the safety net for exotic
  // layouts. Sending 500-row grids to any model takes minutes and often times
  // out, so we skip AI whenever there's nothing for it to fix.
  const runAiCheck = async (source?: ImportResult, opts?: { force?: boolean }) => {
    const base = source ?? parsed;
    if (!base) return;
    setAiChecking(true);
    try {
      const force = opts?.force ?? false;
      const calls: Array<{ kind: string; sheet: string }> = [];
      const d = base.detected;
      // TEACHERWISE: only if deterministic parse yielded no teachers.
      if (d.teacherwise       && (force || base.teachers.length === 0))          calls.push({ kind: "teacherwise",       sheet: d.teacherwise });
      // CLASSWISE: only if deterministic parse yielded no class blocks.
      if (d.classwise         && (force || base.classBlocks.length === 0))       calls.push({ kind: "classwise",         sheet: d.classwise });
      if (d.labTT             && (force || base.labBlocks.length === 0))         calls.push({ kind: "labtt",             sheet: d.labTT });
      if (d.classTeachers     && (force || base.classTeachers.length === 0))     calls.push({ kind: "classTeachers",     sheet: d.classTeachers });
      if (d.classDistribution && (force || base.classDistribution.length === 0)) calls.push({ kind: "classDistribution", sheet: d.classDistribution });
      if (d.subjectTeachers   && (force || base.subjectTeachers.length === 0))   calls.push({ kind: "subjectTeachers",   sheet: d.subjectTeachers });

      if (calls.length === 0) {
        toast({ title: "Arrango AI: nothing to review", description: "Every sheet was understood directly. No AI pass needed." });
        return;
      }

      const aiAgg: any = { warnings: [], errors: [] };
      // Parallel — the previous sequential loop was the source of the multi-minute waits.
      const results = await Promise.all(calls.map(async (c) => {
        const grid = base.rawSheets[c.sheet];
        if (!grid) return { c, data: null, error: null };
        const { data, error } = await supabase.functions.invoke("parse-timetable-ai", {
          body: { sheetName: c.sheet, grid, kind: c.kind },
        });
        return { c, data, error };
      }));
      for (const { c, data, error } of results) {
        if (error) { aiAgg.errors.push(`${c.sheet}: ${error.message}`); continue; }
        if (data?.error)             { aiAgg.errors.push(`${c.sheet}: ${data.error}`); continue; }
        if (data?.teachers)          aiAgg.teachers = data.teachers.map((t: any) => ({ ...t, schedule: t.schedule ?? {} }));
        if (data?.classBlocks)       aiAgg.classBlocks = data.classBlocks;
        if (data?.labBlocks)         aiAgg.labBlocks = data.labBlocks;
        if (data?.classTeachers)     aiAgg.classTeachers = data.classTeachers;
        if (data?.classDistribution) aiAgg.classDistribution = data.classDistribution;
        if (data?.subjectTeachers)   aiAgg.subjectTeachers = data.subjectTeachers;
        if (Array.isArray(data?.warnings)) aiAgg.warnings.push(...data.warnings.map((w: string) => `${c.sheet}: ${w}`));
        if (Array.isArray(data?.errors))   aiAgg.errors.push(...data.errors.map((e: string) => `${c.sheet}: ${e}`));
      }

      const merged = mergeAiResult(base, aiAgg);
      setParsed(merged);
      toast({ title: "Arrango AI ready", description: `${merged.teachers.length} teachers · reviewed ${calls.length} sheet(s)` });
    } catch (e: any) {
      toast({ title: "Arrango AI unavailable", description: e?.message ?? String(e), variant: "destructive" });
    } finally {
      setAiChecking(false);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6 animate-fade-in">
        <h1 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-semibold">Manage Timetable</h1>

        <Card className="p-5 sm:p-6 space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="tt-label">Label (e.g. 2026, 2027)</Label>
              <Input id="tt-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tt-notes">Notes (optional)</Label>
              <Input id="tt-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={200} placeholder="e.g. revised Apr 2026" />
            </div>
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); onPick(e.dataTransfer.files?.[0] ?? null); }}
            className="border-2 border-dashed rounded-lg p-6 text-center cursor-pointer hover:border-primary/60 transition-colors"
            onClick={() => fileInput.current?.click()}
          >
            <input
              ref={fileInput}
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={(e) => onPick(e.target.files?.[0] ?? null)}
            />
            {file ? (
              <div className="flex items-center justify-center gap-2 text-sm">
                <FileSpreadsheet className="h-4 w-4" /> {file.name} ({(file.size / 1024).toFixed(0)} KB)
              </div>
            ) : (
              <div className="space-y-1">
                <UploadIcon className="h-6 w-6 mx-auto text-muted-foreground" />
                <div className="text-sm">Click or drop an Excel file (.xlsx/.xls, max 10 MB)</div>
                <div className="text-xs text-muted-foreground">Any Kendriya Vidyalaya timetable workbook — Arrango AI reads it automatically.</div>
              </div>
            )}
          </div>

          {parsing && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Parsing workbook…
            </div>
          )}

          <ArrangoAiStatus active={aiChecking} label="Arrango AI (Gemini 2.5 Pro)" />

          {parsed && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">{parsed.teachers.length} teachers</Badge>
                <Badge variant="secondary">{parsed.periodCount} periods</Badge>
                <Badge variant="secondary">{parsed.days.join(", ")}</Badge>
                {Object.entries(parsed.detected).map(([k, v]) => v && (
                  <Badge key={k} variant="outline" className="text-[10px]">{k}: {v}</Badge>
                ))}
              </div>
              {parsed.errors.length > 0 && (
                <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm space-y-1">
                  <div className="flex items-center gap-2 font-medium text-destructive">
                    <AlertTriangle className="h-4 w-4" /> {parsed.errors.length} error(s) — file incomplete
                  </div>
                  <ul className="list-disc pl-5 text-xs text-destructive/90">
                    {parsed.errors.map((e, i) => <li key={i}>{e}</li>)}
                  </ul>
                </div>
              )}
              {parsed.warnings.length > 0 && (
                <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-sm space-y-1">
                  <div className="flex items-center gap-2 font-medium text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="h-4 w-4" /> {parsed.warnings.length} warning(s)
                  </div>
                  <ul className="list-disc pl-5 text-xs">
                    {parsed.warnings.map((w, i) => <li key={i}>{w}</li>)}
                  </ul>
                </div>
              )}
              {parsed.errors.length === 0 && parsed.teachers.length > 0 && (
                <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" /> Ready to publish
                </div>
              )}

              {parsed.teachers.length > 0 && (
                <div className="border rounded-md max-h-72 overflow-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50 sticky top-0">
                      <tr className="text-left">
                        <th className="px-2 py-1.5">#</th>
                        <th className="px-2 py-1.5">Honorific</th>
                        <th className="px-2 py-1.5">Name</th>
                        <th className="px-2 py-1.5">Designation</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsed.teachers.slice(0, 100).map((t, i) => (
                        <tr key={i} className="border-t">
                          <td className="px-2 py-1 text-muted-foreground">{i + 1}</td>
                          <td className="px-2 py-1">{t.honorific}</td>
                          <td className="px-2 py-1 font-medium">{t.name}</td>
                          <td className="px-2 py-1 text-muted-foreground">{t.designation}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setConfirmPublish(true)} disabled={publishing || parsed.teachers.length === 0} className="gap-2">
                  {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  Publish & activate
                </Button>
                <Button variant="secondary" onClick={() => runAiCheck(undefined, { force: true })} disabled={aiChecking || !parsed} className="gap-2">
                  {aiChecking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  Re-run Arrango AI
                </Button>
                <Button variant="outline" onClick={() => { setFile(null); setParsed(null); if (fileInput.current) fileInput.current.value = ""; }}>
                  Cancel
                </Button>
              </div>
              {aiChecking && (
                <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <Sparkles className="h-3 w-3" /> Arrango AI is reading your workbook…
                </p>
              )}
            </div>
          )}
        </Card>

        <Card className="p-5 sm:p-6 space-y-4">
          <h2 className="font-serif text-lg sm:text-xl font-semibold">Past uploads</h2>
          {versions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No timetable versions uploaded yet. The app is using the bundled 2026 default.</p>
          ) : (
            <div className="border rounded-md overflow-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr className="text-left">
                    <th className="px-3 py-2">Label</th>
                    <th className="px-3 py-2">Periods</th>
                    <th className="px-3 py-2">Days</th>
                    <th className="px-3 py-2">Uploaded</th>
                    <th className="px-3 py-2">By</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {versions.map((v) => (
                    <tr key={v.id} className="border-t">
                      <td className="px-3 py-2 font-medium">{v.label}</td>
                      <td className="px-3 py-2">{v.period_count}</td>
                      <td className="px-3 py-2 text-xs">{(v.days ?? []).join(", ")}</td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">{new Date(v.uploaded_at).toLocaleString()}</td>
                      <td className="px-3 py-2 text-xs">{v.uploaded_by_name ?? "—"}</td>
                      <td className="px-3 py-2">{v.is_active ? <Badge>Active</Badge> : <Badge variant="secondary">Inactive</Badge>}</td>
                      <td className="px-3 py-2 text-right space-x-1">
                        {!v.is_active && (
                          <Button size="sm" variant="outline" className="gap-1" onClick={() => activate(v.id)}>
                            <Check className="h-3 w-3" /> Activate
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" className="gap-1 text-destructive hover:text-destructive" onClick={() => remove(v.id)}>
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <AlertDialog open={confirmPublish} onOpenChange={setConfirmPublish}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Publish this timetable?</AlertDialogTitle>
              <AlertDialogDescription>
                This will replace the currently active timetable with the parsed data
                ({parsed?.teachers.length ?? 0} teachers, {parsed?.periodCount ?? 0} periods).
                {parsed && parsed.errors.length > 0 && (
                  <span className="block mt-2 text-destructive">
                    The file has {parsed.errors.length} error(s) — publish anyway?
                  </span>
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={doPublish}>Publish</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AdminLayout>
  );
}

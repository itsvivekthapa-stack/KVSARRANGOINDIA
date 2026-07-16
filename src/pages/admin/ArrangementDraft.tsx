import { useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { format } from "date-fns";
import {
  ArrowLeft, Save, Send, Loader2, ArrowLeftRight, X, Undo2,
  History, Pencil, AlertTriangle, Check,
} from "lucide-react";
import { AdminLayout } from "@/components/AdminLayout";
import { ArrangementSheet } from "@/components/ArrangementSheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { SearchableCombobox, ComboOption } from "@/components/ui/searchable-combobox";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useTimetableSync } from "@/hooks/useTimetableSync";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { toast } from "@/hooks/use-toast";
import { logActivity } from "@/lib/activity";
import { TEACHERS, ROMAN, teacherCategory, teacherSubject } from "@/lib/timetable";
import {
  ArrangementResult, applyEdit, availableSubstitutes, WEEKLY_CAP,
} from "@/lib/generator";
import { exportAsPDF } from "@/lib/arrangoExport";
import { cn } from "@/lib/utils";

interface Arrangement {
  id: string; title: string; arrangement_date: string; file_url: string;
  uploaded_by_name: string | null; run_id: string | null; edit_count: number;
  last_edited_by_name: string | null; last_edited_at: string | null;
}

interface DiffEntry { rowId: string; rowName: string; period: number; oldName: string; newName: string; kind: "change" | "swap"; }

export default function ArrangementDraft() {
  useDocumentTitle("Edit arrangement");
  useTimetableSync();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isSuperAdmin, loading: authLoading, user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [arr, setArr] = useState<Arrangement | null>(null);
  const [baseline, setBaseline] = useState<ArrangementResult | null>(null);
  const [result, setResult] = useState<ArrangementResult | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [swapFrom, setSwapFrom] = useState<{ rowId: string; period: number } | null>(null);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);

  // Load arrangement + open (or create) draft
  useEffect(() => {
    if (authLoading) return;
    if (!isSuperAdmin || !id) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const { data: a, error: aErr } = await supabase
          .from("arrangements")
          .select("id,title,arrangement_date,file_url,uploaded_by_name,run_id,edit_count,last_edited_by_name,last_edited_at")
          .eq("id", id).maybeSingle();
        if (aErr || !a) throw new Error(aErr?.message ?? "Arrangement not found");
        if (cancelled) return;

        if (!(a as any).run_id) {
          toast({
            title: "Not editable",
            description: "This arrangement was uploaded manually and has no structured data to edit.",
            variant: "destructive",
          });
          navigate("/admin/arrangements", { replace: true });
          return;
        }
        setArr(a as any);

        // Open or reuse existing draft via RPC
        const { data: dId, error: dErr } = await supabase.rpc("open_arrangement_draft" as any, { _arrangement_id: id });
        if (dErr) throw dErr;
        setDraftId(dId as string);

        // Fetch draft payload (may be edited from a previous unsaved session)
        const { data: draft } = await supabase
          .from("arrangement_drafts" as any).select("payload,base_run_id")
          .eq("id", dId as string).maybeSingle();

        // Fetch original (baseline) payload from base_run_id for diff comparison
        const { data: run } = await supabase
          .from("arrangement_runs")
          .select("cells")
          .eq("id", (a as any).run_id).maybeSingle();
        const baseRun = (run as any)?.cells;
        const baseResult = payloadToResult(baseRun);
        const draftPayload = (draft as any)?.payload;
        const draftRun = draftPayload?.cells ?? draftPayload;
        const draftResult = payloadToResult(draftRun) ?? baseResult;

        if (!baseResult || !draftResult) {
          throw new Error("Structured data is malformed for this arrangement");
        }
        setBaseline(baseResult);
        setResult(draftResult);
      } catch (e: any) {
        toast({ title: "Cannot open draft", description: e?.message ?? "Unknown error", variant: "destructive" });
        navigate("/admin/arrangements", { replace: true });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id, isSuperAdmin, authLoading, navigate]);

  const diff = useMemo<DiffEntry[]>(() => {
    if (!baseline || !result) return [];
    const out: DiffEntry[] = [];
    result.rows.forEach((r) => {
      const baseRow = baseline.rows.find((br) => br.teacherId === r.teacherId);
      Object.entries(r.cells).forEach(([p, c]) => {
        const period = Number(p);
        const baseCell = baseRow?.cells[period];
        const oldName = baseCell?.substituteName ?? "—";
        const newName = c?.substituteName ?? "—";
        if (oldName !== newName) {
          out.push({
            rowId: r.teacherId, rowName: r.teacherName, period,
            oldName, newName, kind: "change",
          });
        }
      });
    });
    return out;
  }, [baseline, result]);

  const optionsForCell = (rowId: string, period: number, currentSubId: string | null): ComboOption[] => {
    if (!result) return [];
    const avail = availableSubstitutes(result, rowId, period);
    const ids = new Set(avail.map((t) => t.id));
    // Include the currently-assigned teacher so the combobox can display their name.
    if (currentSubId && !ids.has(currentSubId)) {
      const cur = TEACHERS.find((t) => t.id === currentSubId);
      if (cur) avail.unshift(cur);
    }
    return avail.map((t) => ({
      value: t.id,
      label: t.displayName,
      hint: `${teacherCategory(t)}${teacherSubject(t) ? " · " + teacherSubject(t) : ""}`,
      keywords: `${t.formalName} ${teacherCategory(t)}`,
    }));
  };

  const applyChange = (rowId: string, period: number, subId: string | null) => {
    if (!result) return;
    if (subId) {
      const ok = availableSubstitutes(result, rowId, period).some((t) => t.id === subId);
      if (!ok) {
        toast({ title: "Not allowed", description: "That teacher isn't free, eligible, or is over the weekly cap.", variant: "destructive" });
        return;
      }
    }
    setResult(applyEdit(result, rowId, period, subId));
    setDirty(true);
  };

  const startSwap = (rowId: string, period: number) => {
    if (swapFrom && swapFrom.rowId === rowId && swapFrom.period === period) {
      setSwapFrom(null); return;
    }
    if (!swapFrom) { setSwapFrom({ rowId, period }); return; }
    // Complete swap: A ↔ B
    completeSwap(swapFrom, { rowId, period });
    setSwapFrom(null);
  };

  const completeSwap = (a: { rowId: string; period: number }, b: { rowId: string; period: number }) => {
    if (!result) return;
    const rowA = result.rows.find((r) => r.teacherId === a.rowId);
    const rowB = result.rows.find((r) => r.teacherId === b.rowId);
    const cellA = rowA?.cells[a.period];
    const cellB = rowB?.cells[b.period];
    if (!cellA || !cellB) { toast({ title: "Swap failed", description: "One of the cells is empty.", variant: "destructive" }); return; }
    const subA = cellA.substituteId, subB = cellB.substituteId;
    if (!subA || !subB) { toast({ title: "Swap failed", description: "Both cells must have an assigned substitute.", variant: "destructive" }); return; }
    if (subA === subB) { toast({ title: "Same teacher", description: "Both cells already have the same teacher.", variant: "destructive" }); return; }

    // Validate: after swap, subB must be legal at slot A, and subA at slot B.
    const availAtA = availableSubstitutes(result, a.rowId, a.period).map((t) => t.id);
    const availAtB = availableSubstitutes(result, b.rowId, b.period).map((t) => t.id);
    // The current occupants are excluded from `available` since they're already taken elsewhere;
    // for a swap we need to check the *other* slot's teacher is eligible for this slot ignoring the swap partner's current cell.
    // Simplest safe check: run applyEdit sequentially with a temporary detach.
    let temp = applyEdit(result, a.rowId, a.period, null);
    temp = applyEdit(temp, b.rowId, b.period, null);
    const canBAtA = availableSubstitutes(temp, a.rowId, a.period).some((t) => t.id === subB);
    const canAAtB = availableSubstitutes(temp, b.rowId, b.period).some((t) => t.id === subA);
    if (!canBAtA || !canAAtB) {
      toast({ title: "Invalid swap", description: "One of the teachers isn't eligible for the other's slot.", variant: "destructive" });
      return;
    }
    temp = applyEdit(temp, a.rowId, a.period, subB);
    temp = applyEdit(temp, b.rowId, b.period, subA);
    setResult(temp);
    setDirty(true);
    toast({ title: "Swapped" });
  };

  const saveDraft = async () => {
    if (!draftId || !result) return;
    setSaving(true);
    try {
      const payload = { ...result };
      const { error } = await supabase
        .from("arrangement_drafts" as any)
        .update({ payload: payload as any, diff: diff as any, updated_at: new Date().toISOString() })
        .eq("id", draftId);
      if (error) throw error;
      setDirty(false);
      toast({ title: "Draft saved" });
    } catch (e: any) {
      toast({ title: "Save failed", description: e?.message ?? "Unknown error", variant: "destructive" });
    } finally { setSaving(false); }
  };

  const publish = async () => {
    if (!draftId || !result || !arr || !sheetRef.current) return;
    setPublishing(true);
    try {
      // Render new PDF from the edited sheet
      const canvas = await (async () => {
        const { default: html2canvas } = await import("html2canvas-pro");
        const clone = sheetRef.current!.cloneNode(true) as HTMLElement;
        const wrap = document.createElement("div");
        wrap.style.position = "fixed"; wrap.style.left = "-10000px"; wrap.style.top = "0";
        wrap.style.background = "#ffffff"; wrap.style.zIndex = "-1";
        wrap.appendChild(clone); document.body.appendChild(wrap);
        try {
          await new Promise((r) => requestAnimationFrame(() => r(null)));
          if ((document as any).fonts?.ready) { try { await (document as any).fonts.ready; } catch {} }
          return await html2canvas(clone, { scale: 2.5, backgroundColor: "#ffffff", useCORS: true, logging: false } as any);
        } finally { document.body.removeChild(wrap); }
      })();

      const { default: jsPDF } = await import("jspdf");
      const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4", compress: true });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 18;
      const imgW = pageW - margin * 2;
      const imgH = (canvas.height * imgW) / canvas.width;
      if (imgH <= pageH - margin * 2) {
        pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", margin, margin, imgW, imgH, undefined, "FAST");
      } else {
        const usableH = pageH - margin * 2;
        const pxPerPage = (canvas.width * usableH) / imgW;
        let y = 0; let page = 0;
        const sub = document.createElement("canvas");
        const ctx = sub.getContext("2d")!;
        while (y < canvas.height) {
          const sliceH = Math.min(pxPerPage, canvas.height - y);
          sub.width = canvas.width; sub.height = sliceH;
          ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, sub.width, sub.height);
          ctx.drawImage(canvas, 0, y, canvas.width, sliceH, 0, 0, canvas.width, sliceH);
          const h = (sliceH * imgW) / canvas.width;
          if (page > 0) pdf.addPage("a4", "landscape");
          pdf.addImage(sub.toDataURL("image/jpeg", 0.95), "JPEG", margin, margin, imgW, h, undefined, "FAST");
          y += sliceH; page++;
        }
      }
      const blob = pdf.output("blob") as Blob;
      const path = `${user!.id}/edited-${Date.now()}.pdf`;
      const { error: upErr } = await supabase.storage.from("arrangements").upload(path, blob, {
        contentType: "application/pdf", upsert: false,
      });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from("arrangements").getPublicUrl(path);

      // Rebuild weekly ledger for this date from the edited result
      const entries: Array<{ teacher_id: string; teacher_name: string; period: number }> = [];
      result.rows.forEach((r) => Object.entries(r.cells).forEach(([p, c]) => {
        if (c?.substituteId) {
          const t = TEACHERS.find((x) => x.id === c.substituteId);
          entries.push({
            teacher_id: c.substituteId,
            teacher_name: t?.displayName ?? c.substituteName ?? c.substituteId,
            period: Number(p),
          });
        }
      }));
      const { error: wkErr } = await supabase.rpc("apply_weekly_sub_counts" as any, {
        _date: arr.arrangement_date, _entries: entries as any,
      });
      if (wkErr) throw wkErr;

      // Publish via RPC — preserves uploaded_by / uploaded_by_name
      const { error: pubErr } = await supabase.rpc("publish_arrangement_draft" as any, {
        _draft_id: draftId,
        _new_file_url: pub.publicUrl,
        _new_file_type: "application/pdf",
        _new_payload: { cells: result, assignments: countAssignments(result) } as any,
        _diff: diff as any,
      });
      if (pubErr) throw pubErr;

      await logActivity("Arrangement edited & republished", `${arr.title} · ${diff.length} change(s)`);
      toast({ title: "Published", description: `${diff.length} change(s) live. Uploader unchanged.` });
      navigate("/admin/arrangements");
    } catch (e: any) {
      toast({ title: "Publish failed", description: e?.message ?? "Unknown error", variant: "destructive" });
    } finally { setPublishing(false); setConfirmPublish(false); }
  };

  const discard = async () => {
    if (!draftId) return;
    try {
      await supabase.rpc("discard_arrangement_draft" as any, { _draft_id: draftId });
      toast({ title: "Draft discarded" });
      navigate("/admin/arrangements");
    } catch (e: any) {
      toast({ title: "Failed", description: e?.message ?? "Unknown error", variant: "destructive" });
    } finally { setConfirmDiscard(false); }
  };

  if (authLoading) {
    return <div className="min-h-dvh flex items-center justify-center text-muted-foreground">Loading…</div>;
  }
  if (!isSuperAdmin) {
    toast({ title: "Restricted", description: "Only the Primary Administrator can edit drafts.", variant: "destructive" });
    return <Navigate to="/admin/arrangements" replace />;
  }

  return (
    <AdminLayout fullWidth>
      <div className="space-y-4 pb-24">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Button variant="ghost" size="sm" onClick={() => navigate("/admin/arrangements")} className="gap-1.5">
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-serif text-xl sm:text-2xl font-semibold truncate">{arr?.title ?? "Loading…"}</h1>
                <Badge variant="outline" className="text-[10px] tracking-wider">DRAFT</Badge>
              </div>
              <p className="text-xs text-muted-foreground truncate">
                {arr && `Uploaded by ${arr.uploaded_by_name ?? "—"} · ${format(new Date(arr.arrangement_date + "T00:00:00"), "EEE, d MMM yyyy")}`}
              </p>

            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {dirty && <span className="text-xs text-amber-600 font-medium">Unsaved changes</span>}
            <Button variant="ghost" size="sm" onClick={() => setConfirmDiscard(true)} className="gap-1.5 text-muted-foreground">
              <X className="h-4 w-4" /> Discard
            </Button>
            <Button variant="outline" size="sm" onClick={saveDraft} disabled={saving || !dirty} className="gap-1.5">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save draft
            </Button>
            <Button size="sm" onClick={() => setConfirmPublish(true)} disabled={publishing || diff.length === 0} className="gap-1.5">
              {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Publish
            </Button>
          </div>
        </div>

        {loading || !result ? (
          <Card className="p-12 flex items-center justify-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading draft…
          </Card>
        ) : (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
            {/* Editor grid */}
            <Card className="p-4 sm:p-5 space-y-3 overflow-hidden">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="font-serif text-lg font-semibold">Cells</h2>
                {swapFrom && (
                  <div className="flex items-center gap-2 text-xs">
                    <ArrowLeftRight className="h-3.5 w-3.5 text-primary" />
                    <span className="text-primary font-medium">Pick a second cell to swap with</span>
                    <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => setSwapFrom(null)}>Cancel</Button>
                  </div>
                )}
              </div>
              <div className="overflow-x-auto -mx-4 sm:-mx-5 px-4 sm:px-5">
                <table className="w-full text-xs border-collapse min-w-[720px]">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left px-2 py-1.5 font-semibold sticky left-0 bg-background">Absent teacher</th>
                      {Array.from({ length: result.periodCount }, (_, i) => i + 1).map((p) => (
                        <th key={p} className="px-2 py-1.5 font-semibold">{ROMAN[p - 1]}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((row) => (
                      <tr key={row.teacherId} className="border-b hover:bg-muted/30">
                        <td className="px-2 py-1.5 font-medium sticky left-0 bg-background whitespace-nowrap">
                          {row.teacherName}
                        </td>
                        {Array.from({ length: result.periodCount }, (_, i) => i + 1).map((p) => {
                          const c = row.cells[p];
                          if (!c) return <td key={p} className="px-1 py-1 text-center text-muted-foreground/40">—</td>;
                          const isSwapPick = swapFrom?.rowId === row.teacherId && swapFrom?.period === p;
                          const baseCell = baseline?.rows.find((br) => br.teacherId === row.teacherId)?.cells[p];
                          const changed = (baseCell?.substituteName ?? null) !== (c.substituteName ?? null);
                          return (
                            <td key={p} className={cn(
                              "px-1 py-1 align-top",
                              isSwapPick && "bg-primary/10 ring-1 ring-primary rounded",
                              changed && !isSwapPick && "bg-amber-500/10",
                            )}>
                              <div className="flex flex-col gap-1">
                                <div className="text-[10px] text-muted-foreground truncate">{c.classLabel}</div>
                                <SearchableCombobox
                                  value={c.substituteId ?? ""}
                                  options={optionsForCell(row.teacherId, p, c.substituteId ?? null)}
                                  onChange={(v) => applyChange(row.teacherId, p, v || null)}
                                  placeholder={c.substituteName ?? "VACANT"}
                                  triggerClassName="h-7 text-[11px] px-1.5"
                                />
                                <div className="flex items-center justify-between gap-1">
                                  {changed && (
                                    <button
                                      className="text-[10px] text-muted-foreground hover:text-primary inline-flex items-center gap-0.5"
                                      onClick={() => applyChange(row.teacherId, p, baseCell?.substituteId ?? null)}
                                      title={`Revert to ${baseCell?.substituteName ?? "VACANT"}`}
                                    >
                                      <Undo2 className="h-3 w-3" /> revert
                                    </button>
                                  )}
                                  <button
                                    className={cn(
                                      "text-[10px] ml-auto inline-flex items-center gap-0.5 hover:text-primary",
                                      isSwapPick ? "text-primary font-semibold" : "text-muted-foreground",
                                    )}
                                    onClick={() => startSwap(row.teacherId, p)}
                                    disabled={!c.substituteId}
                                    title="Swap with another cell"
                                  >
                                    <ArrowLeftRight className="h-3 w-3" /> swap
                                  </button>
                                </div>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* Diff panel */}
            <div className="space-y-4">
              <Card className="p-4">
                <div className="flex items-center gap-2 mb-3">
                  <History className="h-4 w-4 text-primary" />
                  <h3 className="font-semibold text-sm">Changes ({diff.length})</h3>
                </div>
                {diff.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No changes yet. Edit any cell above or use the swap tool.</p>
                ) : (
                  <ul className="space-y-2 max-h-[420px] overflow-y-auto">
                    {diff.map((d, i) => (
                      <li key={i} className="text-xs border-l-2 border-amber-500 pl-2">
                        <div className="font-medium">{d.rowName} · {ROMAN[d.period - 1]}</div>
                        <div className="text-muted-foreground">
                          <span className="line-through">{d.oldName}</span>
                          {" → "}
                          <span className="text-foreground font-medium">{d.newName}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card className="p-4">
                <div className="flex items-center gap-2 mb-2 text-xs font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500" /> Publishing rules
                </div>
                <ul className="text-[11px] text-muted-foreground space-y-1 list-disc pl-4">
                  <li>Original uploader stays as <b>{arr?.uploaded_by_name ?? "—"}</b>.</li>
                  <li>You'll be recorded as the last editor for audit.</li>
                  <li>PGT-only, double-booking, weekly cap rules are enforced.</li>
                  <li>Weekly ledger is rebuilt on publish.</li>
                </ul>
              </Card>
            </div>
          </div>
        )}

        {/* Hidden preview used for PDF export */}
        {result && (
          <div style={{ position: "fixed", left: "-10000px", top: 0 }}>
            <ArrangementSheet ref={sheetRef} result={result} />
          </div>
        )}
      </div>

      <AlertDialog open={confirmPublish} onOpenChange={setConfirmPublish}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publish {diff.length} change(s)?</AlertDialogTitle>
            <AlertDialogDescription>
              This replaces the live PDF and rebuilds the weekly ledger for {arr && format(new Date(arr.arrangement_date + "T00:00:00"), "d MMM yyyy")}. The original uploader ({arr?.uploaded_by_name ?? "—"}) stays unchanged.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={publish} disabled={publishing}>
              {publishing ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Send className="h-4 w-4 mr-1.5" />}
              Publish
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard this draft?</AlertDialogTitle>
            <AlertDialogDescription>Your unsaved changes will be lost. The published arrangement is not affected.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={discard} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}

// Coerce stored JSON (which may be an ArrangementResult or its stringified shape) back into a usable result.
function payloadToResult(raw: any): ArrangementResult | null {
  if (!raw || typeof raw !== "object") return null;
  // Ensure numeric period keys on cells
  if (Array.isArray(raw.rows)) {
    raw.rows = raw.rows.map((r: any) => {
      const cells: Record<number, any> = {};
      Object.entries(r.cells ?? {}).forEach(([k, v]) => { cells[Number(k)] = v; });
      return { ...r, cells };
    });
    return raw as ArrangementResult;
  }
  return null;
}

function countAssignments(r: ArrangementResult): Record<string, number> {
  const m: Record<string, number> = {};
  r.rows.forEach((row) => Object.values(row.cells).forEach((c) => {
    if (c?.substituteId) m[c.substituteId] = (m[c.substituteId] ?? 0) + 1;
  }));
  return m;
}

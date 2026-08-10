import { useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import { CreditLine } from "@/components/CreditLine";
import {
  Calendar as CalendarIcon, Sparkles, Download, FileImage, Printer,
  Search, Loader2, AlertTriangle, Pencil, Check, X, Save, UtensilsCrossed,
  ClipboardList, Plus, Trash2, RotateCcw, MoreVertical, Wand2, Eraser,
} from "lucide-react";
import { M3Layout as AdminLayout } from "@/components/m3/M3Layout";
import { ArrangementSheet } from "@/components/ArrangementSheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import { TEACHERS, dayFromDate, nthSaturdayOfMonth, Day, ROMAN, teacherCategory, teacherSubject } from "@/lib/timetable";
import { useTimetableSync } from "@/hooks/useTimetableSync";
import {
  AttendanceStatus, AttendanceEntry, generateArrangement, ArrangementResult,
  availableSubstitutes, applyEdit, renameCellSubstitute, WEEKLY_CAP,
  setMonthlyTestEnabled, addMonthlyTestEntry, updateMonthlyTestEntry,
  removeMonthlyTestEntry, clearMonthlyTests, MonthlyTestEntry, SubstitutionExemption,
} from "@/lib/generator";
import { supabase } from "@/integrations/supabase/client";
import { exportAsPNG, exportAsPDF, printNode } from "@/lib/arrangoExport";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { searchCandidates, rankCandidates } from "@/lib/fuzzy";
import { cn } from "@/lib/utils";
import { SearchableCombobox, ComboOption } from "@/components/ui/searchable-combobox";

const STATUSES: AttendanceStatus[] = [
  "PRESENT", "ABSENT", "OD", "LEAVE",
  "1ST HALF OD", "2ND HALF OD", "LEAVE 1ST HALF", "LEAVE 2ND HALF",
  "SHORT LEAVE", "PARTIAL",
];

const GRADES = ["VI", "VII", "VIII", "IX", "X", "XI", "XII"] as const;
const SECTIONS = ["A", "B", "C", "D", "E", "F"] as const;

function weekStartOf(d: Date): string {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const dow = x.getDay();
  const offset = dow === 0 ? -6 : 1 - dow;
  x.setDate(x.getDate() + offset);
  return format(x, "yyyy-MM-dd");
}

function classOptions(): ComboOption[] {
  const opts: ComboOption[] = [];
  GRADES.forEach((g) => {
    SECTIONS.forEach((s) => opts.push({ value: `${g} ${s}`, label: `${g} ${s}`, group: `Class ${g}` }));
    ["A+B", "C+D", "E+F"].forEach((m) =>
      opts.push({ value: `${g} ${m}`, label: `${g} ${m}`, hint: "merged", group: `Class ${g}` }),
    );
  });
  return opts;
}

function teacherOptions(weekly: Map<string, number>, todayLoad?: Map<string, number>): ComboOption[] {
  return TEACHERS.map((t) => {
    const w = weekly.get(t.id) ?? 0;
    const today = todayLoad?.get(t.id) ?? 0;
    const cat = teacherCategory(t);
    const sub = teacherSubject(t);
    return {
      value: t.id,
      label: t.displayName,
      hint: `${cat}${sub ? " · " + sub : ""} · ${w}/${WEEKLY_CAP}${today ? " · +" + today : ""}`,
      keywords: `${t.formalName} ${sub ?? ""} ${cat}`,
    };
  });
}

export default function ArrangoGen() {
  useDocumentTitle("Arrango Gen");
  useTimetableSync();
  const [date, setDate] = useState<Date>(new Date());
  const [periodCount, setPeriodCount] = useState(8);
  const [att, setAtt] = useState<Record<string, AttendanceEntry>>(() =>
    Object.fromEntries(TEACHERS.map((t) => [t.id, { teacherId: t.id, status: "PRESENT" as AttendanceStatus }])),
  );
  const [query, setQuery] = useState("");
  const [suspended, setSuspended] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<ArrangementResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingCell, setEditingCell] = useState<{ rowId: string; period: number } | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const sheetRef = useRef<HTMLDivElement>(null);

  const [overCapOverride, setOverCapOverride] = useState(false);
  const [mtEnabledUI, setMtEnabledUI] = useState(false);
  const [exemptions, setExemptions] = useState<SubstitutionExemption[]>([]);

  // Dirty state: has arrangement changed since last successful Save & Count?
  const [dirty, setDirty] = useState(false);
  const [savedOnce, setSavedOnce] = useState(false);
  const [downloadWarned, setDownloadWarned] = useState(false);

  const [weeklyCounts, setWeeklyCounts] = useState<Map<string, number>>(new Map());
  const [publishing, setPublishing] = useState(false);
  const [resetTarget, setResetTarget] = useState<{ id: string | null; name: string } | null>(null);

  // Review & Edit filter
  const [conflictsOnly, setConflictsOnly] = useState(false);
  const [rowFilter, setRowFilter] = useState("");
  const [showExemptions, setShowExemptions] = useState(false);

  useEffect(() => {
    setAtt((cur) => {
      const next: Record<string, AttendanceEntry> = {};
      TEACHERS.forEach((t) => {
        next[t.id] = cur[t.id] ?? { teacherId: t.id, status: "PRESENT" as AttendanceStatus };
      });
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [TEACHERS.length]);

  const refreshWeekly = async (d: Date) => {
    const wk = weekStartOf(d);
    const { data, error } = await supabase
      .from("weekly_sub_count" as any).select("teacher_id, sub_periods_count").eq("week_start", wk);
    if (!error && data) {
      const m = new Map<string, number>();
      (data as any[]).forEach((r) => m.set(r.teacher_id, Number(r.sub_periods_count) || 0));
      setWeeklyCounts(m);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => { if (!cancelled) await refreshWeekly(date); })();
    return () => { cancelled = true; };
  }, [date]);

  const day = dayFromDate(date);
  const nthSat = nthSaturdayOfMonth(date);
  const sunday = day === "SUN";
  const holidaySat = day === "SAT" && (nthSat === 2 || nthSat === 4);

  const filteredTeachers = useMemo(
    () => searchCandidates(query, TEACHERS, (t) => `${t.formalName} ${t.displayName} ${teacherSubject(t) ?? ""} ${teacherCategory(t)}`),
    [query],
  );
  const fuzzySuggestions = useMemo(() => {
    const q = query.trim();
    if (!q || q.length < 2 || filteredTeachers.length > 0) return [];
    return rankCandidates(q, TEACHERS, (t) => `${t.formalName} ${t.displayName}`, 4).map((x) => x.item);
  }, [query, filteredTeachers]);

  const todayLoad = useMemo(() => {
    const m = new Map<string, number>();
    if (!result) return m;
    result.rows.forEach((r) => Object.values(r.cells).forEach((c) => {
      if (c?.substituteId) m.set(c.substituteId, (m.get(c.substituteId) ?? 0) + 1);
    }));
    return m;
  }, [result]);

  const teacherOpts = useMemo(() => teacherOptions(weeklyCounts, todayLoad), [weeklyCounts, todayLoad]);
  const classOpts = useMemo(() => classOptions(), []);

  const toggleSuspended = (key: string) =>
    setSuspended((p) => { const n = new Set(p); n.has(key) ? n.delete(key) : n.add(key); return n; });
  const clearSuspended = () => setSuspended(new Set());

  const absentCount = useMemo(() => Object.values(att).filter((a) => a.status !== "PRESENT").length, [att]);

  const setStatus = (id: string, status: AttendanceStatus) =>
    setAtt((p) => ({
      ...p,
      [id]: {
        ...p[id], status,
        customPeriods: status === "PARTIAL" || status === "SHORT LEAVE" ? (p[id].customPeriods ?? []) : undefined,
      },
    }));

  const togglePartial = (id: string, period: number) =>
    setAtt((p) => {
      const cur = new Set(p[id].customPeriods ?? []);
      cur.has(period) ? cur.delete(period) : cur.add(period);
      const status = p[id].status === "SHORT LEAVE" ? "SHORT LEAVE" : ("PARTIAL" as AttendanceStatus);
      return { ...p, [id]: { ...p[id], status, customPeriods: Array.from(cur).sort((a, b) => a - b) } };
    });

  const markAllPresent = () => {
    setAtt(Object.fromEntries(TEACHERS.map((t) => [t.id, { teacherId: t.id, status: "PRESENT" as AttendanceStatus }])));
    toast({ title: "Cleared", description: "All teachers marked present." });
  };

  const markDirty = () => setDirty(true);

  const handleGenerate = async () => {
    if (sunday) { toast({ title: "School closed", description: "Sundays are non-working.", variant: "destructive" }); return; }
    setBusy(true);
    try {
      const attendance: AttendanceEntry[] = Object.values(att);
      const iso = format(date, "yyyy-MM-dd");
      let r = generateArrangement(iso, day as Day, periodCount, attendance, {
        suspendedClasses: Array.from(suspended),
        weeklyCounts, overCapOverride, autoMerge: true,
        exemptions,
      });
      if (mtEnabledUI) r = setMonthlyTestEnabled(r, true);
      setResult(r);
      setDirty(true);
      setSavedOnce(false);
      setDownloadWarned(false);
      toast({
        title: "Arrangement generated",
        description: r.conflicts > 0 ? `${r.conflicts} VACANT cell(s).` : `${r.rows.length} row(s).`,
      });
    } catch (e: any) {
      toast({ title: "Generation failed", description: e?.message ?? "Unknown error", variant: "destructive" });
    } finally { setBusy(false); }
  };

  const handleExport = async (kind: "pdf" | "png" | "print") => {
    if (!result || !sheetRef.current) { toast({ title: "Generate first", variant: "destructive" }); return; }
    try {
      if (kind === "pdf") await exportAsPDF(sheetRef.current, result.date);
      else if (kind === "png") await exportAsPNG(sheetRef.current, result.date);
      else printNode(sheetRef.current);
      if (dirty && !downloadWarned && kind !== "print") {
        setDownloadWarned(true);
        toast({
          title: "Downloaded — but not counted yet",
          description: "Hit Save & Count to update the 36/week ledger before publishing.",
          variant: "destructive",
        });
      } else {
        toast({ title: kind === "print" ? "Print dialog opened" : "Downloaded" });
      }
    } catch (e: any) {
      toast({ title: "Export failed", description: e?.message ?? "Unknown error", variant: "destructive" });
    }
  };

  const handleCellEdit = (rowTeacherId: string, period: number, subId: string | null) => {
    if (!result) return;
    if (subId) {
      const ok = availableSubstitutes(result, rowTeacherId, period, Array.from(suspended), weeklyCounts, overCapOverride)
        .some((t) => t.id === subId);
      if (!ok) {
        toast({ title: "Conflict", description: "That teacher isn't free, isn't eligible, or is over 36/week.", variant: "destructive" });
        return;
      }
    }
    setResult(applyEdit(result, rowTeacherId, period, subId));
    markDirty();
  };

  const fillRow = (rowTeacherId: string) => {
    if (!result) return;
    let r = result;
    const row = r.rows.find((x) => x.teacherId === rowTeacherId);
    if (!row) return;
    for (const [p, c] of Object.entries(row.cells)) {
      if (!c) continue;
      if (c.substituteId) continue;
      const period = Number(p);
      const cands = availableSubstitutes(r, rowTeacherId, period, Array.from(suspended), weeklyCounts, overCapOverride);
      if (cands.length) r = applyEdit(r, rowTeacherId, period, cands[0].id);
    }
    setResult(r); markDirty();
  };
  const clearRow = (rowTeacherId: string) => {
    if (!result) return;
    let r = result;
    const row = r.rows.find((x) => x.teacherId === rowTeacherId);
    if (!row) return;
    for (const [p, c] of Object.entries(row.cells)) {
      if (!c) continue;
      r = applyEdit(r, rowTeacherId, Number(p), null);
    }
    setResult(r); markDirty();
  };

  const startRename = (rowTeacherId: string, period: number, currentName: string) => {
    setEditingCell({ rowId: rowTeacherId, period }); setEditingValue(currentName);
  };
  const cancelRename = () => { setEditingCell(null); setEditingValue(""); };
  const commitRename = () => {
    if (!result || !editingCell) return;
    const v = editingValue.trim();
    if (v) { setResult(renameCellSubstitute(result, editingCell.rowId, editingCell.period, v)); markDirty(); }
    cancelRename();
  };

  const handlePublishCounter = async () => {
    if (!result) return;
    setPublishing(true);
    try {
      const entries: Array<{ teacher_id: string; teacher_name: string; period: number }> = [];
      const assignmentCounts: Record<string, number> = {};
      result.rows.forEach((r) => Object.entries(r.cells).forEach(([p, c]) => {
        if (c?.substituteId) {
          const t = TEACHERS.find((x) => x.id === c.substituteId);
          entries.push({
            teacher_id: c.substituteId,
            teacher_name: t?.displayName ?? c.substituteName ?? c.substituteId,
            period: Number(p),
          });
          assignmentCounts[c.substituteId] = (assignmentCounts[c.substituteId] ?? 0) + 1;
        }
      }));
      const { error } = await supabase.rpc("apply_weekly_sub_counts" as any, {
        _date: result.date, _entries: entries as any,
      });
      if (error) throw error;

      // Persist the full structured result so drafts can be edited later.
      const { data: userData } = await supabase.auth.getUser();
      await supabase
        .from("arrangement_runs")
        .upsert(
          {
            arrangement_date: result.date,
            day: result.day,
            period_count: result.periodCount,
            assignments: assignmentCounts as any,
            cells: result as any,
            generated_by: userData.user?.id ?? null,
            generated_by_name: userData.user?.email ?? null,
          },
          { onConflict: "arrangement_date" },
        );

      await refreshWeekly(new Date(result.date + "T00:00:00"));
      setDirty(false); setSavedOnce(true);
      toast({ title: "Saved to weekly ledger", description: `${entries.length} assignments recorded.` });
    } catch (e: any) {
      toast({ title: "Save failed", description: e?.message ?? "Unknown error", variant: "destructive" });
    } finally { setPublishing(false); }
  };

  const handleResetWeek = async (teacherId: string | null) => {
    try {
      const wk = weekStartOf(date);
      const { error } = await supabase.rpc("reset_weekly_sub_counts" as any, {
        _teacher_id: teacherId ?? "", _week_start: wk,
      });
      if (error) throw error;
      await refreshWeekly(date);
      toast({ title: teacherId ? "Teacher week reset" : "Week reset", description: "Weekly ledger cleared." });
    } catch (e: any) {
      toast({ title: "Reset failed", description: e?.message ?? "Unknown error", variant: "destructive" });
    } finally { setResetTarget(null); }
  };

  // MT panel handlers
  const toggleMT = (on: boolean) => {
    setMtEnabledUI(on);
    if (result) { setResult(setMonthlyTestEnabled(result, on)); markDirty(); }
  };
  const addMT = () => { if (result) { setResult(addMonthlyTestEntry(result)); markDirty(); } };
  const dupMT = () => {
    if (!result) return;
    const list = result.monthlyTests ?? [];
    const last = list[list.length - 1];
    setResult(addMonthlyTestEntry(result, last ?? {})); markDirty();
  };
  const clearMT = () => { if (result) { setResult(clearMonthlyTests(result)); markDirty(); } };
  const patchMT = (id: string, patch: Partial<MonthlyTestEntry>) => {
    if (!result) return;
    setResult(updateMonthlyTestEntry(result, id, patch)); markDirty();
  };
  const removeMT = (id: string) => { if (result) { setResult(removeMonthlyTestEntry(result, id)); markDirty(); } };

  const displayRows = useMemo(() => {
    if (!result) return [];
    let rows = result.rows;
    if (conflictsOnly) rows = rows.filter((r) => Object.values(r.cells).some((c) => c?.fallback === "VACANT" || c?.fallback === "SELF STUDY"));
    const q = rowFilter.trim().toLowerCase();
    if (q) rows = rows.filter((r) => r.teacherName.toLowerCase().includes(q));
    return rows;
  }, [result, conflictsOnly, rowFilter]);

  return (
    <AdminLayout title="Arrango Gen">
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-headline-md font-brand text-on-surface">Generate Arrangement</h1>
          <div className="bg-surface-container-high px-3 py-1 rounded-full text-label-md text-on-surface-variant">
            v1.1.18
          </div>
        </div>

        {/* Setup */}
        <section className="bg-surface-container rounded-xl p-6 space-y-6">
          <div className="grid gap-6 md:grid-cols-3">
            <div className="space-y-2">
              <Label className="text-label-lg text-on-surface-variant ml-1">Date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <button className="w-full h-14 px-4 flex items-center gap-3 rounded-md bg-surface-container-highest border border-outline-variant text-on-surface hover:bg-opacity-90 focus:outline-none focus:ring-2 focus:ring-primary">
                    <span className="material-symbol text-on-surface-variant">calendar_today</span>
                    <span className="text-body-lg">{format(date, "EEE, dd MMM yyyy")}</span>
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0 rounded-xl" align="start">
                  <Calendar mode="single" selected={date} onSelect={(d) => d && setDate(d)} initialFocus />
                </PopoverContent>
              </Popover>
            </div>
            
            <div className="space-y-2">
              <Label className="text-label-lg text-on-surface-variant ml-1">Periods today</Label>
              <Select value={String(periodCount)} onValueChange={(v) => setPeriodCount(Number(v))}>
                <SelectTrigger className="h-14 rounded-md border-outline-variant bg-surface-container-highest text-body-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {[3, 4, 5, 6, 7, 8].map((n) => (
                    <SelectItem key={n} value={String(n)}>{n} periods (I – {ROMAN[n - 1]})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-label-lg text-on-surface-variant ml-1">Day</Label>
              <div className="h-14 flex items-center gap-3 px-4 rounded-md bg-surface-container-low border border-outline-variant">
                <div className="bg-secondary-container text-on-secondary-container px-3 py-1 rounded-full text-label-lg font-bold">
                  {day}
                </div>
                <span className="text-body-md text-on-surface-variant">{absentCount} absent / {TEACHERS.length} total staff</span>
              </div>
            </div>
          </div>

          <label className="flex items-start gap-4 p-4 rounded-xl bg-surface hover:bg-surface-container-high transition-colors cursor-pointer border border-outline-variant">
            <span className="material-symbol text-primary mt-1">event_note</span>
            <div className="flex-1 space-y-1">
              <div className="text-title-small text-on-surface">Monthly Test schedule</div>
              <div className="text-body-sm text-on-surface-variant">
                Enable this if today involves invigilation duties. Adds an MT column to the sheet.
              </div>
            </div>
            <Switch checked={mtEnabledUI} onCheckedChange={toggleMT} className="data-[state=checked]:bg-primary" />
          </label>

          {sunday && (
            <div className="flex items-center gap-3 p-4 rounded-xl bg-error-container text-on-error-container">
              <span className="material-symbol">warning</span>
              <span className="text-body-md font-medium">School is closed on Sunday. No arrangement needed.</span>
            </div>
          )}
          {holidaySat && (
            <div className="flex items-center gap-3 p-4 rounded-xl bg-secondary-container text-on-secondary-container">
              <span className="material-symbol">info</span>
              <span className="text-body-md font-medium">
                This is a second/fourth Saturday holiday. Continue only if school is open today.
              </span>
            </div>
          )}
        </section>

        {/* Attendance */}
        <section className="bg-surface-container rounded-xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="material-symbol text-primary text-headline-sm">how_to_reg</span>
              <h2 className="text-title-lg font-brand text-on-surface">Staff Attendance</h2>
            </div>
            
            <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
              <div className="relative w-full sm:w-72 group">
                <span className="material-symbol absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant group-focus-within:text-primary transition-colors">search</span>
                <input 
                  type="text"
                  placeholder="Filter staff by name..."
                  className="w-full h-10 pl-10 pr-4 rounded-full bg-surface-container-high border-none outline-none text-body-medium text-on-surface placeholder:text-on-surface-variant focus:bg-surface-bright focus:ring-2 focus:ring-primary transition-all"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <button 
                onClick={markAllPresent}
                className="w-full sm:w-auto px-4 h-10 rounded-full border border-outline text-label-lg text-primary hover:bg-primary hover:bg-opacity-8 transition-all"
              >
                Mark all present
              </button>
            </div>
          </div>

          {fuzzySuggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-primary-container text-on-primary-container">
              <span className="text-label-md">Did you mean:</span>
              {fuzzySuggestions.map((t) => (
                <button 
                  key={t.id} 
                  onClick={() => setQuery(t.displayName)}
                  className="px-3 py-1 rounded-full bg-surface text-on-surface text-label-sm font-medium hover:bg-opacity-90 shadow-sm"
                >
                  {t.displayName}
                </button>
              ))}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-y-1">
              <thead>
                <tr className="text-left">
                  <th className="px-4 py-3 text-label-md text-on-surface-variant font-medium">#</th>
                  <th className="px-4 py-3 text-label-md text-on-surface-variant font-medium">Teacher</th>
                  <th className="px-4 py-3 text-label-md text-on-surface-variant font-medium w-48">Duty Status</th>
                  <th className="px-4 py-3 text-label-md text-on-surface-variant font-medium">Active Periods</th>
                </tr>
              </thead>
              <tbody>
                {filteredTeachers.map((t, i) => {
                  const a = att[t.id];
                  const isPresent = a.status === "PRESENT";
                  return (
                    <tr 
                      key={t.id} 
                      className={cn(
                        "transition-colors hover:bg-surface-container-highest group",
                        !isPresent && "bg-surface-container-high"
                      )}
                    >
                      <td className="px-4 py-3 text-label-md text-on-surface-variant rounded-l-lg">{i + 1}</td>
                      <td className="px-4 py-3">
                        <div className={cn("text-title-small transition-colors", isPresent ? "text-on-surface" : "text-primary font-bold")}>
                          {t.formalName}
                        </div>
                        <div className="text-body-small text-on-surface-variant">{t.designation || teacherSubject(t)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Select value={a.status} onValueChange={(v) => setStatus(t.id, v as AttendanceStatus)}>
                          <SelectTrigger className={cn(
                            "h-9 rounded-md border-none transition-all",
                            isPresent ? "bg-surface-container-high" : "bg-primary text-on-primary font-bold shadow-sm"
                          )}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl">
                            {STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="px-4 py-3 rounded-r-lg">
                        {a.status === "PARTIAL" || a.status === "SHORT LEAVE" ? (
                          <div className="flex flex-wrap gap-1.5">
                            {Array.from({ length: periodCount }, (_, k) => k + 1).map((p) => (
                              <button
                                key={p}
                                onClick={() => togglePartial(t.id, p)}
                                className={cn(
                                  "w-7 h-7 flex items-center justify-center rounded-md text-[10px] font-bold transition-all",
                                  (a.customPeriods ?? []).includes(p)
                                    ? "bg-primary text-on-primary shadow-sm"
                                    : "bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-high border border-outline-variant"
                                )}
                              >
                                {ROMAN[p - 1]}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span className="text-body-small text-on-surface-variant italic">
                            {isPresent ? "Full Day" : "Unavailable"}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Vice Principal Exemptions */}
        <section className="bg-surface-container rounded-xl p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="material-symbol text-primary">person_off</span>
              <h2 className="text-title-lg font-brand text-on-surface">Duty Exemptions</h2>
              <div className="bg-primary-container text-on-primary-container text-[11px] font-bold px-2 py-0.5 rounded-full">
                {exemptions.length}
              </div>
            </div>
            <button 
              onClick={() => setShowExemptions(!showExemptions)}
              className="text-label-lg text-primary font-medium hover:underline"
            >
              {showExemptions ? "Hide details" : "Manage staff"}
            </button>
          </div>
          <p className="text-body-small text-on-surface-variant max-w-2xl">
            Block teachers from substitution or lunch duties for specific periods or the full day.
          </p>

          {showExemptions && (
            <div className="space-y-6 pt-4 border-t border-outline-variant">
              <div className="w-full sm:w-80">
                <SearchableCombobox
                  value=""
                  options={teacherOpts}
                  placeholder="Search staff to exempt..."
                  onChange={(id) => {
                    if (!id) return;
                    if (exemptions.some((e) => e.teacherId === id)) return;
                    setExemptions([...exemptions, { teacherId: id, periods: [] }]);
                  }}
                  className="rounded-xl border-outline-variant"
                />
              </div>

              {exemptions.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-on-surface-variant opacity-60">
                  <span className="material-symbol text-[40px] mb-2">person_add</span>
                  <p className="text-label-lg">No exemptions active</p>
                </div>
              ) : (
                <div className="grid gap-3">
                  {exemptions.map((ex) => {
                    const t = TEACHERS.find((x) => x.id === ex.teacherId);
                    return (
                      <div key={ex.teacherId} className="flex flex-col md:flex-row md:items-center gap-4 p-4 rounded-xl bg-surface border border-outline-variant shadow-sm">
                        <div className="flex-1 min-w-0">
                          <div className="text-title-small text-on-surface">{t?.formalName}</div>
                          <div className="text-body-small text-on-surface-variant">{teacherCategory(t!)} · {teacherSubject(t!) || "General"}</div>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              onClick={() => {
                                const next = exemptions.map((e) =>
                                  e.teacherId === ex.teacherId ? { ...e, periods: [] } : e
                                );
                                setExemptions(next);
                              }}
                              className={cn(
                                "px-3 py-1.5 rounded-md text-[10px] font-bold transition-all border",
                                ex.periods.length === 0 
                                  ? "bg-primary text-on-primary border-primary shadow-sm" 
                                  : "bg-surface-container-low text-on-surface-variant border-outline-variant hover:bg-surface-container-high"
                              )}
                            >
                              FULL DAY
                            </button>
                            {Array.from({ length: periodCount }, (_, i) => i + 1).map((p) => {
                              const active = ex.periods.includes(p);
                              return (
                                <button
                                  key={p}
                                  onClick={() => {
                                    const next = exemptions.map((e) => {
                                      if (e.teacherId !== ex.teacherId) return e;
                                      const pSet = new Set(e.periods);
                                      if (pSet.has(p)) pSet.delete(p); else pSet.add(p);
                                      return { ...e, periods: Array.from(pSet).sort((a, b) => a - b) };
                                    });
                                    setExemptions(next);
                                  }}
                                  className={cn(
                                    "w-8 h-8 flex items-center justify-center rounded-md text-[10px] font-bold transition-all border",
                                    active 
                                      ? "bg-primary text-on-primary border-primary shadow-sm" 
                                      : "bg-surface-container-low text-on-surface-variant border-outline-variant hover:bg-surface-container-high"
                                  )}
                                >
                                  {ROMAN[p - 1]}
                                </button>
                              );
                            })}
                          </div>
                          <button
                            onClick={() => setExemptions(exemptions.filter((e) => e.teacherId !== ex.teacherId))}
                            className="w-8 h-8 flex items-center justify-center rounded-full text-on-surface-variant hover:bg-error hover:bg-opacity-10 hover:text-error transition-all"
                            aria-label="Remove exemption"
                          >
                            <span className="material-symbol text-[20px]">delete</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Class Off */}
        <section className="bg-surface-container rounded-xl p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="material-symbol text-primary">do_not_disturb_on</span>
              <h2 className="text-title-lg font-brand text-on-surface">Suspended Classes</h2>
              {suspended.size > 0 && (
                <div className="bg-secondary-container text-on-secondary-container text-[11px] font-bold px-2 py-0.5 rounded-full">
                  {suspended.size} selected
                </div>
              )}
            </div>
            {suspended.size > 0 && (
              <button 
                onClick={clearSuspended}
                className="text-label-lg text-primary font-medium hover:underline"
              >
                Clear all
              </button>
            )}
          </div>
          
          <div className="grid gap-3">
            {GRADES.map((grade) => {
              const sections = SECTIONS.map((s) => `${grade} ${s}`);
              const allOn = sections.every((k) => suspended.has(k));
              const anyOn = sections.some((k) => suspended.has(k));
              const toggleAll = () => setSuspended((p) => {
                const n = new Set(p);
                if (allOn) sections.forEach((k) => n.delete(k)); else sections.forEach((k) => n.add(k));
                return n;
              });
              return (
                <div key={grade} className="flex items-center gap-3 p-3 rounded-lg bg-surface border border-outline-variant">
                  <button 
                    onClick={toggleAll}
                    className={cn(
                      "w-20 px-3 py-1.5 rounded-md text-[11px] font-bold transition-all border text-center",
                      allOn 
                        ? "bg-primary text-on-primary border-primary shadow-sm"
                        : anyOn 
                        ? "bg-primary-container text-on-primary-container border-primary/20"
                        : "bg-surface-container-low text-on-surface-variant border-outline-variant hover:bg-surface-container-high"
                    )}
                  >
                    Class {grade}
                  </button>
                  <div className="flex flex-wrap gap-2">
                    {sections.map((k) => {
                      const on = suspended.has(k);
                      return (
                        <button 
                          key={k} 
                          onClick={() => toggleSuspended(k)}
                          className={cn(
                            "w-10 h-8 flex items-center justify-center rounded-md text-xs font-medium transition-all border",
                            on 
                              ? "bg-primary text-on-primary border-primary shadow-sm"
                              : "bg-surface text-on-surface-variant border-outline-variant hover:bg-surface-container-high hover:border-primary/40"
                          )}
                        >
                          {k.split(" ")[1]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Initial Generate Action */}
        {!result && (
          <div className="flex flex-col items-center justify-center py-16 text-center space-y-6">
            <div className="w-20 h-20 rounded-full bg-primary-container flex items-center justify-center">
              <span className="material-symbol text-primary text-[40px] animate-pulse">auto_awesome</span>
            </div>
            <div className="space-y-2">
              <h3 className="text-headline-sm text-on-surface">Ready to generate?</h3>
              <p className="text-body-lg text-on-surface-variant max-w-md mx-auto">
                Once attendance and exemptions are set, click below to build today's arrangement sheet.
              </p>
            </div>
            <button 
              onClick={handleGenerate}
              disabled={busy || sunday}
              className="flex items-center gap-3 px-8 h-14 bg-primary text-on-primary rounded-2xl font-bold shadow-md hover:shadow-lg transition-all disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <span className="material-symbol">auto_awesome</span>}
              <span>{busy ? "Generating..." : "Generate Arrangement"}</span>
            </button>
          </div>
        )}

        {result && (
          <div className="space-y-6">
            {/* Dirty banner */}
            {dirty && (
              <div className="rounded-xl border border-error-container bg-error-container bg-opacity-30 p-4 flex items-start gap-4 shadow-sm">
                <span className="material-symbol text-error">warning</span>
                <div className="flex-1">
                  <div className="text-title-small text-on-error-container font-bold">Unsaved Changes</div>
                  <div className="text-body-small text-on-error-container opacity-80">Downloads won't update weekly load counts. Save when finalized.</div>
                </div>
                <button 
                  onClick={handlePublishCounter} 
                  disabled={publishing}
                  className="flex items-center gap-2 px-6 h-10 rounded-full bg-error text-on-error text-label-lg font-bold shadow-sm hover:shadow-md transition-all disabled:opacity-50 shrink-0"
                >
                  {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <span className="material-symbol text-[18px]">save</span>}
                  Save Now
                </button>
              </div>
            )}


            {/* Action Bar (Scroll Sticky) */}
            <div className="sticky top-16 z-30 -mx-4 px-4 py-3 bg-surface-container-low border-b border-outline-variant flex items-center justify-between gap-4 overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => handleExport('pdf')}
                  className="flex items-center gap-2 px-4 h-10 rounded-full bg-surface-container-highest text-on-surface text-label-lg hover:bg-on-surface hover:bg-opacity-8 transition-all"
                >
                  <span className="material-symbol text-[20px]">picture_as_pdf</span>
                  PDF
                </button>
                <button 
                  onClick={() => handleExport('png')}
                  className="flex items-center gap-2 px-4 h-10 rounded-full bg-surface-container-highest text-on-surface text-label-lg hover:bg-on-surface hover:bg-opacity-8 transition-all"
                >
                  <span className="material-symbol text-[20px]">image</span>
                  PNG
                </button>
                <button 
                  onClick={() => handleExport('print')}
                  className="flex items-center gap-2 px-4 h-10 rounded-full bg-surface-container-highest text-on-surface text-label-lg hover:bg-on-surface hover:bg-opacity-8 transition-all"
                >
                  <span className="material-symbol text-[20px]">print</span>
                  Print
                </button>
              </div>

              <div className="flex items-center gap-3">
                {dirty && (
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-error-container text-on-error-container text-[11px] font-bold">
                    <span className="material-symbol text-[14px]">warning</span>
                    UNSAVED
                  </div>
                )}
                <button 
                  onClick={handlePublishCounter}
                  disabled={publishing}
                  className="flex items-center gap-2 px-6 h-10 rounded-full bg-primary text-on-primary text-label-lg font-bold shadow-sm hover:shadow-md transition-all disabled:opacity-50"
                >
                  {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <span className="material-symbol text-[20px]">save</span>}
                  Save & Count
                </button>
              </div>
            </div>

            {/* Lunch duty */}
            {result.lunchDuty && result.lunchDuty.length > 0 && (
              <section className="bg-secondary-container bg-opacity-30 rounded-xl p-6 space-y-4">
                <div className="flex items-center gap-3">
                  <span className="material-symbol text-secondary text-[24px]">restaurant</span>
                  <h3 className="text-title-medium font-brand text-on-secondary-container">Lunch Duty (P4-P5)</h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  {result.lunchDuty.map((d) => {
                    const t = TEACHERS.find((x) => x.id === d.teacherId);
                    return (
                      <div key={d.teacherId} className="bg-surface px-4 py-2 rounded-lg border border-outline-variant flex flex-col">
                        <span className="text-label-large text-on-surface font-bold">{t?.formalName ?? d.teacherName}</span>
                        <span className="text-[10px] text-on-surface-variant uppercase">{teacherCategory(t!)}</span>
                      </div>
                    );
                  })}
                </div>
                <p className="text-body-small text-on-secondary-container opacity-70">
                  Picked from teachers free during both P4 and P5, prioritized by lowest weekly load.
                </p>
              </section>
            )}

            {/* Weekly load progress */}
            <section className="bg-surface-container rounded-xl p-6 space-y-6">
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center gap-3">
                  <span className="material-symbol text-primary text-[24px]">leaderboard</span>
                  <h3 className="text-title-medium font-brand text-on-surface">Weekly Load Tracker</h3>
                  <div className="bg-surface-container-highest text-on-surface-variant text-[11px] font-bold px-2 py-0.5 rounded-full">
                    Cap: {WEEKLY_CAP}
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <Checkbox checked={overCapOverride} onCheckedChange={(v) => setOverCapOverride(!!v)} />
                    <span className="text-label-medium text-on-surface-variant">Allow over-cap</span>
                  </label>
                  <button 
                    onClick={() => setResetTarget({ id: null, name: "the entire week" })}
                    className="flex items-center gap-2 text-label-large text-primary font-medium hover:underline"
                  >
                    <span className="material-symbol text-[18px]">refresh</span>
                    Reset week
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-h-[400px] overflow-y-auto pr-2 no-scrollbar">
                {(() => {
                  const entries = Array.from(weeklyCounts.entries())
                    .map(([id, n]) => ({ t: TEACHERS.find((x) => x.id === id), n }))
                    .filter((x) => x.t && x.n > 0)
                    .sort((a, b) => b.n - a.n);
                  if (!entries.length) return <div className="col-span-full py-8 text-center text-on-surface-variant italic">No data recorded for this week.</div>;
                  return entries.map(({ t, n }) => {
                    const pct = Math.min(100, Math.round((n / WEEKLY_CAP) * 100));
                    const over = n >= WEEKLY_CAP;
                    return (
                      <div key={t!.id} className="bg-surface rounded-lg p-3 border border-outline-variant space-y-2">
                        <div className="flex justify-between items-start">
                          <span className="text-label-medium text-on-surface font-bold truncate pr-2">{t!.displayName}</span>
                          <span className={cn("text-label-small font-bold", over ? "text-error" : "text-on-surface-variant")}>
                            {n}/{WEEKLY_CAP}
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-surface-container-highest rounded-full overflow-hidden">
                          <div 
                            className={cn("h-full transition-all duration-500", over ? "bg-error" : n >= WEEKLY_CAP - 3 ? "bg-secondary" : "bg-primary")} 
                            style={{ width: `${pct}%` }} 
                          />
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </section>

                          <DropdownMenuTrigger asChild>
                            <Button size="icon" variant="ghost" className="h-6 w-6 opacity-40 group-hover:opacity-100">
                              <MoreVertical className="h-3 w-3" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setResetTarget({ id: t!.id, name: t!.displayName })} className="gap-2">
                              <RotateCcw className="h-3.5 w-3.5" /> Reset this teacher's week
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    );
                  });
                })()}
              </div>
            </Card>

            {/* Monthly Test panel */}
            {mtEnabledUI && (
              <Card className="p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-primary" />
                    <h3 className="font-serif text-base sm:text-lg font-semibold">Monthly Test entries</h3>
                    <Badge variant="secondary" className="text-[11px]">{result.monthlyTests?.length ?? 0}</Badge>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Button size="sm" variant="outline" className="h-7 gap-1.5 text-xs" onClick={dupMT} disabled={!result.monthlyTests?.length}>
                      Duplicate last
                    </Button>
                    <Button size="sm" variant="ghost" className="h-7 gap-1.5 text-xs" onClick={clearMT} disabled={!result.monthlyTests?.length}>
                      Clear all
                    </Button>
                    <Button size="sm" className="h-7 gap-1.5 text-xs" onClick={addMT}>
                      <Plus className="h-3 w-3" /> Add entry
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Add any number of Monthly Test entries — class/section + invigilator. This is informational only (no substitution logic).
                </p>
                {(!result.monthlyTests || result.monthlyTests.length === 0) ? (
                  <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                    No entries yet. Click <b>Add entry</b> to start.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {result.monthlyTests.map((e, i) => (
                      <div key={e.id} className="grid grid-cols-1 sm:grid-cols-[auto_1fr_1fr_1fr_auto] gap-2 items-center rounded-md border p-2.5 hover:border-primary/30 transition-colors">
                        <div className="text-[10px] font-semibold text-muted-foreground w-6">#{i + 1}</div>
                        <SearchableCombobox value={e.className} onChange={(v) => patchMT(e.id, { className: v })}
                          options={classOpts} placeholder="Class / section" />
                        <SearchableCombobox value={e.invigilatorId ?? ""}
                          onChange={(v) => {
                            const t = TEACHERS.find((x) => x.id === v);
                            patchMT(e.id, { invigilatorId: v, invigilatorName: t?.displayName ?? "" });
                          }}
                          options={teacherOpts} placeholder="Invigilator" />
                        <Input placeholder="Note (optional)" value={e.note ?? ""}
                          onChange={(ev) => patchMT(e.id, { note: ev.target.value })} className="h-9 text-xs" />
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => removeMT(e.id)} title="Remove">
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            )}

            {/* Preview */}
            <Card className="p-3 sm:p-5">
              <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground mb-2">Preview</div>
              <div className="overflow-x-auto border rounded-md bg-white">
                <div style={{ zoom: 0.72 as any, width: "1123px" }}>
                  <ArrangementSheet ref={sheetRef} result={result as any} />
                </div>
              </div>
            </Card>

            {/* Review & Edit */}
            {result.rows.length > 0 && (
              <Card className="p-4 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="space-y-1">
                    <h2 className="font-serif text-lg sm:text-xl font-semibold">Review &amp; edit</h2>
                    <p className="text-xs text-muted-foreground">Click any substitute to swap. Row menu for Fill / Clear. Pencil renames just that one cell.</p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input value={rowFilter} onChange={(e) => setRowFilter(e.target.value)}
                        placeholder="Filter rows…" className="pl-7 h-8 w-40 text-xs" />
                    </div>
                    <label className="flex items-center gap-1.5 text-xs px-2 py-1 rounded border cursor-pointer hover:border-primary/60">
                      <Checkbox checked={conflictsOnly} onCheckedChange={(v) => setConflictsOnly(!!v)} />
                      Conflicts only
                    </label>
                    <Badge variant="secondary" className="text-[11px]">{result.rows.length} absent</Badge>
                    <Badge variant="secondary" className="text-[11px]">
                      {result.rows.reduce((n, r) => n + Object.values(r.cells).filter((c) => c?.substituteId).length, 0)} covered
                    </Badge>
                    {result.conflicts > 0 && (
                      <Badge className="bg-destructive text-destructive-foreground text-[11px]">{result.conflicts} self-study</Badge>
                    )}
                  </div>
                </div>

                <div className="overflow-auto border rounded-md -mx-1 sm:mx-0">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 sticky top-0">
                      <tr>
                        <th className="px-3 py-2 text-left sticky left-0 bg-muted/80 z-10">Teacher</th>
                        {Array.from({ length: result.periodCount }, (_, i) => i + 1).map((p) => (
                          <th key={p} className="px-2 py-2 text-center">{ROMAN[p - 1]}</th>
                        ))}
                        <th className="px-2 py-2 text-center w-12">•</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayRows.map((row) => (
                        <tr key={row.teacherId} className="border-t align-top hover:bg-muted/20 transition-colors">
                          <td className="px-3 py-2 sticky left-0 bg-card z-10 min-w-[180px]">
                            <div className="font-medium leading-tight">{row.teacherName}</div>
                            <div className="text-xs italic text-muted-foreground">{row.reason}</div>
                          </td>
                          {Array.from({ length: result.periodCount }, (_, i) => i + 1).map((p) => {
                            const c = row.cells[p];
                            if (!c) return <td key={p} className="px-2 py-2 text-center text-xs text-muted-foreground">—</td>;
                            const subs = availableSubstitutes(result, row.teacherId, p, Array.from(suspended), weeklyCounts, overCapOverride);
                            const isEditing = editingCell?.rowId === row.teacherId && editingCell?.period === p;
                            const isVacant = c.fallback === "VACANT" || c.fallback === "SELF STUDY";
                            const currentT = c.substituteId ? TEACHERS.find((x) => x.id === c.substituteId) : null;
                            const opts: ComboOption[] = subs.map((t) => ({
                              value: t.id, label: t.displayName,
                              hint: `${teacherCategory(t)} · ${weeklyCounts.get(t.id) ?? 0}/${WEEKLY_CAP}`,
                              keywords: `${t.formalName} ${teacherSubject(t) ?? ""}`,
                            }));
                            if (c.substituteId && !subs.some((s) => s.id === c.substituteId) && currentT) {
                              opts.unshift({ value: currentT.id, label: `${currentT.displayName} (current)`, hint: teacherCategory(currentT) });
                            }
                            return (
                              <td key={p} className="px-2 py-2 min-w-[180px]">
                                <div className="text-[10px] text-muted-foreground mb-1 truncate">{c.classLabel}</div>
                                {isEditing ? (
                                  <div className="flex items-center gap-1">
                                    <Input autoFocus value={editingValue} onChange={(e) => setEditingValue(e.target.value)}
                                      onKeyDown={(e) => { if (e.key === "Enter") commitRename(); else if (e.key === "Escape") cancelRename(); }}
                                      className="h-8 text-xs" />
                                    <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={commitRename}><Check className="h-3.5 w-3.5 text-primary" /></Button>
                                    <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={cancelRename}><X className="h-3.5 w-3.5" /></Button>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-1">
                                    <div className="flex-1 min-w-0">
                                      <SearchableCombobox
                                        value={c.substituteId ?? ""}
                                        onChange={(v) => handleCellEdit(row.teacherId, p, v || null)}
                                        options={opts}
                                        placeholder="SELF STUDY"
                                        allowClear
                                        clearLabel="SELF STUDY"
                                        triggerClassName={cn(
                                          "h-8",
                                          isVacant && "border-destructive text-destructive font-semibold",
                                          c.manual && !isVacant && "font-semibold border-primary/50",
                                        )}
                                      />
                                    </div>
                                    {c.substituteId && (
                                      <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0 text-muted-foreground hover:text-primary"
                                        title="Rename for this cell only" onClick={() => startRename(row.teacherId, p, c.substituteName ?? "")}>
                                        <Pencil className="h-3 w-3" />
                                      </Button>
                                    )}
                                  </div>
                                )}
                              </td>
                            );
                          })}
                          <td className="px-1 py-2 text-center">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button size="icon" variant="ghost" className="h-7 w-7"><MoreVertical className="h-3.5 w-3.5" /></Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => fillRow(row.teacherId)} className="gap-2">
                                  <Wand2 className="h-3.5 w-3.5" /> Auto-fill empty cells
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => clearRow(row.teacherId)} className="gap-2 text-destructive focus:text-destructive">
                                  <Eraser className="h-3.5 w-3.5" /> Clear whole row
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </div>
        )}

        <div className="pt-4 border-t border-border/60">
          <CreditLine variant="backend" />
        </div>
      </div>

      {/* Sticky action bar */}
      {result && (
        <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-border/70 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 shadow-[0_-4px_16px_-8px_rgba(0,0,0,0.15)]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex items-center gap-2 flex-wrap justify-end">
            {savedOnce && !dirty && (
              <span className="text-xs text-primary font-medium flex items-center gap-1 mr-auto">
                <Check className="h-3.5 w-3.5" /> Saved
              </span>
            )}
            {dirty && (
              <span className="text-xs text-accent font-medium flex items-center gap-1 mr-auto">
                <span className="h-2 w-2 rounded-full bg-accent animate-pulse" /> Unsaved changes
              </span>
            )}
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => handleExport("pdf")}>
              <Download className="h-3.5 w-3.5" /> PDF
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => handleExport("png")}>
              <FileImage className="h-3.5 w-3.5" /> PNG
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => handleExport("print")}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
            <Button variant="secondary" size="sm" className="gap-1.5" onClick={handleGenerate} disabled={busy || sunday}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              Regenerate
            </Button>
            <Button size="sm" className={cn("gap-1.5 relative shadow-md", dirty && "ring-2 ring-accent/60 ring-offset-1 ring-offset-background animate-pulse")}
              onClick={handlePublishCounter} disabled={publishing}>
              {publishing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save &amp; count
              {dirty && <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-accent border-2 border-background" />}
            </Button>
          </div>
        </div>
      )}

      <AlertDialog open={!!resetTarget} onOpenChange={(o) => !o && setResetTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset weekly counter?</AlertDialogTitle>
            <AlertDialogDescription>
              This clears the 36/week ledger for <b>{resetTarget?.name}</b> for the week of {format(new Date(weekStartOf(date) + "T00:00:00"), "d MMM yyyy")}. Existing published arrangements are unaffected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => handleResetWeek(resetTarget?.id ?? null)}>Reset</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}

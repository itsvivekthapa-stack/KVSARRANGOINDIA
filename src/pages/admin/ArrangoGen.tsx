import { useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import { CreditLine } from "@/components/CreditLine";
import {
  Calendar as CalendarIcon, Sparkles, Download, FileImage, Printer,
  Search, Loader2, AlertTriangle, Pencil, Check, X, Save, UtensilsCrossed,
  ClipboardList, Plus, Trash2, RotateCcw, MoreVertical, Wand2, Eraser,
} from "lucide-react";
import { AdminLayout } from "@/components/AdminLayout";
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
  removeMonthlyTestEntry, clearMonthlyTests, MonthlyTestEntry, SubstitutionExemption as StrictDutyExclusion,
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
  const [strictExclusions, setStrictExclusions] = useState<StrictDutyExclusion[]>([]);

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
  const [showStrictDutyExclusions, setShowStrictDutyExclusions] = useState(false);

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
        exemptions: strictExclusions,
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
    <AdminLayout>
      <div className="space-y-5 sm:space-y-6 animate-fade-in pb-24">
        <div className="flex items-end justify-between gap-3 flex-wrap">
          <h1 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-semibold leading-tight">Arrango Gen</h1>
          <Badge variant="outline" className="text-[10px] tracking-wider">v1.1.18</Badge>
        </div>

        {/* Setup */}
        <Card className="p-5 sm:p-6 space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-start gap-2">
                    <CalendarIcon className="h-4 w-4" />
                    {format(date, "EEE, dd MMM yyyy")}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar mode="single" selected={date} onSelect={(d) => d && setDate(d)} initialFocus />
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-1.5">
              <Label>Periods today</Label>
              <Select value={String(periodCount)} onValueChange={(v) => setPeriodCount(Number(v))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[3, 4, 5, 6, 7, 8].map((n) => (
                    <SelectItem key={n} value={String(n)}>{n} periods (I – {ROMAN[n - 1]})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Day</Label>
              <div className="h-10 flex items-center gap-2">
                <Badge variant="secondary" className="text-sm">{day}</Badge>
                <span className="text-sm text-muted-foreground">{absentCount} absent / {TEACHERS.length} total</span>
              </div>
            </div>
          </div>

          <label className="flex items-start gap-3 rounded-md border p-3 cursor-pointer hover:border-primary/60">
            <ClipboardList className="h-4 w-4 mt-0.5 text-muted-foreground" />
            <div className="flex-1">
              <div className="text-sm font-medium">Monthly Test today</div>
              <div className="text-xs text-muted-foreground">
                Turn on only when tests are scheduled. Adds a Monthly Test column and lets you add any number of class + invigilator entries.
              </div>
            </div>
            <Switch checked={mtEnabledUI} onCheckedChange={toggleMT} />
          </label>

          {sunday && (
            <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4 mt-0.5" /> School is closed on Sunday.
            </div>
          )}
          {holidaySat && (
            <div className="flex items-start gap-2 rounded-md border border-accent/40 bg-accent-soft p-3 text-sm">
              <AlertTriangle className="h-4 w-4 mt-0.5 text-accent" />
              This is the {nthSat}{nthSat === 2 ? "nd" : "th"} Saturday — usually a holiday. Continue only if school is actually open.
            </div>
          )}
        </Card>

        {/* Attendance */}
        <Card className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h2 className="font-serif text-lg sm:text-xl font-semibold">Attendance</h2>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-none">
                <Search className="h-4 w-4 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input className="pl-8 w-full sm:w-64" placeholder="Search name, subject, or category…" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              <Button variant="outline" size="sm" className="w-full sm:w-auto shrink-0" onClick={markAllPresent}>Mark all present</Button>
            </div>
          </div>
          {fuzzySuggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-md bg-primary-soft/60 border border-primary/15 px-3 py-2 text-xs">
              <span className="text-muted-foreground">No exact match. Did you mean</span>
              {fuzzySuggestions.map((t) => (
                <button key={t.id} type="button" onClick={() => setQuery(t.displayName)}
                  className="px-2 py-0.5 rounded-full bg-card border border-border hover:border-primary/60 hover:text-primary transition-colors font-medium">
                  {t.displayName}
                </button>
              ))}
              <span className="text-muted-foreground">?</span>
            </div>
          )}
          <div className="max-h-[420px] overflow-y-auto overflow-x-auto border rounded-md">
            <table className="w-full text-sm min-w-[560px]">
              <thead className="bg-muted/50 sticky top-0">
                <tr className="text-left">
                  <th className="px-3 py-2 w-10">#</th>
                  <th className="px-3 py-2">Teacher</th>
                  <th className="px-3 py-2 w-48">Status</th>
                  <th className="px-3 py-2">Periods</th>
                </tr>
              </thead>
              <tbody>
                {filteredTeachers.map((t, i) => {
                  const a = att[t.id];
                  return (
                    <tr key={t.id} className="border-t">
                      <td className="px-3 py-2 text-muted-foreground">{i + 1}</td>
                      <td className="px-3 py-2">
                        <div className="font-medium">{t.formalName}</div>
                        {t.designation && <div className="text-xs text-muted-foreground">{t.designation}</div>}
                      </td>
                      <td className="px-3 py-2">
                        <Select value={a.status} onValueChange={(v) => setStatus(t.id, v as AttendanceStatus)}>
                          <SelectTrigger className={cn("h-8", a.status !== "PRESENT" && "border-primary/60 text-primary font-medium")}><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="px-3 py-2">
                        {a.status === "PARTIAL" || a.status === "SHORT LEAVE" ? (
                          <div className="flex flex-wrap gap-2">
                            {Array.from({ length: periodCount }, (_, k) => k + 1).map((p) => (
                              <label key={p} className="flex items-center gap-1 text-xs">
                                <Checkbox checked={(a.customPeriods ?? []).includes(p)} onCheckedChange={() => togglePartial(t.id, p)} />
                                {ROMAN[p - 1]}
                              </label>
                            ))}
                          </div>
                        ) : (<span className="text-xs text-muted-foreground">{a.status === "PRESENT" ? "—" : "auto"}</span>)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Vice Principal Strict Duty Exclusions */}
        <Card className="p-4 sm:p-6 space-y-4 border-primary/20 bg-primary/5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-full bg-primary/10">
                <UtensilsCrossed className="h-5 w-5 text-primary" />
              </div>
              <div>
                <h2 className="font-serif text-lg sm:text-xl font-semibold">Strict duty exclusions</h2>
                <p className="text-xs text-muted-foreground">Vice Principal's direct overrides for non-assignment</p>
              </div>
              {strictExclusions.length > 0 && (
                <Badge variant="secondary" className="ml-2 px-2 py-0.5 rounded-full bg-primary text-primary-foreground">{strictExclusions.length}</Badge>
              )}
            </div>
            <Button variant="outline" size="sm" className="bg-card" onClick={() => setShowStrictDutyExclusions(!showStrictDutyExclusions)}>
              {showStrictDutyExclusions ? "Collapse" : "Manage Override"}
            </Button>
          </div>

          {showStrictDutyExclusions && (
            <div className="space-y-4 pt-4 animate-in fade-in slide-in-from-top-2 duration-300">
              <div className="flex flex-col sm:flex-row gap-3 items-center">
                <SearchableCombobox
                  value=""
                  options={teacherOpts}
                  placeholder="Find teacher to exclude from all duties..."
                  onChange={(id) => {
                    if (!id) return;
                    if (strictExclusions.some((e) => e.teacherId === id)) {
                      toast({ title: "Already excluded", description: "This teacher is already on the exclusion list." });
                      return;
                    }
                    setStrictExclusions([...strictExclusions, { teacherId: id, periods: [] }]);
                  }}
                  className="w-full sm:w-80"
                />
                <div className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
                  Admin Overrides Only
                </div>
              </div>

              {strictExclusions.length === 0 ? (
                <div className="text-sm text-muted-foreground italic py-8 text-center border-2 border-dashed rounded-lg bg-card/50">
                  No active duty exclusions.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-1 lg:grid-cols-2">
                  {strictExclusions.map((ex) => {
                    const t = TEACHERS.find((x) => x.id === ex.teacherId);
                    if (!t) return null;
                    return (
                      <div key={ex.teacherId} className="flex flex-col gap-3 p-4 rounded-xl border bg-card shadow-sm hover:shadow-md transition-all group">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="h-9 w-9 rounded-full bg-muted flex items-center justify-center text-sm font-bold shrink-0">
                              {t.displayName.charAt(0)}
                            </div>
                            <div className="truncate">
                              <div className="font-bold text-sm leading-none mb-1">{t.formalName}</div>
                              <div className="text-[10px] text-muted-foreground uppercase font-medium">
                                {teacherCategory(t)} • {teacherSubject(t) ?? "GEN"}
                              </div>
                            </div>
                          </div>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-full shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={() => setStrictExclusions(strictExclusions.filter((e) => e.teacherId !== ex.teacherId))}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-[10px] font-bold uppercase text-muted-foreground tracking-widest">
                            <span>Exclusion Scope</span>
                            <span>{ex.periods.length === 0 ? "Full Day" : `${ex.periods.length} Periods`}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const next = strictExclusions.map((e) =>
                                  e.teacherId === ex.teacherId ? { ...e, periods: [] } : e
                                );
                                setStrictExclusions(next);
                              }}
                              className={cn(
                                "px-3 py-1.5 rounded-lg text-[10px] font-bold border transition-all shadow-sm",
                                ex.periods.length === 0 
                                  ? "bg-primary text-primary-foreground border-primary scale-105" 
                                  : "bg-muted/50 border-border hover:border-primary/50 text-muted-foreground"
                              )}
                            >
                              ALL DAY
                            </button>
                            <div className="h-4 w-[1px] bg-border mx-1" />
                            {Array.from({ length: periodCount }, (_, i) => i + 1).map((p) => {
                              const active = ex.periods.includes(p);
                              return (
                                <button
                                  key={p}
                                  type="button"
                                  onClick={() => {
                                    const next = strictExclusions.map((e) => {
                                      if (e.teacherId !== ex.teacherId) return e;
                                      const pSet = new Set(e.periods);
                                      if (pSet.has(p)) {
                                        pSet.delete(p);
                                      } else {
                                        pSet.add(p);
                                      }
                                      return { ...e, periods: Array.from(pSet).sort((a, b) => a - b) };
                                    });
                                    setStrictExclusions(next);
                                  }}
                                  className={cn(
                                    "w-8 h-8 flex items-center justify-center rounded-lg border text-[10px] font-bold transition-all shadow-sm",
                                    active 
                                      ? "bg-primary text-primary-foreground border-primary scale-105" 
                                      : "bg-muted/50 border-border hover:border-primary/50 text-muted-foreground"
                                  )}
                                >
                                  {ROMAN[p - 1]}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </Card>

        {/* Class Off */}
        <Card className="p-4 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <h2 className="font-serif text-lg sm:text-xl font-semibold">Classes off today</h2>
            <div className="flex items-center gap-2 flex-wrap">
              {suspended.size > 0 && <Badge variant="secondary" className="text-[11px]">{suspended.size} selected</Badge>}
              {suspended.size > 0 && <Button variant="ghost" size="sm" onClick={clearSuspended}>Clear</Button>}
            </div>
          </div>
          <div className="space-y-2.5">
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
                <div key={grade} className="flex items-center gap-2 flex-wrap">
                  <button type="button" onClick={toggleAll}
                    className={cn("shrink-0 w-14 sm:w-16 text-left px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors",
                      allOn ? "bg-primary text-primary-foreground border-primary"
                        : anyOn ? "bg-primary-soft text-primary border-primary/40"
                        : "bg-card text-foreground/70 border-border hover:border-primary/50")}
                    aria-pressed={allOn}>Class {grade}</button>
                  <div className="flex flex-wrap gap-1.5">
                    {sections.map((k) => {
                      const on = suspended.has(k);
                      return (
                        <button key={k} type="button" onClick={() => toggleSuspended(k)}
                          className={cn("min-w-[42px] px-2 py-1 rounded-md text-xs font-medium border transition-colors",
                            on ? "bg-primary text-primary-foreground border-primary"
                              : "bg-card text-foreground/80 border-border hover:border-primary/60 hover:text-primary")}>
                          {k.split(" ")[1]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Big Generate button (initial) */}
        {!result && (
          <div>
            <Button size="lg" onClick={handleGenerate} disabled={busy || sunday}
              className="gap-2 w-full sm:w-auto h-12 text-base shadow-md hover:shadow-lg transition-shadow">
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />}
              Generate arrangement
            </Button>
          </div>
        )}

        {result && (
          <>
            {/* Dirty banner */}
            {dirty && (
              <div className="rounded-md border border-accent/50 bg-accent-soft/60 p-3 sm:p-4 flex items-start gap-3">
                <AlertTriangle className="h-4 w-4 mt-0.5 text-accent shrink-0" />
                <div className="flex-1 text-sm">
                  <div className="font-semibold">Not saved to weekly ledger yet</div>
                  <div className="text-xs text-muted-foreground">Downloads won't update the 36/week counts. Hit <b>Save &amp; count</b> when this is final.</div>
                </div>
                <Button size="sm" onClick={handlePublishCounter} disabled={publishing} className="gap-2 shrink-0">
                  {publishing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Save now
                </Button>
              </div>
            )}

            {/* Lunch duty */}
            {result.lunchDuty && result.lunchDuty.length > 0 && (
              <Card className="p-4 sm:p-5 space-y-2 border-accent/40 bg-accent-soft/40">
                <div className="flex items-center gap-2">
                  <UtensilsCrossed className="h-4 w-4 text-accent" />
                  <h3 className="font-serif text-base sm:text-lg font-semibold">Lunch duty · between P4 &amp; P5</h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  {result.lunchDuty.map((d) => {
                    const t = TEACHERS.find((x) => x.id === d.teacherId);
                    return (
                      <Badge key={d.teacherId} variant="secondary" className="text-xs gap-1.5 py-1 px-2.5">
                        <span className="font-semibold">{t?.formalName ?? d.teacherName}</span>
                        {t && <span className="text-[10px] text-muted-foreground">{teacherCategory(t)}</span>}
                      </Badge>
                    );
                  })}
                </div>
                <p className="text-xs text-muted-foreground">Auto-picked from teachers free during both P4 and P5, prioritising lowest weekly load.</p>
              </Card>
            )}

            {/* Weekly load */}
            <Card className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="font-serif text-base sm:text-lg font-semibold">This week's load</h3>
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="secondary" className="text-[11px]">Cap {WEEKLY_CAP}/week</Badge>
                  <label className="flex items-center gap-1 text-xs">
                    <Checkbox checked={overCapOverride} onCheckedChange={(v) => setOverCapOverride(!!v)} /> Allow over-cap
                  </label>
                  <Button size="sm" variant="outline" className="h-7 gap-1.5 text-xs"
                    onClick={() => setResetTarget({ id: null, name: "the entire week" })}>
                    <RotateCcw className="h-3 w-3" /> Reset week
                  </Button>
                </div>
              </div>
              <div className="grid gap-1 max-h-60 overflow-y-auto pr-1">
                {(() => {
                  const entries = Array.from(weeklyCounts.entries())
                    .map(([id, n]) => ({ t: TEACHERS.find((x) => x.id === id), n }))
                    .filter((x) => x.t && x.n > 0)
                    .sort((a, b) => b.n - a.n);
                  if (!entries.length) return <div className="text-xs text-muted-foreground">No published subs this week yet.</div>;
                  return entries.map(({ t, n }) => {
                    const pct = Math.min(100, Math.round((n / WEEKLY_CAP) * 100));
                    const over = n >= WEEKLY_CAP;
                    return (
                      <div key={t!.id} className="flex items-center gap-2 text-xs group">
                        <span className="w-40 truncate">{t!.displayName}</span>
                        <div className="flex-1 h-2 rounded bg-muted overflow-hidden">
                          <div className={cn("h-full transition-all", over ? "bg-destructive" : n >= WEEKLY_CAP - 3 ? "bg-accent" : "bg-primary")} style={{ width: `${pct}%` }} />
                        </div>
                        <span className={cn("w-12 text-right tabular-nums", over && "text-destructive font-semibold")}>{n}/{WEEKLY_CAP}</span>
                        <DropdownMenu>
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
          </>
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

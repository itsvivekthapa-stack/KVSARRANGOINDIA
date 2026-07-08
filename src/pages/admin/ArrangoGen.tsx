import { useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import { CreditLine } from "@/components/CreditLine";
import {
  Calendar as CalendarIcon, Sparkles, Download, FileImage, Printer,
  Search, Loader2, AlertTriangle, Pencil, Check, X, Brain, Save, UtensilsCrossed, ClipboardList,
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
import { toast } from "@/hooks/use-toast";
import { TEACHERS, dayFromDate, nthSaturdayOfMonth, Day, ROMAN, teacherCategory } from "@/lib/timetable";
import { useTimetableSync } from "@/hooks/useTimetableSync";
import {
  AttendanceStatus, AttendanceEntry, generateArrangement, ArrangementResult,
  availableSubstitutes, applyEdit, renameCellSubstitute, WEEKLY_CAP,
} from "@/lib/generator";
import { supabase } from "@/integrations/supabase/client";
import { exportAsPNG, exportAsPDF, printNode } from "@/lib/arrangoExport";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { searchCandidates, rankCandidates } from "@/lib/fuzzy";
import { cn } from "@/lib/utils";

const STATUSES: AttendanceStatus[] = [
  "PRESENT", "ABSENT", "OD", "LEAVE",
  "1ST HALF OD", "2ND HALF OD", "LEAVE 1ST HALF", "LEAVE 2ND HALF",
  "SHORT LEAVE", "PARTIAL",
];

function weekStartOf(d: Date): string {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const dow = x.getDay();
  const offset = dow === 0 ? -6 : 1 - dow;
  x.setDate(x.getDate() + offset);
  return format(x, "yyyy-MM-dd");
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

  // Godmode options
  const [lunchProtection, setLunchProtection] = useState(true);
  const [lunchOverride, setLunchOverride] = useState(false);
  const [monthlyTest, setMonthlyTest] = useState(false);
  const [autoMerge, setAutoMerge] = useState(true);
  const [overCapOverride, setOverCapOverride] = useState(false);

  // Weekly counts from the DB (source of truth for the 36-cap)
  const [weeklyCounts, setWeeklyCounts] = useState<Map<string, number>>(new Map());
  const [aiReview, setAiReview] = useState<null | { summary: string; warnings: any[]; suggestions: any[] }>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [publishing, setPublishing] = useState(false);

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

  // Load weekly counts for the selected week from weekly_sub_count.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const wk = weekStartOf(date);
      const { data, error } = await supabase
        .from("weekly_sub_count" as any)
        .select("teacher_id, sub_periods_count")
        .eq("week_start", wk);
      if (cancelled) return;
      if (!error && data) {
        const m = new Map<string, number>();
        (data as any[]).forEach((r) => m.set(r.teacher_id, Number(r.sub_periods_count) || 0));
        setWeeklyCounts(m);
      }
    })();
    return () => { cancelled = true; };
  }, [date]);

  const day = dayFromDate(date);
  const nthSat = nthSaturdayOfMonth(date);
  const sunday = day === "SUN";
  const holidaySat = day === "SAT" && (nthSat === 2 || nthSat === 4);

  const filteredTeachers = useMemo(
    () => searchCandidates(query, TEACHERS, (t) => `${t.formalName} ${t.displayName}`),
    [query],
  );

  const fuzzySuggestions = useMemo(() => {
    const q = query.trim();
    if (!q || q.length < 2 || filteredTeachers.length > 0) return [];
    return rankCandidates(q, TEACHERS, (t) => `${t.formalName} ${t.displayName}`, 4).map((x) => x.item);
  }, [query, filteredTeachers]);

  const toggleSuspended = (key: string) =>
    setSuspended((p) => {
      const n = new Set(p);
      if (n.has(key)) n.delete(key); else n.add(key);
      return n;
    });
  const clearSuspended = () => setSuspended(new Set());

  const absentCount = useMemo(
    () => Object.values(att).filter((a) => a.status !== "PRESENT").length,
    [att],
  );

  const setStatus = (id: string, status: AttendanceStatus) =>
    setAtt((p) => ({
      ...p,
      [id]: {
        ...p[id],
        status,
        customPeriods:
          status === "PARTIAL" || status === "SHORT LEAVE"
            ? (p[id].customPeriods ?? [])
            : undefined,
      },
    }));

  const togglePartial = (id: string, period: number) =>
    setAtt((p) => {
      const cur = new Set(p[id].customPeriods ?? []);
      if (cur.has(period)) cur.delete(period); else cur.add(period);
      const status = p[id].status === "SHORT LEAVE" ? "SHORT LEAVE" : ("PARTIAL" as AttendanceStatus);
      return { ...p, [id]: { ...p[id], status, customPeriods: Array.from(cur).sort((a, b) => a - b) } };
    });

  const markAllPresent = () => {
    setAtt(Object.fromEntries(TEACHERS.map((t) => [t.id, { teacherId: t.id, status: "PRESENT" as AttendanceStatus }])));
    toast({ title: "Cleared", description: "All teachers marked present." });
  };

  const handleGenerate = async () => {
    if (sunday) {
      toast({ title: "School closed", description: "Sundays are non-working.", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      const attendance: AttendanceEntry[] = Object.values(att);
      const iso = format(date, "yyyy-MM-dd");
      const r = generateArrangement(iso, day as Day, periodCount, attendance, {
        suspendedClasses: Array.from(suspended),
        weeklyCounts,
        lunchProtection,
        lunchOverride,
        overCapOverride,
        autoMerge,
        monthlyTest,
      });
      setResult(r);
      setAiReview(null);
      toast({
        title: "Arrangement generated",
        description: r.conflicts > 0 ? `${r.conflicts} VACANT cell(s).` : `${r.rows.length} row(s).`,
      });
    } catch (e: any) {
      toast({ title: "Generation failed", description: e?.message ?? "Unknown error", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async (kind: "pdf" | "png" | "print") => {
    if (!result || !sheetRef.current) {
      toast({ title: "Generate first", variant: "destructive" });
      return;
    }
    try {
      if (kind === "pdf") await exportAsPDF(sheetRef.current, result.date);
      else if (kind === "png") await exportAsPNG(sheetRef.current, result.date);
      else printNode(sheetRef.current);
      toast({ title: kind === "print" ? "Print dialog opened" : "Downloaded" });
    } catch (e: any) {
      toast({ title: "Export failed", description: e?.message ?? "Unknown error", variant: "destructive" });
    }
  };

  const handleCellEdit = async (rowTeacherId: string, period: number, subId: string | null) => {
    if (!result) return;
    if (subId) {
      const ok = availableSubstitutes(result, rowTeacherId, period, Array.from(suspended), weeklyCounts, overCapOverride)
        .some((t) => t.id === subId);
      if (!ok) {
        toast({ title: "Conflict", description: "That teacher isn't free, isn't eligible, or is over 36/week.", variant: "destructive" });
        return;
      }
    }
    const next = applyEdit(result, rowTeacherId, period, subId);
    setResult(next);
  };

  const startRename = (rowTeacherId: string, period: number, currentName: string) => {
    setEditingCell({ rowId: rowTeacherId, period });
    setEditingValue(currentName);
  };
  const cancelRename = () => { setEditingCell(null); setEditingValue(""); };
  const commitRename = () => {
    if (!result || !editingCell) return;
    const v = editingValue.trim();
    if (v) setResult(renameCellSubstitute(result, editingCell.rowId, editingCell.period, v));
    cancelRename();
  };

  const handleAiReview = async () => {
    if (!result) return;
    setAiBusy(true);
    try {
      const counts: Record<string, number> = {};
      weeklyCounts.forEach((v, k) => {
        const t = TEACHERS.find((x) => x.id === k);
        if (t) counts[t.displayName] = v;
      });
      const { data, error } = await supabase.functions.invoke("arrango-ai-assist", {
        body: {
          date: result.date, day: result.day, periodCount: result.periodCount,
          rows: result.rows, weeklyCounts: counts, cap: WEEKLY_CAP,
        },
      });
      if (error) throw error;
      setAiReview(data as any);
      toast({ title: "AI review ready" });
    } catch (e: any) {
      toast({ title: "AI review failed", description: e?.message ?? "Unknown error", variant: "destructive" });
    } finally {
      setAiBusy(false);
    }
  };

  const handlePublishCounter = async () => {
    if (!result) return;
    setPublishing(true);
    try {
      const entries: Array<{ teacher_id: string; teacher_name: string; period: number }> = [];
      result.rows.forEach((r) => {
        Object.entries(r.cells).forEach(([p, c]) => {
          if (c?.substituteId) {
            const t = TEACHERS.find((x) => x.id === c.substituteId);
            entries.push({
              teacher_id: c.substituteId,
              teacher_name: t?.displayName ?? c.substituteName ?? c.substituteId,
              period: Number(p),
            });
          }
        });
      });
      const { error } = await supabase.rpc("apply_weekly_sub_counts" as any, {
        _date: result.date, _entries: entries as any,
      });
      if (error) throw error;
      // Refresh local counts
      const wk = weekStartOf(new Date(result.date + "T00:00:00"));
      const { data } = await supabase
        .from("weekly_sub_count" as any)
        .select("teacher_id, sub_periods_count")
        .eq("week_start", wk);
      const m = new Map<string, number>();
      (data as any[] || []).forEach((r) => m.set(r.teacher_id, Number(r.sub_periods_count) || 0));
      setWeeklyCounts(m);
      toast({ title: "Weekly counter updated", description: `${entries.length} assignments recorded.` });
    } catch (e: any) {
      toast({ title: "Publish failed", description: e?.message ?? "Unknown error", variant: "destructive" });
    } finally {
      setPublishing(false);
    }
  };




  return (
    <AdminLayout>
      <div className="space-y-5 sm:space-y-6 animate-fade-in">
        <div className="flex items-end justify-between gap-3 flex-wrap">
          <h1 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-semibold leading-tight">Arrango Gen</h1>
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

          {/* Godmode rule toggles */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 pt-1">
            <label className="flex items-start gap-3 rounded-md border p-3 cursor-pointer hover:border-primary/60">
              <UtensilsCrossed className="h-4 w-4 mt-0.5 text-muted-foreground" />
              <div className="flex-1">
                <div className="text-sm font-medium">Lunch protection</div>
                <div className="text-xs text-muted-foreground">Block subs on P4 &amp; P5</div>
              </div>
              <Switch checked={lunchProtection} onCheckedChange={setLunchProtection} />
            </label>
            <label className={cn("flex items-start gap-3 rounded-md border p-3 cursor-pointer", !lunchProtection && "opacity-50")}>
              <AlertTriangle className="h-4 w-4 mt-0.5 text-muted-foreground" />
              <div className="flex-1">
                <div className="text-sm font-medium">Lunch override</div>
                <div className="text-xs text-muted-foreground">Allow subs on P4/P5 today only</div>
              </div>
              <Switch checked={lunchOverride} onCheckedChange={setLunchOverride} disabled={!lunchProtection} />
            </label>
            <label className="flex items-start gap-3 rounded-md border p-3 cursor-pointer hover:border-primary/60">
              <ClipboardList className="h-4 w-4 mt-0.5 text-muted-foreground" />
              <div className="flex-1">
                <div className="text-sm font-medium">Monthly test column</div>
                <div className="text-xs text-muted-foreground">Add a MONTHLY TEST column to the sheet</div>
              </div>
              <Switch checked={monthlyTest} onCheckedChange={setMonthlyTest} />
            </label>
            <label className="flex items-start gap-3 rounded-md border p-3 cursor-pointer hover:border-primary/60">
              <Sparkles className="h-4 w-4 mt-0.5 text-muted-foreground" />
              <div className="flex-1">
                <div className="text-sm font-medium">Auto section merge</div>
                <div className="text-xs text-muted-foreground">Combine same-grade sections when short on subs</div>
              </div>
              <Switch checked={autoMerge} onCheckedChange={setAutoMerge} />
            </label>
          </div>

          {sunday && (
            <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4 mt-0.5" />
              School is closed on Sunday.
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
                <Input className="pl-8 w-full sm:w-56" placeholder="Search teacher…" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              <Button variant="outline" size="sm" className="w-full sm:w-auto shrink-0" onClick={markAllPresent}>Mark all present</Button>
            </div>
          </div>
          {fuzzySuggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-md bg-primary-soft/60 border border-primary/15 px-3 py-2 text-xs">
              <span className="text-muted-foreground">No exact match. Did you mean</span>
              {fuzzySuggestions.map((t, i) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setQuery(t.displayName)}
                  className="px-2 py-0.5 rounded-full bg-card border border-border hover:border-primary/60 hover:text-primary transition-colors font-medium"
                >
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
                                <Checkbox
                                  checked={(a.customPeriods ?? []).includes(p)}
                                  onCheckedChange={() => togglePartial(t.id, p)}
                                />
                                {ROMAN[p - 1]}
                              </label>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">{a.status === "PRESENT" ? "—" : "auto"}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Class Off — suspended classes for the day, grouped by level */}
        <Card className="p-4 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <h2 className="font-serif text-lg sm:text-xl font-semibold">Classes off today</h2>
            <div className="flex items-center gap-2 flex-wrap">
              {suspended.size > 0 && (
                <Badge variant="secondary" className="text-[11px]">{suspended.size} selected</Badge>
              )}
              {suspended.size > 0 && (
                <Button variant="ghost" size="sm" onClick={clearSuspended}>Clear</Button>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            {["VI","VII","VIII","IX","X","XI","XII"].map((grade) => {
              const sections = ["A","B","C","D","E","F"].map((s) => `${grade} ${s}`);
              const allOn = sections.every((k) => suspended.has(k));
              const anyOn = sections.some((k) => suspended.has(k));
              const toggleAll = () =>
                setSuspended((p) => {
                  const n = new Set(p);
                  if (allOn) sections.forEach((k) => n.delete(k));
                  else sections.forEach((k) => n.add(k));
                  return n;
                });
              return (
                <div key={grade} className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={toggleAll}
                    className={cn(
                      "shrink-0 w-14 sm:w-16 text-left px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors",
                      allOn
                        ? "bg-primary text-primary-foreground border-primary"
                        : anyOn
                          ? "bg-primary-soft text-primary border-primary/40"
                          : "bg-card text-foreground/70 border-border hover:border-primary/50"
                    )}
                    aria-pressed={allOn}
                  >
                    Class {grade}
                  </button>
                  <div className="flex flex-wrap gap-1.5">
                    {sections.map((k) => {
                      const on = suspended.has(k);
                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={() => toggleSuspended(k)}
                          className={cn(
                            "min-w-[42px] px-2 py-1 rounded-md text-xs font-medium border transition-colors",
                            on
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-card text-foreground/80 border-border hover:border-primary/60 hover:text-primary"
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
        </Card>

        {/* Generate */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 sm:gap-3">
          <Button size="lg" onClick={handleGenerate} disabled={busy || sunday} className="gap-2 w-full sm:w-auto">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Generate arrangement
          </Button>
          {result && (
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 sm:gap-3">
              <Button variant="outline" size="lg" className="gap-2" onClick={() => handleExport("pdf")}>
                <Download className="h-4 w-4" /> PDF
              </Button>
              <Button variant="outline" size="lg" className="gap-2" onClick={() => handleExport("png")}>
                <FileImage className="h-4 w-4" /> PNG
              </Button>
              <Button variant="outline" size="lg" className="gap-2" onClick={() => handleExport("print")}>
                <Printer className="h-4 w-4" /> Print
              </Button>
              <Button variant="secondary" size="lg" className="gap-2" onClick={handleAiReview} disabled={aiBusy}>
                {aiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Brain className="h-4 w-4" />} AI review
              </Button>
              <Button size="lg" className="gap-2" onClick={handlePublishCounter} disabled={publishing}>
                {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save &amp; count
              </Button>
            </div>
          )}
        </div>

        {result && (
          <>
            {aiReview && (
              <Card className="p-4 sm:p-5 space-y-3 border-primary/40 bg-primary-soft/40">
                <div className="flex items-center gap-2">
                  <Brain className="h-4 w-4 text-primary" />
                  <h3 className="font-serif text-base sm:text-lg font-semibold">AI review</h3>
                </div>
                {aiReview.summary && <p className="text-sm">{aiReview.summary}</p>}
                {Array.isArray(aiReview.warnings) && aiReview.warnings.length > 0 && (
                  <ul className="space-y-1 text-xs">
                    {aiReview.warnings.map((w: any, i: number) => (
                      <li key={i} className={cn(
                        "px-2 py-1 rounded-md",
                        w.level === "error" ? "bg-destructive/10 text-destructive" :
                        w.level === "warn" ? "bg-accent-soft text-accent-foreground" : "bg-muted",
                      )}>
                        <strong className="uppercase mr-1">{w.level}:</strong>{w.message}
                      </li>
                    ))}
                  </ul>
                )}
                {Array.isArray(aiReview.suggestions) && aiReview.suggestions.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">Suggestions</div>
                    <ul className="space-y-1 text-xs">
                      {aiReview.suggestions.slice(0, 8).map((s: any, i: number) => (
                        <li key={i} className="px-2 py-1 rounded-md border bg-card">
                          <strong>{s.absent}</strong> · Period {s.period} → <em>{s.action}</em>
                          {s.proposedSubstitute && <> {s.proposedSubstitute}</>}
                          {s.reason && <span className="text-muted-foreground"> — {s.reason}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Card>
            )}

            {/* Weekly load panel (real DB counts) */}
            <Card className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-serif text-base sm:text-lg font-semibold">This week's load</h3>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-[11px]">Cap {WEEKLY_CAP}/week</Badge>
                  <label className="flex items-center gap-1 text-xs">
                    <Checkbox checked={overCapOverride} onCheckedChange={(v) => setOverCapOverride(!!v)} />
                    Allow over-cap
                  </label>
                </div>
              </div>
              <div className="grid gap-1 max-h-56 overflow-y-auto pr-1">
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
                      <div key={t!.id} className="flex items-center gap-2 text-xs">
                        <span className="w-40 truncate">{t!.displayName}</span>
                        <div className="flex-1 h-2 rounded bg-muted overflow-hidden">
                          <div className={cn("h-full", over ? "bg-destructive" : n >= WEEKLY_CAP - 3 ? "bg-accent" : "bg-primary")} style={{ width: `${pct}%` }} />
                        </div>
                        <span className={cn("w-12 text-right tabular-nums", over && "text-destructive font-semibold")}>{n}/{WEEKLY_CAP}</span>
                      </div>
                    );
                  });
                })()}
              </div>
            </Card>

            <Card className="p-3 sm:p-5">
              <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground mb-2">Preview</div>
              <div className="overflow-x-auto border rounded-md bg-white">
                <div style={{ zoom: 0.72 as any, width: "1123px" }}>
                  <ArrangementSheet ref={sheetRef} result={result} />
                </div>
              </div>
            </Card>

            {result.rows.length > 0 && (
              <Card className="p-4 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <h2 className="font-serif text-lg sm:text-xl font-semibold">Review &amp; edit</h2>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="secondary" className="text-[11px]">{result.rows.length} absent</Badge>
                    <Badge variant="secondary" className="text-[11px]">
                      {result.rows.reduce((n, r) => n + Object.values(r.cells).filter((c) => c?.substituteId).length, 0)} covered
                    </Badge>
                    {result.conflicts > 0 && (
                      <Badge className="bg-destructive text-destructive-foreground text-[11px]">
                        {result.conflicts} self-study
                      </Badge>
                    )}
                  </div>
                </div>

                <p className="text-xs text-muted-foreground">
                  TGT staff are restricted to classes VI–X; only PGT staff can cover XI/XII. The generator spreads the daily load fairly across eligible teachers. Click the pencil to tweak the displayed name for one cell only.
                </p>


                <div className="overflow-auto border rounded-md -mx-1 sm:mx-0">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50">
                      <tr>
                        <th className="px-3 py-2 text-left">Teacher</th>
                        {Array.from({ length: result.periodCount }, (_, i) => i + 1).map((p) => (
                          <th key={p} className="px-2 py-2 text-center">{ROMAN[p - 1]}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {result.rows.map((row) => (
                        <tr key={row.teacherId} className="border-t align-top">
                          <td className="px-3 py-2">
                            <div className="font-medium">{row.teacherName}</div>
                            <div className="text-xs italic text-muted-foreground">{row.reason}</div>
                          </td>
                          {Array.from({ length: result.periodCount }, (_, i) => i + 1).map((p) => {
                            const c = row.cells[p];
                            if (!c) return <td key={p} className="px-2 py-2 text-center text-xs text-muted-foreground">—</td>;
                            const subs = availableSubstitutes(result, row.teacherId, p, Array.from(suspended));
                            const isEditing = editingCell?.rowId === row.teacherId && editingCell?.period === p;
                            return (
                              <td key={p} className="px-2 py-2 min-w-[180px]">
                                <div className="flex items-center justify-between gap-1 mb-1">
                                  <span className="text-[10px] text-muted-foreground">{c.classLabel}</span>
                                </div>
                                {isEditing ? (
                                  <div className="flex items-center gap-1">
                                    <Input
                                      autoFocus
                                      value={editingValue}
                                      onChange={(e) => setEditingValue(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") commitRename();
                                        else if (e.key === "Escape") cancelRename();
                                      }}
                                      className="h-8 text-xs"
                                    />
                                    <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={commitRename} title="Save">
                                      <Check className="h-3.5 w-3.5 text-primary" />
                                    </Button>
                                    <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={cancelRename} title="Cancel">
                                      <X className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-1">
                                    <Select
                                      value={c.substituteId ?? "__self"}
                                      onValueChange={(v) => handleCellEdit(row.teacherId, p, v === "__self" ? null : v)}
                                    >
                                      <SelectTrigger className={cn(
                                        "h-8 text-xs flex-1",
                                        c.fallback === "SELF STUDY" && "border-destructive text-destructive font-semibold",
                                        c.manual && "font-semibold",
                                      )}>
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="__self">SELF STUDY</SelectItem>
                                        {c.substituteId && !subs.some((s) => s.id === c.substituteId) && (
                                          <SelectItem value={c.substituteId}>{c.substituteName} (current)</SelectItem>
                                        )}
                                        {subs.map((t) => {
                                          const cat = teacherCategory(t);
                                          return (
                                            <SelectItem key={t.id} value={t.id}>
                                              {t.displayName} <span className="text-muted-foreground">· {cat}</span>
                                            </SelectItem>
                                          );
                                        })}
                                      </SelectContent>
                                    </Select>
                                    {c.substituteId && (
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        className="h-7 w-7 shrink-0 text-muted-foreground hover:text-primary"
                                        title="Edit displayed name (this cell only)"
                                        onClick={() => startRename(row.teacherId, p, c.substituteName ?? "")}
                                      >
                                        <Pencil className="h-3 w-3" />
                                      </Button>
                                    )}
                                  </div>
                                )}
                              </td>
                            );
                          })}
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
    </AdminLayout>
  );
}


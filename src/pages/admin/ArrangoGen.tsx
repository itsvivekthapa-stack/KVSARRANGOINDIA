import { useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import { CreditLine } from "@/components/CreditLine";
import {
  Calendar as CalendarIcon, Sparkles, Download, FileImage, Printer,
  Search, Loader2, AlertTriangle, Pin, PinOff, Eraser, Wand2, RefreshCw, Undo2, Redo2,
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
import { toast } from "@/hooks/use-toast";
import { TEACHERS, dayFromDate, nthSaturdayOfMonth, Day, ROMAN } from "@/lib/timetable";
import { useTimetableSync } from "@/hooks/useTimetableSync";
import {
  AttendanceStatus, AttendanceEntry, generateArrangement, ArrangementResult,
  availableSubstitutes, applyEdit, toggleLock, clearRow, autofillRow,
  regenerateKeepingLocked, subLoadSummary,
} from "@/lib/generator";
import { exportAsPNG, exportAsPDF, printNode } from "@/lib/arrangoExport";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { searchCandidates, rankCandidates } from "@/lib/fuzzy";
import { cn } from "@/lib/utils";

const STATUSES: AttendanceStatus[] = [
  "PRESENT", "ABSENT", "OD", "LEAVE",
  "1ST HALF OD", "2ND HALF OD", "LEAVE 1ST HALF", "LEAVE 2ND HALF", "PARTIAL",
];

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
  const [highlightSubId, setHighlightSubId] = useState<string | null>(null);
  const undoStack = useRef<ArrangementResult[]>([]);
  const redoStack = useRef<ArrangementResult[]>([]);
  const sheetRef = useRef<HTMLDivElement>(null);

  // If teachers list changes (uploaded new timetable while page is open), reset attendance.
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

  // Wrapper that mutates result via undo/redo stack.
  const pushResult = (next: ArrangementResult | null) => {
    if (result && next) {
      undoStack.current.push(result);
      redoStack.current = [];
      if (undoStack.current.length > 50) undoStack.current.shift();
    }
    setResult(next);
  };
  const undo = () => {
    const prev = undoStack.current.pop();
    if (!prev) return;
    if (result) redoStack.current.push(result);
    setResult(prev);
  };
  const redo = () => {
    const nxt = redoStack.current.pop();
    if (!nxt) return;
    if (result) undoStack.current.push(result);
    setResult(nxt);
  };


  const day = dayFromDate(date);
  const nthSat = nthSaturdayOfMonth(date);
  const sunday = day === "SUN";
  const holidaySat = day === "SAT" && (nthSat === 2 || nthSat === 4);

  const filteredTeachers = useMemo(
    () => searchCandidates(query, TEACHERS, (t) => `${t.formalName} ${t.displayName}`),
    [query],
  );

  // Fuzzy "did you mean" — only when filtered list is empty (or weak)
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
    setAtt((p) => ({ ...p, [id]: { ...p[id], status, customPeriods: status === "PARTIAL" ? (p[id].customPeriods ?? []) : undefined } }));

  const togglePartial = (id: string, period: number) =>
    setAtt((p) => {
      const cur = new Set(p[id].customPeriods ?? []);
      if (cur.has(period)) cur.delete(period); else cur.add(period);
      return { ...p, [id]: { ...p[id], status: "PARTIAL", customPeriods: Array.from(cur).sort((a, b) => a - b) } };
    });

  const markAllPresent = () => {
    setAtt(Object.fromEntries(TEACHERS.map((t) => [t.id, { teacherId: t.id, status: "PRESENT" as AttendanceStatus }])));
    toast({ title: "Cleared", description: "All teachers marked present." });
  };

  const handleGenerate = () => {
    if (sunday) {
      toast({ title: "School closed", description: "Sundays are non-working.", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      const attendance: AttendanceEntry[] = Object.values(att);
      const iso = format(date, "yyyy-MM-dd");
      const r = generateArrangement(iso, day as Day, periodCount, attendance, Array.from(suspended));
      undoStack.current = []; redoStack.current = [];
      setResult(r);
      toast({
        title: "Arrangement generated",
        description: r.conflicts > 0 ? `${r.conflicts} self-study cell(s).` : `${r.rows.length} row(s).`,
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

  const handleCellEdit = (rowTeacherId: string, period: number, subId: string | null) => {
    if (!result) return;
    if (subId) {
      const ok = availableSubstitutes(result, rowTeacherId, period, Array.from(suspended)).some((t) => t.id === subId);
      if (!ok) {
        toast({ title: "Conflict", description: "That teacher isn't free this period.", variant: "destructive" });
        return;
      }
    }
    pushResult(applyEdit(result, rowTeacherId, period, subId));
  };

  const handleToggleLock = (rowTeacherId: string, period: number) => {
    if (!result) return;
    pushResult(toggleLock(result, rowTeacherId, period));
  };
  const handleAutofillRow = (rowTeacherId: string) => {
    if (!result) return;
    pushResult(autofillRow(result, rowTeacherId, Array.from(suspended)));
  };
  const handleClearRow = (rowTeacherId: string) => {
    if (!result) return;
    pushResult(clearRow(result, rowTeacherId));
  };
  const handleRegenKeepLocked = () => {
    if (!result) return;
    pushResult(regenerateKeepingLocked(result, Array.from(suspended)));
    toast({ title: "Re-generated", description: "Locked and manually edited cells were kept." });
  };

  const loadSummary = useMemo(() => result ? subLoadSummary(result, 5) : [], [result]);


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
                        {a.status === "PARTIAL" ? (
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
            <div className="grid grid-cols-3 sm:flex gap-2 sm:gap-3">
              <Button variant="outline" size="lg" className="gap-2" onClick={() => handleExport("pdf")}>
                <Download className="h-4 w-4" /> PDF
              </Button>
              <Button variant="outline" size="lg" className="gap-2" onClick={() => handleExport("png")}>
                <FileImage className="h-4 w-4" /> PNG
              </Button>
              <Button variant="outline" size="lg" className="gap-2" onClick={() => handleExport("print")}>
                <Printer className="h-4 w-4" /> Print
              </Button>
            </div>
          )}
        </div>

        {result && (
          <>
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

                {/* Toolbar: undo/redo + regenerate-keep-locked */}
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" className="gap-1" onClick={undo} disabled={undoStack.current.length === 0}>
                    <Undo2 className="h-3.5 w-3.5" /> Undo
                  </Button>
                  <Button size="sm" variant="outline" className="gap-1" onClick={redo} disabled={redoStack.current.length === 0}>
                    <Redo2 className="h-3.5 w-3.5" /> Redo
                  </Button>
                  <Button size="sm" variant="outline" className="gap-1" onClick={handleRegenKeepLocked}>
                    <RefreshCw className="h-3.5 w-3.5" /> Re-generate (keep locked)
                  </Button>
                  <span className="text-[11px] text-muted-foreground ml-1">
                    Pin a cell to lock it before re-generating.
                  </span>
                </div>

                {/* Sub load summary chips */}
                {loadSummary.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-md bg-muted/40 border px-3 py-2">
                    <span className="text-[11px] uppercase tracking-wider text-muted-foreground mr-1">Top covers today:</span>
                    {loadSummary.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setHighlightSubId(highlightSubId === s.id ? null : s.id)}
                        className={cn(
                          "text-[11px] px-2 py-0.5 rounded-full border transition-colors",
                          highlightSubId === s.id
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-card hover:border-primary/50",
                        )}
                      >
                        {s.name} · {s.count}
                      </button>
                    ))}
                    {highlightSubId && (
                      <button onClick={() => setHighlightSubId(null)} className="text-[11px] text-muted-foreground underline ml-1">clear</button>
                    )}
                  </div>
                )}

                <div className="overflow-auto border rounded-md -mx-1 sm:mx-0">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50">
                      <tr>
                        <th className="px-3 py-2 text-left">Teacher</th>
                        {Array.from({ length: result.periodCount }, (_, i) => i + 1).map((p) => (
                          <th key={p} className="px-2 py-2 text-center">{ROMAN[p - 1]}</th>
                        ))}
                        <th className="px-2 py-2 text-center">Row</th>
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
                            const isHighlighted = highlightSubId && c.substituteId === highlightSubId;
                            return (
                              <td key={p} className={cn("px-2 py-2 min-w-[160px]", isHighlighted && "bg-primary/10 rounded")}>
                                <div className="flex items-center justify-between gap-1 mb-1">
                                  <div className="text-[10px] text-muted-foreground">{c.classLabel}</div>
                                  <button
                                    type="button"
                                    title={c.locked ? "Unlock" : "Lock (preserve on re-generate)"}
                                    onClick={() => handleToggleLock(row.teacherId, p)}
                                    className={cn(
                                      "p-0.5 rounded hover:bg-muted transition-colors",
                                      c.locked ? "text-primary" : "text-muted-foreground/60",
                                    )}
                                  >
                                    {c.locked ? <Pin className="h-3 w-3 fill-current" /> : <PinOff className="h-3 w-3" />}
                                  </button>
                                </div>
                                <Select
                                  value={c.substituteId ?? "__self"}
                                  onValueChange={(v) => handleCellEdit(row.teacherId, p, v === "__self" ? null : v)}
                                  disabled={c.locked}
                                >
                                  <SelectTrigger className={cn(
                                    "h-8 text-xs",
                                    c.fallback === "SELF STUDY" && "border-destructive text-destructive font-semibold",
                                    c.manual && "font-semibold",
                                    c.locked && "ring-1 ring-primary/40",
                                  )}>
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="__self">SELF STUDY</SelectItem>
                                    {c.substituteId && !subs.some((s) => s.id === c.substituteId) && (
                                      <SelectItem value={c.substituteId}>{c.substituteName} (current)</SelectItem>
                                    )}
                                    {subs.map((t) => (
                                      <SelectItem key={t.id} value={t.id}>{t.displayName}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </td>
                            );
                          })}
                          <td className="px-2 py-2 whitespace-nowrap">
                            <div className="flex gap-1 justify-center">
                              <Button
                                size="sm"
                                variant="ghost"
                                title="Auto-fill self-study cells in this row"
                                className="h-7 px-2 gap-1"
                                onClick={() => handleAutofillRow(row.teacherId)}
                              >
                                <Wand2 className="h-3 w-3" /> Fill
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                title="Clear this row to SELF STUDY"
                                className="h-7 px-2 gap-1 text-destructive hover:text-destructive"
                                onClick={() => handleClearRow(row.teacherId)}
                              >
                                <Eraser className="h-3 w-3" /> Clear
                              </Button>
                            </div>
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
    </AdminLayout>
  );
}


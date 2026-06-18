import {
  TEACHERS, Teacher, Day, isCoverableClass, formatClassLabel, classKey,
} from "./timetable";

export type AttendanceStatus =
  | "PRESENT" | "ABSENT" | "OD" | "LEAVE"
  | "1ST HALF OD" | "2ND HALF OD" | "LEAVE 1ST HALF" | "LEAVE 2ND HALF"
  | "PARTIAL";

export interface AttendanceEntry {
  teacherId: string;
  status: AttendanceStatus;
  customPeriods?: number[]; // for PARTIAL
}

export function absentPeriods(e: AttendanceEntry, periodCount: number): number[] {
  const all = Array.from({ length: periodCount }, (_, i) => i + 1);
  const first = all.filter((p) => p <= 4);
  const second = all.filter((p) => p >= 5);
  switch (e.status) {
    case "PRESENT": return [];
    case "ABSENT":
    case "OD":
    case "LEAVE": return all;
    case "1ST HALF OD":
    case "LEAVE 1ST HALF": return first;
    case "2ND HALF OD":
    case "LEAVE 2ND HALF": return second;
    case "PARTIAL": return (e.customPeriods ?? []).filter((p) => p <= periodCount);
  }
}

export const REASON_LABEL: Record<AttendanceStatus, string> = {
  PRESENT: "",
  ABSENT: "ABSENT",
  OD: "OD",
  LEAVE: "LEAVE",
  "1ST HALF OD": "1ST HF OD",
  "2ND HALF OD": "2ND HF OD",
  "LEAVE 1ST HALF": "LEAVE 1ST HF",
  "LEAVE 2ND HALF": "LEAVE 2ND HF",
  PARTIAL: "PARTIAL",
};

export interface ArrangementCell {
  classLabel: string;      // formatted, student-readable
  rawClass: string;        // original cell text
  substituteId: string | null;
  substituteName: string | null;
  manual?: boolean;
  locked?: boolean;        // when true, regenerate-keeping-locked preserves this cell
  fallback?: "SELF STUDY";
}

export interface ArrangementRow {
  teacherId: string;
  teacherName: string;     // formal name with honorific
  reason: string;          // displayed label
  cells: Record<number, ArrangementCell | null>; // null = teacher had no class that period
}

export interface ArrangementResult {
  date: string;            // YYYY-MM-DD
  day: Day;
  periodCount: number;
  rows: ArrangementRow[];
  conflicts: number;
  attendance: AttendanceEntry[];
}

interface Ctx {
  day: Day;
  periodCount: number;
  attendance: Map<string, AttendanceEntry>;
  absentSet: Map<string, Set<number>>;
  assignedPerPeriod: Map<number, Set<string>>;
  loadToday: Map<string, number>;
  totalLoad: Map<string, number>;
  suspended: Set<string>; // class keys like "XI A"
}

function isSuspendedCell(cell: string, suspended: Set<string>): boolean {
  if (!suspended.size) return false;
  const k = classKey(cell);
  return !!k && suspended.has(k);
}

function buildCtx(day: Day, periodCount: number, attendance: AttendanceEntry[], suspended: Set<string>): Ctx {
  const ctx: Ctx = {
    day, periodCount,
    attendance: new Map(attendance.map((a) => [a.teacherId, a])),
    absentSet: new Map(),
    assignedPerPeriod: new Map(),
    loadToday: new Map(),
    totalLoad: new Map(),
    suspended,
  };
  for (let p = 1; p <= periodCount; p++) ctx.assignedPerPeriod.set(p, new Set());
  TEACHERS.forEach((t) => {
    let total = 0;
    for (let p = 1; p <= periodCount; p++) {
      const c = t.schedule[day][p];
      if (isCoverableClass(c) && !isSuspendedCell(c, suspended)) total++;
    }
    ctx.totalLoad.set(t.id, total);
    ctx.loadToday.set(t.id, 0);
    const e = ctx.attendance.get(t.id);
    if (e) ctx.absentSet.set(t.id, new Set(absentPeriods(e, periodCount)));
    else ctx.absentSet.set(t.id, new Set());
  });
  return ctx;
}

function isOwnClassFree(ctx: Ctx, t: Teacher, p: number) {
  const c = t.schedule[ctx.day][p];
  if (!isCoverableClass(c)) return true;
  // Suspended class → teacher is effectively free for that period
  if (isSuspendedCell(c, ctx.suspended)) return true;
  return false;
}

function freeCandidates(ctx: Ctx, absentTeacherId: string, period: number, rawClass: string): Teacher[] {
  const out: Teacher[] = [];
  TEACHERS.forEach((t) => {
    if (t.id === absentTeacherId) return;
    if (ctx.absentSet.get(t.id)!.has(period)) return;
    if (!isOwnClassFree(ctx, t, period)) return;
    if (ctx.assignedPerPeriod.get(period)!.has(t.id)) return;
    out.push(t);
  });
  return out;
}

// Detects whether another non-absent teacher already has the SAME class label
// in the SAME period — meaning this is a shared/combined slot already covered.
function sharedSlotCovered(ctx: Ctx, absentTeacherId: string, period: number, rawClass: string): boolean {
  const norm = rawClass.replace(/\s+/g, " ").trim().toUpperCase();
  if (!norm) return false;
  return TEACHERS.some((t) => {
    if (t.id === absentTeacherId) return false;
    if (ctx.absentSet.get(t.id)!.has(period)) return false;
    const c = (t.schedule[ctx.day][period] || "").replace(/\s+/g, " ").trim().toUpperCase();
    if (!c) return false;
    return c === norm;
  });
}

export function generateArrangement(
  date: string,
  day: Day,
  periodCount: number,
  attendance: AttendanceEntry[],
  suspendedClasses: string[] = [],
): ArrangementResult {
  const suspended = new Set(suspendedClasses.map((s) => s.toUpperCase().trim()));
  const ctx = buildCtx(day, periodCount, attendance, suspended);

  interface Slot { teacherId: string; period: number; rawClass: string; }
  const slots: Slot[] = [];

  attendance.forEach((e) => {
    if (e.status === "PRESENT") return;
    const t = TEACHERS.find((x) => x.id === e.teacherId);
    if (!t) return;
    absentPeriods(e, periodCount).forEach((p) => {
      const raw = t.schedule[day][p];
      if (!isCoverableClass(raw)) return;
      // Suspended class → no coverage needed
      if (isSuspendedCell(raw, suspended)) return;
      if (sharedSlotCovered(ctx, t.id, p, raw)) return;
      slots.push({ teacherId: t.id, period: p, rawClass: raw });
    });
  });

  // Sort: most constrained first
  const freePool = new Map<number, number>();
  for (let p = 1; p <= periodCount; p++) {
    freePool.set(p, freeCandidates(ctx, "", p, "").length);
  }
  slots.sort((a, b) => (freePool.get(a.period)! - freePool.get(b.period)!) || (a.period - b.period));

  const rowMap = new Map<string, ArrangementRow>();
  const ensureRow = (teacherId: string): ArrangementRow => {
    let r = rowMap.get(teacherId);
    if (r) return r;
    const t = TEACHERS.find((x) => x.id === teacherId)!;
    const e = ctx.attendance.get(teacherId)!;
    const cells: Record<number, ArrangementCell | null> = {};
    for (let p = 1; p <= periodCount; p++) cells[p] = null;
    r = {
      teacherId, teacherName: t.formalName,
      reason: REASON_LABEL[e.status] || e.status,
      cells,
    };
    rowMap.set(teacherId, r);
    return r;
  };


  let conflicts = 0;
  for (const slot of slots) {
    const cands = freeCandidates(ctx, slot.teacherId, slot.period, slot.rawClass);
    const row = ensureRow(slot.teacherId);
    if (cands.length === 0) {
      row.cells[slot.period] = {
        classLabel: formatClassLabel(slot.rawClass),
        rawClass: slot.rawClass,
        substituteId: null,
        substituteName: "SELF STUDY",
        fallback: "SELF STUDY",
      };
      conflicts++;
      continue;
    }
    cands.sort((a, b) => {
      const la = ctx.loadToday.get(a.id)!, lb = ctx.loadToday.get(b.id)!;
      if (la !== lb) return la - lb;
      const ta = ctx.totalLoad.get(a.id)!, tb = ctx.totalLoad.get(b.id)!;
      if (ta !== tb) return ta - tb;
      return a.displayName.localeCompare(b.displayName);
    });
    const pick = cands[0];
    ctx.loadToday.set(pick.id, ctx.loadToday.get(pick.id)! + 1);
    ctx.assignedPerPeriod.get(slot.period)!.add(pick.id);
    row.cells[slot.period] = {
      classLabel: formatClassLabel(slot.rawClass),
      rawClass: slot.rawClass,
      substituteId: pick.id,
      substituteName: pick.displayName,
    };
  }

  const rows = Array.from(rowMap.values()).sort((a, b) => a.teacherName.localeCompare(b.teacherName));
  return { date, day, periodCount, rows, conflicts, attendance };
}

// Used by the manual edit panel. Returns teachers currently free for `period`
// given the *current* result (excluding whoever is assigned elsewhere in the row).
export function availableSubstitutes(
  result: ArrangementResult,
  rowTeacherId: string,
  period: number,
  suspendedClasses: string[] = [],
): Teacher[] {
  const suspended = new Set(suspendedClasses.map((s) => s.toUpperCase().trim()));
  const ctx = buildCtx(result.day, result.periodCount, result.attendance, suspended);
  result.rows.forEach((r) => {
    for (let p = 1; p <= result.periodCount; p++) {
      const c = r.cells[p];
      if (!c || !c.substituteId) continue;
      if (r.teacherId === rowTeacherId && p === period) continue;
      ctx.assignedPerPeriod.get(p)!.add(c.substituteId);
    }
  });
  return freeCandidates(ctx, rowTeacherId, period, "");
}

export function applyEdit(
  result: ArrangementResult,
  rowTeacherId: string,
  period: number,
  newSubId: string | null,
): ArrangementResult {
  const next: ArrangementResult = {
    ...result,
    rows: result.rows.map((r) => ({ ...r, cells: { ...r.cells } })),
  };
  const row = next.rows.find((r) => r.teacherId === rowTeacherId);
  if (!row) return next;
  const cell = row.cells[period];
  if (!cell) return next;
  if (!newSubId) {
    row.cells[period] = {
      ...cell, substituteId: null, substituteName: "SELF STUDY",
      fallback: "SELF STUDY", manual: true,
    };
  } else {
    const t = TEACHERS.find((x) => x.id === newSubId)!;
    row.cells[period] = {
      ...cell, substituteId: t.id, substituteName: t.displayName,
      fallback: undefined, manual: true,
    };
  }
  // recompute conflicts
  next.conflicts = next.rows.reduce(
    (n, r) => n + Object.values(r.cells).filter((c) => c && c.fallback === "SELF STUDY").length,
    0,
  );
  return next;
}

// Toggle the lock flag on a cell. Locked cells are preserved by regenerateKeepingLocked.
export function toggleLock(result: ArrangementResult, rowTeacherId: string, period: number): ArrangementResult {
  const next: ArrangementResult = {
    ...result,
    rows: result.rows.map((r) => ({ ...r, cells: { ...r.cells } })),
  };
  const row = next.rows.find((r) => r.teacherId === rowTeacherId);
  if (!row) return next;
  const cell = row.cells[period];
  if (!cell) return next;
  row.cells[period] = { ...cell, locked: !cell.locked };
  return next;
}

// Set every cell in a row back to SELF STUDY.
export function clearRow(result: ArrangementResult, rowTeacherId: string): ArrangementResult {
  const next: ArrangementResult = {
    ...result,
    rows: result.rows.map((r) => ({ ...r, cells: { ...r.cells } })),
  };
  const row = next.rows.find((r) => r.teacherId === rowTeacherId);
  if (!row) return next;
  for (let p = 1; p <= result.periodCount; p++) {
    const c = row.cells[p];
    if (!c || c.locked) continue;
    row.cells[p] = { ...c, substituteId: null, substituteName: "SELF STUDY", fallback: "SELF STUDY", manual: true };
  }
  next.conflicts = next.rows.reduce(
    (n, r) => n + Object.values(r.cells).filter((c) => c && c.fallback === "SELF STUDY").length, 0,
  );
  return next;
}

// Re-run the algorithm but preserve any cell marked locked or manual.
export function regenerateKeepingLocked(
  result: ArrangementResult,
  suspendedClasses: string[] = [],
): ArrangementResult {
  // Snapshot locked/manual cells per (rowTeacherId, period)
  const preserved = new Map<string, ArrangementCell>();
  result.rows.forEach((r) => {
    for (let p = 1; p <= result.periodCount; p++) {
      const c = r.cells[p];
      if (c && (c.locked || c.manual)) preserved.set(`${r.teacherId}:${p}`, c);
    }
  });
  const fresh = generateArrangement(result.date, result.day, result.periodCount, result.attendance, suspendedClasses);
  // Re-apply preserved cells on top.
  fresh.rows.forEach((r) => {
    for (let p = 1; p <= fresh.periodCount; p++) {
      const key = `${r.teacherId}:${p}`;
      const keep = preserved.get(key);
      if (keep) r.cells[p] = { ...keep };
    }
  });
  fresh.conflicts = fresh.rows.reduce(
    (n, r) => n + Object.values(r.cells).filter((c) => c && c.fallback === "SELF STUDY").length, 0,
  );
  return fresh;
}

// Fill only the self-study cells in a single row, leaving the rest untouched.
export function autofillRow(
  result: ArrangementResult,
  rowTeacherId: string,
  suspendedClasses: string[] = [],
): ArrangementResult {
  const next: ArrangementResult = {
    ...result,
    rows: result.rows.map((r) => ({ ...r, cells: { ...r.cells } })),
  };
  const row = next.rows.find((r) => r.teacherId === rowTeacherId);
  if (!row) return next;
  for (let p = 1; p <= result.periodCount; p++) {
    const c = row.cells[p];
    if (!c || c.locked) continue;
    if (c.substituteId) continue; // already covered
    const cands = availableSubstitutes(next, rowTeacherId, p, suspendedClasses);
    if (cands.length === 0) continue;
    // Pick lowest load today (count assignments in this result)
    const load = new Map<string, number>();
    next.rows.forEach((r2) => Object.values(r2.cells).forEach((cc) => {
      if (cc?.substituteId) load.set(cc.substituteId, (load.get(cc.substituteId) ?? 0) + 1);
    }));
    cands.sort((a, b) => (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0) || a.displayName.localeCompare(b.displayName));
    const pick = cands[0];
    row.cells[p] = { ...c, substituteId: pick.id, substituteName: pick.displayName, fallback: undefined, manual: true };
  }
  next.conflicts = next.rows.reduce(
    (n, r) => n + Object.values(r.cells).filter((c) => c && c.fallback === "SELF STUDY").length, 0,
  );
  return next;
}

// Returns top-N substitute teachers by today's count, for the load-summary chip row.
export function subLoadSummary(result: ArrangementResult, n = 5): { id: string; name: string; count: number }[] {
  const counts = new Map<string, { name: string; count: number }>();
  result.rows.forEach((r) => Object.values(r.cells).forEach((c) => {
    if (!c?.substituteId) return;
    const cur = counts.get(c.substituteId);
    if (cur) cur.count++;
    else counts.set(c.substituteId, { name: c.substituteName ?? "?", count: 1 });
  }));
  return Array.from(counts.entries())
    .map(([id, v]) => ({ id, ...v }))
    .sort((a, b) => b.count - a.count)
    .slice(0, n);
}

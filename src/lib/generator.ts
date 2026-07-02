import {
  TEACHERS, Teacher, Day, isCoverableClass, formatClassLabel, classKey,
  teacherCategory, canCoverCell,
  teacherSubject, cellSubject,
  withClassTeacherPrefix,
} from "./timetable";
import { getClassTeacher, getCoClassTeacher } from "./classTeachers";

export type AttendanceStatus =
  | "PRESENT" | "ABSENT" | "OD" | "LEAVE"
  | "1ST HALF OD" | "2ND HALF OD" | "LEAVE 1ST HALF" | "LEAVE 2ND HALF"
  | "PARTIAL";

export interface AttendanceEntry {
  teacherId: string;
  status: AttendanceStatus;
  customPeriods?: number[];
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
  classLabel: string;
  rawClass: string;
  substituteId: string | null;
  substituteName: string | null;
  manual?: boolean;
  fallback?: "SELF STUDY";
  overCap?: boolean;
  merged?: boolean;          // Layer 4 — this cell was resolved by section merge.
  coClassAnchor?: boolean;   // Layer 5 — filled by the room's Co-Class Teacher.
}

export interface ArrangementRow {
  teacherId: string;
  teacherName: string;
  reason: string;
  cells: Record<number, ArrangementCell | null>;
}

export interface ArrangementResult {
  date: string;
  day: Day;
  periodCount: number;
  rows: ArrangementRow[];
  conflicts: number;
  overCapCount: number;
  rulesUsed?: { weeklyCap: number };
  rows_meta?: undefined;
  attendance: AttendanceEntry[];
  weeklyCountsBefore: Record<string, number>;
  weeklyCountsAfter: Record<string, number>;
  todayAssignments: Record<string, number>;
}

interface Ctx {
  day: Day;
  periodCount: number;
  attendance: Map<string, AttendanceEntry>;
  absentSet: Map<string, Set<number>>;
  assignedPerPeriod: Map<number, Set<string>>;
  assignedPeriods: Map<string, Set<number>>; // teacherId -> set of periods covered today
  loadToday: Map<string, number>;
  weekly: Map<string, number>;               // teacher weekly count incl. picks made this run
  totalLoad: Map<string, number>;
  suspended: Set<string>;
  // Per-absent-teacher coverage memory: absentId -> set of substitute ids that already covered them today.
  coveredFor: Map<string, Set<string>>;
  // Teachers who are on a half-day leave today (used for the half-day-return bonus).
  halfDayLeave: Set<string>;
}

function isSuspendedCell(cell: string, suspended: Set<string>): boolean {
  if (!suspended.size) return false;
  const k = classKey(cell);
  return !!k && suspended.has(k);
}

function buildCtx(
  day: Day,
  periodCount: number,
  attendance: AttendanceEntry[],
  suspended: Set<string>,
  weeklyCounts: Map<string, number>,
): Ctx {
  const halfDay = new Set<string>();
  attendance.forEach((a) => {
    if (a.status === "1ST HALF OD" || a.status === "2ND HALF OD"
      || a.status === "LEAVE 1ST HALF" || a.status === "LEAVE 2ND HALF") {
      halfDay.add(a.teacherId);
    }
  });
  const ctx: Ctx = {
    day, periodCount,
    attendance: new Map(attendance.map((a) => [a.teacherId, a])),
    absentSet: new Map(),
    assignedPerPeriod: new Map(),
    assignedPeriods: new Map(),
    loadToday: new Map(),
    weekly: new Map(weeklyCounts),
    totalLoad: new Map(),
    suspended,
    coveredFor: new Map(),
    halfDayLeave: halfDay,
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
    ctx.assignedPeriods.set(t.id, new Set());
    if (!ctx.weekly.has(t.id)) ctx.weekly.set(t.id, 0);
    const e = ctx.attendance.get(t.id);
    if (e) ctx.absentSet.set(t.id, new Set(absentPeriods(e, periodCount)));
    else ctx.absentSet.set(t.id, new Set());
  });
  return ctx;
}

function isOwnClassFree(ctx: Ctx, t: Teacher, p: number) {
  const c = t.schedule[ctx.day][p];
  if (!isCoverableClass(c)) return true;
  if (isSuspendedCell(c, ctx.suspended)) return true;
  return false;
}

// Layer 2 filter — Lunch & Corridor duty protection.
// P5 free-natively = strictly reserved for lunch supervision.
// P4 free AND P5 also free = corridor duty block, not eligible for P4.
// P4 free but P5 has a native class = P4 is fair game.
function checkDutyBlock(ctx: Ctx, t: Teacher, period: number): boolean {
  if (period !== 4 && period !== 5) return true;
  const p4 = t.schedule[ctx.day][4] || "";
  const p5 = t.schedule[ctx.day][5] || "";
  const p4Free = !isCoverableClass(p4) || isSuspendedCell(p4, ctx.suspended);
  const p5Free = !isCoverableClass(p5) || isSuspendedCell(p5, ctx.suspended);
  if (period === 5 && p5Free) return false;
  if (period === 4 && p4Free && p5Free) return false;
  return true;
}

// Layer 3 filter — Fatigue circuit-breaker.
// Never allow a 3rd back-to-back arrangement period.
function checkConsecutive(ctx: Ctx, t: Teacher, period: number): boolean {
  const periods = ctx.assignedPeriods.get(t.id)!;
  if (period >= 3 && periods.has(period - 1) && periods.has(period - 2)) return false;
  if (period >= 2 && periods.has(period - 1) && periods.has(period + 1)) return false;
  return true;
}

// Free + eligible for the given class cell.
function freeCandidates(
  ctx: Ctx,
  absentTeacherId: string,
  period: number,
  rawClass: string,
): Teacher[] {
  const out: Teacher[] = [];
  TEACHERS.forEach((t) => {
    if (t.id === absentTeacherId) return;
    if (ctx.absentSet.get(t.id)!.has(period)) return;   // half-day / leave windows
    if (!isOwnClassFree(ctx, t, period)) return;         // native class in progress
    if (ctx.assignedPerPeriod.get(period)!.has(t.id)) return;
    if (rawClass && !canCoverCell(teacherCategory(t), rawClass)) return; // TGT vs XI/XII
    if ((ctx.weekly.get(t.id) ?? 0) >= 36) return;       // Layer 2 weekly cap
    if (!checkDutyBlock(ctx, t, period)) return;         // lunch / corridor
    if (!checkConsecutive(ctx, t, period)) return;       // fatigue
    out.push(t);
  });
  return out;
}

// Find a teacher who is natively teaching the same grade (different section)
// during the same period. Used by Layer 4 to merge sections.
function findMergePartner(
  ctx: Ctx,
  period: number,
  rawClass: string,
): { teacher: Teacher; partnerKey: string } | null {
  const orphanKey = classKey(rawClass);
  if (!orphanKey) return null;
  const [grade, section] = orphanKey.split(" ");
  for (const t of TEACHERS) {
    if (ctx.absentSet.get(t.id)!.has(period)) continue;
    if (ctx.assignedPerPeriod.get(period)!.has(t.id)) continue;
    const nativeCell = t.schedule[ctx.day][period] || "";
    const nativeKey = classKey(nativeCell);
    if (!nativeKey) continue;
    if (isSuspendedCell(nativeCell, ctx.suspended)) continue;
    const [nGrade, nSection] = nativeKey.split(" ");
    if (nGrade !== grade) continue;      // never cross grades
    if (nSection === section) continue;  // same section — nothing to merge
    return { teacher: t, partnerKey: nativeKey };
  }
  return null;
}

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

// Score lower = better. Fairness-first with continuity / subject / half-day bonuses.
function scoreCandidate(
  ctx: Ctx,
  t: Teacher,
  period: number,
  absentTeacherId: string,
  rawClass: string,
): number {
  const weekly = ctx.weekly.get(t.id) ?? 0;
  const today = ctx.loadToday.get(t.id) ?? 0;
  const periods = ctx.assignedPeriods.get(t.id)!;
  const adjacent = periods.has(period - 1) || periods.has(period + 1) ? 1 : 0;
  const continuity = ctx.coveredFor.get(absentTeacherId)?.has(t.id) ? 1 : 0;
  const cSub = cellSubject(rawClass);
  const tSub = teacherSubject(t);
  const subjectMatch = cSub && tSub && cSub === tSub ? 1 : 0;
  const halfDayReturn = ctx.halfDayLeave.has(t.id) ? 1 : 0;
  return (
    weekly * 1000 +
    today * 50 +
    adjacent * 5 -
    continuity * 8 -
    subjectMatch * 6 -
    halfDayReturn * 4
  );
}

function pickBest(
  ctx: Ctx,
  cands: Teacher[],
  period: number,
  absentTeacherId: string,
  rawClass: string,
): Teacher {
  return cands
    .map((t) => ({ t, s: scoreCandidate(ctx, t, period, absentTeacherId, rawClass) }))
    .sort((a, b) => a.s - b.s || a.t.displayName.localeCompare(b.t.displayName))[0].t;
}

export function generateArrangement(
  date: string,
  day: Day,
  periodCount: number,
  attendance: AttendanceEntry[],
  suspendedClasses: string[] = [],
  weeklyCounts: Map<string, number> = new Map(),
): ArrangementResult {
  const suspended = new Set(suspendedClasses.map((s) => s.toUpperCase().trim()));
  const ctx = buildCtx(day, periodCount, attendance, suspended, weeklyCounts);
  const weeklyBeforeSnapshot: Record<string, number> = {};
  ctx.weekly.forEach((v, k) => { if (v > 0) weeklyBeforeSnapshot[k] = v; });

  interface Slot { teacherId: string; period: number; rawClass: string; }
  const slots: Slot[] = [];

  attendance.forEach((e) => {
    if (e.status === "PRESENT") return;
    const t = TEACHERS.find((x) => x.id === e.teacherId);
    if (!t) return;
    absentPeriods(e, periodCount).forEach((p) => {
      const raw = t.schedule[day][p];
      if (!isCoverableClass(raw)) return;
      if (isSuspendedCell(raw, suspended)) return;
      if (sharedSlotCovered(ctx, t.id, p, raw)) return;
      slots.push({ teacherId: t.id, period: p, rawClass: raw });
    });
  });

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

  // Layer 5 accountability helper — is this absent teacher the primary Class
  // Teacher for the room they were supposed to be in?
  const cellLabel = (raw: string, absentId: string): string => {
    const base = formatClassLabel(raw);
    const key = classKey(raw);
    const primary = getClassTeacher(key);
    const isPrimary = !!primary && primary.id === absentId;
    return withClassTeacherPrefix(base, isPrimary);
  };

  // Layer 3 — Pre-scan multi-period blocks: (PRAC), LAB, or the same class
  // running back-to-back for the same absent teacher. If a single free +
  // eligible teacher can cover the whole block, assign them to every period
  // atomically so students see one substitute instead of a rotating carousel.
  const consumed = new Set<string>();
  const key = (s: Slot) => `${s.teacherId}|${s.period}`;
  const byTeacher = new Map<string, Slot[]>();
  slots.forEach((s) => {
    if (!byTeacher.has(s.teacherId)) byTeacher.set(s.teacherId, []);
    byTeacher.get(s.teacherId)!.push(s);
  });

  let conflicts = 0;
  const overCapCount = 0;
  const norm = (s: string) => s.replace(/\s+/g, " ").trim().toUpperCase();

  byTeacher.forEach((teacherSlots, absentId) => {
    teacherSlots.sort((a, b) => a.period - b.period);
    let i = 0;
    while (i < teacherSlots.length) {
      const start = teacherSlots[i];
      const isPracLab = /(\(PRAC\)|\bPRAC\b|\bLAB\b)/i.test(start.rawClass);
      let end = i;
      while (
        end + 1 < teacherSlots.length &&
        teacherSlots[end + 1].period === teacherSlots[end].period + 1 &&
        norm(teacherSlots[end + 1].rawClass) === norm(start.rawClass)
      ) end++;
      const block = teacherSlots.slice(i, end + 1);
      i = end + 1;
      if (block.length < 2 && !isPracLab) continue; // single-period → handled below

      // Candidates free & eligible for every period in the block.
      const pool = freeCandidates(ctx, absentId, block[0].period, block[0].rawClass)
        .filter((t) => block.every((s) => freeCandidates(ctx, absentId, s.period, s.rawClass).some((c) => c.id === t.id)));
      if (pool.length === 0) continue; // fall through to per-period logic

      const pick = pickBest(ctx, pool, block[0].period, absentId, block[0].rawClass);
      const row = ensureRow(absentId);
      block.forEach((s) => {
        ctx.loadToday.set(pick.id, (ctx.loadToday.get(pick.id) ?? 0) + 1);
        ctx.weekly.set(pick.id, (ctx.weekly.get(pick.id) ?? 0) + 1);
        ctx.assignedPerPeriod.get(s.period)!.add(pick.id);
        ctx.assignedPeriods.get(pick.id)!.add(s.period);
        if (!ctx.coveredFor.has(absentId)) ctx.coveredFor.set(absentId, new Set());
        ctx.coveredFor.get(absentId)!.add(pick.id);
        row.cells[s.period] = {
          classLabel: cellLabel(s.rawClass, absentId),
          rawClass: s.rawClass,
          substituteId: pick.id,
          substituteName: pick.displayName,
        };
        consumed.add(key(s));
      });
    }
  });

  // Remaining single-period slots: hardest first (fewest candidates).
  const remaining = slots.filter((s) => !consumed.has(key(s)));
  remaining.sort((a, b) => {
    const ca = freeCandidates(ctx, a.teacherId, a.period, a.rawClass).length;
    const cb = freeCandidates(ctx, b.teacherId, b.period, b.rawClass).length;
    return ca - cb || a.period - b.period;
  });

  for (const slot of remaining) {
    const row = ensureRow(slot.teacherId);
    const label = cellLabel(slot.rawClass, slot.teacherId);

    // Layer 5 — Co-Class Teacher absolute priority for P7 / P8.
    if (slot.period >= 7) {
      const co = getCoClassTeacher(classKey(slot.rawClass));
      if (co && co.id !== slot.teacherId) {
        const eligibleForCo = freeCandidates(ctx, slot.teacherId, slot.period, slot.rawClass)
          .some((t) => t.id === co.id);
        if (eligibleForCo) {
          ctx.loadToday.set(co.id, (ctx.loadToday.get(co.id) ?? 0) + 1);
          ctx.weekly.set(co.id, (ctx.weekly.get(co.id) ?? 0) + 1);
          ctx.assignedPerPeriod.get(slot.period)!.add(co.id);
          ctx.assignedPeriods.get(co.id)!.add(slot.period);
          if (!ctx.coveredFor.has(slot.teacherId)) ctx.coveredFor.set(slot.teacherId, new Set());
          ctx.coveredFor.get(slot.teacherId)!.add(co.id);
          row.cells[slot.period] = {
            classLabel: label,
            rawClass: slot.rawClass,
            substituteId: co.id,
            substituteName: co.displayName,
            coClassAnchor: true,
          };
          continue;
        }
      }
    }

    const eligible = freeCandidates(ctx, slot.teacherId, slot.period, slot.rawClass);

    if (eligible.length === 0) {
      // Layer 4 — Emergency section merge before self-study.
      const partner = findMergePartner(ctx, slot.period, slot.rawClass);
      if (partner) {
        const orphanKey = classKey(slot.rawClass);
        const [grade, section] = (orphanKey ?? "").split(" ");
        const [, partnerSection] = partner.partnerKey.split(" ");
        const mergedLabel = grade && section && partnerSection
          ? `${grade} ${partnerSection}+${section}`
          : label;
        row.cells[slot.period] = {
          classLabel: withClassTeacherPrefix(
            mergedLabel,
            (getClassTeacher(orphanKey)?.id ?? "") === slot.teacherId,
          ),
          rawClass: slot.rawClass,
          substituteId: partner.teacher.id,
          substituteName: partner.teacher.displayName,
          merged: true,
        };
        // Note: we do NOT increment ctx counters — the partner is already
        // teaching natively; the merge just expands their room.
        continue;
      }

      row.cells[slot.period] = {
        classLabel: label,
        rawClass: slot.rawClass,
        substituteId: null,
        substituteName: "SELF STUDY",
        fallback: "SELF STUDY",
      };
      conflicts++;
      continue;
    }

    const pick: Teacher = pickBest(ctx, eligible, slot.period, slot.teacherId, slot.rawClass);

    ctx.loadToday.set(pick.id, (ctx.loadToday.get(pick.id) ?? 0) + 1);
    ctx.weekly.set(pick.id, (ctx.weekly.get(pick.id) ?? 0) + 1);
    ctx.assignedPerPeriod.get(slot.period)!.add(pick.id);
    ctx.assignedPeriods.get(pick.id)!.add(slot.period);
    if (!ctx.coveredFor.has(slot.teacherId)) ctx.coveredFor.set(slot.teacherId, new Set());
    ctx.coveredFor.get(slot.teacherId)!.add(pick.id);

    row.cells[slot.period] = {
      classLabel: label,
      rawClass: slot.rawClass,
      substituteId: pick.id,
      substituteName: pick.displayName,
    };
  }

  const rows = Array.from(rowMap.values()).sort((a, b) => a.teacherName.localeCompare(b.teacherName));

  const todayAssignments: Record<string, number> = {};
  ctx.loadToday.forEach((v, k) => { if (v > 0) todayAssignments[k] = v; });
  const weeklyAfter: Record<string, number> = {};
  ctx.weekly.forEach((v, k) => { if (v > 0) weeklyAfter[k] = v; });

  return {
    date, day, periodCount, rows, conflicts, overCapCount, attendance,
    weeklyCountsBefore: weeklyBeforeSnapshot,
    weeklyCountsAfter: weeklyAfter,
    todayAssignments,
  };
}

export function availableSubstitutes(
  result: ArrangementResult,
  rowTeacherId: string,
  period: number,
  suspendedClasses: string[] = [],
  weeklyCounts: Map<string, number> = new Map(),
): Teacher[] {
  const suspended = new Set(suspendedClasses.map((s) => s.toUpperCase().trim()));
  const ctx = buildCtx(result.day, result.periodCount, result.attendance, suspended, weeklyCounts);
  result.rows.forEach((r) => {
    for (let p = 1; p <= result.periodCount; p++) {
      const c = r.cells[p];
      if (!c || !c.substituteId) continue;
      if (r.teacherId === rowTeacherId && p === period) continue;
      ctx.assignedPerPeriod.get(p)!.add(c.substituteId);
    }
  });
  // Find the row's raw class for this period to enforce eligibility.
  const row = result.rows.find((r) => r.teacherId === rowTeacherId);
  const raw = row?.cells[period]?.rawClass ?? "";
  return freeCandidates(ctx, rowTeacherId, period, raw);
}

function recomputeConflicts(r: ArrangementResult): number {
  return r.rows.reduce(
    (n, row) => n + Object.values(row.cells).filter((c) => c && c.fallback === "SELF STUDY").length,
    0,
  );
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
      fallback: "SELF STUDY", manual: true, overCap: undefined,
    };
  } else {
    const t = TEACHERS.find((x) => x.id === newSubId)!;
    row.cells[period] = {
      ...cell, substituteId: t.id, substituteName: t.displayName,
      fallback: undefined, manual: true, overCap: undefined,
    };
  }
  next.conflicts = recomputeConflicts(next);
  // Recompute today's assignments map.
  const today: Record<string, number> = {};
  next.rows.forEach((r) => {
    Object.values(r.cells).forEach((c) => {
      if (c?.substituteId) today[c.substituteId] = (today[c.substituteId] ?? 0) + 1;
    });
  });
  next.todayAssignments = today;
  return next;
}

// Override only the displayed substitute name for a single cell.
export function renameCellSubstitute(
  result: ArrangementResult,
  rowTeacherId: string,
  period: number,
  newName: string,
): ArrangementResult {
  const next: ArrangementResult = {
    ...result,
    rows: result.rows.map((r) => ({ ...r, cells: { ...r.cells } })),
  };
  const row = next.rows.find((r) => r.teacherId === rowTeacherId);
  if (!row) return next;
  const cell = row.cells[period];
  if (!cell) return next;
  const trimmed = (newName || "").trim();
  if (!trimmed) return next;
  row.cells[period] = { ...cell, substituteName: trimmed, manual: true };
  return next;
}

import {
  TEACHERS, Teacher, Day, isCoverableClass, formatClassLabel, classKey,
  teacherCategory, canCoverCell,
  teacherSubject, cellSubject,
  isSaturdayCcaSlot, isInSatCcaPool, isBareCcaSlot, teacherHomeClass,
  isAccessibilityTeacher, isGroundFloorCell,
} from "./timetable";

// Label a slot's class. For bare "CLA" on Sat P7/P8 (which has no class in the
// source data), fall back to the absent teacher's inferred home class so the
// sheet reads e.g. "X B (CCA)" instead of a bare "CLA".
function labelForSlot(rawClass: string, absentTeacherId: string, day: Day, period: number): string {
  if (isBareCcaSlot(day, period, rawClass)) {
    const t = TEACHERS.find((x) => x.id === absentTeacherId);
    const home = t ? teacherHomeClass(t) : null;
    if (home) return `${home} (CCA)`;
    return "CCA";
  }
  return formatClassLabel(rawClass);
}

export type AttendanceStatus =
  | "PRESENT" | "ABSENT" | "OD" | "LEAVE"
  | "1ST HALF OD" | "2ND HALF OD" | "LEAVE 1ST HALF" | "LEAVE 2ND HALF"
  | "SHORT LEAVE" | "PARTIAL";

export interface AttendanceEntry {
  teacherId: string;
  status: AttendanceStatus;
  customPeriods?: number[];
}

export const WEEKLY_CAP = 36;

// Lunch BREAK is between P4 and P5 — P4/P5 themselves are normal teaching periods.
// We pick a small roster of free teachers as Lunch Duty during that break.
export const LUNCH_DUTY_COUNT = 5;

export interface MonthlyTestEntry {
  id: string;
  className: string;
  invigilatorId?: string;
  invigilatorName: string;
  note?: string;
}

/**
 * Strict duty exclusion — a teacher the Vice Principal does NOT want to receive 
 * any substitution duty. This is NOT attendance: the teacher is present and teaches
 * their own classes as usual, they are simply excluded from being picked as a
 * substitute (and from lunch duty) for the listed periods.
 *
 * `periods` empty  => excluded for the WHOLE day.
 * `periods` [1,2,3] => excluded only in those periods.
 */
export interface SubstitutionExemption {
  teacherId: string;
  periods: number[];
  note?: string;
}

export interface GeneratorOptions {
  suspendedClasses?: string[];
  weeklyCounts?: Map<string, number>;   // teacher_id -> periods this week (before today)
  overCapOverride?: boolean;            // when true, allow sub past 36
  autoMerge?: boolean;                  // section merging on/off
  exemptions?: SubstitutionExemption[]; // teachers blocked from substitution duty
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
    case "SHORT LEAVE":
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
  "SHORT LEAVE": "SHORT LEAVE",
  PARTIAL: "PARTIAL",
};

// PRAC/LAB/FULL tag detection on a raw cell.
function hasPracTag(cell: string): boolean {
  const t = (cell || "").toUpperCase();
  return /\b(PRAC|LAB|FULL)\b/.test(t);
}

export interface ArrangementCell {
  classLabel: string;
  rawClass: string;
  substituteId: string | null;
  substituteName: string | null;
  manual?: boolean;
  fallback?: "SELF STUDY" | "VACANT";
  cla?: boolean;
  merged?: string[]; // e.g. ["IX A", "IX B"]
  monthlyTest?: { className: string; invigilator: string };
  overCap?: boolean;
}

export interface ArrangementRow {
  teacherId: string;
  teacherName: string;
  reason: string;
  cells: Record<number, ArrangementCell | null>;
  monthlyTest?: { className: string; invigilator: string };
}

export interface LunchDutyPick {
  teacherId: string;
  teacherName: string;
}

export interface ArrangementResult {
  date: string;
  day: Day;
  periodCount: number;
  rows: ArrangementRow[];
  conflicts: number;      // VACANT / self-study
  overCapCount: number;
  lunchProtection: boolean; // kept for back-compat; always false now
  monthlyTest: boolean;     // legacy: back-compat alias for monthlyTestEnabled
  monthlyTestEnabled: boolean;
  monthlyTests: MonthlyTestEntry[];
  lunchDuty: LunchDutyPick[];
  attendance: AttendanceEntry[];
  exemptions: SubstitutionExemption[];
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
  assignedPeriods: Map<string, Set<number>>;
  loadToday: Map<string, number>;
  weekly: Map<string, number>;
  totalLoad: Map<string, number>;
  suspended: Set<string>;
  coveredFor: Map<string, Set<string>>;
  halfDayLeave: Set<string>;
  opts: Required<Pick<GeneratorOptions, "overCapOverride" | "autoMerge">>;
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
  opts: Ctx["opts"],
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
    opts,
  };
  for (let p = 1; p <= periodCount; p++) ctx.assignedPerPeriod.set(p, new Set());
  TEACHERS.forEach((t) => {
    let total = 0;
    for (let p = 1; p <= periodCount; p++) {
      const c = t.schedule[day][p];
      if ((isCoverableClass(c) || isBareCcaSlot(day, p, c)) && !isSuspendedCell(c, suspended)) total++;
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
  if (isBareCcaSlot(ctx.day, p, c)) return false; // Sat P7/P8 CCA = own duty, not free
  if (!isCoverableClass(c)) return true;
  if (isSuspendedCell(c, ctx.suspended)) return true;
  return false;
}

function isLunchBlocked(_ctx: Ctx, _period: number): boolean {
  // Lunch is BETWEEN P4 and P5 — not a period itself. Never block a period.
  return false;
}

function overCap(ctx: Ctx, teacherId: string): boolean {
  return (ctx.weekly.get(teacherId) ?? 0) >= WEEKLY_CAP;
}

function freeCandidates(
  ctx: Ctx,
  absentTeacherId: string,
  period: number,
  rawClass: string,
  exemptions?: SubstitutionExemption[],
): Teacher[] {
  const out: Teacher[] = [];
  TEACHERS.forEach((t) => {
    if (t.id === absentTeacherId) return;
    if (ctx.absentSet.get(t.id)!.has(period)) return;
    if (!isOwnClassFree(ctx, t, period)) return;
    if (ctx.assignedPerPeriod.get(period)!.has(t.id)) return;
    if (rawClass && !canCoverCell(teacherCategory(t), rawClass)) return;
    if (overCap(ctx, t.id) && !ctx.opts.overCapOverride) return;

    // Check for explicit vice-principal strict duty exclusions
    if (exemptions) {
      const ex = exemptions.find((e) => e.teacherId === t.id);
      if (ex) {
        // periods empty means whole day exclusion
        if (ex.periods.length === 0 || ex.periods.includes(period)) return;
      }
    }

    out.push(t);
  });
  return out;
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

// Vijay ↔ Anjali pair rule applies ONLY to Saturday P7/P8 XI C practical.
// If one is absent and the other is present, the present teacher is surfaced
// as the substitute on the sheet (they are already teaching that practical).
// Does NOT apply anywhere else — no generic co-teaching shortcut.
function isXICSatPracSlot(day: Day, period: number, rawClass: string): boolean {
  if (day !== "SAT") return false;
  if (period !== 7 && period !== 8) return false;
  const norm = (rawClass || "").replace(/\s+/g, " ").trim().toUpperCase();
  return norm === "XI C (PR)";
}

function findPairTeacher(ctx: Ctx, absentTeacherId: string, period: number, rawClass: string): Teacher | null {
  if (!isXICSatPracSlot(ctx.day, period, rawClass)) return null;
  const norm = rawClass.replace(/\s+/g, " ").trim().toUpperCase();
  const candidates = TEACHERS.filter((t) => {
    if (t.id === absentTeacherId) return false;
    if (ctx.absentSet.get(t.id)!.has(period)) return false;
    if (ctx.assignedPerPeriod.get(period)!.has(t.id)) return false;
    const c = (t.schedule[ctx.day][period] || "").replace(/\s+/g, " ").trim().toUpperCase();
    return c === norm;
  });
  if (!candidates.length) return null;
  candidates.sort((a, b) => (ctx.weekly.get(a.id) ?? 0) - (ctx.weekly.get(b.id) ?? 0));
  return candidates[0];
}

// Godmode scoring: lower = better.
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
  const nearCap = weekly >= WEEKLY_CAP - 3 ? 1 : 0;
  // Soft bias: on Saturday P7/P8 CCA slots, prefer the teacher-feedback pool.
  // Big negative weight so pool members outrank non-pool peers, but doesn't
  // override cap/fairness enough to break the system when pool is unavailable.
  const satCcaPref = isSaturdayCcaSlot(ctx.day, period, rawClass) && isInSatCcaPool(t) ? 1 : 0;
  // Accessibility: MS. BHARTI PANDEY (leg disability) — strongly prefer
  // Ground Floor classrooms whenever she is a candidate. Soft bias only;
  // upper floors still allowed if no ground floor option exists.
  const accessibilityPenalty =
    isAccessibilityTeacher(t) && !isGroundFloorCell(rawClass) ? 1 : 0;
  return (
    weekly * 100 +           // fairness across the week (primary)
    today * 40 +             // spread today's load
    nearCap * 500 +          // strongly avoid pushing anyone toward the cap
    adjacent * 5 -           // small penalty for adjacent to avoid burnout
    continuity * 40 -        // prefer same sub for same absent teacher
    subjectMatch * 60 -      // prefer subject match (especially for senior)
    halfDayReturn * 20 -     // prefer half-day returning teacher for their free half
    satCcaPref * 250 +       // Sat P7/P8 CCA: prefer teacher-feedback pool
    accessibilityPenalty * 400 // Bharti Pandey: avoid upper floor when possible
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

// Group consecutive PRAC/FULL slots for the same absent teacher so the same
// substitute is assigned across the run.
interface Slot { teacherId: string; period: number; rawClass: string; prac: boolean; groupKey?: string; }
function buildSlotGroups(slots: Slot[]): Slot[][] {
  // Sort by teacher then period
  const byTeacher = new Map<string, Slot[]>();
  slots.forEach((s) => {
    if (!byTeacher.has(s.teacherId)) byTeacher.set(s.teacherId, []);
    byTeacher.get(s.teacherId)!.push(s);
  });
  const groups: Slot[][] = [];
  byTeacher.forEach((list) => {
    list.sort((a, b) => a.period - b.period);
    let cur: Slot[] = [];
    for (const s of list) {
      if (
        cur.length &&
        s.prac &&
        cur[cur.length - 1].prac &&
        s.period === cur[cur.length - 1].period + 1 &&
        s.rawClass.replace(/\s+/g, " ").toUpperCase() === cur[cur.length - 1].rawClass.replace(/\s+/g, " ").toUpperCase()
      ) {
        cur.push(s);
      } else {
        if (cur.length) groups.push(cur);
        cur = [s];
      }
    }
    if (cur.length) groups.push(cur);
  });
  return groups;
}

export function generateArrangement(
  date: string,
  day: Day,
  periodCount: number,
  attendance: AttendanceEntry[],
  suspendedOrOpts: string[] | GeneratorOptions = [],
  legacyWeeklyCounts: Map<string, number> = new Map(),
): ArrangementResult {
  // Back-compat: old signature was (..., suspendedClasses[], weeklyCounts)
  const opts: GeneratorOptions = Array.isArray(suspendedOrOpts)
    ? { suspendedClasses: suspendedOrOpts, weeklyCounts: legacyWeeklyCounts }
    : suspendedOrOpts;
  const suspended = new Set((opts.suspendedClasses ?? []).map((s) => s.toUpperCase().trim()));
  const weeklyCounts = opts.weeklyCounts ?? new Map();
  const ctx = buildCtx(day, periodCount, attendance, suspended, weeklyCounts, {
    overCapOverride: opts.overCapOverride ?? false,
    autoMerge: opts.autoMerge ?? true,
  });
  const weeklyBeforeSnapshot: Record<string, number> = {};
  ctx.weekly.forEach((v, k) => { if (v > 0) weeklyBeforeSnapshot[k] = v; });

  const slots: Slot[] = [];

  attendance.forEach((e) => {
    if (e.status === "PRESENT") return;
    const t = TEACHERS.find((x) => x.id === e.teacherId);
    if (!t) return;
    absentPeriods(e, periodCount).forEach((p) => {
      const raw = t.schedule[day][p];
      const coverable = isCoverableClass(raw) || isBareCcaSlot(day, p, raw);
      if (!coverable) return;
      if (isSuspendedCell(raw, suspended)) return;
      slots.push({ teacherId: t.id, period: p, rawClass: raw, prac: hasPracTag(raw) });
    });
  });

  // Dedupe co-taught slots: if multiple absent teachers share the exact same
  // specific class in the same period (e.g. Vijay + Anjali both on
  // "XI C (PR)" P7/P8), only ONE substitute is needed. Bare CLA is different:
  // it represents each teacher's own CCA class, so those slots must stay unique
  // even though the raw timetable text is identical.
  {
    const seen = new Map<string, Slot>();
    for (const s of slots) {
      const normalizedClass = s.rawClass.replace(/\s+/g, " ").trim().toUpperCase();
      const key = isBareCcaSlot(day, s.period, s.rawClass)
        ? `${s.period}|BARE-CLA|${s.teacherId}`
        : `${s.period}|${normalizedClass}`;
      const existing = seen.get(key);
      if (!existing) { seen.set(key, s); continue; }
      // Prefer the teacher whose name sorts first for deterministic ownership.
      const a = TEACHERS.find((x) => x.id === existing.teacherId)!;
      const b = TEACHERS.find((x) => x.id === s.teacherId)!;
      if (b.formalName.localeCompare(a.formalName) < 0) seen.set(key, s);
    }
    slots.length = 0;
    slots.push(...seen.values());
  }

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

  // Group PRAC/FULL runs so the same sub takes the whole block.
  const groups = buildSlotGroups(slots);
  // Sort groups by difficulty (hardest first)
  groups.sort((a, b) => {
    const ca = freeCandidates(ctx, a[0].teacherId, a[0].period, a[0].rawClass, opts.exemptions).length;
    const cb = freeCandidates(ctx, b[0].teacherId, b[0].period, b[0].rawClass, opts.exemptions).length;
    return ca - cb || a[0].period - b[0].period;
  });

  for (const group of groups) {
    const first = group[0];
    const row = ensureRow(first.teacherId);

    // Pair-teacher shortcut: if every slot in this group has a present pair
    // teacher (same exact cell, same period), assign the pair as the sub
    // across the whole group. They are already teaching this class, so we do
    // NOT increment their weekly load — just surface them on the sheet.
    let pair: Teacher | null = null;
    for (const s of group) {
      const p = findPairTeacher(ctx, s.teacherId, s.period, s.rawClass);
      if (!p) { pair = null; break; }
      if (pair && p.id !== pair.id) { pair = null; break; }
      pair = p;
    }
    if (pair) {
      for (const s of group) {
        ctx.assignedPerPeriod.get(s.period)!.add(pair.id);
        ctx.assignedPeriods.get(pair.id)!.add(s.period);
        if (!ctx.coveredFor.has(s.teacherId)) ctx.coveredFor.set(s.teacherId, new Set());
        ctx.coveredFor.get(s.teacherId)!.add(pair.id);
        row.cells[s.period] = {
          classLabel: labelForSlot(s.rawClass, s.teacherId, ctx.day, s.period),
          rawClass: s.rawClass,
          substituteId: pair.id,
          substituteName: pair.displayName,
        };
      }
      continue;
    }

    // Candidates eligible for EVERY period in the group.
    let commonCands: Teacher[] | null = null;
    for (const s of group) {
      const c = freeCandidates(ctx, s.teacherId, s.period, s.rawClass, opts.exemptions);
      commonCands = commonCands === null ? c : commonCands.filter((t) => c.some((x) => x.id === t.id));
      if (!commonCands.length) break;
    }

    if (!commonCands || commonCands.length === 0) {
      // fall back to per-period assignment
      for (const s of group) {
        const eligible = freeCandidates(ctx, s.teacherId, s.period, s.rawClass, opts.exemptions);
        if (eligible.length === 0) {
          row.cells[s.period] = {
            classLabel: labelForSlot(s.rawClass, s.teacherId, ctx.day, s.period),
            rawClass: s.rawClass,
            substituteId: null,
            substituteName: "VACANT",
            fallback: "VACANT",
          };
          conflicts++;
        } else {
          const pick = pickBest(ctx, eligible, s.period, s.teacherId, s.rawClass);
          commitAssignment(ctx, row, s, pick);
        }
      }
      continue;
    }

    const pick = pickBest(ctx, commonCands, first.period, first.teacherId, first.rawClass);
    for (const s of group) commitAssignment(ctx, row, s, pick);
  }

  // Auto section-merge: for any VACANT cell in a period, try to merge with an
  // adjacent same-grade covered cell in the same period.
  if (ctx.opts.autoMerge) {
    for (let p = 1; p <= periodCount; p++) {
      const rows = Array.from(rowMap.values());
      const covered = rows
        .map((r) => ({ r, cell: r.cells[p] }))
        .filter((x) => x.cell && x.cell.substituteId);
      const vacant = rows
        .map((r) => ({ r, cell: r.cells[p] }))
        .filter((x) => x.cell && x.cell.fallback === "VACANT");

      // One substitute can only physically supervise TWO sections at once.
      // Track which covered cells have already absorbed a vacant sibling and
      // don't allow further merges into them.
      const alreadyMerged = new Set<any>();

      for (const v of vacant) {
        const vk = classKey(v.cell!.rawClass);
        if (!vk) continue;
        const vg = vk.split(" ")[0];
        const match = covered.find((c) => {
          if (alreadyMerged.has(c.cell)) return false;
          if (c.cell!.merged) return false;
          const ck = classKey(c.cell!.rawClass);
          if (!ck) return false;
          return ck.split(" ")[0] === vg && ck !== vk;
        });
        if (!match) continue;
        const cKey = classKey(match.cell!.rawClass)!;
        const mergedLabel = `${vg} ${cKey.split(" ")[1]}+${vk.split(" ")[1]}`;
        match.cell!.merged = [cKey, vk];
        match.cell!.classLabel = mergedLabel;
        v.cell!.substituteId = match.cell!.substituteId;
        v.cell!.substituteName = match.cell!.substituteName;
        v.cell!.fallback = undefined;
        v.cell!.merged = [cKey, vk];
        v.cell!.classLabel = mergedLabel;
        alreadyMerged.add(match.cell);
        conflicts--;
      }
    }
  }

  // Saturday P7/P8 are CCA (CLA) periods — handled by class teachers directly
  // via their own schedules (e.g. "CLA-XIIA"). They are not coverable and never
  // appear in the arrangement sheet.

  const rows = Array.from(rowMap.values()).sort((a, b) => a.teacherName.localeCompare(b.teacherName));

  const todayAssignments: Record<string, number> = {};
  ctx.loadToday.forEach((v, k) => { if (v > 0) todayAssignments[k] = v; });
  const weeklyAfter: Record<string, number> = {};
  ctx.weekly.forEach((v, k) => { if (v > 0) weeklyAfter[k] = v; });

  const overCapCount = Array.from(rowMap.values()).reduce(
    (n, r) => n + Object.values(r.cells).filter((c) => c?.overCap).length, 0,
  );

  // Lunch Duty roster — pick present teachers whose P4 AND P5 are free and
  // who aren't already covering a sub in either P4 or P5. Sorted by lowest
  // weekly load so we spread the duty fairly.
  const lunchDuty: LunchDutyPick[] = [];
  const dutyCandidates = TEACHERS
    .filter((t) => {
      const absentP = ctx.absentSet.get(t.id);
      if (absentP && (absentP.has(4) || absentP.has(5))) return false;
      if (!isOwnClassFree(ctx, t, 4)) return false;
      if (!isOwnClassFree(ctx, t, 5)) return false;
      if (ctx.assignedPerPeriod.get(4)?.has(t.id)) return false;
      if (ctx.assignedPerPeriod.get(5)?.has(t.id)) return false;

      // Check strict exclusions for lunch duty (P4/P5)
      if (opts.exemptions) {
        const ex = opts.exemptions.find((e) => e.teacherId === t.id);
        if (ex) {
          // empty periods = whole day = no lunch duty
          if (ex.periods.length === 0) return false;
          // if excluded in P4 OR P5, they can't do the full lunch duty between them
          if (ex.periods.includes(4) || ex.periods.includes(5)) return false;
        }
      }

      return true;
    })
    .map((t) => ({ t, w: ctx.weekly.get(t.id) ?? 0 }))
    .sort((a, b) => a.w - b.w || a.t.displayName.localeCompare(b.t.displayName))
    .slice(0, LUNCH_DUTY_COUNT)
    .map(({ t }) => ({ teacherId: t.id, teacherName: t.displayName }));
  lunchDuty.push(...dutyCandidates);

  return {
    date, day, periodCount, rows, conflicts, overCapCount,
    lunchProtection: false,
    monthlyTest: false,
    monthlyTestEnabled: false,
    monthlyTests: [],
    lunchDuty,
    attendance,
    exemptions: opts.exemptions ?? [],
    weeklyCountsBefore: weeklyBeforeSnapshot,
    weeklyCountsAfter: weeklyAfter,
    todayAssignments,
  };
}

// -- Monthly Test helpers (opt-in, unlimited entries) --
export function setMonthlyTestEnabled(result: ArrangementResult, on: boolean): ArrangementResult {
  return { ...result, monthlyTestEnabled: on, monthlyTest: on };
}
function mkId() { return Math.random().toString(36).slice(2, 10); }
export function addMonthlyTestEntry(result: ArrangementResult, entry?: Partial<MonthlyTestEntry>): ArrangementResult {
  const item: MonthlyTestEntry = {
    id: mkId(),
    className: entry?.className ?? "",
    invigilatorId: entry?.invigilatorId,
    invigilatorName: entry?.invigilatorName ?? "",
    note: entry?.note,
  };
  return { ...result, monthlyTests: [...(result.monthlyTests ?? []), item] };
}
export function updateMonthlyTestEntry(result: ArrangementResult, id: string, patch: Partial<MonthlyTestEntry>): ArrangementResult {
  return {
    ...result,
    monthlyTests: (result.monthlyTests ?? []).map((e) => e.id === id ? { ...e, ...patch } : e),
  };
}
export function removeMonthlyTestEntry(result: ArrangementResult, id: string): ArrangementResult {
  return { ...result, monthlyTests: (result.monthlyTests ?? []).filter((e) => e.id !== id) };
}
export function clearMonthlyTests(result: ArrangementResult): ArrangementResult {
  return { ...result, monthlyTests: [] };
}

function commitAssignment(ctx: Ctx, row: ArrangementRow, s: Slot, pick: Teacher) {
  ctx.loadToday.set(pick.id, (ctx.loadToday.get(pick.id) ?? 0) + 1);
  ctx.weekly.set(pick.id, (ctx.weekly.get(pick.id) ?? 0) + 1);
  ctx.assignedPerPeriod.get(s.period)!.add(pick.id);
  ctx.assignedPeriods.get(pick.id)!.add(s.period);
  if (!ctx.coveredFor.has(s.teacherId)) ctx.coveredFor.set(s.teacherId, new Set());
  ctx.coveredFor.get(s.teacherId)!.add(pick.id);
  row.cells[s.period] = {
    classLabel: labelForSlot(s.rawClass, s.teacherId, ctx.day, s.period),
    rawClass: s.rawClass,
    substituteId: pick.id,
    substituteName: pick.displayName,
    overCap: (ctx.weekly.get(pick.id) ?? 0) > WEEKLY_CAP,
  };
}

export function availableSubstitutes(
  result: ArrangementResult,
  rowTeacherId: string,
  period: number,
  suspendedClasses: string[] = [],
  weeklyCounts: Map<string, number> = new Map(),
  overCapOverride = false,
): Teacher[] {
  const suspended = new Set(suspendedClasses.map((s) => s.toUpperCase().trim()));
  const ctx = buildCtx(result.day, result.periodCount, result.attendance, suspended, weeklyCounts, {
    overCapOverride,
    autoMerge: true,
  });
  result.rows.forEach((r) => {
    for (let p = 1; p <= result.periodCount; p++) {
      const c = r.cells[p];
      if (!c || !c.substituteId) continue;
      if (r.teacherId === rowTeacherId && p === period) continue;
      ctx.assignedPerPeriod.get(p)!.add(c.substituteId);
    }
  });
  const row = result.rows.find((r) => r.teacherId === rowTeacherId);
  const raw = row?.cells[period]?.rawClass ?? "";
  return freeCandidates(ctx, rowTeacherId, period, raw, result.exemptions);
}

function recomputeConflicts(r: ArrangementResult): number {
  return r.rows.reduce(
    (n, row) => n + Object.values(row.cells).filter((c) => c && (c.fallback === "VACANT" || c.fallback === "SELF STUDY")).length,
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
      ...cell, substituteId: null, substituteName: "VACANT",
      fallback: "VACANT", manual: true, overCap: undefined, merged: undefined,
    };
  } else {
    const t = TEACHERS.find((x) => x.id === newSubId)!;
    row.cells[period] = {
      ...cell, substituteId: t.id, substituteName: t.displayName,
      fallback: undefined, manual: true, overCap: undefined,
    };
  }
  next.conflicts = recomputeConflicts(next);
  const today: Record<string, number> = {};
  next.rows.forEach((r) => {
    Object.values(r.cells).forEach((c) => {
      if (c?.substituteId) today[c.substituteId] = (today[c.substituteId] ?? 0) + 1;
    });
  });
  next.todayAssignments = today;
  return next;
}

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

// Set the Monthly Test entry for a row.
export function setMonthlyTest(
  result: ArrangementResult,
  rowTeacherId: string,
  className: string,
  invigilator: string,
): ArrangementResult {
  const next: ArrangementResult = {
    ...result,
    rows: result.rows.map((r) => ({ ...r })),
  };
  const row = next.rows.find((r) => r.teacherId === rowTeacherId);
  if (row) row.monthlyTest = { className, invigilator };
  return next;
}

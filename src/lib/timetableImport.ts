// Parse an uploaded master timetable workbook. Handles two distinct shapes:
//   • Block sheets (TEACHERWISE, CLASSWISE, LAB TT): repeating blocks anchored
//     by a "PD/DAY" row. Identity row sits above; six MON–SAT rows sit below.
//   • Flat sheets (CLASS TEACHERS, CLASS DISTRIBUTION, SUBJECT TEACHERS):
//     normal title + header + data rows.
// Every cell read is normalised first (U+00A0 -> space, collapsed whitespace, trimmed).
// Never throws — returns { errors, warnings, ...data }.
import * as XLSX from "xlsx";
import { DAYS as DEFAULT_DAYS, Day } from "./timetable";

export interface ImportedTeacher {
  honorific: string;
  name: string;
  designation: string;
  schedule: Record<Day, Record<string, string>>;
  stats?: { allotted?: number; free?: number; teachingPeriods?: number };
}

export interface ClassTeacherRow {
  className: string;          // e.g. "VI A"
  classTeacher: string;       // teacher name
  designation: string;
  coClassTeacher: string;
}

export interface ClassDistributionRow {
  teacher: string;
  assignments: Record<string, string>;  // grade -> "C E" (section letters)
}

export interface SubjectTeacherRow {
  className: string;
  subjects: Record<string, string>;     // subject -> teacher name
}

export interface LabBlockRow {
  labName: string;
  schedule: Record<Day, Record<string, string>>;
}

export interface ClassBlockRow {
  className: string;
  classTeacher: string;
  schedule: Record<Day, Record<string, string>>;
}

export interface ImportResult {
  label: string;
  periodCount: number;
  days: Day[];
  teachers: ImportedTeacher[];
  classBlocks: ClassBlockRow[];
  labBlocks: LabBlockRow[];
  classTeachers: ClassTeacherRow[];
  classDistribution: ClassDistributionRow[];
  subjectTeachers: SubjectTeacherRow[];
  rawSheets: Record<string, any[][]>;
  warnings: string[];
  errors: string[];
  detected: {
    teacherwise?: string;
    classwise?: string;
    classDistribution?: string;
    classTeachers?: string;
    subjectTeachers?: string;
    labTT?: string;
  };
}

const REQUIRED = {
  teacherwise:        ["TEACHERWISE", "TEACHER WISE", "TEACHER-WISE"],
  classwise:          ["CLASSWISE", "CLASS WISE", "CLASS-WISE"],
  classDistribution:  ["CLASS DISTRIBUTION"],
  classTeachers:      ["CLASS TEACHERS AND CO-CLASS TEACHERS", "CLASS TEACHERS", "CLASS TEACHERS AND CO CLASS TEACHERS"],
  subjectTeachers:    ["SUBJECT TEACHERS"],
  labTT:              ["LAB TT", "LAB TIMETABLE", "LAB-TT"],
} as const;

const HONORIFIC = /^(MR|MRS|MS|DR|SHRI|SMT)\.?\s+/i;
const DESIGNATION_RE = /\b(PGT|TGT|PRT|NTT)\b[\s.-]*([A-Z][A-Z &/]*)?/i;
// Non-teaching / specialist roles are LEGITIMATE designations too. If the identity
// row itself IS the role (e.g. "ART TEACHER", "SPORTS COACH 1", "COUNSELLOR",
// "LIBRARIAN", "YOGA TEACHER", "AI TEACHER 2"), we treat that as both name and
// designation. These staff appear in the arrangement pool and must never be flagged
// as "missing designation" — they don't have PGT/TGT/PRT because they're not academic.
const ROLE_DESIGNATION_RE = /\b(ART\s+TEACHER|SPORTS\s+COACH|YOGA\s+TEACHER|AI\s+TEACHER|COUNSELLOR|COUNSELOR|LIBRARIAN|MUSIC\s+TEACHER|DANCE\s+TEACHER|COMPUTER\s+TEACHER|SPECIAL\s+EDUCATOR|LAB\s+ATTENDANT|LAB\s+ASSISTANT)(?:\s*\d+)?\b/i;
const DAY_TOKENS: Record<string, Day> = {
  MON: "MON", MONDAY: "MON",
  TUE: "TUE", TUES: "TUE", TUESDAY: "TUE",
  WED: "WED", WEDNESDAY: "WED",
  THU: "THU", THUR: "THU", THURS: "THU", THURSDAY: "THU",
  FRI: "FRI", FRIDAY: "FRI",
  SAT: "SAT", SATURDAY: "SAT",
};

// Single canonical cell normaliser. Always run on EVERY value before comparing or storing.
export function normCell(v: any): string {
  return String(v ?? "").replace(/\u00A0/g, " ").replace(/\s+/g, " ").trim();
}
const normUp = (v: any) => normCell(v).toUpperCase();

function findSheet(names: string[], wanted: readonly string[]): string | undefined {
  const wantedNorm = wanted.map(normUp);
  const exact = names.find((n) => wantedNorm.includes(normUp(n)));
  if (exact) return exact;
  return names.find((n) => {
    const nn = normUp(n);
    return wantedNorm.some((w) => w.startsWith(nn) || nn.startsWith(w));
  });
}

function sheetToGrid(ws: XLSX.WorkSheet): any[][] {
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", raw: false, blankrows: false }) as any[][];
}

const ROMAN: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12 };

// Detect a "PD/DAY" anchor row. The token can live in any column, not just col 0.
function findPdAnchorCol(row: any[]): number {
  for (let c = 0; c < row.length; c++) {
    const v = normUp(row[c]);
    if (v === "PD/DAY" || v === "PD / DAY" || v === "PERIOD" || v === "PD") {
      // Confirm by checking that the next non-empty cells look like period labels.
      for (let k = c + 1; k < row.length; k++) {
        const lab = normUp(row[k]);
        if (!lab) continue;
        if (ROMAN[lab] || /^\d{1,2}$/.test(lab)) return c;
        break;
      }
    }
  }
  return -1;
}

function parseDesignation(raw: string): { honorific: string; name: string; designation: string } {
  let s = normCell(raw);
  if (!s) return { honorific: "", name: "", designation: "" };
  let designation = "";

  // 1. Pull text inside parentheses if any: could be name or designation.
  const parenMatch = s.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  let inside = "";
  let outside = s;
  if (parenMatch) {
    outside = parenMatch[1].trim();
    inside = parenMatch[2].trim();
  }

  // 2. Decide which half holds the designation. It's the half that matches PGT/TGT/PRT.
  const outDes = DESIGNATION_RE.exec(outside);
  const inDes = DESIGNATION_RE.exec(inside);
  let person = "";
  if (outDes && !inDes) { designation = normCell(outside.slice(outDes.index)); person = inside || outside.replace(outDes[0], "").trim(); }
  else if (inDes && !outDes) { designation = normCell(inside.slice(inDes.index)); person = outside || inside.replace(inDes[0], "").trim(); }
  else if (outDes && inDes) {
    // Both halves contain a designation token — prefer the one without an honorific as designation.
    if (HONORIFIC.test(outside) && !HONORIFIC.test(inside)) { designation = inside; person = outside; }
    else { designation = outside; person = inside; }
  } else {
    // No PGT/TGT/PRT anywhere — check for a specialist role name (ART TEACHER, SPORTS COACH, etc.).
    const roleMatch = ROLE_DESIGNATION_RE.exec(outside) || (inside ? ROLE_DESIGNATION_RE.exec(inside) : null);
    if (roleMatch) {
      designation = roleMatch[0].toUpperCase().replace(/\s+/g, " ").trim();
      // The role IS the identity — keep the full text as name so the row is preserved.
      person = outside || inside;
    } else {
      person = outside || inside;
    }
  }

  // 3. If person merged via "/", pick the one with an honorific.
  if (person.includes("/")) {
    const parts = person.split("/").map((p) => p.trim()).filter(Boolean);
    person = parts.find((p) => HONORIFIC.test(p)) ?? parts[0];
  }

  // 4. Split honorific.
  const h = person.match(HONORIFIC);
  const honorific = h ? h[1].toUpperCase() : "";
  const name = person.replace(HONORIFIC, "").trim();

  return { honorific, name, designation: designation.toUpperCase() };
}

// Generic block-finder for TEACHERWISE / CLASSWISE / LAB TT.
// Returns one entry per block, with the raw identity string preserved.
function findBlocks(grid: any[][]): Array<{
  identity: string;
  pdRowIdx: number;
  pdCol: number;
  periodCols: Record<number, number>;
  schedule: Record<Day, Record<string, string>>;
  stats?: { allotted?: number; free?: number; teachingPeriods?: number };
  dayRowCount: number;
}> {
  const out: Array<{
    identity: string; pdRowIdx: number; pdCol: number;
    periodCols: Record<number, number>;
    schedule: Record<Day, Record<string, string>>;
    stats?: { allotted?: number; free?: number; teachingPeriods?: number };
    dayRowCount: number;
  }> = [];
  const daysSet = new Set(Object.keys(DAY_TOKENS));

  for (let r = 0; r < grid.length; r++) {
    const row = grid[r] || [];
    const pdCol = findPdAnchorCol(row);
    if (pdCol < 0) continue;

    // 1. Identity row = nearest non-empty row above whose col 0 isn't a day token / PD.
    let identity = "";
    for (let k = r - 1; k >= Math.max(0, r - 6); k--) {
      const candidate = normCell((grid[k] || [])[0]);
      if (!candidate) continue;
      const up = candidate.toUpperCase();
      if (daysSet.has(up) || up === "PD" || up === "PD/DAY") continue;
      identity = candidate;
      break;
    }
    if (!identity) continue;

    // 2. Period columns.
    const periodCols: Record<number, number> = {};
    for (let c = pdCol + 1; c < row.length; c++) {
      const v = normUp(row[c]);
      if (!v) continue;
      if (ROMAN[v]) periodCols[ROMAN[v]] = c;
      else if (/^\d{1,2}$/.test(v)) periodCols[Number(v)] = c;
      else break; // stop at first non-period header (e.g. "Allotted")
    }
    const periods = Object.keys(periodCols).map(Number).sort((a, b) => a - b);
    if (periods.length === 0) continue;

    // 3. Read day rows below until we hit a non-day col-0 (or next PD anchor).
    const schedule: Record<Day, Record<string, string>> = {} as any;
    (Object.values(DAY_TOKENS) as Day[]).forEach((d) => {
      schedule[d] = {};
      periods.forEach((p) => { schedule[d][String(p)] = ""; });
    });
    let dayRowCount = 0;
    let stats: { allotted?: number; free?: number; teachingPeriods?: number } | undefined;

    for (let dr = r + 1; dr < Math.min(grid.length, r + 10); dr++) {
      const drow = grid[dr] || [];
      if (findPdAnchorCol(drow) >= 0) break;
      const dayTok = DAY_TOKENS[normUp(drow[0])];
      if (!dayTok) {
        const col0 = normCell(drow[0]);
        if (!col0) continue;
        // Identity-looking row → end of this block.
        break;
      }
      dayRowCount++;
      periods.forEach((p) => {
        schedule[dayTok][String(p)] = normCell(drow[periodCols[p]]);
      });

      // MON row often carries trailing stats columns.
      if (dayTok === "MON") {
        const lastPeriodCol = periodCols[periods[periods.length - 1]];
        const tail: number[] = [];
        for (let c = lastPeriodCol + 1; c < drow.length && tail.length < 3; c++) {
          const raw = normCell(drow[c]);
          if (!raw) continue;
          const n = Number(raw);
          if (!Number.isNaN(n)) tail.push(n);
        }
        if (tail.length) {
          stats = {
            allotted: tail[0],
            free: tail[1],
            teachingPeriods: tail[2],
          };
        }
      }
    }

    out.push({ identity, pdRowIdx: r, pdCol, periodCols, schedule, stats, dayRowCount });
    r = r + Math.max(6, dayRowCount); // skip ahead past this block
  }

  return out;
}

function parseTeacherwise(grid: any[][], warnings: string[]): {
  teachers: ImportedTeacher[]; periodCount: number; days: Day[];
} {
  const blocks = findBlocks(grid);
  const teachers: ImportedTeacher[] = [];
  let periodCount = 0;
  const daysSeen = new Set<Day>();

  blocks.forEach((b) => {
    if (b.dayRowCount < 6) {
      warnings.push(`Teacher "${b.identity}" has only ${b.dayRowCount} day rows (expected 6).`);
    }
    const { honorific, name, designation } = parseDesignation(b.identity);
    if (!name) {
      warnings.push(`Could not parse teacher name from "${b.identity}".`);
      return;
    }
    // Only warn about missing designation when the identity looks like a named academic
    // teacher (has an honorific). Specialist/support roles (ART TEACHER, SPORTS COACH,
    // COUNSELLOR, LIBRARIAN, YOGA TEACHER, AI TEACHER…) don't carry PGT/TGT/PRT and
    // should never be flagged — the role name itself is the designation.
    if (!designation && honorific) {
      warnings.push(`Teacher "${name}" is missing a recognised designation (PGT/TGT/PRT).`);
    }
    teachers.push({ honorific, name, designation, schedule: b.schedule, stats: b.stats });
    Object.keys(b.periodCols).forEach((p) => { periodCount = Math.max(periodCount, Number(p)); });
    (Object.keys(b.schedule) as Day[]).forEach((d) => daysSeen.add(d));
  });

  const days = (Object.values(DAY_TOKENS) as Day[]).filter((d, i, a) => a.indexOf(d) === i && daysSeen.has(d));
  return { teachers, periodCount: periodCount || 8, days: days.length ? days : [...DEFAULT_DAYS] };
}

function parseClasswiseBlocks(grid: any[][]): ClassBlockRow[] {
  return findBlocks(grid).map((b) => {
    // Identity like "XII A (MR.VIJAY VERMA PGT CHEM)" → split.
    const m = b.identity.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
    const className = (m ? m[1] : b.identity).trim();
    const classTeacher = (m ? m[2] : "").trim();
    return { className, classTeacher, schedule: b.schedule };
  });
}

function parseLabBlocks(grid: any[][]): LabBlockRow[] {
  return findBlocks(grid).map((b) => ({ labName: b.identity, schedule: b.schedule }));
}

// Generic flat-table parser. headerTokens are the cells that must appear in the header row.
function findHeaderRow(grid: any[][], headerTokens: string[]): number {
  const want = headerTokens.map((t) => t.toUpperCase());
  for (let r = 0; r < Math.min(grid.length, 10); r++) {
    const row = (grid[r] || []).map(normUp);
    if (want.every((t) => row.some((cell) => cell.includes(t)))) return r;
  }
  return -1;
}

function parseClassTeachersSheet(grid: any[][], warnings: string[]): ClassTeacherRow[] {
  const headerIdx = findHeaderRow(grid, ["DESIGNATION"]);
  if (headerIdx < 0) {
    warnings.push("CLASS TEACHERS sheet: header row not found.");
    return [];
  }
  const header = (grid[headerIdx] || []).map(normUp);
  // The sheet repeats "CLASS TEACHER" twice. By column position: first occurrence = class, second = name.
  const classCol = header.findIndex((h) => h.includes("CLASS TEACHER"));
  const nameCol = header.findIndex((h, i) => i > classCol && h.includes("CLASS TEACHER"));
  const desigCol = header.findIndex((h) => h.includes("DESIGNATION"));
  const coCol = header.findIndex((h) => h.includes("CO-CLASS") || h.includes("CO CLASS"));
  const rows: ClassTeacherRow[] = [];
  for (let r = headerIdx + 1; r < grid.length; r++) {
    const row = grid[r] || [];
    const className = normCell(row[classCol]);
    if (!className) continue;
    rows.push({
      className,
      classTeacher: normCell(row[nameCol]),
      designation: normCell(row[desigCol]),
      coClassTeacher: normCell(row[coCol]),
    });
  }
  return rows;
}

function parseClassDistributionSheet(grid: any[][], warnings: string[]): ClassDistributionRow[] {
  const headerIdx = findHeaderRow(grid, ["SUBJECT TEACHER"]);
  if (headerIdx < 0) {
    warnings.push("CLASS DISTRIBUTION sheet: header row not found.");
    return [];
  }
  const header = (grid[headerIdx] || []).map(normUp);
  const teacherCol = header.findIndex((h) => h.includes("SUBJECT TEACHER") || h.includes("TEACHER"));
  const gradeCols: Array<{ grade: string; col: number }> = [];
  header.forEach((h, c) => {
    if (c <= teacherCol) return;
    const m = h.match(/^(XII|XI|VIII|VII|VI|IX|X)$/);
    if (m) gradeCols.push({ grade: m[1], col: c });
  });
  const rows: ClassDistributionRow[] = [];
  for (let r = headerIdx + 1; r < grid.length; r++) {
    const row = grid[r] || [];
    const teacher = normCell(row[teacherCol]);
    if (!teacher) continue;
    const assignments: Record<string, string> = {};
    gradeCols.forEach(({ grade, col }) => {
      const v = normCell(row[col]);
      if (v) assignments[grade] = v;
    });
    rows.push({ teacher, assignments });
  }
  return rows;
}

function parseSubjectTeachersSheet(grid: any[][], warnings: string[]): SubjectTeacherRow[] {
  const headerIdx = findHeaderRow(grid, ["CLASS"]);
  if (headerIdx < 0) {
    warnings.push("SUBJECT TEACHERS sheet: header row not found.");
    return [];
  }
  const header = (grid[headerIdx] || []).map(normUp);
  const classCol = header.findIndex((h) => h === "CLASS");
  const subjectCols: Array<{ subject: string; col: number }> = [];
  header.forEach((h, c) => {
    if (c <= classCol || !h) return;
    subjectCols.push({ subject: h, col: c });
  });
  const rows: SubjectTeacherRow[] = [];
  for (let r = headerIdx + 1; r < grid.length; r++) {
    const row = grid[r] || [];
    const className = normCell(row[classCol]);
    if (!className) continue;
    const subjects: Record<string, string> = {};
    subjectCols.forEach(({ subject, col }) => {
      const v = normCell(row[col]);
      if (v) subjects[subject] = v;
    });
    rows.push({ className, subjects });
  }
  return rows;
}

// Sanity check used by the AI-fallback decision in the UI.
export function parseLooksClean(r: ImportResult): boolean {
  if (r.errors.length > 0) return false;
  if (r.teachers.length < 30 || r.teachers.length > 120) return false;
  // No teacher named after a day token.
  const dayTokens = new Set(Object.keys(DAY_TOKENS));
  if (r.teachers.some((t) => dayTokens.has(t.name.toUpperCase()))) return false;
  return true;
}

export async function parseTimetableFile(file: File, label: string): Promise<ImportResult> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const detected: ImportResult["detected"] = {};
  const rawSheets: Record<string, any[][]> = {};
  let teachers: ImportedTeacher[] = [];
  let classBlocks: ClassBlockRow[] = [];
  let labBlocks: LabBlockRow[] = [];
  let classTeachers: ClassTeacherRow[] = [];
  let classDistribution: ClassDistributionRow[] = [];
  let subjectTeachers: SubjectTeacherRow[] = [];
  let periodCount = 8;
  let days: Day[] = [...DEFAULT_DAYS];
  let classwisePeriodCount = 0;

  try {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const names = wb.SheetNames;

    (Object.keys(REQUIRED) as (keyof typeof REQUIRED)[]).forEach((key) => {
      const found = findSheet(names, REQUIRED[key]);
      if (found) {
        detected[key] = found;
        rawSheets[found] = sheetToGrid(wb.Sheets[found]);
      } else {
        errors.push(`Missing sheet: ${REQUIRED[key][0]} — file is incomplete.`);
      }
    });

    if (detected.teacherwise) {
      const parsed = parseTeacherwise(rawSheets[detected.teacherwise], warnings);
      teachers = parsed.teachers;
      periodCount = parsed.periodCount;
      days = parsed.days;
      if (teachers.length === 0) {
        errors.push("TEACHERWISE: no teacher blocks could be detected. The sheet structure may have changed.");
      } else if (teachers.length < 30) {
        warnings.push(`Only ${teachers.length} teachers parsed — verify the file is complete.`);
      }
    }

    if (detected.classwise) {
      classBlocks = parseClasswiseBlocks(rawSheets[detected.classwise]);
      classBlocks.forEach((b) => {
        Object.values(b.schedule).forEach((dayMap) => {
          Object.keys(dayMap).forEach((p) => {
            classwisePeriodCount = Math.max(classwisePeriodCount, Number(p));
          });
        });
      });
      if (classwisePeriodCount && periodCount && classwisePeriodCount !== periodCount) {
        warnings.push(`Period count mismatch — TEACHERWISE has ${periodCount}, CLASSWISE has ${classwisePeriodCount}.`);
      }
    }

    if (detected.labTT) labBlocks = parseLabBlocks(rawSheets[detected.labTT]);
    if (detected.classTeachers) classTeachers = parseClassTeachersSheet(rawSheets[detected.classTeachers], warnings);
    if (detected.classDistribution) classDistribution = parseClassDistributionSheet(rawSheets[detected.classDistribution], warnings);
    if (detected.subjectTeachers) subjectTeachers = parseSubjectTeachersSheet(rawSheets[detected.subjectTeachers], warnings);
  } catch (e: any) {
    errors.push(`Failed to read workbook: ${e?.message ?? String(e)}`);
  }

  return {
    label, periodCount, days, teachers,
    classBlocks, labBlocks, classTeachers, classDistribution, subjectTeachers,
    rawSheets, warnings, errors, detected,
  };
}

// Merge AI-fallback results into a deterministic parse. AI messages are tagged "AI:".
export function mergeAiResult(base: ImportResult, ai: Partial<ImportResult> & { warnings?: string[]; errors?: string[] }): ImportResult {
  const out: ImportResult = { ...base };
  if (ai.teachers && ai.teachers.length > base.teachers.length) out.teachers = ai.teachers;
  if (ai.classTeachers && ai.classTeachers.length) out.classTeachers = ai.classTeachers;
  if (ai.classDistribution && ai.classDistribution.length) out.classDistribution = ai.classDistribution;
  if (ai.subjectTeachers && ai.subjectTeachers.length) out.subjectTeachers = ai.subjectTeachers;
  if (ai.labBlocks && ai.labBlocks.length) out.labBlocks = ai.labBlocks;
  out.warnings = [...base.warnings, ...(ai.warnings ?? []).map((w) => `AI: ${w}`)];
  out.errors = [...base.errors, ...(ai.errors ?? []).map((e) => `AI: ${e}`)];
  return out;
}

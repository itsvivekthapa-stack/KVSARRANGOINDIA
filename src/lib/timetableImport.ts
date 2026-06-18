// Parse an uploaded master timetable workbook. Auto-detects sheet names,
// period count, and days. Never throws — returns { errors, warnings, data }.
import * as XLSX from "xlsx";
import { DAYS as DEFAULT_DAYS, Day } from "./timetable";

export interface ImportedTeacher {
  honorific: string;
  name: string;
  designation: string;
  schedule: Record<Day, Record<string, string>>;
}

export interface ImportResult {
  label: string;
  periodCount: number;
  days: Day[];
  teachers: ImportedTeacher[];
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
const DAY_TOKENS: Record<string, Day> = {
  MON: "MON", MONDAY: "MON",
  TUE: "TUE", TUES: "TUE", TUESDAY: "TUE",
  WED: "WED", WEDNESDAY: "WED",
  THU: "THU", THUR: "THU", THURS: "THU", THURSDAY: "THU",
  FRI: "FRI", FRIDAY: "FRI",
  SAT: "SAT", SATURDAY: "SAT",
};

function norm(s: string) {
  return s.replace(/[\s_\-]+/g, " ").trim().toUpperCase();
}

function findSheet(names: string[], wanted: readonly string[]): string | undefined {
  const wantedNorm = wanted.map(norm);
  return names.find((n) => wantedNorm.includes(norm(n)));
}

function sheetToGrid(ws: XLSX.WorkSheet): any[][] {
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", raw: false, blankrows: false }) as any[][];
}

function parseNameDesignation(raw: string): { honorific: string; name: string; designation: string } {
  let s = String(raw || "").replace(/\s+/g, " ").trim();
  if (!s) return { honorific: "", name: "", designation: "" };
  let designation = "";
  const m = s.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (m) {
    const a = m[1].trim();
    const b = m[2].trim();
    if (HONORIFIC.test(a) && !HONORIFIC.test(b)) { s = a; designation = b; }
    else if (HONORIFIC.test(b) && !HONORIFIC.test(a)) { s = b; designation = a; }
    else { s = a; designation = b; }
  }
  if (s.includes("/")) {
    const parts = s.split("/").map((p) => p.trim()).filter(Boolean);
    s = parts.find((p) => HONORIFIC.test(p)) ?? parts[0];
  }
  const h = s.match(HONORIFIC);
  const honorific = h ? h[1].toUpperCase() : "";
  const name = s.replace(HONORIFIC, "").trim();
  return { honorific, name, designation };
}

// Detect the header row + period columns in the TEACHERWISE sheet.
// Returns { headerRowIdx, periodCount, nameCol, dayBlocks: { day: { period: colIdx } } }
function detectTeacherwiseLayout(grid: any[][]) {
  // Find the row where most cells are DAY tokens or period numbers.
  let bestRow = -1;
  let bestScore = 0;
  for (let r = 0; r < Math.min(grid.length, 15); r++) {
    const row = grid[r] || [];
    let score = 0;
    row.forEach((cell) => {
      const s = norm(String(cell));
      if (DAY_TOKENS[s]) score += 5;
      if (/^[1-9]$/.test(s)) score += 1;
    });
    if (score > bestScore) { bestScore = score; bestRow = r; }
  }
  if (bestRow < 0) return null;
  const header = grid[bestRow] || [];
  const subHeader = grid[bestRow + 1] || [];

  // Determine name column: usually the first non-empty cell in the data row that has a teacher-like value
  // For our parsing assume name is in column 1 (index 1) or 0.
  let nameCol = 0;
  for (let c = 0; c < 4; c++) {
    const cellHeader = norm(String(header[c] ?? ""));
    if (cellHeader.includes("NAME") || cellHeader.includes("TEACHER")) { nameCol = c; break; }
  }

  // Build day blocks: walk header, when we hit a DAY token, claim the next N columns until next DAY or end.
  const days: Day[] = [];
  const dayBlocks: Record<string, Record<number, number>> = {};
  let maxPeriod = 0;

  // Some sheets put days on header row and period numbers on the row below.
  // Others put "MON-1, MON-2..." inline. Handle both.
  const dayPositions: { day: Day; col: number }[] = [];
  header.forEach((cell, idx) => {
    const s = norm(String(cell));
    if (DAY_TOKENS[s]) dayPositions.push({ day: DAY_TOKENS[s], col: idx });
  });

  if (dayPositions.length > 0) {
    for (let i = 0; i < dayPositions.length; i++) {
      const { day, col } = dayPositions[i];
      const end = i + 1 < dayPositions.length ? dayPositions[i + 1].col : header.length;
      const periods: Record<number, number> = {};
      let p = 1;
      for (let c = col; c < end; c++) {
        // If subHeader has a digit, use it
        const sub = norm(String(subHeader[c] ?? ""));
        if (/^\d+$/.test(sub)) {
          periods[Number(sub)] = c;
          maxPeriod = Math.max(maxPeriod, Number(sub));
        } else if (sub === "" && c !== col) {
          periods[p] = c;
          maxPeriod = Math.max(maxPeriod, p);
          p++;
        } else if (c === col) {
          // Day label cell itself — also a period if not labeled
          periods[p] = c;
          maxPeriod = Math.max(maxPeriod, p);
          p++;
        }
      }
      dayBlocks[day] = periods;
      if (!days.includes(day)) days.push(day);
    }
  } else {
    // Fallback: scan inline tokens like "MON1" or pairs
    header.forEach((cell, idx) => {
      const s = norm(String(cell)).replace(/\s+/g, "");
      const m = s.match(/^(MON|TUE|WED|THU|FRI|SAT)[-_]?(\d+)$/);
      if (m) {
        const d = m[1] as Day;
        const p = Number(m[2]);
        if (!dayBlocks[d]) dayBlocks[d] = {};
        dayBlocks[d][p] = idx;
        if (!days.includes(d)) days.push(d);
        maxPeriod = Math.max(maxPeriod, p);
      }
    });
  }

  if (days.length === 0 || maxPeriod === 0) return null;
  return { headerRowIdx: bestRow, dataStartRow: bestRow + 2, nameCol, days, dayBlocks, periodCount: maxPeriod };
}

function parseTeachers(grid: any[][], layout: ReturnType<typeof detectTeacherwiseLayout>) {
  const teachers: ImportedTeacher[] = [];
  if (!layout) return teachers;
  for (let r = layout.dataStartRow; r < grid.length; r++) {
    const row = grid[r] || [];
    const rawName = String(row[layout.nameCol] ?? "").trim();
    if (!rawName) continue;
    if (/^(TEACHER|NAME|S\.?\s*NO|SR\.?\s*NO|TOTAL)/i.test(rawName)) continue;
    const { honorific, name, designation } = parseNameDesignation(rawName);
    if (!name) continue;
    const schedule: Record<Day, Record<string, string>> = {} as any;
    layout.days.forEach((d) => {
      schedule[d] = {};
      const block = layout.dayBlocks[d] || {};
      for (let p = 1; p <= layout.periodCount; p++) {
        const c = block[p];
        if (c == null) continue;
        const val = String(row[c] ?? "").replace(/\s+/g, " ").trim();
        schedule[d][String(p)] = val;
      }
    });
    teachers.push({ honorific, name, designation, schedule });
  }
  return teachers;
}

export async function parseTimetableFile(file: File, label: string): Promise<ImportResult> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const detected: ImportResult["detected"] = {};
  const rawSheets: Record<string, any[][]> = {};
  let teachers: ImportedTeacher[] = [];
  let periodCount = 8;
  let days: Day[] = [...DEFAULT_DAYS];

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
        errors.push(`Missing sheet: ${REQUIRED[key][0]} — file is incomplete and may not work properly.`);
      }
    });

    if (detected.teacherwise) {
      const grid = rawSheets[detected.teacherwise];
      const layout = detectTeacherwiseLayout(grid);
      if (!layout) {
        errors.push("TEACHERWISE sheet found but its layout (days × periods) could not be detected.");
      } else {
        periodCount = layout.periodCount;
        days = layout.days;
        teachers = parseTeachers(grid, layout);
        if (teachers.length === 0) errors.push("TEACHERWISE sheet parsed 0 teachers.");
        if (teachers.length > 0 && teachers.length < 20) warnings.push(`Only ${teachers.length} teachers parsed — verify the file is complete.`);
        const seen = new Map<string, number>();
        teachers.forEach((t) => seen.set(t.name, (seen.get(t.name) ?? 0) + 1));
        seen.forEach((n, name) => { if (n > 1) warnings.push(`Duplicate teacher name "${name}" appears ${n} times.`); });
      }
    }
  } catch (e: any) {
    errors.push(`Failed to read workbook: ${e?.message ?? String(e)}`);
  }

  return { label, periodCount, days, teachers, rawSheets, warnings, errors, detected };
}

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
  return String(s ?? "").replace(/\u00a0/g, " ").replace(/[\s_\-]+/g, " ").trim().toUpperCase();
}

function findSheet(names: string[], wanted: readonly string[]): string | undefined {
  const wantedNorm = wanted.map(norm);
  // Exact match first, then prefix match (Excel truncates sheet names to 31 chars).
  const exact = names.find((n) => wantedNorm.includes(norm(n)));
  if (exact) return exact;
  return names.find((n) => {
    const nn = norm(n);
    return wantedNorm.some((w) => w.startsWith(nn) || nn.startsWith(w));
  });
}

function sheetToGrid(ws: XLSX.WorkSheet): any[][] {
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", raw: false, blankrows: false }) as any[][];
}

function parseNameDesignation(raw: string): { honorific: string; name: string; designation: string } {
  let s = String(raw || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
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

// The TEACHERWISE sheet in this workbook is a series of repeating blocks:
//   row n:   teacher name (col 0), other cols empty
//   row n+1: "PD/DAY" "I" "II" "III" ...  (period header)
//   rows n+2..n+7: MON/TUE/WED/THU/FRI/SAT with class labels per period
// We walk the sheet looking for these blocks instead of guessing a single header.
function parseTeacherwiseBlocks(grid: any[][]): {
  teachers: ImportedTeacher[]; periodCount: number; days: Day[];
} {
  const teachers: ImportedTeacher[] = [];
  let periodCount = 0;
  const daysSeen = new Set<Day>();

  for (let r = 0; r < grid.length; r++) {
    const row = grid[r] || [];
    const first = norm(row[0]);
    // The period header is unmistakable: starts with "PD" (or "PD/DAY") followed by roman numerals.
    if (!(first === "PD/DAY" || first === "PD DAY" || first === "PD")) continue;
    // Locate teacher-name row above (skip blank rows).
    let nameRowIdx = -1;
    for (let k = r - 1; k >= Math.max(0, r - 4); k--) {
      const candidate = String((grid[k] || [])[0] ?? "").replace(/\u00a0/g, " ").trim();
      if (!candidate) continue;
      // Skip if it's another structural marker.
      if (/^(PD|PD\/DAY|MON|TUE|WED|THU|FRI|SAT|SUN)$/i.test(candidate)) continue;
      nameRowIdx = k;
      break;
    }
    if (nameRowIdx < 0) continue;
    const rawName = String(grid[nameRowIdx][0]).replace(/\u00a0/g, " ").trim();
    const { honorific, name, designation } = parseNameDesignation(rawName);
    if (!name) continue;

    // Map period columns from this header row.
    const periodCols: Record<number, number> = {};
    for (let c = 1; c < row.length; c++) {
      const val = norm(row[c]);
      if (!val) continue;
      // Accept roman numerals I..X or plain digits.
      const roman: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10 };
      if (roman[val]) periodCols[roman[val]] = c;
      else if (/^\d+$/.test(val)) periodCols[Number(val)] = c;
    }
    const periods = Object.keys(periodCols).map(Number).sort((a, b) => a - b);
    if (periods.length === 0) continue;
    periodCount = Math.max(periodCount, periods[periods.length - 1]);

    // Read the next up-to-7 rows, looking for a day token in col 0.
    const schedule: Record<Day, Record<string, string>> = {} as any;
    for (let dr = r + 1; dr < Math.min(grid.length, r + 9); dr++) {
      const drow = grid[dr] || [];
      const dayTok = DAY_TOKENS[norm(drow[0])];
      if (!dayTok) {
        // Stop if we hit a new teacher block (non-day text in col 0 with empty rest)
        const tok = norm(drow[0]);
        if (tok && !DAY_TOKENS[tok]) break;
        continue;
      }
      daysSeen.add(dayTok);
      schedule[dayTok] = schedule[dayTok] ?? {};
      periods.forEach((p) => {
        const val = String(drow[periodCols[p]] ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
        schedule[dayTok][String(p)] = val;
      });
    }
    // Fill missing days with empty maps for safety.
    (Object.values(DAY_TOKENS) as Day[]).forEach((d) => {
      if (!schedule[d]) {
        schedule[d] = {};
        periods.forEach((p) => { schedule[d][String(p)] = ""; });
      }
    });

    teachers.push({ honorific, name, designation, schedule });
    // Jump past this block to avoid re-detecting.
    r = r + 7;
  }

  const days = (Object.values(DAY_TOKENS) as Day[]).filter((d, i, a) => a.indexOf(d) === i && daysSeen.has(d));
  return { teachers, periodCount: periodCount || 8, days: days.length ? days : [...DEFAULT_DAYS] };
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

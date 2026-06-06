import raw from "./timetable-data.json";

export type Day = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT";
export const DAYS: Day[] = ["MON", "TUE", "WED", "THU", "FRI", "SAT"];
export const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
export const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

export interface RawTeacher {
  name: string;
  schedule: Record<Day, Record<string, string>>;
}

export interface Teacher {
  id: string;
  fullName: string;       // original e.g. "MR. ABHIMANYU SINGH (PGT MATHS)"
  displayName: string;    // "ABHIMANYU SINGH" (no honorific, no designation)
  formalName: string;     // "MR. ABHIMANYU SINGH" (kept honorific, no designation)
  designation: string;    // "PGT MATHS"
  schedule: Record<Day, Record<number, string>>;
}

const HONORIFIC = /^(MR|MRS|MS|DR|SHRI|SMT)\.?\s+/i;

function stripHonorific(s: string) {
  return s.replace(HONORIFIC, "").trim();
}

export function cleanSubName(name: string): string {
  // For substitute names in tight cells: drop honorific
  return stripHonorific(splitTeachers(name)[0]);
}

export function splitTeachers(s: string): string[] {
  return s.split("/").map((x) => x.trim()).filter(Boolean);
}

function parseNameDesignation(raw: string): { formal: string; display: string; designation: string } {
  const m1 = raw.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (m1) {
    const a = m1[1].trim();
    const b = m1[2].trim();
    // Decide which is the human name (contains honorific or capitalised name words)
    if (HONORIFIC.test(b) || /\b[A-Z][A-Z]+\b/.test(b) && !/PGT|TGT|PRT|COUNS|LIB|AI\s/i.test(b)) {
      // name inside parens
      return { formal: b, display: stripHonorific(b), designation: a };
    }
    return { formal: a, display: stripHonorific(a), designation: b };
  }
  return { formal: raw, display: stripHonorific(raw), designation: "" };
}

const SUBJECT_MAP: Record<string, string> = {
  VE: "Value Education",
  VA: "Visual Arts",
  CL: "Computer Lab",
  IDA: "IDA",
  VR: "VR Room",
  ATL: "ATL Lab",
};

// Render a raw schedule cell as a student-friendly class label.
export function formatClassLabel(cell: string): string {
  if (!cell) return "";
  const t = cell.replace(/\s+/g, " ").trim();
  // Preserve uppercase markers
  if (/^(PRAC|LIB|LAB|FULL|CLA)$/i.test(t)) return t.toUpperCase();
  // Dash form: "VI C-VE" or "X B-CL"
  const dash = t.match(/^(.+?)[-\u2013](\w+)\s*(.*)$/);
  if (dash) {
    const base = dash[1].trim();
    const code = dash[2].toUpperCase();
    const tail = dash[3].trim();
    const sub = SUBJECT_MAP[code];
    if (sub) return tail ? `${base} (${sub}) ${tail}` : `${base} (${sub})`;
  }
  // Trailing space code: "VI A VE" or "VIIB LIB"
  const tail = t.match(/^(.+?)\s+(VE|VA|CL|IDA|VR|ATL|LIB|PRAC|LAB|FULL)$/i);
  if (tail) {
    const code = tail[2].toUpperCase();
    const base = tail[1].trim();
    if (["LIB", "PRAC", "LAB", "FULL"].includes(code)) return `${base} ${code}`;
    const sub = SUBJECT_MAP[code];
    if (sub) return `${base} (${sub})`;
  }
  // Glued form: "VID-VE" → "VI D (Value Education)" — split last letter as section
  const glued = t.match(/^(VI|VII|VIII|IX|XI|XII|X|V)([A-F])(.*)$/);
  if (glued) {
    const base = `${glued[1]} ${glued[2]}`;
    const rest = glued[3].replace(/^[-\s]+/, "").toUpperCase();
    if (!rest) return base;
    const sub = SUBJECT_MAP[rest];
    if (sub) return `${base} (${sub})`;
    return `${base} ${rest}`;
  }
  return t;
}

// Extract a normalised "class key" like "XI A", "VI D" — used for suspended class matching.
export function classKey(cell: string): string | null {
  if (!cell) return null;
  const t = cell.replace(/\s+/g, " ").trim().toUpperCase();
  const m = t.match(/^(XII|XI|VIII|VII|VI|IX|X|V)\s*-?\s*([A-F])\b/);
  if (!m) return null;
  return `${m[1]} ${m[2]}`;
}

export const ALL_CLASS_KEYS: string[] = (() => {
  const keys = new Set<string>();
  ["V","VI","VII","VIII","IX","X","XI","XII"].forEach((g) => {
    ["A","B","C","D","E","F"].forEach((s) => keys.add(`${g} ${s}`));
  });
  return Array.from(keys);
})();

// Is the cell a real teachable class that needs a substitute when the teacher is absent?
export function isCoverableClass(cell: string): boolean {
  if (!cell) return false;
  const t = cell.trim().toUpperCase();
  if (!t) return false;
  // CLA = clerical/admin period — not a class; skip
  if (t === "CLA") return false;
  return true;
}

function buildTeachers(): Teacher[] {
  const list: Teacher[] = [];
  (raw as RawTeacher[]).forEach((r, idx) => {
    const meta = parseNameDesignation(r.name);
    const sched: Record<Day, Record<number, string>> = {} as any;
    DAYS.forEach((d) => {
      sched[d] = {} as any;
      for (let p = 1; p <= 8; p++) sched[d][p] = (r.schedule[d]?.[String(p)] ?? "").trim();
    });
    list.push({
      id: `t${idx}`,
      fullName: r.name,
      formalName: meta.formal,
      displayName: meta.display,
      designation: meta.designation,
      schedule: sched,
    });
  });
  return list;
}

export const TEACHERS: Teacher[] = buildTeachers();

export function teacherById(id: string) {
  return TEACHERS.find((t) => t.id === id);
}

// Day-of-week helpers
export function dayFromDate(d: Date): Day | "SUN" {
  const map: Array<Day | "SUN"> = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  return map[d.getDay()];
}

export function nthSaturdayOfMonth(d: Date): number | null {
  if (d.getDay() !== 6) return null;
  return Math.floor((d.getDate() - 1) / 7) + 1;
}

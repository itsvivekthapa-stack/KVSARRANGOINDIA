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
  let formal = raw.trim();
  let designation = "";
  const m1 = raw.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (m1) {
    const a = m1[1].trim();
    const b = m1[2].trim();
    // Prefer the side that has an honorific (MR./MS./MRS.) — that's the real person.
    if (HONORIFIC.test(a) && !HONORIFIC.test(b)) { formal = a; designation = b; }
    else if (HONORIFIC.test(b) && !HONORIFIC.test(a)) { formal = b; designation = a; }
    else if (HONORIFIC.test(a)) { formal = a; designation = b; }
    else { formal = a; designation = b; }
  }
  // Collapse merged records like "MS. MANIDHI/ MS. SHAHEEN" → "MS. MANIDHI"
  // and "TGT MATHS/ MS. MANISHA YADAV" → "MS. MANISHA YADAV".
  if (formal.includes("/")) {
    const parts = formal.split("/").map((s) => s.trim()).filter(Boolean);
    const withHon = parts.find((p) => HONORIFIC.test(p));
    formal = withHon ?? parts[0];
  }
  return { formal, display: stripHonorific(formal), designation };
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
// Real arrangement sheets focus on the class+section. We drop subject codes
// (VE, AI, CT, CL, IDA, VR, ATL) and keep only PRAC/LAB markers that matter.
export function formatClassLabel(cell: string): string {
  if (!cell) return "";
  const t = cell.replace(/\s+/g, " ").trim();
  if (/^(CLA)$/i.test(t)) return "CLA";
  const key = classKey(t);
  if (key) {
    // Preserve special-location markers so the substitute knows where the
    // students physically are (lab, ground, AI room, CS room, yoga hall).
    if (/\(?\bPRAC\b\)?/i.test(t)) return `${key} (PRAC)`;
    if (/\bLAB\b/i.test(t)) return `${key} LAB`;
    if (/\bGAMES\b/i.test(t)) return `${key} GAMES`;
    if (/\bYOGA\b/i.test(t)) return `${key} YOGA`;
    if (/\bAI\b/i.test(t)) return `${key} AI`;
    if (/\bCS\b/i.test(t)) return `${key} CS`;
    return key;
  }
  return t.toUpperCase();
}

// Compose a class label with the "CLA-" accountability prefix when the
// absent teacher is the primary Class Teacher of the room. The prefix is
// display-only — downstream code must never parse it back into structured
// data.
export function withClassTeacherPrefix(label: string, isPrimaryClassTeacher: boolean): string {
  if (!label) return label;
  if (!isPrimaryClassTeacher) return label;
  if (label.startsWith("CLA-")) return label;
  return `CLA-${label}`;
}

// Extract a normalised "class key" like "XI A", "VI D" — used for suspended class matching.
export function classKey(cell: string): string | null {
  if (!cell) return null;
  const t = cell.replace(/\s+/g, " ").trim().toUpperCase();
  const m = t.match(/^(XII|XI|VIII|VII|VI|IX|X)\s*-?\s*([A-F])\b/);
  if (!m) return null;
  return `${m[1]} ${m[2]}`;
}

export const ALL_CLASS_KEYS: string[] = (() => {
  const keys = new Set<string>();
  ["VI","VII","VIII","IX","X","XI","XII"].forEach((g) => {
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

// Teacher category derived from designation (e.g. "PGT MATHS", "TGT SCIENCE", "LIBRARIAN").
export type TeacherCategory = "PGT" | "TGT" | "OTHER";
export function teacherCategory(t: { designation?: string }): TeacherCategory {
  const d = (t.designation || "").trim().toUpperCase();
  if (d.startsWith("PGT")) return "PGT";
  if (d.startsWith("TGT")) return "TGT";
  return "OTHER";
}

// Senior-secondary classes (XI/XII) — only PGT can cover them.
const SENIOR_GRADES = new Set(["XI", "XII"]);
export function canCoverCell(category: TeacherCategory, cell: string): boolean {
  const key = classKey(cell);
  if (!key) return true; // non-graded slot
  const grade = key.split(" ")[0];
  if (SENIOR_GRADES.has(grade)) return category === "PGT";
  return true;
}

export const WEEKLY_SUB_CAP = 36;

// Subject tokens we recognise on teacher designations and on raw schedule cells.
const SUBJECT_TOKENS = [
  "MATHS","MATH","PHYSICS","PHY","CHEMISTRY","CHEM","BIOLOGY","BIO",
  "ENGLISH","ENG","HINDI","HIN","SANSKRIT","SKT",
  "SST","SS","HISTORY","HIST","GEOGRAPHY","GEO","POLITICAL","POL",
  "ECONOMICS","ECO","BUSINESS","BST","ACCOUNTANCY","ACC","ACCOUNTS",
  "COMPUTER","CS","IP","INFORMATICS",
  "PE","PHE","PHYSICAL","SPORTS",
  "ART","VA","MUSIC","VE",
];

// Map raw token -> canonical bucket so MATH and MATHS, PHY and PHYSICS match.
const SUBJECT_CANON: Record<string, string> = {
  MATH: "MATHS", MATHS: "MATHS",
  PHY: "PHY", PHYSICS: "PHY",
  CHEM: "CHEM", CHEMISTRY: "CHEM",
  BIO: "BIO", BIOLOGY: "BIO",
  ENG: "ENG", ENGLISH: "ENG",
  HIN: "HIN", HINDI: "HIN",
  SKT: "SKT", SANSKRIT: "SKT",
  SST: "SST", SS: "SST",
  HIST: "HIST", HISTORY: "HIST",
  GEO: "GEO", GEOGRAPHY: "GEO",
  POL: "POL", POLITICAL: "POL",
  ECO: "ECO", ECONOMICS: "ECO",
  BST: "BST", BUSINESS: "BST",
  ACC: "ACC", ACCOUNTANCY: "ACC", ACCOUNTS: "ACC",
  CS: "CS", COMPUTER: "CS",
  IP: "IP", INFORMATICS: "IP",
  PE: "PE", PHE: "PE", PHYSICAL: "PE", SPORTS: "PE",
  ART: "ART", VA: "ART",
  MUSIC: "MUSIC",
  VE: "VE",
};

function firstSubjectToken(s: string): string | null {
  const up = (s || "").toUpperCase();
  for (const tok of SUBJECT_TOKENS) {
    const re = new RegExp(`\\b${tok}\\b`);
    if (re.test(up)) return SUBJECT_CANON[tok] ?? tok;
  }
  return null;
}

// Subject the teacher teaches, parsed from designation (e.g. "PGT MATHS" -> "MATHS").
export function teacherSubject(t: { designation?: string }): string | null {
  return firstSubjectToken(t.designation || "");
}

// Subject embedded in a schedule cell, if any (e.g. "XI E MATHS" -> "MATHS").
export function cellSubject(cell: string): string | null {
  if (!cell) return null;
  return firstSubjectToken(cell);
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

// Mutable period count: defaults to 8 but can be overridden by an uploaded timetable.
export let PERIOD_COUNT = 8;
export function setPeriodCount(n: number) {
  if (n >= 1 && n <= 12) PERIOD_COUNT = n;
}

// Replace TEACHERS in-place so the exported reference stays stable for any
// component that captured it.
export function replaceTeachers(next: Teacher[]) {
  TEACHERS.splice(0, TEACHERS.length, ...next);
}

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

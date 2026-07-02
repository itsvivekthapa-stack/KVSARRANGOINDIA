// Class / Co-class teacher resolution.
//
// The school's authoritative "CLASS TEACHERS AND CO-CLASS TEA" sheet is not
// always ingested as a first-class row set, so we derive the mapping directly
// from the active timetable: whichever teacher takes the most native periods
// in a given section during the week is the Class Teacher; the runner-up is
// the Co-Class Teacher. This gives Layer 5 a working anchor with zero DB
// dependencies and degrades gracefully when data is thin.
import { DAYS, TEACHERS, Teacher, classKey } from "./timetable";

interface Tally {
  teacher: Teacher;
  count: number;
}

let cachedFor = -1;
let primary = new Map<string, Teacher>();
let co = new Map<string, Teacher>();

function rebuild() {
  const buckets = new Map<string, Map<string, Tally>>();
  TEACHERS.forEach((t) => {
    DAYS.forEach((d) => {
      const row = t.schedule[d] || {};
      for (let p = 1; p <= 8; p++) {
        const key = classKey(String(row[p] ?? ""));
        if (!key) continue;
        let b = buckets.get(key);
        if (!b) {
          b = new Map();
          buckets.set(key, b);
        }
        const existing = b.get(t.id);
        if (existing) existing.count += 1;
        else b.set(t.id, { teacher: t, count: 1 });
      }
    });
  });
  primary = new Map();
  co = new Map();
  buckets.forEach((b, key) => {
    const sorted = Array.from(b.values()).sort(
      (a, z) => z.count - a.count || a.teacher.displayName.localeCompare(z.teacher.displayName),
    );
    if (sorted[0]) primary.set(key, sorted[0].teacher);
    if (sorted[1]) co.set(key, sorted[1].teacher);
  });
}

function ensureFresh() {
  if (cachedFor === TEACHERS.length && primary.size > 0) return;
  cachedFor = TEACHERS.length;
  rebuild();
}

export function getClassTeacher(key: string | null): Teacher | null {
  if (!key) return null;
  ensureFresh();
  return primary.get(key) ?? null;
}

export function getCoClassTeacher(key: string | null): Teacher | null {
  if (!key) return null;
  ensureFresh();
  return co.get(key) ?? null;
}

// Force a cache rebuild — useful after replaceTeachers().
export function invalidateClassTeacherCache() {
  cachedFor = -1;
  primary.clear();
  co.clear();
}

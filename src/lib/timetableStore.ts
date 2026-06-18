// Runtime timetable store. Loads the active timetable from Supabase and replaces
// the in-memory TEACHERS array. Falls back to the bundled 2026 JSON when the
// database has no active version yet (first deploy).
import { supabase } from "@/integrations/supabase/client";
import { DAYS, Day, TEACHERS, Teacher, replaceTeachers, setPeriodCount } from "./timetable";

type Listener = () => void;
const listeners = new Set<Listener>();
let version = 0;
let ready = false;
let activeVersionId: string | null = null;
let activeVersionLabel: string | null = null;
let activePeriodCount = 8;
let activeDays: Day[] = [...DAYS];

export function subscribe(l: Listener) {
  listeners.add(l);
  return () => listeners.delete(l);
}
function emit() {
  version++;
  listeners.forEach((l) => l());
}

export function getTimetableVersion() {
  return version;
}
export function isTimetableReady() {
  return ready;
}
export function getActiveVersionMeta() {
  return { id: activeVersionId, label: activeVersionLabel, periodCount: activePeriodCount, days: activeDays };
}

const HONORIFIC = /^(MR|MRS|MS|DR|SHRI|SMT)\.?\s+/i;

function teacherFromRow(row: any): Teacher {
  const honorific: string = row.honorific ?? "";
  const name: string = row.name ?? "";
  const designation: string = row.designation ?? "";
  const formal = honorific ? `${honorific.replace(/\.$/, "")}. ${name}`.trim() : name;
  const display = name.replace(HONORIFIC, "").trim();
  const fullName = designation ? `${formal} (${designation})` : formal;
  const sched: Record<Day, Record<number, string>> = {} as any;
  DAYS.forEach((d) => {
    sched[d] = {} as any;
    const day = row.schedule?.[d] ?? {};
    for (let p = 1; p <= 8; p++) sched[d][p] = String(day?.[String(p)] ?? day?.[p] ?? "").trim();
  });
  return {
    id: row.id,
    fullName,
    formalName: formal,
    displayName: display,
    designation,
    schedule: sched,
  };
}

export async function loadActiveTimetable(): Promise<void> {
  try {
    const { data: ver } = await supabase
      .from("timetable_versions")
      .select("id,label,period_count,days")
      .eq("is_active", true)
      .maybeSingle();
    if (!ver) {
      ready = true;
      emit();
      return;
    }
    const { data: rows } = await supabase
      .from("teachers")
      .select("id,honorific,name,designation,schedule,sort_order")
      .eq("version_id", ver.id)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });
    if (!rows || rows.length === 0) {
      ready = true;
      emit();
      return;
    }
    activeVersionId = ver.id;
    activeVersionLabel = ver.label;
    activePeriodCount = ver.period_count ?? 8;
    activeDays = (ver.days ?? DAYS) as Day[];
    setPeriodCount(activePeriodCount);
    replaceTeachers(rows.map(teacherFromRow));
    ready = true;
    emit();
  } catch (e) {
    console.error("loadActiveTimetable failed", e);
    ready = true;
    emit();
  }
}

// Convenience: hook into TEACHERS reference (kept stable; mutated in-place).
export { TEACHERS };

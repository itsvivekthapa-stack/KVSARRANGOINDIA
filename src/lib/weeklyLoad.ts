import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";

// Mon..Sat window containing `date` (Sun rolls back to previous week's Mon).
export function weekWindow(date: Date): { startISO: string; endISO: string } {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const dow = d.getDay(); // 0 Sun .. 6 Sat
  const offsetToMon = dow === 0 ? -6 : 1 - dow;
  const mon = new Date(d);
  mon.setDate(d.getDate() + offsetToMon);
  const sat = new Date(mon);
  sat.setDate(mon.getDate() + 5);
  return { startISO: format(mon, "yyyy-MM-dd"), endISO: format(sat, "yyyy-MM-dd") };
}

// Load Mon..Sat substitution counts per teacher, excluding `excludeDateISO`
// (the day currently being edited so re-generating it doesn't double-count).
export async function loadWeeklySubCounts(
  date: Date,
  excludeDateISO?: string,
): Promise<Map<string, number>> {
  const { startISO, endISO } = weekWindow(date);
  const counts = new Map<string, number>();
  const { data, error } = await supabase
    .from("arrangement_runs")
    .select("arrangement_date, assignments")
    .gte("arrangement_date", startISO)
    .lte("arrangement_date", endISO);
  if (error || !data) return counts;
  for (const row of data as Array<{ arrangement_date: string; assignments: Record<string, number> | null }>) {
    if (excludeDateISO && row.arrangement_date === excludeDateISO) continue;
    const a = row.assignments ?? {};
    for (const [tid, n] of Object.entries(a)) {
      counts.set(tid, (counts.get(tid) ?? 0) + (Number(n) || 0));
    }
  }
  return counts;
}

// Same as loadWeeklySubCounts but never excludes a date — used by the
// "This week's workload" panel which wants the full Mon..Sat picture.
export async function loadWeeklySubCountsLive(date: Date): Promise<Map<string, number>> {
  return loadWeeklySubCounts(date);
}

export async function saveArrangementRun(
  dateISO: string,
  day: string,
  periodCount: number,
  assignments: Record<string, number>,
  generatedById?: string | null,
  generatedByName?: string | null,
): Promise<void> {
  await supabase
    .from("arrangement_runs")
    .upsert(
      {
        arrangement_date: dateISO,
        day,
        period_count: periodCount,
        assignments,
        generated_by: generatedById ?? null,
        generated_by_name: generatedByName ?? null,
      },
      { onConflict: "arrangement_date" },
    );
}

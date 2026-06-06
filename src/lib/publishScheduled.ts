import { supabase } from "@/integrations/supabase/client";

let lastRun = 0;

// Best-effort: ask backend to promote any due scheduled arrangements.
// Throttled so we don't hammer it on every render.
export async function publishDueArrangements(force = false): Promise<number> {
  const now = Date.now();
  if (!force && now - lastRun < 20_000) return 0;
  lastRun = now;
  try {
    const { data, error } = await supabase.rpc("publish_due_arrangements");
    if (error) return 0;
    return (data as number) ?? 0;
  } catch {
    return 0;
  }
}

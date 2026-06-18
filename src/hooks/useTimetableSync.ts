import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { loadActiveTimetable, subscribe, getTimetableVersion, isTimetableReady } from "@/lib/timetableStore";

let started = false;

export function useTimetableSync() {
  const version = useSyncExternalStore(subscribe, getTimetableVersion, () => 0);
  const ready = useSyncExternalStore(subscribe, isTimetableReady, () => false);

  useEffect(() => {
    if (!started) {
      started = true;
      void loadActiveTimetable();
    }
    const channel = supabase
      .channel("timetable-rt")
      .on("postgres_changes", { event: "*", schema: "public", table: "timetable_versions" }, () => {
        void loadActiveTimetable();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "teachers" }, () => {
        void loadActiveTimetable();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  return { version, ready };
}

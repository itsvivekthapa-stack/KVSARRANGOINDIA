import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Subscribe to live changes on `public.arrangements` and invoke `onChange`
 * whenever a row is inserted/updated/deleted. The channel is created in an
 * effect and torn down on unmount to avoid subscription leaks.
 */
export function useArrangementsRealtime(onChange: () => void) {
  useEffect(() => {
    const channel = supabase
      .channel("arrangements-rt")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "arrangements" },
        () => onChange(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

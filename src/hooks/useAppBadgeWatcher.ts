import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { setAppBadge } from "@/lib/appBadge";

const LAST_SEEN_ID_KEY = "arrango:lastSeenActiveId";
const LAST_SEEN_AT_KEY = "arrango:lastSeenAt";

type Row = { id: string; uploaded_at: string; status: string };

async function computeUnread(): Promise<number> {
  const lastSeenAt = localStorage.getItem(LAST_SEEN_AT_KEY);
  const lastSeenId = localStorage.getItem(LAST_SEEN_ID_KEY);
  // Fetch recent published (active) arrangements
  const { data } = await supabase
    .from("arrangements")
    .select("id,uploaded_at,status")
    .eq("status", "active")
    .order("uploaded_at", { ascending: false })
    .limit(10);
  const rows = (data ?? []) as Row[];
  if (rows.length === 0) return 0;
  if (!lastSeenAt) {
    // first-ever visit: don't nag with a badge for existing content
    localStorage.setItem(LAST_SEEN_ID_KEY, rows[0].id);
    localStorage.setItem(LAST_SEEN_AT_KEY, rows[0].uploaded_at);
    return 0;
  }
  const latest = rows[0];
  if (latest.id === lastSeenId) return 0;
  const seenTs = new Date(lastSeenAt).getTime();
  const unread = rows.filter((r) => new Date(r.uploaded_at).getTime() > seenTs).length;
  return Math.max(1, unread);
}

async function refreshBadge() {
  const n = await computeUnread();
  void setAppBadge(n);
}

export async function markLatestArrangementSeen(id: string, uploadedAt: string) {
  const prev = localStorage.getItem(LAST_SEEN_ID_KEY);
  if (prev === id) {
    void setAppBadge(0);
    return;
  }
  localStorage.setItem(LAST_SEEN_ID_KEY, id);
  localStorage.setItem(LAST_SEEN_AT_KEY, uploadedAt);
  void setAppBadge(0);
}

/** Mount once (in <App/>) — keeps the app-icon badge in sync globally. */
export function useAppBadgeWatcher() {
  useEffect(() => {
    void refreshBadge();
    const onVis = () => {
      if (document.visibilityState === "visible") void refreshBadge();
    };
    document.addEventListener("visibilitychange", onVis);
    const channel = supabase
      .channel("app-badge-arrangements")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "arrangements" },
        () => { void refreshBadge(); },
      )
      .subscribe();
    // Safety net: re-check every 2 min in case realtime drops
    const iv = setInterval(() => { void refreshBadge(); }, 120_000);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      supabase.removeChannel(channel);
      clearInterval(iv);
    };
  }, []);
}

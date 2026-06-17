import { useEffect, useMemo, useState } from "react";
import { Download, CalendarDays, Calendar, Inbox, Clock } from "lucide-react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { publishDueArrangements } from "@/lib/publishScheduled";
import { useArrangementsRealtime } from "@/hooks/useArrangementsRealtime";
import { parseDateOnly } from "@/lib/utils";

interface Arrangement {
  id: string;
  title: string;
  file_url: string;
  file_type: string;
  status: string;
  notes: string | null;
  arrangement_date: string;
  uploaded_at: string;
  uploaded_by_name: string | null;
  scheduled_publish_at: string | null;
}

const isVisible = (a: Arrangement, now: number) =>
  a.status === "active" ||
  a.status === "archived" ||
  (a.status === "scheduled" && a.scheduled_publish_at && new Date(a.scheduled_publish_at).getTime() <= now);

export default function Student() {
  useDocumentTitle("Today's Arrangement — KVS Arrango | PM SHRI KV No. 2 Delhi Cantt");
  const [all, setAll] = useState<Arrangement[]>([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(Date.now());

  const reload = async () => {
    await publishDueArrangements(true);
    const { data } = await supabase
      .from("arrangements")
      .select("id,title,file_url,file_type,status,notes,arrangement_date,uploaded_at,uploaded_by_name,scheduled_publish_at")
      .order("uploaded_at", { ascending: false })
      .limit(60);
    setAll((data ?? []) as Arrangement[]);
    setLoading(false);
  };

  useEffect(() => {
    reload();
    let tick: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (!tick) tick = setInterval(() => setNow(Date.now()), 1000);
    };
    const stop = () => {
      if (tick) { clearInterval(tick); tick = null; }
    };
    const onVis = () => {
      if (document.visibilityState === "visible") { reload(); start(); } else { stop(); }
    };
    start();
    document.addEventListener("visibilitychange", onVis);
    return () => { stop(); document.removeEventListener("visibilitychange", onVis); };
  }, []);

  useArrangementsRealtime(() => { reload(); });

  // When a scheduled arrangement passes its publish time, force a reload so it
  // is promoted to active and shown immediately.
  const upcomingDue = all.some(
    (a) => a.status === "scheduled" && a.scheduled_publish_at && new Date(a.scheduled_publish_at).getTime() <= now,
  );
  useEffect(() => {
    if (upcomingDue) reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upcomingDue]);

  const { active, previous, upcoming } = useMemo(() => {
    const visible = all.filter((a) => isVisible(a, now));
    const upcoming = all
      .filter((a) => a.status === "scheduled" && a.scheduled_publish_at && new Date(a.scheduled_publish_at).getTime() > now)
      .sort((a, b) => new Date(a.scheduled_publish_at!).getTime() - new Date(b.scheduled_publish_at!).getTime());
    const active = visible.find((a) => a.status === "active")
      ?? visible.find((a) => a.status === "scheduled")
      ?? null;
    const previous = visible.filter((a) => a.id !== active?.id);
    return { active, previous, upcoming };
  }, [all, now]);

  return (
    <div className="min-h-dvh flex flex-col bg-background overflow-x-hidden">
      <SiteHeader variant="student" />

      <main className="flex-1 container py-6 sm:py-10 animate-fade-in">
        <div className="mb-6 sm:mb-10">
          <h1 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-semibold leading-tight">
            {active ? format(parseDateOnly(active.arrangement_date), "EEEE, d MMMM yyyy") : "No arrangement today"}
          </h1>
        </div>

        {loading ? (
          <Skeleton className="h-[420px] w-full rounded-md" />
        ) : active ? (
          <ActiveArrangementCard a={active} />
        ) : (
          <EmptyState />
        )}

        {upcoming.length > 0 && (
          <div className="mt-12 sm:mt-16 fade-in-up">
            <h2 className="font-serif text-xl sm:text-2xl font-semibold mb-4">Scheduled arrangements</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {upcoming.map((a) => <UpcomingCard key={a.id} a={a} now={now} />)}
            </div>
          </div>
        )}

        <div className="mt-12 sm:mt-16">
          <div className="flex items-end justify-between mb-6">
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold">Previous arrangements</h2>
            <p className="text-sm text-muted-foreground hidden sm:block">
              {previous.length} {previous.length === 1 ? "record" : "records"}
            </p>
          </div>
          {previous.length === 0 ? (
            <p className="text-muted-foreground text-sm py-8">No previous arrangements yet.</p>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {previous.map((a) => <PreviousCard key={a.id} a={a} />)}
            </div>
          )}
        </div>
      </main>
      <SiteFooter home />
    </div>
  );
}

function ActiveArrangementCard({ a }: { a: Arrangement }) {
  const isImage = a.file_type.startsWith("image/");
  return (
    <article className="institutional-card overflow-hidden fade-in-up">
      <div className="grid lg:grid-cols-5">
        <div className="lg:col-span-3 bg-muted/40 border-b lg:border-b-0 lg:border-r border-border flex items-center justify-center min-h-[320px] sm:min-h-[460px] p-4">
          {isImage ? (
            <img src={a.file_url} alt={a.title} className="max-h-[560px] w-auto object-contain rounded-sm shadow-institutional" />
          ) : (
            <iframe src={`${a.file_url}#view=FitH&toolbar=0`} title={a.title}
              className="w-full h-[460px] sm:h-[560px] rounded-sm bg-white shadow-institutional border border-border" />
          )}
        </div>
        <div className="lg:col-span-2 p-6 sm:p-9 flex flex-col">
          <h3 className="font-serif text-2xl sm:text-3xl font-semibold leading-tight mb-3">{a.title}</h3>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-4">
            <Calendar className="h-4 w-4" />
            {format(parseDateOnly(a.arrangement_date), "EEEE, d MMMM yyyy")}
          </div>
          {a.notes && (
            <p className="text-sm text-foreground/80 leading-relaxed mb-6 border-l-2 border-primary/30 pl-3">{a.notes}</p>
          )}
          <div className="mt-auto pt-6 border-t border-border">
            <Button asChild size="lg" className="w-full gap-2">
              <a href={a.file_url} target="_blank" rel="noopener noreferrer" download>
                <Download className="h-4 w-4" /> Download arrangement
              </a>
            </Button>
            {a.uploaded_by_name && (
              <p className="text-xs text-muted-foreground mt-3 text-center">Issued by {a.uploaded_by_name}</p>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

function formatCountdown(ms: number) {
  if (ms <= 0) return "now";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m ${sec}s`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

function UpcomingCard({ a, now }: { a: Arrangement; now: number }) {
  const when = new Date(a.scheduled_publish_at!);
  const remaining = when.getTime() - now;
  return (
    <div className="institutional-card lift-hover p-5">
      <div className="flex items-start gap-3 mb-3">
        <div className="h-10 w-10 rounded-md bg-primary-soft text-primary flex items-center justify-center shrink-0">
          <Clock className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="font-medium text-sm sm:text-base truncate">{a.title}</h4>
          <p className="text-xs text-muted-foreground mt-0.5">{format(parseDateOnly(a.arrangement_date), "EEEE, d MMM")}</p>
        </div>
      </div>
      <div className="rounded-md bg-primary-soft/50 border border-primary/15 px-3 py-2">
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Releases in</p>
        <p className="font-mono text-base font-semibold text-primary tabular-nums">{formatCountdown(remaining)}</p>
        <p className="text-[11px] text-muted-foreground mt-1">{format(when, "EEE, d MMM · HH:mm")}</p>
      </div>
    </div>
  );
}

function PreviousCard({ a }: { a: Arrangement }) {
  return (
    <a href={a.file_url} target="_blank" rel="noopener noreferrer"
      className="institutional-card aura-hover p-5 focus-ring block group">
      <div className="flex items-start gap-4">
        <div className="h-11 w-11 rounded-md bg-primary-soft text-primary flex items-center justify-center shrink-0">
          <CalendarDays className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="font-medium text-sm sm:text-base truncate group-hover:text-primary transition-colors">{a.title}</h4>
          <p className="text-xs text-muted-foreground mt-1">{format(parseDateOnly(a.arrangement_date), "d MMM yyyy")}</p>
        </div>
      </div>
    </a>
  );
}

function EmptyState() {
  return (
    <div className="institutional-card p-12 sm:p-16 text-center">
      <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-5">
        <Inbox className="h-7 w-7 text-muted-foreground" />
      </div>
      <h3 className="font-serif text-xl font-semibold mb-2">Nothing published yet</h3>
      <p className="text-muted-foreground text-sm">Today's arrangement hasn't been published yet.</p>
    </div>
  );
}

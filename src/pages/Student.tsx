import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Calendar, Clock, Minus, Expand, Shrink, RotateCw } from "lucide-react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { SiteFooter } from "@/components/SiteFooter";
import { Skeleton } from "@/components/ui/skeleton";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import kvsLogo from "@/assets/kvs-logo.png";
import arrangoWordmark from "@/assets/arrango-wordmark.png";
import studyDesk from "@/assets/home/study-desk.png.asset.json";
import { assetUrl } from "@/lib/assetUrl";
import { publishDueArrangements } from "@/lib/publishScheduled";
import { useArrangementsRealtime } from "@/hooks/useArrangementsRealtime";
import { parseDateOnly, cn } from "@/lib/utils";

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
    const start = () => { if (!tick) tick = setInterval(() => setNow(Date.now()), 1000); };
    const stop = () => { if (tick) { clearInterval(tick); tick = null; } };
    const onVis = () => {
      if (document.visibilityState === "visible") { reload(); start(); } else { stop(); }
    };
    start();
    document.addEventListener("visibilitychange", onVis);
    return () => { stop(); document.removeEventListener("visibilitychange", onVis); };
  }, []);

  useArrangementsRealtime(() => { reload(); });

  const upcomingDue = all.some(
    (a) => a.status === "scheduled" && a.scheduled_publish_at && new Date(a.scheduled_publish_at).getTime() <= now,
  );
  useEffect(() => {
    if (upcomingDue) reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upcomingDue]);

  const { active, upcoming } = useMemo(() => {
    const visible = all.filter((a) => isVisible(a, now));
    const upcoming = all
      .filter((a) => a.status === "scheduled" && a.scheduled_publish_at && new Date(a.scheduled_publish_at).getTime() > now)
      .sort((a, b) => new Date(a.scheduled_publish_at!).getTime() - new Date(b.scheduled_publish_at!).getTime());
    const active = visible.find((a) => a.status === "active")
      ?? visible.find((a) => a.status === "scheduled")
      ?? null;
    return { active, upcoming };
  }, [all, now]);

  return (
    <div className="theme-mint min-h-dvh flex flex-col overflow-x-hidden">
      <header className="sticky top-0 z-30 w-full mint-header">
        <div className="container flex h-16 items-center justify-between gap-2">
          <Link to="/" aria-label="KVS Arrango — Home" className="flex items-center gap-2.5 min-w-0">
            <img src={kvsLogo} alt="" aria-hidden className="h-8 w-8 object-contain" draggable={false} />
            <img src={arrangoWordmark} alt="KVS Arrango" className="h-6 sm:h-7 object-contain" draggable={false} />
          </Link>
          <nav className="flex items-center gap-1">
            <Link to="/student" className="mint-link mint-link-active">Student</Link>
            <Link to="/auth" className="mint-link">Administration</Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 container py-6 sm:py-10 lg:py-14 animate-fade-in">
        <div className="mb-6 sm:mb-10">
          <p className="mint-eyebrow mb-2">Today's arrangement</p>
          <h1 className="mint-display text-2xl sm:text-4xl lg:text-5xl font-bold leading-tight text-[color:var(--mint-ink)]">
            {active ? format(parseDateOnly(active.arrangement_date), "EEEE, d MMMM yyyy") : "Nothing published yet"}
          </h1>
        </div>


        {loading ? (
          <Skeleton className="h-[60vh] w-full rounded-md" />
        ) : active ? (
          <ActiveArrangementCard a={active} />
        ) : (
          <EmptyState />
        )}

        {upcoming.length > 0 && (
          <div className="mt-10 sm:mt-14 fade-in-up">
            <h2 className="font-serif text-lg sm:text-2xl font-semibold mb-4">Scheduled arrangements</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {upcoming.map((a) => <UpcomingCard key={a.id} a={a} now={now} />)}
            </div>
          </div>
        )}
      </main>
      <SiteFooter home />
    </div>
  );
}

function ActiveArrangementCard({ a }: { a: Arrangement }) {
  const isImage = a.file_type.startsWith("image/");
  const [minimized, setMinimized] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [rotation, setRotation] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onFsChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await wrapRef.current?.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch { /* noop */ }
  };

  const rotate = () => setRotation((r) => (r + 90) % 360);
  const isSideways = rotation % 180 !== 0;

  return (
    <article className="institutional-card overflow-hidden fade-in-up">
      {/* Meta header */}
      <div className="px-4 sm:px-6 py-4 border-b border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-serif text-base sm:text-xl lg:text-2xl font-semibold leading-tight break-words">{a.title}</h3>
          <div className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground mt-1">
            <Calendar className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{format(parseDateOnly(a.arrangement_date), "EEEE, d MMMM yyyy")}</span>
          </div>
        </div>
        {a.uploaded_by_name && (
          <p className="text-xs text-muted-foreground sm:text-right shrink-0">Issued by {a.uploaded_by_name}</p>
        )}
      </div>

      {a.notes && (
        <p className="text-sm text-foreground/80 leading-relaxed px-4 sm:px-6 py-3 border-b border-border border-l-2 border-l-primary/30 whitespace-pre-wrap break-words">{a.notes}</p>
      )}

      {/* Viewer */}
      <div
        ref={wrapRef}
        className={cn(
          "relative bg-muted/40",
          fullscreen && "bg-background"
        )}
      >
        {/* Controls */}
        <div className="absolute top-3 right-3 z-20 flex items-center rounded-full bg-background/90 backdrop-blur-md border border-border shadow-md overflow-hidden">
          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            aria-label={minimized ? "Restore size" : "Minimize"}
            title={minimized ? "Restore" : "Minimize"}
            className="h-9 w-9 inline-flex items-center justify-center text-foreground/70 hover:text-foreground hover:bg-muted transition-colors"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="h-5 w-px bg-border" aria-hidden />
          <button
            type="button"
            onClick={rotate}
            aria-label="Rotate 90 degrees"
            title="Rotate"
            className="h-9 w-9 inline-flex items-center justify-center text-foreground/70 hover:text-foreground hover:bg-muted transition-colors"
          >
            <RotateCw className="h-4 w-4" />
          </button>
          <span className="h-5 w-px bg-border" aria-hidden />
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            title={fullscreen ? "Exit fullscreen" : "Fullscreen"}
            className="h-9 w-9 inline-flex items-center justify-center text-foreground/70 hover:text-foreground hover:bg-muted transition-colors"
          >
            {fullscreen ? <Shrink className="h-4 w-4" /> : <Expand className="h-4 w-4" />}
          </button>
        </div>

        <div
          className={cn(
            "flex items-center justify-center overflow-hidden px-3 sm:px-4 pb-3 sm:pb-4 pt-14 sm:pt-16 transition-all duration-300",
            fullscreen
              ? "h-screen w-screen"
              : minimized
                ? "h-[160px]"
                : ""
          )}
        >
          {isImage ? (
            <img
              src={a.file_url}
              alt={a.title}
              style={{ transform: `rotate(${rotation}deg)` }}
              className={cn(
                "object-contain rounded-sm shadow-institutional transition-transform duration-300 h-auto",
                fullscreen ? "max-h-full max-w-full w-auto" : "max-w-full max-h-[82vh] w-auto mx-auto"
              )}
            />
          ) : (
            <iframe
              src={`${a.file_url}#view=FitH&toolbar=0`}
              title={a.title}
              style={{ transform: `rotate(${rotation}deg)` }}
              className={cn(
                "rounded-sm bg-white shadow-institutional border border-border transition-transform duration-300 w-full",
                fullscreen ? "h-full" : "h-[75vh]",
                isSideways && !fullscreen && "h-[85vw] w-[90vh]"
              )}
            />
          )}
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
    <div className="institutional-card lift-hover p-4 sm:p-5">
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

function EmptyState() {
  return (
    <div className="mint-card p-8 sm:p-14 text-center flex flex-col items-center">
      <div className="relative w-full max-w-[320px] mb-6">
        <img
          src={assetUrl(studyDesk)}
          alt=""
          aria-hidden
          className="w-full h-auto object-contain mint-float-slow"
          draggable={false}
          decoding="async"
        />
      </div>
      <h3 className="mint-display text-xl sm:text-2xl font-semibold text-[color:var(--mint-ink)] mb-2">
        No arrangement is out yet
      </h3>
      <p className="text-sm text-[color:var(--mint-ink-soft)] max-w-md">
        Today's sheet hasn't been published. Check back a little later — it will appear here the moment administration releases it.
      </p>
    </div>
  );
}


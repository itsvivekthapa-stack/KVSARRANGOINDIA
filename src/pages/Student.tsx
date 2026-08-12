import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { Calendar, Clock, Minus, Expand, Shrink, RotateCw, ZoomIn, ZoomOut, Maximize2 } from "lucide-react";
import QuickPinchZoom, { make3dTransformValue } from "react-quick-pinch-zoom";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { SiteFooter } from "@/components/SiteFooter";
import { Skeleton } from "@/components/ui/skeleton";
import { M3Loader } from "@/components/ui/m3-loader";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import kvsLogo from "@/assets/kvs-logo.png";
import arrangoWordmark from "@/assets/arrango-wordmark.png";
import pmshriLogo from "@/assets/home2/pmshri-logo.png.asset.json";
import studyDesk from "@/assets/home/study-desk.png.asset.json";
import { assetUrl } from "@/lib/assetUrl";
import { publishDueArrangements } from "@/lib/publishScheduled";
import { useArrangementsRealtime } from "@/hooks/useArrangementsRealtime";
import { markLatestArrangementSeen } from "@/hooks/useAppBadgeWatcher";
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
  const [now, setNow] = useState(() => Date.now());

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

  // Viewing the latest active arrangement clears the app-icon badge.
  useEffect(() => {
    if (active && active.status === "active") {
      markLatestArrangementSeen(active.id, active.uploaded_at);
    }
  }, [active?.id, active?.status, active?.uploaded_at]);

  return (
    <div className="theme-mint min-h-dvh flex flex-col overflow-x-hidden">
      <header
        className="sticky top-0 z-30 w-full mint-header"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-2.5 px-3 py-2.5 sm:h-20 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 sm:py-0">
          <Link
            to="/"
            aria-label="PM SHRI Kendriya Vidyalaya · KVS Arrango — Home"
            className="flex min-w-0 items-center justify-center gap-1.5 sm:justify-start sm:gap-2.5"
          >
            <img src={assetUrl(pmshriLogo)} alt="PM SHRI" className="h-6 w-auto shrink-0 object-contain sm:h-10" draggable={false} decoding="async" />
            <span className="h-4 w-px shrink-0 bg-[color:var(--mint-line)] sm:h-7" aria-hidden />
            <img src={kvsLogo} alt="Kendriya Vidyalaya Sangathan" className="h-6 w-auto shrink-0 object-contain sm:h-10" draggable={false} decoding="async" />
            <span className="h-4 w-px shrink-0 bg-[color:var(--mint-line)] sm:h-7" aria-hidden />
            <img src={arrangoWordmark} alt="KVS Arrango" className="h-[14px] min-w-0 max-w-[90px] object-contain sm:h-6 sm:max-w-[150px]" draggable={false} decoding="async" />
          </Link>
          <nav aria-label="Primary navigation" className="grid w-full grid-cols-2 items-center gap-1 rounded-xl bg-black/5 p-0.5 border-2 border-black/10 sm:flex sm:w-auto sm:bg-transparent sm:p-0 sm:border-0">
            <Link to="/student" aria-current="page" className="mint-link mint-link-active text-center font-bold text-xs sm:text-sm py-1.5 sm:py-2">Student</Link>
            <Link to="/auth" className="mint-link text-center font-bold text-xs sm:text-sm py-1.5 sm:py-2">Administration</Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 container px-3 py-5 sm:px-6 sm:py-10 lg:py-14 animate-fade-in">
        {active && (
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-4 sm:mb-8">
            <h1 className="font-serif text-lg sm:text-3xl lg:text-4xl font-black leading-tight text-black">
              {format(parseDateOnly(active.arrangement_date), "EEEE, d MMMM yyyy")}
            </h1>
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-black/5 border border-black/10 text-[10px] sm:text-xs font-bold text-black/60">
              <Clock className="h-3 w-3" />
              <span>LIVE UPDATES ACTIVE</span>
            </div>
          </div>
        )}


        {loading ? (
          <div className="flex flex-col items-center justify-center min-h-[40vh] space-y-6">
            <M3Loader variant="creative" />
            <div className="space-y-3 w-full max-w-2xl">
              <Skeleton className="h-[40vh] w-full rounded-xl border-2 border-black/10" />
              <div className="flex gap-4">
                <Skeleton className="h-10 w-32 rounded-full" />
                <Skeleton className="h-10 w-32 rounded-full" />
              </div>
            </div>
          </div>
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
  const pinchRef = useRef<any>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [currentScale, setCurrentScale] = useState(1);

  const onUpdate = useCallback(({ x, y, scale }: { x: number; y: number; scale: number }) => {
    if (contentRef.current) {
      const value = make3dTransformValue({ x, y, scale });
      contentRef.current.style.setProperty("transform", value);
      setCurrentScale(scale);
    }
  }, []);

  const zoomIn = () => pinchRef.current?.scaleTo({ scale: currentScale + 0.5, x: 0, y: 0 });
  const zoomOut = () => pinchRef.current?.scaleTo({ scale: Math.max(1, currentScale - 0.5), x: 0, y: 0 });
  const resetZoom = () => pinchRef.current?.scaleTo({ scale: 1, x: 0, y: 0 });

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
    <article className="m3-card overflow-hidden fade-in-up">
      {/* Meta header */}
      <div className="px-3.5 sm:px-6 py-3 sm:py-4 border-b-2 border-black flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-2 bg-white">
        <div className="min-w-0">
          <h3 className="font-serif text-sm sm:text-xl lg:text-2xl font-semibold leading-tight break-words text-black">{a.title}</h3>
          <div className="flex items-center gap-2 text-[10px] sm:text-sm text-black/60 mt-0.5 sm:mt-1">
            <Calendar className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" />
            <span className="truncate">{format(parseDateOnly(a.arrangement_date), "EEEE, d MMMM yyyy")}</span>
          </div>
        </div>
        {a.uploaded_by_name && (
          <p className="text-[10px] text-black/60 sm:text-right shrink-0 font-medium">Issued by {a.uploaded_by_name}</p>
        )}
      </div>

      {a.notes && (
        <p className="text-xs sm:text-sm text-black/80 leading-relaxed px-3.5 sm:px-6 py-2.5 sm:py-3 border-b-2 border-black border-l-[4px] sm:border-l-[6px] border-l-black bg-white whitespace-pre-wrap break-words">{a.notes}</p>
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
        <div className="absolute top-2 right-2 sm:top-3 sm:right-3 z-30 flex items-center rounded-lg bg-white border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] overflow-hidden">
          <button
            type="button"
            onClick={zoomIn}
            aria-label="Zoom in"
            title="Zoom in"
            className="h-8 w-8 sm:h-9 sm:w-9 inline-flex items-center justify-center text-black hover:bg-black hover:text-white transition-colors border-r-2 border-black"
          >
            <ZoomIn className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>
          <button
            type="button"
            onClick={zoomOut}
            aria-label="Zoom out"
            title="Zoom out"
            className="h-8 w-8 sm:h-9 sm:w-9 inline-flex items-center justify-center text-black hover:bg-black hover:text-white transition-colors border-r-2 border-black"
          >
            <ZoomOut className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>
          <button
            type="button"
            onClick={resetZoom}
            aria-label="Reset zoom"
            title="Reset zoom"
            className="h-8 w-8 sm:h-9 sm:w-9 inline-flex items-center justify-center text-black hover:bg-black hover:text-white transition-colors border-r-2 border-black font-bold text-[9px] sm:text-[10px]"
          >
            1:1
          </button>
          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            aria-label={minimized ? "Restore size" : "Minimize"}
            title={minimized ? "Restore" : "Minimize"}
            className="h-8 w-8 sm:h-9 sm:w-9 inline-flex items-center justify-center text-black hover:bg-black hover:text-white transition-colors border-r-2 border-black"
          >
            <Minus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>
          <button
            type="button"
            onClick={rotate}
            aria-label="Rotate 90 degrees"
            title="Rotate"
            className="h-8 w-8 sm:h-9 sm:w-9 inline-flex items-center justify-center text-black hover:bg-black hover:text-white transition-colors border-r-2 border-black"
          >
            <RotateCw className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            title={fullscreen ? "Exit fullscreen" : "Fullscreen"}
            className="h-8 w-8 sm:h-9 sm:w-9 inline-flex items-center justify-center text-black hover:bg-black hover:text-white transition-colors"
          >
            {fullscreen ? <Shrink className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : <Maximize2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
          </button>
        </div>

        <div
          className={cn(
            "relative flex items-center justify-center overflow-hidden transition-all duration-300",
            fullscreen
              ? "h-screen w-screen"
              : minimized
                ? "h-[160px]"
                : "h-[75vh]"
          )}
        >
          <QuickPinchZoom
            ref={pinchRef}
            onUpdate={onUpdate}
            wheelScaleFactor={0.002}
            draggableUnZoomed={false}
            enabled={!minimized}
          >
            <div ref={contentRef} className="w-full h-full flex items-center justify-center">
              {isImage ? (
                <img
                  src={a.file_url}
                  alt={a.title}
                  style={{ transform: `rotate(${rotation}deg)` }}
                  className={cn(
                    "object-contain rounded-lg border-2 border-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] sm:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-transform duration-300 h-auto",
                    fullscreen ? "max-h-full max-w-full w-auto" : "max-w-full max-h-[65vh] sm:max-h-[82vh] w-auto mx-auto"
                  )}
                />
              ) : (
                <div className="w-full h-full p-2 sm:p-4">
                  <iframe
                    src={`${a.file_url}#view=Fit&toolbar=0&navpanes=0`}
                    title={a.title}
                    loading="lazy"
                    style={{ transform: `rotate(${rotation}deg)` }}
                    className={cn(
                      "rounded-lg bg-white shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] sm:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] border-2 border-black transition-transform duration-300 w-full h-full",
                      isSideways && !fullscreen && "h-[85vw] w-[90vh]"
                    )}
                  />
                </div>
              )}
            </div>
          </QuickPinchZoom>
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
    <div className="m3-card p-3.5 sm:p-5">
      <div className="flex items-start gap-3 mb-3">
        <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg bg-black text-white flex items-center justify-center shrink-0 border border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)]">
          <Clock className="h-4 w-4 sm:h-5 sm:w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="font-bold text-xs sm:text-base truncate text-black">{a.title}</h4>
          <p className="text-[10px] sm:text-xs text-black/60 font-medium mt-0.5">{format(parseDateOnly(a.arrangement_date), "EEEE, d MMM")}</p>
        </div>
      </div>
      <div className="rounded-lg bg-white border-2 border-black p-2.5 sm:p-3 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
        <p className="text-[9px] sm:text-[10px] uppercase font-bold tracking-wider text-black/40 mb-0.5 sm:mb-1">Releases in</p>
        <p className="font-mono text-sm sm:text-base font-black text-black tabular-nums">{formatCountdown(remaining)}</p>
        <p className="text-[10px] sm:text-[11px] font-bold text-black/60 mt-0.5 sm:mt-1">{format(when, "EEE, d MMM · HH:mm")}</p>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="m3-card p-8 sm:p-14 text-center flex flex-col items-center bg-white">
      <div className="relative w-full max-w-[300px] mb-5">
        <img
          src={assetUrl(studyDesk)}
          alt=""
          aria-hidden
          className="w-full h-auto object-contain mint-float-slow"
          draggable={false}
          decoding="async"
        />
      </div>
      <h3 className="font-serif text-base sm:text-xl lg:text-2xl font-black text-black px-4">
        Nothing published yet
      </h3>
    </div>
  );
}


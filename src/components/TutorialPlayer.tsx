import { useCallback, useEffect, useRef, useState } from "react";
import { Play, Pause, Volume2, VolumeX, Maximize, Minimize, RotateCcw, LayoutDashboard, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { formatTime, saveProgress, setCompleted, clearProgress, getProgress } from "@/lib/tutorialPrefs";

interface Props {
  src: string;
  poster: string;
  title?: string;
}

export function TutorialPlayer({ src, poster, title = "KVS Arrango — Administration Tutorial" }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hideTimer = useRef<number | null>(null);

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [loading, setLoading] = useState(true);
  const [started, setStarted] = useState(false);
  const [ended, setEnded] = useState(false);
  const [isFs, setIsFs] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);

  // Restore progress from last session
  useEffect(() => {
    const p = getProgress();
    if (p && p.time > 3 && p.duration > 0 && p.time < p.duration - 5) {
      const v = videoRef.current;
      if (v) {
        const applyOnce = () => {
          v.currentTime = p.time;
          v.removeEventListener("loadedmetadata", applyOnce);
        };
        v.addEventListener("loadedmetadata", applyOnce);
      }
    }
  }, []);

  const showControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) setControlsVisible(false);
    }, 2600);
  }, []);

  const togglePlay = useCallback(async () => {
    const v = videoRef.current;
    if (!v) return;
    if (ended) {
      v.currentTime = 0;
      setEnded(false);
      setCompleted(false);
    }
    if (v.paused) {
      try { await v.play(); setStarted(true); } catch {}
    } else v.pause();
  }, [ended]);

  const seekBy = useCallback((delta: number) => {
    const v = videoRef.current;
    if (!v || !isFinite(v.duration)) return;
    v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + delta));
    showControls();
  }, [showControls]);

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      try { await el.requestFullscreen(); } catch {}
    } else {
      try { await document.exitFullscreen(); } catch {}
    }
  }, []);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  }, []);

  // Keyboard shortcuts (scoped to container focus / when video visible)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === " " || e.code === "Space") { e.preventDefault(); togglePlay(); showControls(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); seekBy(-5); }
      else if (e.key === "ArrowRight") { e.preventDefault(); seekBy(5); }
      else if (e.key.toLowerCase() === "f") { e.preventDefault(); toggleFullscreen(); }
      else if (e.key.toLowerCase() === "m") { e.preventDefault(); toggleMute(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlay, seekBy, toggleFullscreen, toggleMute, showControls]);

  // Fullscreen change tracking
  useEffect(() => {
    const onFs = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // Progress persistence
  useEffect(() => {
    if (!started) return;
    const id = window.setInterval(() => {
      const v = videoRef.current;
      if (v && !v.paused && isFinite(v.duration)) saveProgress(v.currentTime, v.duration);
    }, 3000);
    return () => window.clearInterval(id);
  }, [started]);

  const onScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = videoRef.current;
    if (!v || !isFinite(v.duration)) return;
    v.currentTime = (parseFloat(e.target.value) / 100) * v.duration;
  };

  const onVolume = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    const v = videoRef.current;
    if (v) { v.volume = val; if (val > 0 && v.muted) { v.muted = false; setMuted(false); } }
  };

  const pct = duration > 0 ? (current / duration) * 100 : 0;
  const bufPct = duration > 0 ? (buffered / duration) * 100 : 0;

  return (
    <div
      ref={containerRef}
      className={cn(
        "group relative w-full overflow-hidden rounded-2xl bg-[hsl(var(--upload-ink))] shadow-[0_30px_80px_-30px_hsl(226_67%_30%_/_0.35)] ring-1 ring-[hsl(var(--upload-border))]",
        isFs ? "aspect-auto h-screen w-screen rounded-none" : "aspect-video"
      )}
      onMouseMove={showControls}
      onMouseLeave={() => { if (playing) setControlsVisible(false); }}
      onClick={(e) => {
        // Click on center area toggles play
        if ((e.target as HTMLElement).dataset.control) return;
        togglePlay();
      }}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        playsInline
        preload="metadata"
        className="absolute inset-0 h-full w-full object-contain bg-black"
        onLoadedMetadata={(e) => { setDuration(e.currentTarget.duration); setLoading(false); }}
        onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
        onProgress={(e) => {
          const v = e.currentTarget;
          if (v.buffered.length) setBuffered(v.buffered.end(v.buffered.length - 1));
        }}
        onPlay={() => { setPlaying(true); setStarted(true); setEnded(false); showControls(); }}
        onPause={() => { setPlaying(false); setControlsVisible(true); }}
        onWaiting={() => setLoading(true)}
        onPlaying={() => setLoading(false)}
        onCanPlay={() => setLoading(false)}
        onEnded={() => {
          setPlaying(false); setEnded(true); setControlsVisible(true);
          setCompleted(true); clearProgress();
        }}
      />

      {/* Loading skeleton shimmer overlay before first play */}
      {!started && loading && (
        <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-[hsl(226_50%_20%)] via-[hsl(226_60%_28%)] to-[hsl(226_50%_20%)]" />
      )}

      {/* Buffering spinner */}
      {started && loading && !ended && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Loader2 className="h-10 w-10 animate-spin text-white/90" />
        </div>
      )}

      {/* Big center play button (before start / on pause) */}
      {!playing && !ended && (
        <button
          type="button"
          data-control
          aria-label="Play tutorial"
          onClick={(e) => { e.stopPropagation(); togglePlay(); }}
          className="absolute left-1/2 top-1/2 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 shadow-2xl ring-1 ring-white/60 transition hover:scale-105 focus:outline-none focus:ring-4 focus:ring-[hsl(var(--upload-accent))/0.5] sm:h-24 sm:w-24"
        >
          <Play className="h-9 w-9 translate-x-0.5 fill-[hsl(var(--upload-accent))] text-[hsl(var(--upload-accent))]" />
        </button>
      )}

      {/* End screen */}
      {ended && (
        <div data-control className="absolute inset-0 flex flex-col items-center justify-center gap-6 bg-gradient-to-br from-[hsl(226_60%_18%)/0.94] to-[hsl(230_50%_10%)/0.96] p-8 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-white/60">Tutorial complete</p>
          <h3 className="max-w-lg font-serif text-2xl font-semibold text-white sm:text-3xl">You're all set to run Arrango.</h3>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              data-control
              onClick={(e) => { e.stopPropagation(); togglePlay(); }}
              className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[hsl(var(--upload-ink))] shadow-lg transition hover:scale-[1.02] focus:outline-none focus:ring-4 focus:ring-white/40"
            >
              <RotateCcw className="h-4 w-4" /> Replay
            </button>
            <Link
              data-control
              to="/admin"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-2 rounded-full bg-[hsl(var(--upload-accent))] px-5 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:brightness-110 focus:outline-none focus:ring-4 focus:ring-[hsl(var(--upload-accent))/0.4]"
            >
              <LayoutDashboard className="h-4 w-4" /> Go to Dashboard
            </Link>
          </div>
        </div>
      )}

      {/* Controls */}
      <div
        data-control
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "absolute inset-x-0 bottom-0 z-10 flex flex-col gap-2 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-3 pb-3 pt-10 transition-opacity duration-300 sm:px-5 sm:pb-4",
          controlsVisible || !playing || ended ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
      >
        {/* Scrub bar */}
        <div className="relative flex items-center">
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/20">
            <div className="h-full rounded-full bg-white/30" style={{ width: `${bufPct}%` }} />
            <div className="absolute top-0 h-full rounded-full bg-[hsl(var(--upload-accent))]" style={{ width: `${pct}%` }} />
          </div>
          <input
            aria-label="Seek"
            type="range" min={0} max={100} step={0.1} value={pct}
            onChange={onScrub}
            className="scrub relative h-4 w-full cursor-pointer appearance-none bg-transparent"
          />
        </div>

        {/* Bottom row */}
        <div className="flex items-center gap-2 text-white sm:gap-3">
          <IconBtn onClick={togglePlay} label={playing ? "Pause" : "Play"}>
            {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 translate-x-0.5" />}
          </IconBtn>

          <div className="hidden items-center gap-2 sm:flex">
            <IconBtn onClick={toggleMute} label={muted ? "Unmute" : "Mute"}>
              {muted || volume === 0 ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </IconBtn>
            <input
              aria-label="Volume"
              type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume}
              onChange={onVolume}
              className="scrub h-1 w-24 cursor-pointer appearance-none rounded-full bg-white/25 accent-white"
            />
          </div>

          <div className="tabular-nums text-xs text-white/85 sm:text-sm">
            {formatTime(current)} <span className="text-white/50">/ {formatTime(duration)}</span>
          </div>

          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <span className="hidden text-[10px] font-medium uppercase tracking-[0.2em] text-white/50 md:inline">
              Space · ←/→ · F
            </span>
            <IconBtn onClick={toggleFullscreen} label={isFs ? "Exit fullscreen" : "Fullscreen"}>
              {isFs ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
            </IconBtn>
          </div>
        </div>
      </div>

      {/* Corner title on hover */}
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-black/60 to-transparent px-5 pb-8 pt-4 transition-opacity duration-300",
          controlsVisible || !playing ? "opacity-100" : "opacity-0"
        )}
      >
        <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-white/60">KVS Arrango</p>
        <p className="mt-0.5 truncate font-serif text-sm text-white/90 sm:text-base">{title}</p>
      </div>
    </div>
  );
}

function IconBtn({ children, onClick, label }: { children: React.ReactNode; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="grid h-10 w-10 place-items-center rounded-full text-white/90 transition hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-white/60"
    >
      {children}
    </button>
  );
}

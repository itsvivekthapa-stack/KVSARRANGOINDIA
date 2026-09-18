import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Play, Pause, Volume2, VolumeX, Maximize, Minimize,
  Rewind, FastForward, Settings, PictureInPicture2,
} from "lucide-react";

/**
 * KVS ARRANGO — Premium media player.
 * Custom, hardware-accelerated controls. No native chrome.
 */

type Props = {
  src: string;
  poster?: string;
  className?: string;
  title?: string;
};

function fmt(t: number) {
  if (!isFinite(t) || t < 0) return "0:00";
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = Math.floor(t % 60);
  const mm = h ? String(m).padStart(2, "0") : String(m);
  const ss = String(s).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export function PremiumVideoPlayer({ src, poster, className, title }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<number | null>(null);
  const doubleTapTimer = useRef<{ side: "l" | "r" | null; t: number }>({ side: null, t: 0 });

  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [buffering, setBuffering] = useState(false);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [isFs, setIsFs] = useState(false);
  const [isPip, setIsPip] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hoverPct, setHoverPct] = useState<number | null>(null);
  const [skipFx, setSkipFx] = useState<null | "back" | "fwd">(null);

  const progressPct = duration ? (time / duration) * 100 : 0;
  const bufferedPct = duration ? (buffered / duration) * 100 : 0;

  // ---- helpers ----
  const play = useCallback(() => videoRef.current?.play().catch(() => {}), []);
  const pause = useCallback(() => videoRef.current?.pause(), []);
  const toggle = useCallback(() => {
    const v = videoRef.current; if (!v) return;
    v.paused ? play() : pause();
  }, [play, pause]);
  const seek = useCallback((t: number) => {
    const v = videoRef.current; if (!v) return;
    v.currentTime = Math.max(0, Math.min(v.duration || 0, t));
  }, []);
  const skip = useCallback((delta: number) => {
    const v = videoRef.current; if (!v) return;
    seek(v.currentTime + delta);
    setSkipFx(delta < 0 ? "back" : "fwd");
    window.setTimeout(() => setSkipFx(null), 480);
  }, [seek]);
  const setVol = useCallback((v: number) => {
    const el = videoRef.current; if (!el) return;
    const clamped = Math.max(0, Math.min(1, v));
    el.volume = clamped; el.muted = clamped === 0;
    setVolume(clamped); setMuted(clamped === 0);
  }, []);
  const toggleMute = useCallback(() => {
    const el = videoRef.current; if (!el) return;
    if (el.muted || el.volume === 0) {
      el.muted = false;
      const restore = volume > 0.05 ? volume : 1;
      el.volume = restore;
      setVolume(restore);
      setMuted(false);
    } else {
      el.muted = true;
      setMuted(true);
    }
  }, [volume]);
  const toggleFs = useCallback(async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await wrapRef.current?.requestFullscreen();
  }, []);
  const togglePip = useCallback(async () => {
    const v = videoRef.current as any; if (!v) return;
    try {
      if ((document as any).pictureInPictureElement) await (document as any).exitPictureInPicture();
      else if (v.requestPictureInPicture) await v.requestPictureInPicture();
    } catch {}
  }, []);

  // ---- controls auto-hide ----
  const nudge = useCallback(() => {
    setShowControls(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    if (playing && !settingsOpen) {
      hideTimer.current = window.setTimeout(() => setShowControls(false), 2400);
    }
  }, [playing, settingsOpen]);

  useEffect(() => { nudge(); }, [playing, settingsOpen, nudge]);

  // ---- fullscreen / pip listeners ----
  useEffect(() => {
    const onFs = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);
  useEffect(() => {
    const v = videoRef.current; if (!v) return;
    const onEnter = () => setIsPip(true);
    const onLeave = () => setIsPip(false);
    v.addEventListener("enterpictureinpicture", onEnter);
    v.addEventListener("leavepictureinpicture", onLeave);
    return () => {
      v.removeEventListener("enterpictureinpicture", onEnter);
      v.removeEventListener("leavepictureinpicture", onLeave);
    };
  }, [src]);

  // ---- keyboard shortcuts ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const active = document.activeElement as HTMLElement | null;
      if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable)) return;
      if (!wrapRef.current) return;
      const v = videoRef.current; if (!v) return;
      const k = e.key.toLowerCase();
      const handled = () => { e.preventDefault(); nudge(); };
      if (k === " " || k === "k") { toggle(); handled(); }
      else if (k === "arrowright") { skip(5); handled(); }
      else if (k === "arrowleft") { skip(-5); handled(); }
      else if (k === "l") { skip(10); handled(); }
      else if (k === "j") { skip(-10); handled(); }
      else if (k === "f") { toggleFs(); handled(); }
      else if (k === "m") { toggleMute(); handled(); }
      else if (k === "arrowup") { setVol(volume + 0.05); handled(); }
      else if (k === "arrowdown") { setVol(volume - 0.05); handled(); }
      else if (k === "p") { togglePip(); handled(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle, skip, toggleFs, toggleMute, setVol, togglePip, volume, nudge]);

  // ---- update buffered ----
  const updateBuffered = useCallback(() => {
    const v = videoRef.current; if (!v) return;
    try {
      const end = v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0;
      setBuffered(end);
    } catch {}
  }, []);

  // ---- scrubbing ----
  const [dragging, setDragging] = useState(false);
  const seekFromEvent = useCallback((clientX: number) => {
    const el = timelineRef.current; if (!el || !duration) return;
    const rect = el.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    seek(pct * duration);
    return pct;
  }, [duration, seek]);

  useEffect(() => {
    if (!dragging) return;
    const move = (e: PointerEvent) => seekFromEvent(e.clientX);
    const up = () => setDragging(false);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up, { once: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [dragging, seekFromEvent]);

  // ---- surface tap (double-tap to skip on mobile, single = toggle) ----
  const onSurfaceClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const now = performance.now();
    const side: "l" | "r" = relX < 0.5 ? "l" : "r";
    const prev = doubleTapTimer.current;
    if (prev.side === side && now - prev.t < 300) {
      skip(side === "l" ? -10 : 10);
      doubleTapTimer.current = { side: null, t: 0 };
    } else {
      doubleTapTimer.current = { side, t: now };
      window.setTimeout(() => {
        if (doubleTapTimer.current.t === now) {
          toggle();
          doubleTapTimer.current = { side: null, t: 0 };
        }
      }, 260);
    }
  }, [skip, toggle]);

  // ---- init volume from storage ----
  useEffect(() => {
    const stored = Number(localStorage.getItem("arrango:vol"));
    if (!isNaN(stored) && stored >= 0 && stored <= 1) setVol(stored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { localStorage.setItem("arrango:vol", String(volume)); }, [volume]);

  const hoverTime = useMemo(() => (hoverPct != null && duration ? hoverPct * duration : null), [hoverPct, duration]);

  return (
    <div
      ref={wrapRef}
      onMouseMove={nudge}
      onMouseLeave={() => playing && !settingsOpen && setShowControls(false)}
      onDoubleClick={(e) => { e.preventDefault(); toggleFs(); }}
      className={`kvs-player group relative aspect-video w-full overflow-hidden rounded-[22px] bg-black select-none ${className ?? ""}`}
      style={{
        boxShadow:
          "0 30px 80px -30px rgba(70, 60, 120, 0.55), 0 12px 32px -12px rgba(30, 20, 60, 0.35)",
        transform: "translateZ(0)",
      }}
    >
      {/* Video */}
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        playsInline
        preload="auto"
        title={title}
        className="absolute inset-0 h-full w-full object-contain bg-black"
        style={{ transform: "translateZ(0)" }}
        onLoadedMetadata={(e) => { setDuration(e.currentTarget.duration); setReady(true); updateBuffered(); }}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onProgress={updateBuffered}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => { setBuffering(false); setPlaying(true); }}
        onCanPlay={() => setBuffering(false)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onVolumeChange={(e) => { setVolume(e.currentTarget.volume); setMuted(e.currentTarget.muted); }}
        onEnded={() => setPlaying(false)}
      />

      {/* Poster blur / shimmer while loading */}
      {!ready && (
        <div className="absolute inset-0 overflow-hidden">
          {poster && (
            <img src={poster} alt="" className="absolute inset-0 h-full w-full object-cover scale-110 blur-2xl opacity-70" />
          )}
          <div className="absolute inset-0 bg-gradient-to-br from-[#1a1740]/60 via-[#2b2260]/40 to-[#5a4bb6]/40" />
          <div className="kvs-shimmer absolute inset-0" />
        </div>
      )}

      {/* Click / tap surface */}
      <div
        className="absolute inset-0"
        onClick={onSurfaceClick}
        aria-label={playing ? "Pause" : "Play"}
      />

      {/* Skip feedback */}
      {skipFx && (
        <div
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 ${skipFx === "back" ? "left-[14%]" : "right-[14%]"}`}
        >
          <div className="kvs-skip flex items-center gap-1.5 rounded-full bg-white/10 backdrop-blur-md px-4 py-2.5 text-white shadow-lg ring-1 ring-white/15">
            {skipFx === "back" ? <Rewind className="h-5 w-5" /> : <FastForward className="h-5 w-5" />}
            <span className="text-sm font-medium tabular-nums">10s</span>
          </div>
        </div>
      )}

      {/* Buffering dots (subtle) */}
      {buffering && ready && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="kvs-dots flex gap-1.5">
            <span /><span /><span />
          </div>
        </div>
      )}

      {/* Big play button when paused & ready */}
      {ready && !playing && !buffering && (
        <button
          onClick={(e) => { e.stopPropagation(); toggle(); }}
          className="absolute inset-0 flex items-center justify-center focus:outline-none"
          aria-label="Play"
        >
          <span className="kvs-bigplay flex h-20 w-20 items-center justify-center rounded-full bg-white/95 shadow-2xl ring-1 ring-white/60 backdrop-blur-md transition-transform">
            <Play className="h-8 w-8 text-slate-900 translate-x-0.5" fill="currentColor" />
          </span>
        </button>
      )}

      {/* Controls */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 transition-opacity duration-300 ease-out ${
          showControls || !playing ? "opacity-100" : "opacity-0"
        }`}
        style={{ transform: "translateZ(0)" }}
      >
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />

        <div className="pointer-events-auto relative px-3 pb-3 pt-6 sm:px-5 sm:pb-4">
          {/* Timeline */}
          <div
            ref={timelineRef}
            className="kvs-timeline group/tl relative h-7 flex items-center cursor-pointer touch-none"
            onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); setDragging(true); seekFromEvent(e.clientX); }}
            onMouseMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setHoverPct(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
            }}
            onMouseLeave={() => setHoverPct(null)}
          >
            <div
              className={`kvs-track relative w-full rounded-full overflow-hidden transition-[height,box-shadow] duration-200 ${
                dragging ? "h-[7px] shadow-[0_0_20px_rgba(160,140,255,0.45)]" : "h-[4px] group-hover/tl:h-[7px]"
              }`}
            >
              {/* Base rail with subtle noise */}
              <div className="absolute inset-0 bg-white/15 backdrop-blur-[1px]" />
              {/* Buffered */}
              <div
                className="absolute inset-y-0 left-0 bg-white/30 transition-[width] duration-300 ease-out"
                style={{ width: `${bufferedPct}%` }}
              />
              {/* Hover preview fill */}
              {hoverPct != null && (
                <div
                  className="absolute inset-y-0 left-0 bg-white/20 transition-[width] duration-75"
                  style={{ width: `${hoverPct * 100}%` }}
                />
              )}
              {/* Played gradient */}
              <div
                className="kvs-played absolute inset-y-0 left-0 rounded-full"
                style={{ width: `${progressPct}%` }}
              >
                {/* Traveling sheen */}
                <div className="kvs-sheen absolute inset-0 rounded-full" />
                {/* Leading edge glow */}
                <div className="kvs-edge absolute top-1/2 right-0 -translate-y-1/2 translate-x-1/2" />
              </div>
            </div>

            {/* Scrub knob — always visible on touch, pulses on drag */}
            <div
              className={`kvs-knob absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full bg-white transition-[transform,opacity,width,height] duration-150 ${
                dragging
                  ? "opacity-100 h-4 w-4"
                  : "opacity-0 group-hover/tl:opacity-100 h-3.5 w-3.5"
              }`}
              style={{ left: `${progressPct}%` }}
            />

            {/* Hover time bubble */}
            {hoverTime != null && (
              <div
                className="kvs-bubble pointer-events-none absolute -top-9 -translate-x-1/2 rounded-lg bg-black/85 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-white backdrop-blur-md ring-1 ring-white/15 shadow-xl"
                style={{ left: `${(hoverPct ?? 0) * 100}%` }}
              >
                {fmt(hoverTime)}
                <span className="absolute left-1/2 -bottom-1 -translate-x-1/2 h-2 w-2 rotate-45 bg-black/85 ring-1 ring-white/15" />
              </div>
            )}
          </div>


          {/* Buttons row */}
          <div className="mt-2 flex items-center gap-1 sm:gap-2 text-white">
            <IconBtn onClick={toggle} label={playing ? "Pause" : "Play"}>
              {playing ? <Pause className="h-5 w-5" fill="currentColor" /> : <Play className="h-5 w-5" fill="currentColor" />}
            </IconBtn>
            <IconBtn onClick={() => skip(-10)} label="Rewind 10 seconds"><Rewind className="h-5 w-5" /></IconBtn>
            <IconBtn onClick={() => skip(10)} label="Forward 10 seconds"><FastForward className="h-5 w-5" /></IconBtn>

            {/* Volume */}
            <div className="group/vol relative flex items-center">
              <IconBtn onClick={toggleMute} label={muted ? "Unmute" : "Mute"}>
                {muted || volume === 0 ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
              </IconBtn>
              <div className="hidden sm:block overflow-hidden transition-[width] duration-200 w-0 group-hover/vol:w-24">
                <input
                  type="range" min={0} max={1} step={0.01}
                  value={muted ? 0 : volume}
                  onChange={(e) => setVol(Number(e.target.value))}
                  className="kvs-range w-24"
                  aria-label="Volume"
                />
              </div>
            </div>

            {/* Times */}
            <div className="ml-1 hidden xs:flex sm:flex items-center gap-1 text-[12px] font-medium tabular-nums text-white/85">
              <span>{fmt(time)}</span>
              <span className="text-white/40">/</span>
              <span className="text-white/60">-{fmt(Math.max(0, duration - time))}</span>
            </div>

            <div className="flex-1" />

            {/* Speed / settings */}
            <div className="relative">
              <IconBtn onClick={() => setSettingsOpen((v) => !v)} label="Settings" active={settingsOpen}>
                <Settings className="h-5 w-5" />
              </IconBtn>
              {settingsOpen && (
                <div className="absolute bottom-full right-0 mb-2 min-w-[160px] rounded-xl bg-black/80 backdrop-blur-xl p-2 ring-1 ring-white/10 shadow-2xl">
                  <div className="px-2 py-1 text-[11px] uppercase tracking-wide text-white/50">Playback speed</div>
                  <div className="grid grid-cols-3 gap-1">
                    {SPEEDS.map((s) => (
                      <button
                        key={s}
                        onClick={() => { if (videoRef.current) videoRef.current.playbackRate = s; setSpeed(s); setSettingsOpen(false); }}
                        className={`rounded-md px-2 py-1.5 text-xs font-medium transition ${
                          speed === s ? "bg-white text-black" : "text-white/90 hover:bg-white/10"
                        }`}
                      >
                        {s === 1 ? "1×" : `${s}×`}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {"pictureInPictureEnabled" in document && (document as any).pictureInPictureEnabled && (
              <IconBtn onClick={togglePip} label="Picture in picture" active={isPip}>
                <PictureInPicture2 className="h-5 w-5" />
              </IconBtn>
            )}
            <IconBtn onClick={toggleFs} label={isFs ? "Exit fullscreen" : "Fullscreen"}>
              {isFs ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
            </IconBtn>
          </div>
        </div>
      </div>
    </div>
  );
}

function IconBtn({
  children, onClick, label, active,
}: { children: React.ReactNode; onClick: () => void; label: string; active?: boolean }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`kvs-btn relative inline-flex h-9 w-9 items-center justify-center rounded-full text-white/95 outline-none transition-[transform,background] duration-150 hover:bg-white/12 active:scale-95 focus-visible:ring-2 focus-visible:ring-white/70 ${
        active ? "bg-white/15" : ""
      }`}
    >
      {children}
    </button>
  );
}

export default PremiumVideoPlayer;

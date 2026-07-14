import { useEffect, useRef, useState, useCallback } from "react";
import { Link, Navigate } from "react-router-dom";
import { Play, Pause, Maximize, Minimize, ArrowLeft, Loader2, UploadCloud } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { AdminLayout } from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { assetUrl } from "@/lib/assetUrl";
import tutorialPoster from "@/assets/tutorial-poster.png.asset.json";

function fmt(t: number) {
  if (!isFinite(t)) return "0:00";
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function Tutorial() {
  useDocumentTitle("Tutorial");
  const { isAdmin, isSuperAdmin, loading } = useAuth();
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [noVideo, setNoVideo] = useState(false);
  const [loadingUrl, setLoadingUrl] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffering, setBuffering] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const hideTimer = useRef<number | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("app_settings").select("value").eq("key", "admin_tutorial").maybeSingle();
      const path = (data?.value as any)?.path;
      if (!path) { setNoVideo(true); setLoadingUrl(false); return; }
      const { data: signed, error } = await supabase.storage.from("tutorials").createSignedUrl(path, 60 * 60 * 6);
      if (error || !signed) { setNoVideo(true); setLoadingUrl(false); return; }
      setSignedUrl(signed.signedUrl);
      setLoadingUrl(false);
    })();
  }, []);

  const toggle = useCallback(() => {
    const v = videoRef.current; if (!v) return;
    if (v.paused) v.play(); else v.pause();
  }, []);

  const seek = (val: number) => { const v = videoRef.current; if (v) v.currentTime = val; };

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      wrapRef.current?.requestFullscreen();
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!videoRef.current) return;
      if (e.key === " " || e.key.toLowerCase() === "k") { e.preventDefault(); toggle(); }
      else if (e.key === "ArrowRight") videoRef.current.currentTime += 5;
      else if (e.key === "ArrowLeft") videoRef.current.currentTime -= 5;
      else if (e.key.toLowerCase() === "f") toggleFullscreen();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle, toggleFullscreen]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const nudgeControls = () => {
    setShowControls(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    if (playing) hideTimer.current = window.setTimeout(() => setShowControls(false), 2500);
  };

  if (loading) return null;
  if (!isAdmin) return <Navigate to="/admin" replace />;

  return (
    <AdminLayout fullWidth>
      <div className="max-w-[1180px] mx-auto space-y-5">
        <div className="flex items-center justify-between gap-3">
          <Button asChild variant="ghost" size="sm"><Link to="/admin"><ArrowLeft className="h-4 w-4 mr-1.5" />Dashboard</Link></Button>
          {isSuperAdmin && (
            <Button asChild variant="outline" size="sm"><Link to="/admin/tutorial/upload"><UploadCloud className="h-4 w-4 mr-1.5" />Replace video</Link></Button>
          )}
        </div>

        <header>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-foreground">Administration walkthrough</h1>
        </header>

        <div
          ref={wrapRef}
          onMouseMove={nudgeControls}
          onMouseLeave={() => playing && setShowControls(false)}
          className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black shadow-xl ring-1 ring-black/10 group"
        >
          {loadingUrl && (
            <div className="absolute inset-0 flex items-center justify-center text-white/80"><Loader2 className="h-6 w-6 animate-spin" /></div>
          )}
          {noVideo && !loadingUrl && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 bg-gradient-to-br from-slate-900 to-slate-700 text-white">
              <p className="font-serif text-xl font-semibold">No tutorial uploaded yet</p>
              <p className="text-sm text-white/70 mt-1 mb-4">The Primary Administrator can upload one to make it live here.</p>
              {isSuperAdmin && (
                <Button asChild variant="secondary"><Link to="/admin/tutorial/upload"><UploadCloud className="h-4 w-4 mr-1.5" />Upload now</Link></Button>
              )}
            </div>
          )}
          {signedUrl && (
            <>
              <video
                ref={videoRef}
                src={signedUrl}
                className="absolute inset-0 h-full w-full object-contain"
                playsInline
                preload="metadata"
                poster={assetUrl(tutorialPoster)}
                onClick={toggle}
                onPlay={() => { setPlaying(true); nudgeControls(); }}
                onPause={() => { setPlaying(false); setShowControls(true); }}
                onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                onWaiting={() => setBuffering(true)}
                onPlaying={() => setBuffering(false)}
                onCanPlay={() => setBuffering(false)}
                onVolumeChange={(e) => { setMuted(e.currentTarget.muted); setVolume(e.currentTarget.volume); }}
              />

              {buffering && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <Loader2 className="h-8 w-8 animate-spin text-white/90" />
                </div>
              )}

              {!playing && !buffering && (
                <button
                  onClick={toggle}
                  className="absolute inset-0 flex items-center justify-center bg-black/25 transition"
                  aria-label="Play"
                >
                  <span className="h-20 w-20 rounded-full bg-white/95 flex items-center justify-center shadow-2xl hover:scale-105 transition">
                    <Play className="h-8 w-8 text-slate-900 ml-1" fill="currentColor" />
                  </span>
                </button>
              )}

              <div
                className={`absolute inset-x-0 bottom-0 p-3 sm:p-4 bg-gradient-to-t from-black/70 via-black/30 to-transparent transition-opacity duration-300 ${
                  showControls || !playing ? "opacity-100" : "opacity-0 pointer-events-none"
                }`}
              >
                <div className="flex items-center gap-3 mb-2">
                  <span className="text-xs tabular-nums text-white/80 w-10">{fmt(time)}</span>
                  <Slider
                    value={[time]}
                    max={duration || 100}
                    step={0.1}
                    onValueChange={(v) => seek(v[0])}
                    className="flex-1"
                  />
                  <span className="text-xs tabular-nums text-white/80 w-10 text-right">{fmt(duration)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={toggle} className="h-9 w-9 flex items-center justify-center rounded-full text-white hover:bg-white/15">
                    {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" fill="currentColor" />}
                  </button>
                  <button
                    onClick={() => { const v = videoRef.current; if (v) v.muted = !v.muted; }}
                    className="h-9 w-9 flex items-center justify-center rounded-full text-white hover:bg-white/15"
                  >
                    {muted || volume === 0 ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
                  </button>
                  <div className="w-24 hidden sm:block">
                    <Slider
                      value={[muted ? 0 : volume * 100]}
                      max={100}
                      step={1}
                      onValueChange={(v) => { const el = videoRef.current; if (!el) return; el.muted = false; el.volume = v[0] / 100; }}
                    />
                  </div>
                  <div className="flex-1" />
                  <button
                    onClick={() => wrapRef.current?.requestFullscreen()}
                    className="h-9 w-9 flex items-center justify-center rounded-full text-white hover:bg-white/15"
                    aria-label="Fullscreen"
                  >
                    <Maximize className="h-5 w-5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        <p className="text-xs text-muted-foreground text-center">
          Space / K play · ← → seek 5s · M mute · F fullscreen
        </p>
      </div>
    </AdminLayout>
  );
}

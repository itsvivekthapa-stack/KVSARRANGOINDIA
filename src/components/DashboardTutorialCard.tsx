import { Link } from "react-router-dom";
import { PlayCircle, X, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { assetUrl } from "@/lib/assetUrl";
import assistantArt from "@/assets/dashboard-150.png.asset.json";
import tutorialThumb from "@/assets/tutorial-thumb.jpg.asset.json";
import { isDismissed, setDismissed, getProgress, isCompleted, formatRemaining } from "@/lib/tutorialPrefs";

export function DashboardTutorialCard() {
  const [dismissed, setDismissedState] = useState(false);
  const [progress, setProgress] = useState<{ time: number; duration: number } | null>(null);
  const [completed, setCompletedState] = useState(false);

  useEffect(() => {
    setDismissedState(isDismissed());
    setProgress(getProgress());
    setCompletedState(isCompleted());
  }, []);

  if (dismissed) return null;

  const remaining = progress ? Math.max(0, progress.duration - progress.time) : 0;
  const pct = progress && progress.duration > 0 ? (progress.time / progress.duration) * 100 : 0;
  const inProgress = !!progress && !completed && remaining > 5;

  const kicker = completed ? "Tutorial complete" : inProgress ? "Pick up where you left off" : "New here?";
  const heading = completed
    ? "Rewatch the Administration walkthrough"
    : inProgress
    ? "Continue the Administration tutorial"
    : "A 2-minute tour of Arrango.";
  const cta = completed ? "Replay" : inProgress ? "Continue" : "Watch tutorial";
  const meta = inProgress ? formatRemaining(remaining) : "2 min · Guided walkthrough";

  return (
    <section className="upload-panel relative overflow-hidden rounded-2xl">
      <div className="grid gap-0 sm:grid-cols-[minmax(0,1fr)_minmax(240px,360px)]">
        {/* LEFT: text + CTA */}
        <div className="relative p-5 sm:p-7 lg:p-8">
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--upload-accent))] sm:text-[11px]">
            <Sparkles className="h-3.5 w-3.5" /> {kicker}
          </div>

          <h2 className="mt-3 max-w-[22ch] font-serif text-2xl font-semibold leading-tight text-[hsl(var(--upload-ink))] sm:text-[28px] lg:text-[32px]">
            {heading}
          </h2>

          <p className="mt-2 text-sm text-[hsl(var(--upload-muted))]">{meta}</p>

          {inProgress && (
            <div className="mt-4 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-[hsl(var(--upload-soft-strong))]">
              <div
                className="h-full rounded-full bg-[hsl(var(--upload-accent))] transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link
              to="/admin/tutorial"
              className="upload-submit inline-flex h-11 items-center gap-2 rounded-lg px-5 text-sm font-semibold shadow-sm transition hover:brightness-110 focus:outline-none focus:ring-4 focus:ring-[hsl(var(--upload-accent))/0.35]"
            >
              <PlayCircle className="h-4 w-4" /> {cta}
            </Link>
            {!inProgress && !completed && (
              <button
                type="button"
                onClick={() => { setDismissed(true); setDismissedState(true); }}
                className="text-xs font-medium text-[hsl(var(--upload-muted))] hover:text-[hsl(var(--upload-ink))] focus:outline-none focus:underline"
              >
                Don't show again
              </button>
            )}
          </div>
        </div>

        {/* RIGHT: video thumbnail preview */}
        <Link
          to="/admin/tutorial"
          aria-label="Open Administration tutorial"
          className="group relative block h-[200px] overflow-hidden border-t border-[hsl(var(--upload-border))] bg-[hsl(var(--upload-soft))] sm:h-auto sm:min-h-[240px] sm:border-l sm:border-t-0"
        >
          <img
            src={assetUrl(tutorialThumb)}
            alt=""
            className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
            loading="lazy"
            decoding="async"
          />
          <div className="absolute inset-0 bg-gradient-to-tr from-[hsl(226_60%_20%)/0.55] via-[hsl(226_60%_20%)/0.15] to-transparent" />
          <img
            src={assetUrl(assistantArt)}
            alt=""
            className="absolute -bottom-4 -right-4 h-32 w-32 object-contain opacity-90 drop-shadow-xl sm:h-40 sm:w-40"
            loading="lazy"
            decoding="async"
          />
          <div className="absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/95 shadow-2xl ring-1 ring-white/60 transition group-hover:scale-105">
            <PlayCircle className="h-8 w-8 text-[hsl(var(--upload-accent))]" />
          </div>
        </Link>

        {/* dismiss */}
        {!inProgress && !completed && (
          <button
            type="button"
            aria-label="Dismiss tutorial card"
            onClick={() => { setDismissed(true); setDismissedState(true); }}
            className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-white/80 text-[hsl(var(--upload-muted))] shadow-sm ring-1 ring-[hsl(var(--upload-border))] transition hover:bg-white hover:text-[hsl(var(--upload-ink))] focus:outline-none focus:ring-2 focus:ring-[hsl(var(--upload-accent))/0.5]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </section>
  );
}

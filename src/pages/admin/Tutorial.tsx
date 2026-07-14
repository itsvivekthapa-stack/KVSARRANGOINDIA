import { Link } from "react-router-dom";
import { ArrowLeft, Keyboard, Sparkles } from "lucide-react";
import { AdminLayout } from "@/components/AdminLayout";
import { TutorialPlayer } from "@/components/TutorialPlayer";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { assetUrl } from "@/lib/assetUrl";
import tutorialVideo from "@/assets/admin-tutorial.mp4.asset.json";
import tutorialThumb from "@/assets/tutorial-thumb.jpg.asset.json";

export default function AdminTutorialPage() {
  useDocumentTitle("Administration Tutorial");

  return (
    <AdminLayout fullWidth>
      <div className="upload-page relative -mx-4 -mt-4 min-h-full px-3 pb-14 pt-3 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6 lg:-mx-8 lg:-mt-8 lg:px-8 lg:pt-8">
        <div className="mx-auto w-full max-w-[1180px] space-y-5 sm:space-y-6 animate-in fade-in slide-in-from-bottom-3 duration-500">

          {/* Breadcrumb / back */}
          <div className="flex items-center justify-between">
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[hsl(var(--upload-muted))] transition hover:text-[hsl(var(--upload-ink))] focus:outline-none focus:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
            </Link>
            <div className="hidden items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--upload-accent))] sm:flex">
              <Sparkles className="h-3.5 w-3.5" /> Official Tutorial
            </div>
          </div>

          {/* Header */}
          <header className="flex flex-col gap-2">
            <h1 className="font-serif text-3xl font-semibold leading-tight text-[hsl(var(--upload-ink))] sm:text-4xl lg:text-[44px]">
              Administration Tutorial
            </h1>
            <p className="max-w-xl text-sm text-[hsl(var(--upload-muted))] sm:text-base">
              A short, guided walkthrough of KVS Arrango — from marking attendance to publishing today's arrangement.
            </p>
          </header>

          {/* Player */}
          <TutorialPlayer src={assetUrl(tutorialVideo)} poster={assetUrl(tutorialThumb)} />

          {/* Shortcuts row */}
          <div className="upload-panel flex flex-wrap items-center gap-3 rounded-xl p-4 sm:gap-5 sm:p-5">
            <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--upload-accent))]">
              <Keyboard className="h-4 w-4" /> Shortcuts
            </div>
            <Shortcut k="Space" label="Play / Pause" />
            <Shortcut k="←" label="Back 5s" />
            <Shortcut k="→" label="Forward 5s" />
            <Shortcut k="F" label="Fullscreen" />
            <Shortcut k="M" label="Mute" />
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

function Shortcut({ k, label }: { k: string; label: string }) {
  return (
    <div className="flex items-center gap-2 text-xs text-[hsl(var(--upload-muted))] sm:text-sm">
      <kbd className="inline-grid min-w-[28px] place-items-center rounded-md border border-[hsl(var(--upload-border-strong))] bg-[hsl(var(--upload-field))] px-2 py-0.5 font-mono text-[11px] font-semibold text-[hsl(var(--upload-ink))] shadow-sm">
        {k}
      </kbd>
      <span>{label}</span>
    </div>
  );
}

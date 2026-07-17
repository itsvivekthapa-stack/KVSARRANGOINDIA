import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import kvsLogo from "@/assets/kvs-logo.png";
import arrangoWordmark from "@/assets/arrango-wordmark.png";
import pmshriLogo from "@/assets/home2/pmshri-logo.png.asset.json";
import heroCollab from "@/assets/home3/hero-collab.png.asset.json";
import footerTeam from "@/assets/home3/footer-team.png.asset.json";
import tileStudent from "@/assets/home3/tile-student.png.asset.json";
import tileAdmin from "@/assets/home3/tile-admin.png.asset.json";
import { assetUrl } from "@/lib/assetUrl";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

const Index = () => {
  useDocumentTitle("");
  return (
    <div className="theme-mint min-h-dvh flex flex-col overflow-x-hidden">
      {/* Header */}
      <header
        className="mint-header sticky top-0 z-30 w-full"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="container flex h-16 sm:h-20 items-center justify-between gap-3">
          <Link
            to="/"
            aria-label="PM SHRI Kendriya Vidyalaya · KVS Arrango"
            className="flex items-center gap-2 sm:gap-3 min-w-0"
          >
            <img src={assetUrl(pmshriLogo)} alt="PM SHRI" className="h-9 sm:h-11 w-auto object-contain shrink-0" draggable={false} decoding="async" />
            <span className="h-6 sm:h-8 w-px bg-[color:var(--mint-line)]" aria-hidden />
            <img src={kvsLogo} alt="Kendriya Vidyalaya Sangathan" className="h-9 sm:h-11 w-auto object-contain shrink-0" draggable={false} decoding="async" />
            <span className="h-6 sm:h-8 w-px bg-[color:var(--mint-line)]" aria-hidden />
            <img src={arrangoWordmark} alt="KVS Arrango" className="h-5 sm:h-7 w-auto object-contain shrink-0" draggable={false} decoding="async" />
          </Link>
        </div>
      </header>

      {/* Hero — illustration + short line */}
      <section className="relative w-full">
        <div className="mint-hero-wash" aria-hidden />
        <div className="container relative pt-6 sm:pt-10 lg:pt-14 pb-2 sm:pb-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-10 items-center max-w-6xl mx-auto">
            <div className="order-2 md:order-1 text-center md:text-left">
              <p className="mint-eyebrow mb-3">PM SHRI · KVS · Arrango</p>
              <h1 className="mint-display text-4xl sm:text-5xl lg:text-6xl font-semibold leading-[1.05] text-[color:var(--mint-ink)]">
                Arrangements,<br />
                <span className="text-[color:var(--mint-accent)]">sorted.</span>
              </h1>
              <p className="mt-4 text-base sm:text-lg text-[color:var(--mint-ink-soft)] max-w-md mx-auto md:mx-0">
                One tap for students. One dashboard for admins.
              </p>
            </div>
            <div className="order-1 md:order-2 relative">
              <img
                src={assetUrl(heroCollab)}
                alt="Teachers collaborating on arrangements"
                className="w-full h-auto object-contain select-none max-h-[440px] mx-auto"
                draggable={false}
                decoding="async"
                fetchPriority="high"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Role tiles */}
      <main className="flex-1">
        <div className="container py-6 sm:py-10 lg:py-14">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 lg:gap-8 max-w-6xl mx-auto">
            <RoleTile to="/student" label="Student" caption="See today's arrangement" image={assetUrl(tileStudent)} tone="light" />
            <RoleTile to="/auth" label="Administration" caption="Plan · publish · manage" image={assetUrl(tileAdmin)} tone="dark" />
          </div>
        </div>
      </main>

      {/* Footer banner — meaningful strip */}
      <section className="w-full bg-[color:var(--mint-blob)]">
        <div className="container">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] items-center gap-4 md:gap-8 py-6 md:py-8">
            <div className="text-center md:text-left">
              <p className="mint-eyebrow mb-2">Built for schools</p>
              <p className="mint-display text-2xl sm:text-3xl font-semibold text-[color:var(--mint-ink)] leading-tight">
                Less paperwork.<br className="hidden sm:inline" /> More teaching.
              </p>
            </div>
            <img
              src={assetUrl(footerTeam)}
              alt="Staff working together"
              className="w-full max-w-[420px] h-auto object-contain mx-auto md:mx-0 select-none"
              draggable={false}
              decoding="async"
              loading="lazy"
            />
          </div>
        </div>
      </section>

      <SiteFooter home />
    </div>
  );
};

function RoleTile({
  to, label, caption, image, tone,
}: { to: string; label: string; caption: string; image: string; tone: "light" | "dark" }) {
  const dark = tone === "dark";
  return (
    <Link
      to={to}
      aria-label={label}
      className={`group relative block overflow-hidden rounded-[32px] border transition-all duration-500 ease-out hover:-translate-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--mint-accent)] ${
        dark
          ? "bg-[color:var(--mint-ink)] border-[color:var(--mint-ink)] text-[color:#F5FBF7]"
          : "bg-[color:var(--mint-surface-2)] border-[color:var(--mint-line)] text-[color:var(--mint-ink)]"
      }`}
      style={{ boxShadow: "0 1px 2px rgba(31,41,55,0.04), 0 30px 70px -36px rgba(31,92,67,0.35)" }}
    >
      <div className={`relative w-full aspect-[4/3] sm:aspect-[5/4] flex items-center justify-center overflow-hidden ${dark ? "bg-[#243B32]" : "bg-[color:var(--mint-blob)]"}`}>
        <img
          src={image}
          alt=""
          aria-hidden
          className="relative z-10 w-[85%] sm:w-[82%] h-auto object-contain transition-transform duration-500 ease-out group-hover:-translate-y-2 select-none"
          draggable={false}
          decoding="async"
          loading="lazy"
        />
      </div>
      <div className="flex items-center justify-between px-6 sm:px-8 py-5 sm:py-6 gap-4">
        <div className="min-w-0">
          <div className="mint-display text-2xl sm:text-3xl font-semibold leading-none">{label}</div>
          <div className={`mt-1.5 text-sm ${dark ? "text-[color:#B8D4C6]" : "text-[color:var(--mint-ink-muted)]"}`}>{caption}</div>
        </div>
        <span className={`shrink-0 inline-flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-transform duration-500 group-hover:translate-x-1 ${dark ? "bg-[color:var(--mint-accent-glow)] text-[color:var(--mint-ink)]" : "bg-[color:var(--mint-accent)] text-white"}`}>
          <ArrowRight className="h-5 w-5" />
        </span>
      </div>
    </Link>
  );
}

export default Index;

import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import kvsLogo from "@/assets/kvs-logo.png";
import arrangoWordmark from "@/assets/arrango-wordmark.png";
import pmshriLogo from "@/assets/home2/pmshri-logo.png.asset.json";
import heroCollab from "@/assets/home4/hero-collab.png.asset.json";
import footerTeam from "@/assets/home4/footer-team.png.asset.json";
import tileStudent from "@/assets/home4/tile-student.png.asset.json";
import tileAdmin from "@/assets/home4/tile-admin.png.asset.json";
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

      {/* Body — mirrors admin Upload rhythm: cinematic hero → two panels */}
      <main className="flex-1 px-3 pb-8 pt-3 sm:px-6 sm:pt-6 lg:px-8 lg:pt-8">
        <div className="mx-auto w-full max-w-[1280px]">

          {/* Cinematic hero (Upload-page pattern, mint palette) */}
          <section className="home-hero relative overflow-hidden rounded-lg h-[240px] sm:h-[320px] lg:h-[380px]">
            <img
              src={assetUrl(heroCollab)}
              alt=""
              aria-hidden
              className="absolute inset-y-0 right-0 h-full w-auto max-w-[62%] sm:max-w-[55%] object-contain object-right"
              draggable={false}
              decoding="async"
            />
            <div className="home-hero-shade absolute inset-0" aria-hidden />
            <div className="relative z-10 flex h-full items-end p-5 sm:p-8 lg:p-10">
              <h1 className="max-w-[14ch] font-serif text-[34px] font-semibold leading-[0.98] text-white sm:text-[52px] lg:text-[64px]">
                Arrangements, sorted.
              </h1>
            </div>
          </section>


          {/* Two role panels — same silhouette as Upload aside */}
          <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 md:grid-cols-2">
            <RoleTile
              to="/student"
              label="Student"
              image={assetUrl(tileStudent)}
            />
            <RoleTile
              to="/auth"
              label="Administration"
              image={assetUrl(tileAdmin)}
            />
          </div>

          {/* Footer banner strip — full scene with integrated tech stack */}
          <section className="mt-4 overflow-hidden rounded-lg sm:mt-6 bg-[color:var(--mint-blob)]">
            <img
              src={assetUrl(footerTeam)}
              alt=""
              aria-hidden
              className="mx-auto w-full max-w-[680px] h-auto max-h-[200px] sm:max-h-[240px] lg:max-h-[260px] object-contain select-none"
              draggable={false}
              decoding="async"
              loading="lazy"
            />
            <div aria-label="Powered by" className="relative overflow-hidden border-t border-[color:var(--mint-line)]/40 px-5 py-7 sm:px-10 sm:py-9">
              {/* cinematic backdrop */}
              <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_0%,rgba(255,255,255,0.65),transparent_60%),radial-gradient(80%_120%_at_50%_120%,color-mix(in_srgb,var(--mint-accent)_18%,transparent),transparent_65%)]" />
              <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[color:var(--mint-ink)]/20 to-transparent" />

              <div className="relative mx-auto flex max-w-[920px] flex-col items-center gap-5 sm:gap-6">
                {/* Ornament + label */}
                <div className="flex items-center gap-4 sm:gap-5" aria-hidden>
                  <span className="h-px w-10 sm:w-16 bg-gradient-to-r from-transparent to-[color:var(--mint-ink)]/30" />
                  <span className="flex items-center gap-2">
                    <span className="h-1 w-1 rounded-full bg-[color:var(--mint-accent)]/70" />
                    <span className="font-serif text-[10px] sm:text-[11px] italic tracking-[0.42em] uppercase text-[color:var(--mint-ink)]/60">
                      Powered by
                    </span>
                    <span className="h-1 w-1 rounded-full bg-[color:var(--mint-accent)]/70" />
                  </span>
                  <span className="h-px w-10 sm:w-16 bg-gradient-to-l from-transparent to-[color:var(--mint-ink)]/30" />
                </div>

                {/* Logo row — refined spacing, hairline dividers */}
                <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-5 sm:gap-x-14">
                  <img src={arrangoWordmark} alt="KVS Arrango" className="h-[18px] sm:h-[22px] w-auto object-contain opacity-80 [filter:grayscale(1)_brightness(0.35)_contrast(1.1)] transition-all duration-700 hover:opacity-100 hover:[filter:none] hover:scale-[1.06]" draggable={false} decoding="async" loading="lazy" />
                  <span className="h-4 w-px bg-gradient-to-b from-transparent via-[color:var(--mint-ink)]/25 to-transparent" aria-hidden />
                  <img src="/logos/firebase.svg" alt="Google Firebase" className="h-[18px] sm:h-[22px] w-auto object-contain opacity-75 [filter:grayscale(1)_brightness(0.4)_contrast(1.1)] transition-all duration-700 hover:opacity-100 hover:[filter:none] hover:scale-[1.06]" draggable={false} decoding="async" loading="lazy" />
                  <span className="h-4 w-px bg-gradient-to-b from-transparent via-[color:var(--mint-ink)]/25 to-transparent" aria-hidden />
                  <img src="/logos/cloudflare.svg" alt="Cloudflare" className="h-[18px] sm:h-[22px] w-auto object-contain opacity-75 [filter:grayscale(1)_brightness(0.4)_contrast(1.1)] transition-all duration-700 hover:opacity-100 hover:[filter:none] hover:scale-[1.06]" draggable={false} decoding="async" loading="lazy" />
                  <span className="h-4 w-px bg-gradient-to-b from-transparent via-[color:var(--mint-ink)]/25 to-transparent" aria-hidden />
                  <img src="/logos/meta.svg" alt="Meta" className="h-[16px] sm:h-[20px] w-auto object-contain opacity-75 [filter:grayscale(1)_brightness(0.4)_contrast(1.1)] transition-all duration-700 hover:opacity-100 hover:[filter:none] hover:scale-[1.06]" draggable={false} decoding="async" loading="lazy" />
                </div>

                {/* Bottom whisper line */}
                <div aria-hidden className="mt-1 flex items-center gap-3 opacity-60">
                  <span className="h-px w-6 bg-[color:var(--mint-ink)]/20" />
                  <span className="text-[9px] tracking-[0.5em] uppercase text-[color:var(--mint-ink)]/40">est · 2026</span>
                  <span className="h-px w-6 bg-[color:var(--mint-ink)]/20" />
                </div>
              </div>
            </div>
          </section>

        </div>
      </main>

      <SiteFooter home />
    </div>
  );
};

function RoleTile({
  to, label, image,
}: { to: string; label: string; image: string }) {
  return (
    <Link
      to={to}
      aria-label={label}
      className="group home-panel block overflow-hidden rounded-lg transition-all duration-500 ease-out hover:-translate-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--mint-accent)] bg-white border border-[color:var(--mint-line)] text-[color:var(--mint-ink)]"
    >
      <div className="relative h-[280px] sm:h-[360px] lg:h-[420px] overflow-hidden bg-[color:var(--mint-blob)]">
        <img
          src={image}
          alt=""
          aria-hidden
          className="absolute inset-x-0 bottom-0 mx-auto h-[88%] w-auto max-w-[80%] object-contain transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          draggable={false}
          decoding="async"
          loading="lazy"
        />
      </div>
      <div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6 sm:py-5">
        <span className="font-serif text-2xl sm:text-3xl font-semibold leading-none">{label}</span>
        <span className="inline-flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full transition-transform duration-500 group-hover:translate-x-1 bg-[color:var(--mint-accent)] text-white">
          <ArrowRight className="h-4 w-4 sm:h-5 sm:w-5" />
        </span>
      </div>
    </Link>
  );
}

export default Index;

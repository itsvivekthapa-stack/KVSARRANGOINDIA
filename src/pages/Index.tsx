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

          {/* Footer banner — illustration + integrated Powered By marquee (mint theme, glassy blue accents) */}
          <section className="mt-4 sm:mt-6 rounded-lg overflow-hidden bg-[color:var(--mint-blob)] relative">
            {/* soft blue glass wash */}
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_60%_at_50%_0%,rgba(147,197,253,0.28),transparent_60%),radial-gradient(60%_50%_at_50%_100%,rgba(96,165,250,0.18),transparent_65%)]" />

            <div className="relative">
              <img
                src={assetUrl(footerTeam)}
                alt=""
                aria-hidden
                className="mx-auto w-full max-w-[620px] h-auto max-h-[180px] sm:max-h-[210px] lg:max-h-[230px] object-contain select-none pt-4"
                draggable={false}
                decoding="async"
                loading="lazy"
              />

              {/* Powered By — inside the same card, glassy blue */}
              <div aria-label="Powered by" className="relative mt-2 px-4 sm:px-8 pb-6 sm:pb-8">
                <div className="mx-auto max-w-[900px] rounded-xl border border-white/40 bg-white/25 backdrop-blur-md shadow-[0_8px_30px_-12px_rgba(30,64,175,0.25)] px-4 sm:px-6 py-5 sm:py-6">
                  {/* label */}
                  <div className="flex items-center justify-center gap-3 sm:gap-4" aria-hidden>
                    <span className="h-px w-8 sm:w-14 bg-gradient-to-r from-transparent to-[color:var(--mint-ink)]/30" />
                    <span className="font-serif text-[10px] sm:text-[11px] italic tracking-[0.4em] uppercase text-[color:var(--mint-ink)]/70">
                      Powered by
                    </span>
                    <span className="h-px w-8 sm:w-14 bg-gradient-to-l from-transparent to-[color:var(--mint-ink)]/30" />
                  </div>

                  {/* Marquee track */}
                  <div className="relative mt-4 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
                    <div className="flex w-max items-center gap-8 sm:gap-12 animate-[marquee_28s_linear_infinite] hover:[animation-play-state:paused]">
                      {[...Array(2)].flatMap((_, dup) =>
                        [
                          { src: arrangoWordmark, alt: "KVS Arrango", h: "h-6 sm:h-7", invert: false, wordmark: true },
                          { src: "/logos/firebase.svg", alt: "Google Firebase", h: "h-6 sm:h-7" },
                          { src: "/logos/cloudflare.svg", alt: "Cloudflare", h: "h-6 sm:h-7" },
                          { src: "/logos/meta.svg", alt: "Meta", h: "h-5 sm:h-6" },
                        ].map((l, i) => (
                          <div
                            key={`${dup}-${i}`}
                            className="shrink-0 flex items-center justify-center rounded-lg border border-white/50 bg-white/60 backdrop-blur-sm px-5 sm:px-7 py-3 sm:py-4 min-w-[140px] sm:min-w-[170px] transition-all duration-300 hover:bg-white/85 hover:border-blue-300/60 hover:shadow-[0_6px_20px_-8px_rgba(59,130,246,0.4)]"
                          >
                            <img
                              src={l.src}
                              alt={l.alt}
                              aria-hidden={dup === 1}
                              className={`${l.h} w-auto object-contain ${l.wordmark ? "opacity-90" : "[filter:grayscale(1)_brightness(0.35)_contrast(1.1)] opacity-80"} transition-all duration-300 hover:opacity-100 hover:[filter:none]`}
                              draggable={false}
                              decoding="async"
                              loading="lazy"
                            />
                          </div>
                        ))
                      )}
                    </div>
                  </div>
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

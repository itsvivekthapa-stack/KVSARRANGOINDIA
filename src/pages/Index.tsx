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
import studentAdminIllustration from "@/assets/student-admin-illustration.png.asset.json";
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
              fetchPriority="high"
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
              image={assetUrl(studentAdminIllustration)}
              imageClass="object-[14%_center] sm:object-[15%_center] lg:object-[12%_center]"
              containerClass="bg-white"
            />
            <RoleTile
              to="/auth"
              label="Administration"
              image={assetUrl(studentAdminIllustration)}
              imageClass="object-[86%_center] sm:object-[85%_center] lg:object-[88%_center]"
              containerClass="bg-white"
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
            <div aria-label="Powered by" className="border-t border-[color:var(--mint-line)]/60 px-5 py-4 sm:px-8 sm:py-5">
              <div className="mx-auto flex max-w-[900px] flex-col items-center gap-3">
                <span className="text-[10px] font-medium uppercase tracking-[0.24em] text-[color:var(--mint-ink)]/45">
                  Powered by
                </span>
                <div
                  className="group relative w-full overflow-hidden"
                  style={{
                    maskImage: "linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent)",
                    WebkitMaskImage: "linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent)",
                  }}
                >
                  <div className="home-tech-marquee">
                    {[0, 1].map((k) => (
                      <div key={k} aria-hidden={k === 1} className="home-tech-marquee-group">
                        <img src={arrangoWordmark} alt={k === 0 ? "KVS Arrango" : ""} className="h-4 sm:h-[18px] w-auto object-contain opacity-70 [filter:grayscale(1)_brightness(0.55)]" draggable={false} decoding="async" loading="lazy" />
                        <img src="/logos/firebase.svg" alt={k === 0 ? "Google Firebase" : ""} className="h-4 sm:h-[18px] w-auto object-contain opacity-60 [filter:grayscale(1)_brightness(0.55)]" draggable={false} decoding="async" loading="lazy" />
                        <img src="/logos/cloudflare.svg" alt={k === 0 ? "Cloudflare" : ""} className="h-4 sm:h-[18px] w-auto object-contain opacity-60 [filter:grayscale(1)_brightness(0.55)]" draggable={false} decoding="async" loading="lazy" />
                        <img src="/logos/meta.svg" alt={k === 0 ? "Meta" : ""} className="h-3.5 sm:h-4 w-auto object-contain opacity-60 [filter:grayscale(1)_brightness(0.55)]" draggable={false} decoding="async" loading="lazy" />
                      </div>
                    ))}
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
  to, label, image, imageClass = "", containerClass = ""
}: { to: string; label: string; image: string; imageClass?: string; containerClass?: string }) {
  return (
    <Link
      to={to}
      aria-label={label}
      className={`group home-panel block overflow-hidden rounded-lg transition-all duration-500 ease-out hover:-translate-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--mint-accent)] border border-[color:var(--mint-line)] text-[color:var(--mint-ink)] ${containerClass}`}
    >
      <div className="relative h-[240px] sm:h-[320px] lg:h-[380px] overflow-hidden">
        <div 
          className="absolute inset-0 bg-white transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          style={{
            backgroundImage: `url(${image})`,
            backgroundSize: '220% auto',
            backgroundPosition: label === 'Student' ? '12% center' : '88% center',
            backgroundRepeat: 'no-repeat',
          }}
          aria-hidden="true"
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

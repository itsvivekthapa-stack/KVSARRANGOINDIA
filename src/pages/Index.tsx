import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import kvsLogo from "@/assets/kvs-logo.png";
import arrangoWordmark from "@/assets/arrango-wordmark.png";
import pmshriLogo from "@/assets/home2/pmshri-logo.png.asset.json";
import heroBanner from "@/assets/home2/hero-banner.png.asset.json";
import footerBanner from "@/assets/home2/footer-banner.png.asset.json";
import tileStudent from "@/assets/home2/tile-student.png.asset.json";
import tileAdmin from "@/assets/home2/tile-admin.png.asset.json";
import { assetUrl } from "@/lib/assetUrl";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

const Index = () => {
  useDocumentTitle("");
  return (
    <div className="theme-mint min-h-dvh flex flex-col overflow-x-hidden">
      {/* Header — PM SHRI · KVS · ARRANGO */}
      <header
        className="mint-header sticky top-0 z-30 w-full"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="container flex h-16 sm:h-20 items-center justify-between gap-3">
          <Link
            to="/"
            aria-label="PM SHRI Kendriya Vidyalaya · KVS Arrango — Home"
            className="flex items-center gap-2 sm:gap-3 min-w-0"
          >
            <img
              src={assetUrl(pmshriLogo)}
              alt="PM SHRI"
              className="h-9 sm:h-11 w-auto object-contain shrink-0"
              draggable={false}
              decoding="async"
            />
            <span className="h-6 sm:h-8 w-px bg-[color:var(--mint-line)]" aria-hidden />
            <img
              src={kvsLogo}
              alt="Kendriya Vidyalaya Sangathan"
              className="h-9 sm:h-11 w-auto object-contain shrink-0"
              draggable={false}
              decoding="async"
            />
            <span className="h-6 sm:h-8 w-px bg-[color:var(--mint-line)]" aria-hidden />
            <img
              src={arrangoWordmark}
              alt="KVS Arrango"
              className="h-5 sm:h-7 w-auto object-contain shrink-0"
              draggable={false}
              decoding="async"
            />
          </Link>
        </div>
      </header>

      {/* Hero banner — full width visual */}
      <section className="relative w-full">
        <div className="mint-hero-wash" aria-hidden />
        <div className="container relative pt-4 sm:pt-6 lg:pt-8">
          <div className="relative w-full">
            <img
              src={assetUrl(heroBanner)}
              alt=""
              aria-hidden
              className="w-full h-auto object-contain select-none"
              draggable={false}
              decoding="async"
              fetchPriority="high"
            />
          </div>
        </div>
      </section>

      {/* Role tiles — large illustrations, clean */}
      <main className="flex-1">
        <div className="container py-6 sm:py-10 lg:py-14">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 lg:gap-8 max-w-6xl mx-auto">
            <RoleTile
              to="/student"
              label="Student"
              image={assetUrl(tileStudent)}
              tone="light"
            />
            <RoleTile
              to="/auth"
              label="Administration"
              image={assetUrl(tileAdmin)}
              tone="dark"
            />
          </div>
        </div>
      </main>

      {/* Footer banner strip */}
      <div className="w-full overflow-hidden bg-[color:var(--mint-blob)]" aria-hidden>
        <img
          src={assetUrl(footerBanner)}
          alt=""
          className="w-full h-auto object-cover select-none"
          draggable={false}
          decoding="async"
          loading="lazy"
        />
      </div>

      <SiteFooter home />
    </div>
  );
};

function RoleTile({
  to,
  label,
  image,
  tone,
}: {
  to: string;
  label: string;
  image: string;
  tone: "light" | "dark";
}) {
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
      style={{
        boxShadow:
          "0 1px 2px rgba(31,41,55,0.04), 0 30px 70px -36px rgba(31,92,67,0.35)",
      }}
    >
      {/* Big illustration area */}
      <div
        className={`relative w-full aspect-[4/3] sm:aspect-[5/4] flex items-end justify-center overflow-hidden ${
          dark ? "bg-[#243B32]" : "bg-[color:var(--mint-blob)]"
        }`}
      >
        <img
          src={image}
          alt=""
          aria-hidden
          className="relative z-10 w-[85%] sm:w-[80%] h-auto object-contain transition-transform duration-500 ease-out group-hover:-translate-y-2 select-none drop-shadow-[0_20px_30px_rgba(31,92,67,0.15)]"
          draggable={false}
          decoding="async"
          loading="lazy"
        />
      </div>

      {/* Label row */}
      <div className="flex items-center justify-between px-6 sm:px-8 py-5 sm:py-6">
        <span className="mint-display text-2xl sm:text-3xl font-semibold leading-none">
          {label}
        </span>
        <span
          className={`inline-flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-transform duration-500 group-hover:translate-x-1 ${
            dark
              ? "bg-[color:var(--mint-accent-glow)] text-[color:var(--mint-ink)]"
              : "bg-[color:var(--mint-accent)] text-white"
          }`}
        >
          <ArrowRight className="h-5 w-5" />
        </span>
      </div>
    </Link>
  );
}

export default Index;

import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import kvsLogo from "@/assets/kvs-logo.png";
import arrangoWordmark from "@/assets/arrango-wordmark.png";
import pmshriLogo from "@/assets/home2/pmshri-logo.png.asset.json";
import studentsBoth from "@/assets/home2/students-both.png.asset.json";
import studentGirl from "@/assets/home2/student-girl.png.asset.json";
import studentBoy from "@/assets/home2/student-boy.png.asset.json";
import { assetUrl } from "@/lib/assetUrl";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

/**
 * Homepage — "Uniform" concept.
 * Brand DNA borrowed from the KV school uniform: crimson, graphite grey,
 * off-white, and a tartan pattern rendered in pure CSS (no stock illustrations).
 */
const Index = () => {
  useDocumentTitle("");

  return (
    <div
      className="min-h-dvh flex flex-col overflow-x-hidden"
      style={{ background: "#F4EFE6", color: "#1B2028" }}
    >
      {/* ================= HEADER ================= */}
      <header
        className="sticky top-0 z-30 w-full backdrop-blur-md"
        style={{
          background: "rgba(244,239,230,0.85)",
          borderBottom: "1px solid rgba(27,32,40,0.08)",
          paddingTop: "env(safe-area-inset-top)",
        }}
      >
        <div className="container flex h-16 sm:h-20 items-center justify-between gap-3">
          <Link
            to="/"
            aria-label="PM SHRI Kendriya Vidyalaya · KVS Arrango — Home"
            className="flex items-center gap-2 sm:gap-3 min-w-0"
          >
            <img src={assetUrl(pmshriLogo)} alt="PM SHRI" className="h-9 sm:h-11 w-auto object-contain shrink-0" draggable={false} decoding="async" />
            <span className="h-6 sm:h-8 w-px" style={{ background: "rgba(27,32,40,0.14)" }} aria-hidden />
            <img src={kvsLogo} alt="Kendriya Vidyalaya Sangathan" className="h-9 sm:h-11 w-auto object-contain shrink-0" draggable={false} decoding="async" />
            <span className="h-6 sm:h-8 w-px" style={{ background: "rgba(27,32,40,0.14)" }} aria-hidden />
            <img src={arrangoWordmark} alt="KVS Arrango" className="h-5 sm:h-7 w-auto object-contain shrink-0" draggable={false} decoding="async" />
          </Link>
          <span
            className="hidden sm:inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.22em] uppercase"
            style={{ color: "#8A1A24" }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: "#8A1A24" }} />
            No. 2 · Delhi Cantt
          </span>
        </div>
      </header>

      {/* ================= HERO ================= */}
      <section className="relative w-full">
        <div className="container relative pt-6 sm:pt-10 lg:pt-14 pb-4 sm:pb-8">
          <div className="relative grid grid-cols-12 gap-4 items-end min-h-[420px] sm:min-h-[540px] lg:min-h-[620px]">
            {/* Left — editorial typography */}
            <div className="col-span-12 md:col-span-7 relative z-10 pb-4 md:pb-10">
              <div className="inline-flex items-center gap-2 text-[10px] sm:text-[11px] font-semibold tracking-[0.28em] uppercase mb-6" style={{ color: "#8A1A24" }}>
                <span className="h-px w-8" style={{ background: "#8A1A24" }} />
                Est. 2026 · Trial Programme
              </div>
              <h1
                className="font-serif leading-[0.92] tracking-[-0.02em] text-[15vw] sm:text-[10vw] md:text-[7.4vw] lg:text-[6.2rem] xl:text-[7.2rem] font-medium"
                style={{ fontFamily: "'Fraunces', 'Instrument Serif', serif", color: "#1B2028" }}
              >
                Every period.
                <br />
                <span style={{ fontStyle: "italic", color: "#8A1A24" }}>Covered.</span>
              </h1>
              <p
                className="mt-6 max-w-md text-sm sm:text-base leading-relaxed"
                style={{ color: "#4A5260", fontFamily: "'Inter', system-ui, sans-serif" }}
              >
                Substitute arrangements for PM SHRI Kendriya Vidyalaya, quietly automated.
              </p>
            </div>

            {/* Right — students photo on tartan backdrop */}
            <div className="col-span-12 md:col-span-5 relative">
              <div className="relative aspect-[4/5] w-full max-w-[520px] ml-auto">
                {/* Crimson disc */}
                <div
                  className="absolute -top-4 -right-4 sm:-top-6 sm:-right-6 h-40 w-40 sm:h-56 sm:w-56 rounded-full"
                  style={{ background: "#8A1A24", opacity: 0.95 }}
                  aria-hidden
                />
                {/* Tartan panel */}
                <div
                  className="absolute inset-0 rounded-[28px] overflow-hidden"
                  style={{
                    background:
                      "repeating-linear-gradient(0deg, rgba(27,32,40,0.06) 0 22px, transparent 22px 44px), repeating-linear-gradient(90deg, rgba(27,32,40,0.06) 0 22px, transparent 22px 44px), linear-gradient(180deg, #E9E1D2 0%, #DDD3C1 100%)",
                    boxShadow: "0 30px 80px -40px rgba(27,32,40,0.35)",
                  }}
                  aria-hidden
                />
                <img
                  src={assetUrl(studentsBoth)}
                  alt="Students of Kendriya Vidyalaya in uniform"
                  className="absolute inset-0 h-full w-full object-contain object-bottom select-none"
                  draggable={false}
                  decoding="async"
                  fetchPriority="high"
                />
                {/* Badge sticker */}
                <div
                  className="absolute -bottom-3 -left-3 sm:-bottom-4 sm:-left-4 rotate-[-6deg] px-3 py-2 text-[10px] sm:text-xs font-bold tracking-[0.18em] uppercase"
                  style={{ background: "#1B2028", color: "#F4EFE6", borderRadius: 4 }}
                >
                  KVS · Arrango
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= ROLE TILES ================= */}
      <main className="flex-1">
        <div className="container pb-10 sm:pb-16 lg:pb-20">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 max-w-6xl mx-auto">
            <RoleTile
              to="/student"
              label="Student"
              number="01"
              image={assetUrl(studentGirl)}
              bg="#EDE4D3"
              fg="#1B2028"
              accent="#8A1A24"
            />
            <RoleTile
              to="/auth"
              label="Administration"
              number="02"
              image={assetUrl(studentBoy)}
              bg="#1B2028"
              fg="#F4EFE6"
              accent="#E9E1D2"
            />
          </div>
        </div>
      </main>

      {/* ================= FOOTER TARTAN STRIP ================= */}
      <div
        className="w-full h-6 sm:h-8"
        aria-hidden
        style={{
          background:
            "repeating-linear-gradient(90deg, #8A1A24 0 6px, #1B2028 6px 12px, #F4EFE6 12px 16px, #1B2028 16px 22px, #8A1A24 22px 28px, #E9E1D2 28px 36px)",
        }}
      />

      <SiteFooter home />
    </div>
  );
};

function RoleTile({
  to,
  label,
  number,
  image,
  bg,
  fg,
  accent,
}: {
  to: string;
  label: string;
  number: string;
  image: string;
  bg: string;
  fg: string;
  accent: string;
}) {
  return (
    <Link
      to={to}
      aria-label={label}
      className="group relative block overflow-hidden rounded-[28px] transition-transform duration-500 ease-out hover:-translate-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
      style={{
        background: bg,
        color: fg,
        boxShadow: "0 1px 2px rgba(27,32,40,0.05), 0 30px 70px -36px rgba(27,32,40,0.35)",
        minHeight: 340,
      }}
    >
      {/* Tartan corner accent */}
      <div
        className="absolute top-0 right-0 h-24 w-24 sm:h-32 sm:w-32 opacity-30 pointer-events-none"
        aria-hidden
        style={{
          background:
            "repeating-linear-gradient(0deg, currentColor 0 1px, transparent 1px 12px), repeating-linear-gradient(90deg, currentColor 0 1px, transparent 1px 12px)",
          color: accent,
          maskImage: "radial-gradient(circle at top right, black 0%, transparent 70%)",
          WebkitMaskImage: "radial-gradient(circle at top right, black 0%, transparent 70%)",
        }}
      />

      <div className="relative grid grid-cols-5 gap-2 h-full min-h-[340px] sm:min-h-[420px]">
        {/* Text column */}
        <div className="col-span-3 p-6 sm:p-8 lg:p-10 flex flex-col justify-between relative z-10">
          <div className="flex items-start justify-between">
            <span
              className="text-[11px] font-bold tracking-[0.28em] uppercase"
              style={{ color: accent, opacity: 0.9 }}
            >
              {number}
            </span>
            <span
              className="inline-flex h-11 w-11 items-center justify-center rounded-full transition-transform duration-500 group-hover:rotate-45"
              style={{ background: accent, color: bg }}
            >
              <ArrowUpRight className="h-5 w-5" strokeWidth={2.2} />
            </span>
          </div>

          <div>
            <div
              className="font-serif text-4xl sm:text-5xl lg:text-6xl leading-[0.95] tracking-[-0.02em]"
              style={{ fontFamily: "'Fraunces', serif", fontWeight: 500 }}
            >
              {label}
            </div>
            <div
              className="mt-3 h-px w-12"
              style={{ background: accent, opacity: 0.5 }}
              aria-hidden
            />
          </div>
        </div>

        {/* Image column */}
        <div className="col-span-2 relative overflow-hidden">
          <img
            src={image}
            alt=""
            aria-hidden
            className="absolute bottom-0 right-0 h-[110%] w-auto max-w-none object-contain object-bottom select-none transition-transform duration-700 ease-out group-hover:scale-105"
            draggable={false}
            decoding="async"
            loading="lazy"
          />
        </div>
      </div>
    </Link>
  );
}

export default Index;

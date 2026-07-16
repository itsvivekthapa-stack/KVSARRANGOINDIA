import { Link } from "react-router-dom";
import { GraduationCap, ShieldCheck, ArrowUpRight } from "lucide-react";
import arrangoWordmark from "@/assets/arrango-wordmark.png";
import kvsLogo from "@/assets/kvs-logo.png";
import pmshriAsset from "@/assets/pmshri-logo.png.asset.json";
import studentCardAsset from "@/assets/home-student-card.png.asset.json";
import adminCardAsset from "@/assets/home-admin-card.png.asset.json";
import { CreditLine } from "@/components/CreditLine";
import { assetUrl } from "@/lib/assetUrl";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

const Index = () => {
  useDocumentTitle("");
  return (
    <div className="min-h-dvh flex flex-col home-canvas text-[#0b1e4a]">
      <HomeHeader />

      <main className="flex-1 relative overflow-hidden">
        <HomeBackdrop />

        <section className="container relative z-10 pt-8 sm:pt-12 lg:pt-14 pb-10 sm:pb-14">
          {/* Emblem row */}
          <div className="flex items-center justify-center gap-4 sm:gap-7 lg:gap-9 animate-fade-up">
            <img
              src={kvsLogo}
              alt="Kendriya Vidyalaya Sangathan emblem"
              className="h-14 sm:h-20 lg:h-[92px] w-auto object-contain select-none"
              draggable={false}
              fetchPriority="high"
            />
            <span className="h-12 sm:h-16 lg:h-20 w-px bg-[#0b1e4a]/20" aria-hidden />
            <img
              src={assetUrl(pmshriAsset)}
              alt="PM SHRI — Creating holistic and well-rounded individuals equipped for the future"
              className="h-14 sm:h-20 lg:h-[92px] w-auto object-contain select-none"
              draggable={false}
              fetchPriority="high"
            />
          </div>

          {/* Welcome eyebrow */}
          <div className="mt-7 sm:mt-9 flex items-center justify-center gap-3 sm:gap-5 animate-fade-up" style={{ animationDelay: "80ms" }}>
            <span className="h-px w-10 sm:w-16 bg-[#0b1e4a]/25" aria-hidden />
            <p className="font-serif text-[#0b1e4a] text-xl sm:text-2xl lg:text-3xl italic tracking-tight">
              Welcome to
            </p>
            <span className="h-px w-10 sm:w-16 bg-[#0b1e4a]/25" aria-hidden />
          </div>

          {/* Arrango wordmark hero */}
          <div className="mt-3 sm:mt-4 flex justify-center animate-scale-in" style={{ animationDelay: "160ms" }}>
            <h1 className="sr-only">KVS Arrango — Daily Arrangement Portal</h1>
            <img
              src={arrangoWordmark}
              alt="ARRANGO"
              className="w-[240px] sm:w-[340px] lg:w-[440px] xl:w-[500px] h-auto object-contain select-none"
              draggable={false}
              fetchPriority="high"
            />
          </div>

          {/* Role cards */}
          <div className="mt-10 sm:mt-14 grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-7 lg:gap-9 max-w-[1040px] mx-auto">
            <RoleCard
              to="/student"
              image={assetUrl(studentCardAsset)}
              alt="Student portal illustration"
              label="Continue as Student"
              tone="student"
              delay={240}
            />
            <RoleCard
              to="/auth"
              image={assetUrl(adminCardAsset)}
              alt="Administration portal illustration"
              label="Continue as Admin"
              tone="admin"
              delay={320}
            />
          </div>

          {/* SEO-only content */}
          <section aria-label="About KVS Arrango" className="sr-only">
            <h2>KVS Arrango — Official Arrangement Portal</h2>
            <p>
              KVS Arrango is the official daily teacher arrangement portal for PM SHRI Kendriya Vidyalaya No. 2, Delhi Cantonment, Shift II. Also known as KVS Arrangement Portal, Arrango Portal, KV Arrango.
            </p>
          </section>
        </section>
      </main>

      <HomeFooter />
    </div>
  );
};

/* ---------------- Header ---------------- */
function HomeHeader() {
  return (
    <header className="sticky top-0 z-30 w-full">
      <div className="bg-white/85 backdrop-blur-md border-b border-[#0b1e4a]/10">
        <div className="container flex h-16 sm:h-[72px] items-center justify-between gap-3">
          <Link to="/" aria-label="KVS Arrango — Home" className="flex items-center min-w-0 focus-ring rounded-md -m-1 p-1">
            <img
              src={arrangoWordmark}
              alt="KVS Arrango"
              className="w-[110px] sm:w-[130px] lg:w-[150px] h-auto object-contain select-none"
              draggable={false}
              fetchPriority="high"
            />
          </Link>
          <nav className="flex items-center gap-2 sm:gap-3 shrink-0">
            <HeaderPill to="/student" tone="solid">
              <GraduationCap className="h-4 w-4" />
              <span>Student</span>
            </HeaderPill>
            <HeaderPill to="/auth" tone="outline">
              <ShieldCheck className="h-4 w-4" />
              <span className="hidden xs:inline sm:inline">Administration</span>
              <span className="xs:hidden sm:hidden">Admin</span>
            </HeaderPill>
          </nav>
        </div>
      </div>
    </header>
  );
}

function HeaderPill({
  to,
  tone,
  children,
}: {
  to: string;
  tone: "solid" | "outline";
  children: React.ReactNode;
}) {
  const base =
    "inline-flex items-center gap-1.5 sm:gap-2 rounded-full px-3.5 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold transition-all focus-ring";
  const solid =
    "bg-[#1a44c8] text-white shadow-[0_10px_24px_-12px_rgba(26,68,200,0.7)] hover:bg-[#1638ad] hover:-translate-y-0.5";
  const outline =
    "bg-white text-[#0b1e4a] border border-[#0b1e4a]/15 hover:border-[#1a44c8]/50 hover:text-[#1a44c8] hover:-translate-y-0.5";
  return (
    <Link to={to} className={`${base} ${tone === "solid" ? solid : outline}`}>
      {children}
    </Link>
  );
}

/* ---------------- Backdrop decorations ---------------- */
function HomeBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Soft blue/lavender wash */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#eaf1ff] via-[#eef3ff] to-[#e6ecff]" />
      {/* Wavy layered arcs bottom-left */}
      <svg
        className="absolute -left-24 bottom-0 w-[720px] max-w-[70%] opacity-70"
        viewBox="0 0 720 460"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <path
            key={i}
            d={`M-40 ${180 + i * 32} C 140 ${120 + i * 30}, 340 ${240 + i * 26}, 720 ${160 + i * 34}`}
            stroke={`rgba(26,68,200,${0.06 + i * 0.03})`}
            strokeWidth={i === 5 ? 2 : 1.2}
            fill="none"
          />
        ))}
      </svg>
      {/* Paper-plane + doc top-left accents */}
      <svg
        className="absolute left-4 sm:left-10 top-24 sm:top-28 w-24 sm:w-32 opacity-60"
        viewBox="0 0 120 90"
        fill="none"
      >
        <path d="M4 44 L110 6 L74 84 L58 54 Z" stroke="rgba(26,68,200,0.45)" strokeWidth="1.4" fill="rgba(255,255,255,0.6)" />
        <path d="M58 54 L110 6" stroke="rgba(26,68,200,0.4)" strokeWidth="1" strokeDasharray="3 3" />
      </svg>
      {/* Right side soft blob */}
      <div className="absolute -right-24 top-10 w-[420px] h-[420px] rounded-full bg-[#c9d7ff] blur-3xl opacity-50" />
      <div className="absolute -left-32 -top-24 w-[380px] h-[380px] rounded-full bg-[#dbe4ff] blur-3xl opacity-60" />
    </div>
  );
}

/* ---------------- Role card ---------------- */
function RoleCard({
  to,
  image,
  alt,
  label,
  tone,
  delay,
}: {
  to: string;
  image: string;
  alt: string;
  label: string;
  tone: "student" | "admin";
  delay: number;
}) {
  const btn =
    tone === "student"
      ? "bg-[#1a44c8] hover:bg-[#1638ad] shadow-[0_14px_28px_-14px_rgba(26,68,200,0.75)]"
      : "bg-[#b52a2a] hover:bg-[#a01f1f] shadow-[0_14px_28px_-14px_rgba(181,42,42,0.75)]";
  return (
    <div className="group animate-fade-up" style={{ animationDelay: `${delay}ms` }}>
      <Link
        to={to}
        aria-label={label}
        className="block relative rounded-[26px] overflow-hidden focus-ring transition-all duration-500 will-change-transform hover:-translate-y-1"
        style={{ boxShadow: "0 22px 44px -24px rgba(11,30,74,0.35)" }}
      >
        <div className="aspect-[16/9] w-full">
          <img
            src={image}
            alt={alt}
            className="w-full h-full object-cover transition-transform duration-[900ms] ease-out group-hover:scale-[1.04]"
            draggable={false}
            loading="lazy"
            decoding="async"
          />
        </div>
        <div className="absolute inset-0 ring-1 ring-inset ring-white/25 rounded-[26px] pointer-events-none" />
      </Link>

      <div className="mt-4 sm:mt-5 flex justify-center">
        <Link
          to={to}
          className={`inline-flex items-center justify-between gap-6 sm:gap-8 rounded-full px-6 sm:px-7 py-3 sm:py-3.5 text-white text-sm sm:text-base font-semibold transition-all duration-300 hover:-translate-y-0.5 focus-ring ${btn}`}
        >
          <span>{label}</span>
          <ArrowUpRight className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
        </Link>
      </div>
    </div>
  );
}

/* ---------------- Footer band ---------------- */
function HomeFooter() {
  return (
    <footer className="relative z-10">
      <div className="bg-gradient-to-r from-[#0b1e4a] via-[#122a63] to-[#0b1e4a] text-white">
        <div className="container py-3 sm:py-3.5 flex flex-col sm:flex-row items-center gap-2 sm:gap-4 justify-between text-[11px] sm:text-xs">
          <ul className="flex items-center gap-4 sm:gap-6 font-medium tracking-wide">
            <li className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />Safe</li>
            <li className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-sky-300" />Secure</li>
            <li className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-amber-300" />Reliable</li>
          </ul>
          <div className="flex-1 min-w-0 flex justify-center">
            <CreditLine inverted variant="home" className="!text-[11px] sm:!text-xs" />
          </div>
          <div className="opacity-90 font-semibold tracking-wide">KVS ARRANGO</div>
        </div>
      </div>
    </footer>
  );
}

export default Index;

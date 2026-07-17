import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import kvsLogo from "@/assets/kvs-logo.png";
import arrangoWordmark from "@/assets/arrango-wordmark.png";
import heroCollab from "@/assets/home/hero-collab.png.asset.json";
import studentReading from "@/assets/home/student-reading.png.asset.json";
import planning from "@/assets/home/planning.png.asset.json";
import { assetUrl } from "@/lib/assetUrl";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

const Index = () => {
  useDocumentTitle("");
  return (
    <div className="theme-mint min-h-dvh flex flex-col overflow-x-hidden">
      {/* Header */}
      <header className="mint-header sticky top-0 z-30 w-full" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="container flex h-16 items-center justify-between gap-2">
          <Link to="/" aria-label="KVS Arrango — Home" className="flex items-center gap-2.5 min-w-0">
            <img src={kvsLogo} alt="" aria-hidden className="h-9 w-9 object-contain" draggable={false} decoding="async" fetchPriority="high" />
            <img src={arrangoWordmark} alt="KVS Arrango" className="h-6 sm:h-7 object-contain" draggable={false} decoding="async" fetchPriority="high" />
          </Link>
        </div>
      </header>

      {/* Main — visual-first, single glance */}
      <main className="flex-1 flex items-center">
        <div className="container w-full py-8 sm:py-12 lg:py-16">
          {/* Hero illustration */}
          <div className="relative flex items-center justify-center mb-8 sm:mb-12">
            <div className="mint-hero-blob" aria-hidden />
            <img
              src={assetUrl(heroCollab)}
              alt=""
              aria-hidden
              className="relative z-10 w-full max-w-[420px] sm:max-w-[520px] lg:max-w-[600px] h-auto object-contain mint-float select-none"
              draggable={false}
              decoding="async"
              fetchPriority="high"
            />
          </div>

          {/* Two role tiles — no marketing copy */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 max-w-4xl mx-auto">
            <RoleTile to="/student" label="Student" image={assetUrl(studentReading)} />
            <RoleTile to="/auth" label="Administration" image={assetUrl(planning)} dark />
          </div>
        </div>
      </main>

      <SiteFooter home />
    </div>
  );
};

function RoleTile({
  to, label, image, dark = false,
}: { to: string; label: string; image: string; dark?: boolean }) {
  return (
    <Link
      to={to}
      aria-label={label}
      className={`group relative block overflow-hidden rounded-[28px] border transition-all duration-500 ease-out hover:-translate-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--mint-accent)] ${
        dark
          ? "bg-[color:var(--mint-ink)] border-[color:var(--mint-ink)] text-[color:#F5FBF7]"
          : "bg-[color:var(--mint-surface)] border-[color:var(--mint-line)] text-[color:var(--mint-ink)]"
      }`}
      style={{ boxShadow: "0 1px 2px rgba(31,41,55,0.04), 0 24px 60px -36px rgba(31,92,67,0.28)" }}
    >
      <div className="flex items-center justify-between gap-3 p-5 sm:p-6 min-h-[140px] sm:min-h-[160px]">
        <div className="flex items-center gap-2">
          <span className="mint-display text-xl sm:text-2xl font-semibold leading-none">{label}</span>
          <ArrowRight className={`h-5 w-5 transition-transform group-hover:translate-x-1 ${dark ? "text-[color:var(--mint-accent-glow)]" : "text-[color:var(--mint-accent)]"}`} />
        </div>
        <img
          src={image}
          alt=""
          aria-hidden
          className="h-[120px] sm:h-[140px] w-auto object-contain shrink-0 transition-transform duration-500 group-hover:-translate-y-1"
          draggable={false}
          decoding="async"
        />
      </div>
    </Link>
  );
}

export default Index;

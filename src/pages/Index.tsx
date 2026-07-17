import { Link } from "react-router-dom";
import { ArrowRight, Sparkles, Zap, ShieldCheck } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import kvsLogo from "@/assets/kvs-logo.png";
import arrangoWordmark from "@/assets/arrango-wordmark.png";
import heroCollab from "@/assets/home/hero-collab.png.asset.json";
import studentReading from "@/assets/home/student-reading.png.asset.json";
import planning from "@/assets/home/planning.png.asset.json";
import teamWorking from "@/assets/home/team-working.png.asset.json";
import dataLaptop from "@/assets/home/data-laptop.png.asset.json";
import notepad from "@/assets/home/notepad.png.asset.json";
import { assetUrl } from "@/lib/assetUrl";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

const Index = () => {
  useDocumentTitle("");
  return (
    <div className="theme-mint min-h-dvh flex flex-col">
      <MintHeader />

      <main className="flex-1">
        {/* HERO ================================================= */}
        <section className="relative mint-grid-fade overflow-hidden">
          <div className="container relative py-10 sm:py-16 lg:py-24">
            <div className="grid lg:grid-cols-[1.05fr_1fr] gap-10 lg:gap-16 items-center">
              {/* Left — brand + intent */}
              <div className="relative z-10">
                <div className="flex items-center gap-3 mb-6 mint-rise">
                  <img src={kvsLogo} alt="KVS" className="h-11 w-11 object-contain" draggable={false} />
                  <div className="h-8 w-px bg-[color:var(--mint-line)]" />
                  <span className="mint-eyebrow">PM SHRI · Delhi Cantt · Shift II</span>
                </div>

                <h1
                  className="mint-display text-[2.35rem] sm:text-5xl lg:text-6xl font-bold leading-[1.02] text-[color:var(--mint-ink)] mb-5 mint-rise"
                  style={{ animationDelay: "80ms" }}
                >
                  Today's arrangement,
                  <span className="block text-[color:var(--mint-accent)]">quietly organised.</span>
                </h1>

                <p
                  className="text-base sm:text-lg text-[color:var(--mint-ink-soft)] max-w-xl leading-relaxed mb-8 mint-rise"
                  style={{ animationDelay: "140ms" }}
                >
                  A calm home for the daily substitution sheet at Kendriya Vidyalaya No. 2 — built so students always know where to go, and staff always know who is covering.
                </p>

                <div className="flex flex-wrap items-center gap-3 mint-rise" style={{ animationDelay: "200ms" }}>
                  <Link to="/student" className="mint-btn-primary group">
                    View today's arrangement
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                  <Link to="/auth" className="mint-btn-ghost">
                    Administration
                  </Link>
                </div>

                <div className="mt-10 flex items-center gap-6 opacity-90 mint-rise" style={{ animationDelay: "260ms" }}>
                  <img src={arrangoWordmark} alt="KVS Arrango" className="h-6 sm:h-7 object-contain opacity-80" draggable={false} />
                  <span className="text-xs text-[color:var(--mint-ink-muted)] hidden sm:inline">
                    Trusted daily by teachers & students
                  </span>
                </div>
              </div>

              {/* Right — hero illustration */}
              <div className="relative min-h-[320px] sm:min-h-[420px] lg:min-h-[520px]">
                <div className="mint-hero-blob" aria-hidden />
                <img
                  src={assetUrl(heroCollab)}
                  alt=""
                  aria-hidden
                  className="relative z-10 w-full max-w-[560px] mx-auto object-contain mint-float"
                  draggable={false}
                  decoding="async"
                  fetchPriority="high"
                />
              </div>
            </div>
          </div>
        </section>

        {/* TWO ROLES ============================================ */}
        <section className="py-14 sm:py-20 border-t border-[color:var(--mint-line)]/60">
          <div className="container">
            <div className="max-w-2xl mb-10 sm:mb-14">
              <p className="mint-eyebrow mb-3">Choose your view</p>
              <h2 className="mint-display text-3xl sm:text-4xl font-bold text-[color:var(--mint-ink)] leading-tight">
                Two doors. One arrangement.
              </h2>
            </div>

            <div className="grid md:grid-cols-2 gap-5 sm:gap-7">
              <RoleTile
                to="/student"
                eyebrow="For students & teachers"
                title="See today's arrangement"
                body="Open the daily sheet, published live by the administration. No login. Nothing to configure."
                image={assetUrl(studentReading)}
                cta="Open Student view"
              />
              <RoleTile
                to="/auth"
                eyebrow="For administration"
                title="Manage & publish"
                body="Draft, edit and release the daily arrangement — with substitutions worked out automatically."
                image={assetUrl(planning)}
                cta="Administration"
                dark
              />
            </div>
          </div>
        </section>

        {/* HOW IT WORKS ========================================= */}
        <section className="py-14 sm:py-20 bg-[color:var(--mint-surface-2)]/70 border-t border-[color:var(--mint-line)]/60">
          <div className="container">
            <div className="max-w-2xl mb-10 sm:mb-14">
              <p className="mint-eyebrow mb-3">How it works</p>
              <h2 className="mint-display text-3xl sm:text-4xl font-bold text-[color:var(--mint-ink)] leading-tight">
                Three quiet steps behind every day.
              </h2>
            </div>

            <div className="grid md:grid-cols-3 gap-5 sm:gap-6">
              <StepCard
                index="01"
                icon={<Sparkles className="h-4 w-4" />}
                title="Absences noted"
                body="Administration marks who is away — the system reads today's timetable in a single glance."
                image={assetUrl(notepad)}
              />
              <StepCard
                index="02"
                icon={<Zap className="h-4 w-4" />}
                title="Substitutes suggested"
                body="Arrango proposes fair, PGT-aware substitutes with balanced weekly loads."
                image={assetUrl(dataLaptop)}
              />
              <StepCard
                index="03"
                icon={<ShieldCheck className="h-4 w-4" />}
                title="Published live"
                body="One tap publishes the sheet — students see it instantly on the Student page."
                image={assetUrl(teamWorking)}
              />
            </div>
          </div>
        </section>

        {/* QUIET RIBBON ========================================= */}
        <section className="py-12 sm:py-16 border-t border-[color:var(--mint-line)]/60">
          <div className="container">
            <div className="mint-card p-6 sm:p-10 flex flex-col sm:flex-row items-center gap-6 sm:gap-8">
              <div className="flex items-center gap-4 shrink-0">
                <img src={kvsLogo} alt="KVS" className="h-14 w-14 object-contain" draggable={false} />
                <img src={arrangoWordmark} alt="KVS Arrango" className="h-8 object-contain" draggable={false} />
              </div>
              <div className="flex-1 text-center sm:text-left">
                <p className="mint-display text-lg sm:text-xl font-semibold text-[color:var(--mint-ink)] leading-snug">
                  PM SHRI Kendriya Vidyalaya No. 2, Delhi Cantt · Shift II
                </p>
                <p className="text-sm text-[color:var(--mint-ink-muted)] mt-1">
                  Kendriya Vidyalaya Sangathan · Ministry of Education, Government of India
                </p>
              </div>
              <Link to="/student" className="mint-btn-primary shrink-0">
                Today's arrangement
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        {/* SEO — invisible */}
        <section aria-label="About KVS Arrango" className="sr-only">
          <h2>KVS Arrango — Official Arrangement Portal</h2>
          <p>
            KVS Arrango is the official daily teacher arrangement portal for PM SHRI Kendriya Vidyalaya No. 2, Delhi Cantonment, Shift II. Teachers, students, and parents can access today's arrangement sheet, substitute duty assignments, and class schedules published by the school administration.
          </p>
        </section>
      </main>

      <SiteFooter home />
    </div>
  );
};

/* ---------- Local components ---------- */

function MintHeader() {
  return (
    <header className="sticky top-0 z-30 w-full mint-header">
      <div className="container flex h-16 items-center justify-between gap-2">
        <Link to="/" aria-label="KVS Arrango — Home" className="flex items-center gap-2.5 min-w-0">
          <img src={kvsLogo} alt="" aria-hidden className="h-8 w-8 object-contain" draggable={false} />
          <img src={arrangoWordmark} alt="KVS Arrango" className="h-6 sm:h-7 object-contain" draggable={false} fetchPriority="high" />
        </Link>
        <nav className="flex items-center gap-1">
          <Link to="/student" className="mint-link">Student</Link>
          <Link to="/auth" className="mint-link">Administration</Link>
        </nav>
      </div>
    </header>
  );
}

function RoleTile({
  to, eyebrow, title, body, image, cta, dark = false,
}: {
  to: string; eyebrow: string; title: string; body: string; image: string; cta: string; dark?: boolean;
}) {
  return (
    <Link
      to={to}
      className={`group relative block overflow-hidden rounded-[28px] border transition-all duration-500 ease-out hover:-translate-y-1 ${
        dark
          ? "bg-[color:var(--mint-ink)] border-[color:var(--mint-ink)] text-[color:#F5FBF7]"
          : "bg-[color:var(--mint-surface)] border-[color:var(--mint-line)] text-[color:var(--mint-ink)]"
      }`}
      style={{ boxShadow: "0 1px 2px rgba(31,41,55,0.04), 0 24px 60px -36px rgba(31,92,67,0.28)" }}
    >
      <div className="grid grid-cols-[1fr_auto] gap-4 p-7 sm:p-9 items-end min-h-[320px]">
        <div className="max-w-[26ch]">
          <p className={`mint-eyebrow mb-3 ${dark ? "!text-[color:var(--mint-accent-glow)]" : ""}`}>{eyebrow}</p>
          <h3 className="mint-display text-2xl sm:text-3xl font-bold leading-tight mb-3">{title}</h3>
          <p className={`text-sm sm:text-[0.95rem] leading-relaxed ${dark ? "text-white/70" : "text-[color:var(--mint-ink-soft)]"}`}>
            {body}
          </p>
          <span className={`mt-6 inline-flex items-center gap-1.5 text-sm font-semibold mint-display transition-transform group-hover:translate-x-1 ${dark ? "text-[color:var(--mint-accent-glow)]" : "text-[color:var(--mint-accent)]"}`}>
            {cta} <ArrowRight className="h-4 w-4" />
          </span>
        </div>
        <div className="hidden sm:block w-[220px] lg:w-[260px] shrink-0 relative">
          <img
            src={image}
            alt=""
            aria-hidden
            className="w-full h-auto object-contain transition-transform duration-700 group-hover:-translate-y-1 group-hover:scale-[1.03]"
            draggable={false}
            decoding="async"
          />
        </div>
      </div>
      <img
        src={image}
        alt=""
        aria-hidden
        className="sm:hidden absolute right-2 bottom-2 w-32 opacity-90 pointer-events-none"
        draggable={false}
      />
    </Link>
  );
}

function StepCard({
  index, icon, title, body, image,
}: { index: string; icon: React.ReactNode; title: string; body: string; image: string }) {
  return (
    <div className="mint-card p-6 sm:p-7 flex flex-col h-full">
      <div className="flex items-center justify-between mb-5">
        <span className="mint-eyebrow">{index}</span>
        <span className="inline-flex items-center justify-center h-8 w-8 rounded-full bg-[color:var(--mint-surface-2)] text-[color:var(--mint-accent)] border border-[color:var(--mint-line)]">
          {icon}
        </span>
      </div>
      <div className="relative h-36 sm:h-40 mb-5 flex items-center justify-center">
        <img
          src={image}
          alt=""
          aria-hidden
          className="max-h-full w-auto object-contain"
          draggable={false}
          decoding="async"
        />
      </div>
      <h3 className="mint-display text-lg sm:text-xl font-semibold text-[color:var(--mint-ink)] mb-2">{title}</h3>
      <p className="text-sm text-[color:var(--mint-ink-soft)] leading-relaxed">{body}</p>
    </div>
  );
}

export default Index;

import { Link } from "react-router-dom";
import { GraduationCap, ShieldCheck, ArrowRight } from "lucide-react";
import { Brand } from "@/components/Brand";
import { SiteFooter } from "@/components/SiteFooter";
import logo from "@/assets/kvs-logo.png";

const Index = () => {
  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-background via-background to-primary-soft/30">
      <main className="flex-1 container py-10 sm:py-16 lg:py-20 3xl:py-28">
        {/* Hero */}
        <div className="flex flex-col items-center text-center max-w-3xl 3xl:max-w-5xl mx-auto">
          <img
            src={logo}
            alt="Kendriya Vidyalaya Sangathan emblem"
            className="h-24 w-24 sm:h-32 sm:w-32 lg:h-36 lg:w-36 3xl:h-44 3xl:w-44 object-contain mb-6 animate-scale-in"
          />
          <p className="text-xs sm:text-sm 3xl:text-base uppercase tracking-[0.22em] text-primary font-medium mb-3 animate-fade-up" style={{ animationDelay: "80ms" }}>
            PM SHRI KVS No. 2
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl 3xl:text-7xl font-semibold text-foreground leading-[1.05] animate-fade-up" style={{ animationDelay: "140ms" }}>
            KVS Arrangement
          </h1>
          <div className="gold-rule w-24 mt-5 animate-fade-up" style={{ animationDelay: "220ms" }} />
        </div>

        {/* Role cards */}
        <div className="grid sm:grid-cols-2 gap-5 sm:gap-6 max-w-4xl 3xl:max-w-6xl mx-auto mt-12 sm:mt-16">
          <div className="animate-fade-up" style={{ animationDelay: "300ms" }}>
            <RoleCard
              to="/student"
              icon={<GraduationCap className="h-7 w-7" />}
              title="Student"
              description="View today's arrangement and browse previous days. No login required."
              tone="primary"
              cta="Open student view"
            />
          </div>
          <div className="animate-fade-up" style={{ animationDelay: "380ms" }}>
            <RoleCard
              to="/auth"
              icon={<ShieldCheck className="h-7 w-7" />}
              title="Administration"
              description="Sign in to upload arrangements, manage admins, and review activity."
              tone="accent"
              cta="Sign in to admin"
            />
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
};

function RoleCard({
  to, icon, title, description, tone, cta,
}: {
  to: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  tone: "primary" | "accent";
  cta: string;
}) {
  const iconBg = tone === "primary"
    ? "bg-primary text-primary-foreground"
    : "bg-accent text-accent-foreground";
  return (
    <Link
      to={to}
      className="group institutional-card p-7 sm:p-8 3xl:p-10 lift press focus-ring block h-full"
    >
      <div className={`inline-flex items-center justify-center h-14 w-14 rounded-md ${iconBg} mb-5 shadow-institutional`}>
        {icon}
      </div>
      <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-2">{title}</h2>
      <p className="text-muted-foreground text-sm sm:text-base leading-relaxed mb-6">
        {description}
      </p>
      <div className="flex items-center text-primary font-medium text-sm group-hover:gap-3 gap-2 transition-all">
        {cta}
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
      </div>
    </Link>
  );
}

export default Index;

import { Link, NavLink } from "react-router-dom";
import arrangoLogo from "@/assets/arrango-wordmark.png";
import { cn } from "@/lib/utils";

export function SiteHeader(_props: { variant?: "home" | "student" } = {}) {
  return (
    <header className="sticky top-0 z-30 w-full glass-header">
      <div className="container flex h-16 items-center justify-between gap-2">
        <Link to="/" aria-label="KVS Arrango — Home" className="focus-ring rounded-md -m-1 p-1 flex items-center min-w-0">
          <img
            src={arrangoLogo}
            alt="KVS Arrango"
            className="w-[105px] sm:w-[120px] lg:w-[135px] h-auto object-contain select-none no-save"
            draggable={false}
            fetchPriority="high"
            decoding="async"
          />
        </Link>
        <nav className="flex items-center gap-1.5 shrink-0">
          <HeaderLink to="/student">Student</HeaderLink>
          <HeaderLink to="/auth">Administration</HeaderLink>
        </nav>
      </div>
    </header>
  );
}

function HeaderLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) => cn(
        "aura-hover px-3.5 sm:px-4 py-2 rounded-md text-xs sm:text-sm font-medium text-foreground/80 hover:text-foreground bg-card/70 focus-ring",
        isActive && "text-foreground bg-card"
      )}
    >
      {children}
    </NavLink>
  );
}

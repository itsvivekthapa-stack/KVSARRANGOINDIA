import { Link, NavLink } from "react-router-dom";
import kvsLogo from "@/assets/kvs-logo.png";
import pmshriLogo from "@/assets/pmshri-logo.jpg";
import { cn } from "@/lib/utils";

export function SiteHeader({ variant = "home" }: { variant?: "home" | "student" }) {
  return (
    <header className="sticky top-0 z-30 w-full bg-background/90 backdrop-blur-md border-b border-border">
      <div className="container flex h-16 items-center justify-between gap-2">
        <Link to="/" aria-label="Home" className="focus-ring rounded-md -m-1 p-1 flex items-center gap-2 sm:gap-3 min-w-0">
          {variant === "home" ? (
            <>
              <img src={kvsLogo} alt="KVS" className="h-10 sm:h-11 w-auto object-contain shrink-0" />
              <img src={pmshriLogo} alt="PM SHRI" className="h-10 sm:h-11 w-auto object-contain shrink-0 hidden xs:block" />
            </>
          ) : (
            <img src={kvsLogo} alt="KVS" className="h-10 sm:h-11 w-auto object-contain shrink-0" />
          )}
          <span className="hidden md:block text-[11px] uppercase tracking-[0.18em] text-foreground/80 font-semibold truncate">
            PM SHRI KVS No. 2 Delhi Cantt · Shift II
          </span>
        </Link>
        <nav className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <HeaderLink to="/student">Student</HeaderLink>
          <HeaderLink to="/auth" admin>Admin</HeaderLink>
        </nav>
      </div>
    </header>
  );
}

function HeaderLink({ to, children, admin }: { to: string; children: React.ReactNode; admin?: boolean }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) => cn(
        "px-3 sm:px-4 py-1.5 sm:py-2 rounded-md text-xs sm:text-sm font-medium transition-colors focus-ring",
        admin
          ? "bg-primary text-primary-foreground hover:bg-primary/90"
          : isActive
            ? "bg-card text-foreground border border-border"
            : "text-foreground/80 hover:text-foreground hover:bg-card",
      )}
    >
      {children}
    </NavLink>
  );
}

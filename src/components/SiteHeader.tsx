import { Link, NavLink } from "react-router-dom";
import { Brand } from "./Brand";
import { cn } from "@/lib/utils";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 w-full bg-background/85 backdrop-blur-md border-b border-border">
      <div className="container flex h-16 sm:h-20 items-center justify-between gap-4">
        <Link to="/" aria-label="Home — KVS Arrangement" className="focus-ring rounded-md -m-1 p-1">
          <Brand size="sm" subtitle="PM SHRI KVS NO. 2" />
        </Link>
        <nav className="flex items-center gap-1 sm:gap-2">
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
      className={({ isActive }) =>
        cn(
          "text-sm font-medium px-3 sm:px-4 py-2 rounded-full transition-all focus-ring",
          isActive
            ? admin
              ? "bg-foreground text-background"
              : "bg-primary text-primary-foreground"
            : admin
              ? "text-foreground hover:bg-foreground/5"
              : "text-foreground hover:bg-foreground/5"
        )
      }
    >
      {children}
    </NavLink>
  );
}

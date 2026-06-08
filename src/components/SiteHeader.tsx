import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import siteIcon from "@/assets/site-icon.png.asset.json";
import { cn } from "@/lib/utils";

export function SiteHeader({ variant = "home" }: { variant?: "home" | "student" }) {
  // Always visible & sticky from page load.
  return (
    <header className="sticky top-0 z-30 w-full glass-header">
      {void variant /* keep variant for future styling */}
      <div className="container flex h-16 items-center justify-between gap-2">
        <Link to="/" aria-label="KVS Arrango — Home" className="focus-ring rounded-md -m-1 p-1 flex items-center gap-2.5 min-w-0">
          <img src={siteIcon.url} alt="" className="h-8 w-8 sm:h-9 sm:w-9 object-contain shrink-0" />
          <div className="min-w-0 leading-tight">
            <p className="font-serif text-base sm:text-lg font-semibold tracking-tight truncate">KVS Arrango</p>
            <p className="hidden sm:block text-[10px] uppercase tracking-[0.18em] text-muted-foreground font-medium truncate">
              PM SHRI KVS No. 2 · Shift II
            </p>
          </div>
        </Link>
        <nav className="flex items-center gap-1.5 shrink-0">
          <HeaderLink to="/student">Student</HeaderLink>
          <HeaderLink to="/auth">Admin</HeaderLink>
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

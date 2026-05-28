import { Link } from "react-router-dom";
import combinedLogo from "@/assets/kvs-pmshri-combined.png";
import kvsLogo from "@/assets/kvs-logo.png";

export function SiteHeader({ variant = "home" }: { variant?: "home" | "student" }) {
  return (
    <header className="sticky top-0 z-30 w-full bg-background/85 backdrop-blur-md border-b border-border">
      <div className="container flex h-14 sm:h-16 items-center justify-between gap-3">
        <Link to="/" aria-label="Home" className="focus-ring rounded-md -m-1 p-1 flex items-center gap-2 min-w-0">
          {variant === "home" ? (
            <img src={combinedLogo} alt="KVS · PM SHRI" className="h-9 sm:h-11 w-auto object-contain" />
          ) : (
            <img src={kvsLogo} alt="KVS" className="h-9 sm:h-11 w-auto object-contain" />
          )}
          <span className="hidden sm:block text-[10px] uppercase tracking-[0.18em] text-muted-foreground font-medium truncate">
            PM SHRI KVS No. 2 Delhi Cantt
          </span>
        </Link>
        <Link to="/" className="text-xs sm:text-sm text-muted-foreground hover:text-foreground transition-colors">
          ← Home
        </Link>
      </div>
    </header>
  );
}

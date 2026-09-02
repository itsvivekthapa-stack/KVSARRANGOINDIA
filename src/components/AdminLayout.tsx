import { ReactNode, useState, useEffect } from "react";
import { NavLink, Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  Home, Sparkles, MonitorUp, LayoutGrid, Users, Menu, Clock,
  CalendarRange, GraduationCap, ChevronLeft, ChevronRight,
} from "lucide-react";
import kvsLogo from "@/assets/kvs-logo.png";
import { useAuth } from "@/lib/auth";


import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { CreditLine } from "@/components/CreditLine";
import { cn } from "@/lib/utils";

const nav: Array<{ to: string; end?: boolean; label: string; icon: any; disabled?: boolean }> = [
  { to: "/admin", end: true, label: "Dashboard", icon: Home },
  { to: "/admin/arrango-gen", label: "Arrango Gen", icon: Sparkles },
  { to: "/admin/upload", label: "Upload Arrangement", icon: MonitorUp },
  { to: "/admin/arrangements", label: "Manage Arrangements", icon: LayoutGrid },
  { to: "/admin/timetable", label: "Timetable", icon: CalendarRange },
  { to: "/admin/teachers", label: "Teachers", icon: GraduationCap },
  { to: "/admin/tutorial", label: "Tutorial", icon: Clock },
  { to: "/admin/admins", label: "Manage Administration", icon: Users },
];

const desktopNavOrder = [
  "/admin",
  "/admin/arrango-gen",
  "/admin/upload",
  "/admin/arrangements",
  "/admin/timetable",
  "/admin/teachers",
  "/admin/tutorial",
  "/admin/admins",
];

const EXPAND_KEY = "kvs.sidebar.expanded";

export function AdminLayout({ children, fullWidth = false }: { children: ReactNode; fullWidth?: boolean }) {
  const { user, isAdmin, isSuperAdmin, loading: authLoading, profile, signOut: authSignOut } = useAuth();
  const { hasAccess, signOut: tempSignOut, isLoading: tempLoading } = useTempAuth();
  const loading = authLoading || tempLoading;
  
  const signOut = async () => {
    tempSignOut();
    await authSignOut();
  };
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [expanded, setExpanded] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(EXPAND_KEY) === "1";
  });

  useEffect(() => {
    window.localStorage.setItem(EXPAND_KEY, expanded ? "1" : "0");
  }, [expanded]);

  if (loading) {
    return <div className="min-h-dvh flex items-center justify-center text-muted-foreground">Loading…</div>;
  }
  if (!hasAccess) return <Navigate to="/service-update" replace />;
  
  // Account systems are currently disabled during the bridge period.
  // We skip the traditional role-based checks for this month.
  /*
  if (!user) return <Navigate to="/auth" replace />;
  if (!isAdmin) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6 text-center bg-background">
        <div className="max-w-sm">
          <div className="h-14 w-14 rounded-full bg-accent-soft text-primary flex items-center justify-center mx-auto mb-5">
            <Clock className="h-6 w-6" />
          </div>
          <h1 className="font-serif text-2xl font-semibold mb-2">Awaiting approval</h1>
          <p className="text-muted-foreground mb-6">
            Your account has been registered. Primary administration must approve it before you can access the dashboard.
          </p>
          <Button onClick={async () => { await signOut(); navigate("/"); }} variant="outline">Sign out</Button>
        </div>
      </div>
    );
  }
  */

  const visibleNav = nav;
  const desktopNav = desktopNavOrder
    .map((path) => visibleNav.find((item) => item.to === path))
    .filter(Boolean) as typeof nav;
  const isRouteActive = (item: typeof nav[number]) =>
    item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`);

  const initial = "A"; // Default to A for Arrango during bridge period
  const displayName = "Arrango Crew"; // Use professional crew name during bridge

  // Row: adapts to expanded/collapsed. In mobile drawer we always show labels.
  const NavRow = ({ item, showLabel }: { item: typeof nav[number]; showLabel: boolean }) => {
    const Icon = item.icon;
    const active = isRouteActive(item);

    const inner = (
      <>
        <span className={cn(
          "ref-sidebar-slot flex items-center justify-center shrink-0",
          active && "ref-sidebar-slot-active"
        )}>
          <Icon className="h-[17px] w-[17px]" strokeWidth={1.8} />
        </span>
        {showLabel && (
          <span className={cn(
            "text-[13px] font-medium truncate",
            active ? "text-foreground" : "text-foreground/75",
            item.disabled && "opacity-50"
          )}>
            {item.label}{item.disabled && " · soon"}
          </span>
        )}
      </>
    );

    const rowCls = cn(
      "flex items-center gap-3 rounded-full transition",
      showLabel ? "w-full px-2 py-1 hover:bg-foreground/[0.04]" : "justify-center",
      item.disabled && "opacity-60 cursor-not-allowed"
    );

    if (item.disabled) {
      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <div aria-disabled="true" className={rowCls}>{inner}</div>
          </TooltipTrigger>
          {!showLabel && (
            <TooltipContent side="right" sideOffset={10} className="z-[200] font-medium">
              {item.label} · Coming soon
            </TooltipContent>
          )}
        </Tooltip>
      );
    }

    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <NavLink to={item.to} end={item.end} className={rowCls}>{inner}</NavLink>
        </TooltipTrigger>
        {!showLabel && (
          <TooltipContent side="right" sideOffset={10} className="z-[200] font-medium">
            {item.label}
          </TooltipContent>
        )}
      </Tooltip>
    );
  };

  const RailContent = ({ mobile = false }: { mobile?: boolean }) => {
    const showLabel = mobile || expanded;
    return (
      <TooltipProvider delayDuration={120}>
        <aside
          className={cn(
            "ref-sidebar-shell flex flex-col",
            showLabel ? "ref-sidebar-shell-wide items-stretch px-4" : "items-center",
            mobile && "ref-sidebar-shell-mobile"
          )}
          aria-label="Primary"
        >
          {/* Brand + collapse toggle */}
          <div className={cn(
            "flex items-center pt-6 pb-5",
            showLabel ? "justify-between gap-2" : "flex-col gap-3"
          )}>
            <button
              type="button"
              onClick={() => navigate("/admin")}
              className="flex items-center gap-2.5 min-w-0"
              aria-label="PM SHRI KVS No. 2"
            >
              <span className="kvs-logo-tile shrink-0">
                <img src={kvsLogo} alt="KVS emblem" className="h-8 w-8 object-contain block" />
              </span>
              {showLabel && (
                <span className="min-w-0 text-left leading-tight">
                  <span className="block font-serif text-[13px] font-semibold text-foreground truncate">PM SHRI KVS No. 2</span>
                  <span className="block text-[10px] uppercase tracking-[0.14em] text-muted-foreground truncate">Delhi Cantt · Shift II</span>
                </span>
              )}
            </button>

            {mobile ? (
              <SheetClose className="flex h-8 w-8 items-center justify-center rounded-full text-foreground/70 hover:bg-foreground/5" aria-label="Close menu">
                <ChevronLeft className="h-4 w-4" />
              </SheetClose>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => setExpanded((v) => !v)}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-foreground/70 hover:bg-foreground/5"
                    aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
                  >
                    {expanded ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={10} className="z-[200] font-medium">
                  {expanded ? "Collapse" : "Expand"}
                </TooltipContent>
              </Tooltip>
            )}
          </div>

          {/* Nav */}
          <nav className={cn("flex flex-col", showLabel ? "gap-1" : "items-center gap-4")}>
            {desktopNav.map((item) => (
              <NavRow key={item.to} item={item} showLabel={showLabel} />
            ))}
          </nav>

          {/* Profile pinned bottom */}
          <div className={cn("mt-auto pb-6", showLabel ? "pt-6" : "pt-6 flex flex-col items-center")}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => navigate("/admin")}
                  className={cn(
                    "flex items-center transition",
                    showLabel
                      ? "w-full gap-3 rounded-full p-2 hover:bg-foreground/[0.04]"
                      : "justify-center"
                  )}
                  aria-label="Profile"
                >
                  <span className={cn(
                    "ref-sidebar-avatar overflow-hidden flex items-center justify-center text-[12px] font-semibold shrink-0",
                    !profile?.avatar_url && "ref-sidebar-avatar-fallback"
                  )}>
                    {profile?.avatar_url ? (
                      <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span>{initial}</span>
                    )}
                  </span>
                  {showLabel && (
                    <span className="min-w-0 text-left leading-tight">
                      <span className="block text-[13px] font-semibold text-foreground truncate">{displayName}</span>
                      <span className="block text-[10px] uppercase tracking-[0.14em] text-muted-foreground truncate">
                        Temporary Access
                      </span>
                    </span>
                  )}
                </button>
              </TooltipTrigger>
              {!showLabel && (
                <TooltipContent side="right" sideOffset={10} className="z-[200] font-medium">
                  <p className="text-[12px] font-semibold">{displayName}</p>
                  <p className="text-[10px] opacity-70">Temporary Access</p>
                </TooltipContent>
              )}
            </Tooltip>
          </div>
          
          {/* Sign Out Action */}
          <div className={cn("mt-auto pb-4", showLabel ? "px-4" : "flex flex-col items-center")}>
            <button
              type="button"
              onClick={signOut}
              className={cn(
                "flex items-center gap-3 rounded-full text-foreground/70 hover:bg-foreground/[0.04] transition w-full",
                showLabel ? "px-2 py-2" : "h-10 w-10 justify-center"
              )}
              aria-label="Sign out"
            >
              <Users className="h-[17px] w-[17px] rotate-180" />
              {showLabel && <span className="text-[13px] font-medium">Sign Out</span>}
            </button>
          </div>
        </aside>
      </TooltipProvider>
    );
  };

  return (
    <div className="min-h-dvh flex bg-background">
      <div className="hidden md:block sticky top-0 h-dvh">{RailContent({ mobile: false })}</div>

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile header */}
        <header className="md:hidden sticky top-0 z-30 glass-header">
          <div className="flex h-16 items-center justify-between px-3 sm:px-4 gap-2">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="kvs-logo-tile shrink-0"><img src={kvsLogo} alt="KVS" className="h-9 w-9 object-contain block" /></div>
              <div className="min-w-0 leading-tight">
                <p className="font-serif text-[13px] font-semibold text-foreground truncate">PM SHRI KVS No. 2</p>
                <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground truncate">Delhi Cantt · Shift II</p>
              </div>
            </div>
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" size="icon" className="h-10 w-10 shrink-0" aria-label="Open menu"><Menu className="h-4 w-4" /></Button>
              </SheetTrigger>
              <SheetContent side="left" className="!left-0 !w-[288px] !max-w-[85vw] border-0 bg-transparent p-0 shadow-none data-[state=open]:duration-200 [&>button]:hidden">
                {RailContent({ mobile: true })}
              </SheetContent>
            </Sheet>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 animate-fade-in">
          <div className={cn("w-full mx-auto", fullWidth ? "max-w-none" : "max-w-6xl")}>{children}</div>
        </main>
        <footer className="px-4 sm:px-6 lg:px-8 pb-4 sm:pb-6">
          <div className="max-w-6xl mx-auto rounded-2xl bg-[linear-gradient(180deg,#f5eef1_0%,#efe6ea_100%)] ring-1 ring-[#e8dde2] py-3 px-4 sm:px-6">
            <CreditLine variant="admin" />
          </div>
        </footer>
      </div>
    </div>
  );
}

import { ReactNode } from "react";
import { NavLink, Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  Home, Briefcase, BookOpen, LayoutGrid, Users, LogOut, Menu, Clock,
  Settings, CalendarRange, GraduationCap, Bookmark,
} from "lucide-react";
import kvsLogo from "@/assets/kvs-logo.png";
import { useAuth } from "@/lib/auth";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { CreditLine } from "@/components/CreditLine";
import { cn } from "@/lib/utils";

const nav = [
  { to: "/admin", end: true, label: "Dashboard", icon: Home },
  { to: "/admin/arrango-gen", label: "Arrango Gen", icon: Briefcase },
  { to: "/admin/upload", label: "Upload Arrangement", icon: BookOpen },
  { to: "/admin/arrangements", label: "Manage Arrangements", icon: LayoutGrid },
  { to: "/admin/timetable", label: "Manage Timetable", icon: CalendarRange, disabled: true },
  { to: "/admin/teachers", label: "Manage Teachers", icon: GraduationCap, disabled: true },
  { to: "/admin/admins", label: "Manage Admins", icon: Users, superOnly: true },
];

const desktopNavOrder = [
  "/admin/arrango-gen",
  "/admin",
  "/admin/arrangements",
  "/admin/upload",
  "/admin/admins",
];


export function AdminLayout({ children }: { children: ReactNode }) {
  const { user, isAdmin, isSuperAdmin, loading, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  if (loading) {
    return <div className="min-h-dvh flex items-center justify-center text-muted-foreground">Loading…</div>;
  }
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
            Your account has been registered. A super administrator must approve it before you can access the dashboard.
          </p>
          <Button onClick={async () => { await signOut(); navigate("/"); }} variant="outline">Sign out</Button>
        </div>
      </div>
    );
  }

  const visibleNav = nav.filter((n) => !n.superOnly || isSuperAdmin);
  const desktopNav = desktopNavOrder
    .map((path) => visibleNav.find((item) => item.to === path && !item.disabled))
    .filter(Boolean) as typeof nav;
  const isRouteActive = (item: typeof nav[number]) =>
    item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`);

  // ============================================================
  // Desktop: slim floating icon rail
  // ============================================================
  const RailIcon = ({ item, active = false }: { item: typeof nav[number]; active?: boolean }) => {
    const Icon = item.icon;

    if (item.disabled) {
      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <div
              aria-disabled="true"
              className="ref-sidebar-slot relative flex items-center justify-center opacity-35 cursor-not-allowed"
            >
              <Icon className="h-[16px] w-[16px]" strokeWidth={1.75} />
            </div>
          </TooltipTrigger>
          <TooltipContent side="right" className="font-medium">{item.label} · Coming soon</TooltipContent>
        </Tooltip>
      );
    }

    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <NavLink
            to={item.to}
            end={item.end}
            className={cn(
              "ref-sidebar-slot relative flex items-center justify-center",
              active && "ref-sidebar-slot-active"
            )}
          >
            <Icon className="h-[16px] w-[16px]" strokeWidth={1.75} />
          </NavLink>
        </TooltipTrigger>
        <TooltipContent side="right" className="font-medium">{item.label}</TooltipContent>
      </Tooltip>
    );
  };

  const DesktopRail = (
    <TooltipProvider delayDuration={120}>
      <aside
        className="ref-sidebar-shell flex flex-col items-center py-[20px]"
        aria-label="Primary"
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="relative flex h-[38px] w-[38px] items-center justify-center">
              <div className="ref-sidebar-logo flex items-center justify-center">
                <Bookmark className="h-[18px] w-[18px] fill-current" strokeWidth={1.45} />
              </div>
              <span className="ref-sidebar-dot absolute -right-0.5 top-1" />
            </div>
          </TooltipTrigger>
          <TooltipContent side="right" className="font-medium">
            <p className="font-serif text-[13px] font-semibold">PM SHRI KVS No. 2</p>
            <p className="text-[10px] opacity-70">Delhi Cantt · Shift II</p>
          </TooltipContent>
        </Tooltip>

        <nav className="mt-[30px] flex flex-col items-center gap-[14px]">
          {desktopNav.map((item) => (
            <RailIcon key={item.to} item={item} active={isRouteActive(item)} />
          ))}
        </nav>

        <div className="mt-auto flex flex-col items-center gap-[14px] pb-0.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => navigate("/admin/profile")}
                className="ref-sidebar-slot flex items-center justify-center"
                aria-label="Settings"
              >
                <Settings className="h-[16px] w-[16px]" strokeWidth={1.75} />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" className="font-medium">Settings</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => navigate("/admin/profile")}
                className="ref-sidebar-avatar overflow-hidden flex items-center justify-center text-[12px] font-semibold transition hover:scale-[1.02]"
                aria-label="Profile"
              >
                {profile?.avatar_url ? (
                  <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span>{(profile?.name || user.email || "?").slice(0, 1).toUpperCase()}</span>
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" className="font-medium">
              <p className="text-[12px] font-semibold">{profile?.name || user.email}</p>
              <p className="text-[10px] opacity-70">{isSuperAdmin ? "Super Admin" : "Admin"}</p>
            </TooltipContent>
          </Tooltip>
        </div>
      </aside>
    </TooltipProvider>
  );




  // ============================================================
  // Mobile: expanded version of the reference light sidebar
  // ============================================================
  const MobileSidebar = (
    <aside className="ref-mobile-sidebar h-full flex w-full flex-col p-4">
      <div className="ref-mobile-brand-card p-3.5">
        <div className="flex items-center gap-3">
          <div className="h-14 w-14 shrink-0 rounded-[18px] bg-card p-1.5 shadow-[inset_0_0_0_1px_hsl(var(--border))]">
            <img src={kvsLogo} alt="Kendriya Vidyalaya Sangathan" className="h-full w-full object-contain block" />
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground font-semibold">KVS Arrango</p>
            <p className="font-serif text-[15px] font-semibold text-foreground mt-1 truncate">PM SHRI KVS No. 2</p>
            <p className="text-[11px] text-muted-foreground mt-1">Delhi Cantt</p>
            <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground/80 mt-0.5">Shift II</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 py-5 space-y-1.5">
        {visibleNav.map((n) => {
          const Icon = n.icon;
          if (n.disabled) {
            return (
              <div
                key={n.to}
                aria-disabled="true"
                className="ref-mobile-nav-item flex items-center gap-3 px-2.5 py-2.5 text-[14px] font-semibold text-muted-foreground/55 cursor-not-allowed select-none"
              >
                <span className="ref-mobile-icon-bubble flex shrink-0 items-center justify-center opacity-55">
                  <Icon className="h-[16px] w-[16px]" strokeWidth={1.75} />
                </span>
                <span className="flex-1">{n.label}</span>
                <span className="rounded-full bg-muted px-2 py-1 text-[9px] uppercase tracking-wider text-muted-foreground">Beta</span>
              </div>
            );
          }
          return (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) => cn(
                "ref-mobile-nav-item flex items-center gap-3 px-2.5 py-2.5 text-[14px] font-semibold focus-ring",
                isActive && "ref-mobile-nav-item-active"
              )}
            >
              <span className="ref-mobile-icon-bubble flex shrink-0 items-center justify-center">
                <Icon className="h-[16px] w-[16px]" strokeWidth={1.75} />
              </span>
              <span className="min-w-0 flex-1 truncate">{n.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="space-y-2">
        <button
          onClick={() => navigate("/admin/profile")}
          className="ref-mobile-profile flex w-full items-center gap-3 p-2.5 text-left transition hover:-translate-y-0.5"
        >
          <span className="ref-sidebar-avatar flex shrink-0 items-center justify-center overflow-hidden text-[12px] font-semibold">
            {profile?.avatar_url ? (
              <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
            ) : (
              <span>{(profile?.name || user.email || "?").slice(0, 1).toUpperCase()}</span>
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold text-foreground">{profile?.name || user.email}</span>
            <span className="block truncate text-[11px] text-muted-foreground">{user.email}</span>
          </span>
          <span className="rounded-full bg-card px-2 py-1 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground shadow-[inset_0_0_0_1px_hsl(var(--border))]">
            {isSuperAdmin ? "Super" : "Admin"}
          </span>
        </button>

        <Button
          variant="ghost"
          size="sm"
          className="h-11 w-full justify-start gap-3 rounded-[18px] px-3 text-foreground hover:bg-muted"
          onClick={async () => { await signOut(); navigate("/"); }}
        >
          <span className="ref-mobile-icon-bubble flex h-8 w-8 shrink-0 items-center justify-center">
            <LogOut className="h-[15px] w-[15px]" strokeWidth={1.75} />
          </span>
          Sign out
        </Button>
      </div>
    </aside>
  );

  return (
    <div className="min-h-dvh flex bg-background">
      <div className="hidden md:block sticky top-0 h-dvh">{DesktopRail}</div>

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
              <SheetContent side="left" className="!left-0 !w-[292px] !max-w-[86vw] border-0 bg-transparent p-0 shadow-none data-[state=open]:duration-200 [&>button]:right-3 [&>button]:top-3 [&>button]:rounded-full [&>button]:bg-card/90 [&>button]:p-1.5 [&>button]:shadow-sm">
                {MobileSidebar}
              </SheetContent>
            </Sheet>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 animate-fade-in">
          <div className="max-w-6xl mx-auto">{children}</div>
        </main>
        <footer className="footer-band py-3 px-4 sm:px-6 lg:px-8">
          <CreditLine inverted />
        </footer>
      </div>
    </div>
  );
}

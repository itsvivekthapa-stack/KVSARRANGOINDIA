import { ReactNode } from "react";
import { NavLink, Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  Home, BriefcaseBusiness, MonitorUp, LayoutGrid, Users, LogOut, Menu, Clock,
  Settings, CalendarRange, GraduationCap, Bookmark, Bell, ChevronLeft,
} from "lucide-react";
import kvsLogo from "@/assets/kvs-logo.png";
import { useAuth } from "@/lib/auth";

import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { CreditLine } from "@/components/CreditLine";
import { cn } from "@/lib/utils";

const nav = [
  { to: "/admin", end: true, label: "Dashboard", icon: Home },
  { to: "/admin/arrango-gen", label: "Arrango Gen", icon: BriefcaseBusiness, notify: true },
  { to: "/admin/upload", label: "Upload Arrangement", icon: MonitorUp },
  { to: "/admin/arrangements", label: "Manage Arrangements", icon: LayoutGrid },
  { to: "/admin/timetable", label: "Manage Timetable", icon: CalendarRange, disabled: true },
  { to: "/admin/teachers", label: "Manage Teachers", icon: GraduationCap, disabled: true },
  { to: "/admin/admins", label: "Manage Admins", icon: Users, superOnly: true },
];

const desktopNavOrder = [
  "/admin/arrango-gen",
  "/admin",
  "/admin/timetable",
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
    .map((path) => visibleNav.find((item) => item.to === path))
    .filter(Boolean) as typeof nav;
  const isRouteActive = (item: typeof nav[number]) =>
    item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`);

  // ============================================================
  // Shared: Pinterest-style slim icon rail
  // ============================================================
  const RailIcon = ({ item, active = false }: { item: typeof nav[number]; active?: boolean }) => {
    const Icon = item.icon;

    if (item.disabled) {
      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <div
              aria-disabled="true"
              className="ref-sidebar-slot relative flex items-center justify-center opacity-45 cursor-not-allowed"
            >
              <Icon className="h-[17px] w-[17px]" strokeWidth={1.8} />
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
            <Icon className="h-[17px] w-[17px]" strokeWidth={1.8} />
            {item.notify && <span className="ref-sidebar-badge-dot absolute -right-[1px] top-[6px]" />}
          </NavLink>
        </TooltipTrigger>
        <TooltipContent side="right" className="font-medium">{item.label}</TooltipContent>
      </Tooltip>
    );
  };

  const RailContent = ({ mobile = false }: { mobile?: boolean }) => (
    <TooltipProvider delayDuration={120}>
      <aside
        className={cn(
          "ref-sidebar-shell flex flex-col items-center",
          mobile && "ref-sidebar-shell-mobile"
        )}
        aria-label="Primary"
      >
        <div className="flex h-[92px] w-full items-start justify-center pt-[28px]">
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="relative flex h-[36px] w-[48px] items-center justify-start pl-[6px]">
                <div className="ref-sidebar-logo flex items-center justify-center">
                  <Bookmark className="h-[20px] w-[20px] fill-current" strokeWidth={1.55} />
                </div>
                {mobile ? (
                  <SheetClose className="absolute -right-[3px] top-[2px] flex h-7 w-7 items-center justify-center rounded-full text-foreground/80 transition hover:bg-muted" aria-label="Close menu">
                    <ChevronLeft className="h-[15px] w-[15px]" strokeWidth={1.85} />
                  </SheetClose>
                ) : (
                  <span className="absolute -right-[1px] top-[5px] flex h-5 w-5 items-center justify-center rounded-full text-foreground/80">
                    <ChevronLeft className="h-[13px] w-[13px]" strokeWidth={1.85} />
                  </span>
                )}
              </div>
            </TooltipTrigger>
            <TooltipContent side="right" className="font-medium">
              <p className="font-serif text-[13px] font-semibold">PM SHRI KVS No. 2</p>
              <p className="text-[10px] opacity-70">Delhi Cantt · Shift II</p>
            </TooltipContent>
          </Tooltip>
        </div>

        <nav className="flex flex-col items-center gap-[23px]">
          {desktopNav.map((item) => (
            <RailIcon key={item.to} item={item} active={isRouteActive(item)} />
          ))}
        </nav>

        <div className="mt-auto flex flex-col items-center gap-[18px] pb-[28px]">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="ref-sidebar-slot flex items-center justify-center"
                aria-label="Notifications"
              >
                <Bell className="h-[17px] w-[17px]" strokeWidth={1.8} />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" className="font-medium">Notifications</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => navigate("/admin/profile")}
                className="ref-sidebar-slot flex items-center justify-center"
                aria-label="Settings"
              >
                <Settings className="h-[17px] w-[17px]" strokeWidth={1.8} />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" className="font-medium">Settings</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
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
              <SheetContent side="left" className="!left-0 !w-[88px] !max-w-[88px] border-0 bg-transparent p-0 shadow-none data-[state=open]:duration-200 [&>button]:hidden">
                {RailContent({ mobile: true })}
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

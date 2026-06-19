import { ReactNode } from "react";
import { NavLink, Navigate, useNavigate } from "react-router-dom";
import { LayoutDashboard, Upload, Files, Users, UserCircle, LogOut, Menu, Clock, Sparkles, CalendarRange, GraduationCap } from "lucide-react";
import kvsLogo from "@/assets/kvs-logo.png";
import { useAuth } from "@/lib/auth";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { CreditLine } from "@/components/CreditLine";
import { cn } from "@/lib/utils";

const nav = [
  { to: "/admin", end: true, label: "Dashboard", icon: LayoutDashboard },
  { to: "/admin/arrango-gen", label: "Arrango Gen", icon: Sparkles },
  { to: "/admin/upload", label: "Upload Arrangement", icon: Upload },
  { to: "/admin/arrangements", label: "Manage Arrangements", icon: Files },
  { to: "/admin/timetable", label: "Manage Timetable", icon: CalendarRange, disabled: true },
  { to: "/admin/teachers", label: "Manage Teachers", icon: GraduationCap, disabled: true },
  { to: "/admin/admins", label: "Manage Admins", icon: Users, superOnly: true },
  { to: "/admin/profile", label: "Profile", icon: UserCircle },
];

export function AdminLayout({ children }: { children: ReactNode }) {
  const { user, isAdmin, isSuperAdmin, loading, profile, signOut } = useAuth();
  const navigate = useNavigate();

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

  const NavItems = ({ onClick }: { onClick?: () => void }) => (
    <nav className="flex-1 px-3 py-4 space-y-0.5">
      {nav.filter((n) => !n.superOnly || isSuperAdmin).map((n) => {
        const Icon = n.icon;
        if (n.disabled) {
          return (
            <div
              key={n.to}
              aria-disabled="true"
              title="Coming soon"
              className="flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium text-sidebar-foreground/40 cursor-not-allowed select-none"
            >
              <Icon className="h-4 w-4" />
              <span className="flex-1">{n.label}</span>
              <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-sidebar-foreground/10 text-sidebar-foreground/70">
                Beta
              </span>
            </div>
          );
        }
        return (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            onClick={onClick}
            className={({ isActive }) => cn(
              "flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors focus-ring",
              isActive
                ? "bg-sidebar-accent text-sidebar-primary"
                : "text-sidebar-foreground/85 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
            )}
          >
            <Icon className="h-4 w-4" />
            {n.label}
          </NavLink>
        );
      })}
    </nav>
  );

  const SidebarHeader = (
    <div className="px-4 py-5 border-b border-sidebar-border">
      <div className="flex items-start gap-3">
        <div className="kvs-logo-tile shrink-0">
          <img
            src={kvsLogo}
            alt="Kendriya Vidyalaya Sangathan"
            className="h-12 w-12 object-contain block"
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[9px] uppercase tracking-[0.22em] text-sidebar-foreground/70 font-semibold leading-tight">KVS Arrango</p>
          <p className="font-serif text-[14px] font-semibold text-sidebar-foreground leading-snug mt-1 break-words">
            PM SHRI KVS No. 2
          </p>
          <p className="text-[11px] text-sidebar-foreground/80 leading-snug mt-0.5">Delhi Cantt</p>
          <p className="text-[10px] uppercase tracking-[0.18em] text-sidebar-foreground/60 mt-0.5">Shift II</p>
        </div>
      </div>
    </div>
  );

  const Sidebar = (
    <aside className="h-full flex flex-col bg-sidebar text-sidebar-foreground w-64">
      {SidebarHeader}
      <NavItems />
      <div className="p-3 border-t border-sidebar-border">
        <div className="px-3 py-2 mb-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{profile?.name || user.email}</p>
            <p className="text-[11px] text-sidebar-foreground/60 truncate">{user.email}</p>
          </div>
          <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-sidebar-foreground/10 text-sidebar-foreground/80 shrink-0">
            {isSuperAdmin ? "Super" : "Admin"}
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-foreground gap-2"
          onClick={async () => { await signOut(); navigate("/"); }}
        >
          <LogOut className="h-4 w-4" /> Sign out
        </Button>
      </div>
    </aside>
  );

  return (
    <div className="min-h-dvh flex bg-background">
      <div className="hidden lg:block sticky top-0 h-dvh">{Sidebar}</div>

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile header */}
        <header className="lg:hidden sticky top-0 z-30 glass-header">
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
              <SheetContent side="left" className="p-0 w-64 bg-sidebar border-sidebar-border">
                {Sidebar}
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

import { ReactNode } from "react";
import { NavLink, Navigate, useNavigate } from "react-router-dom";
import { LayoutDashboard, Upload, Files, Users, UserCircle, LogOut, Menu, Clock, Sparkles } from "lucide-react";
import arrangoWordmark from "@/assets/arrango-wordmark.png";
import arrangoIcon from "@/assets/arrango-icon.png";
import { useAuth } from "@/lib/auth";
import { Brand } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { CreditLine } from "@/components/CreditLine";
import { cn } from "@/lib/utils";

const nav = [
  { to: "/admin", end: true, label: "Dashboard", icon: LayoutDashboard },
  { to: "/admin/arrango-gen", label: "Arrango Gen", icon: Sparkles },
  { to: "/admin/upload", label: "Upload Arrangement", icon: Upload },
  { to: "/admin/arrangements", label: "Manage Arrangements", icon: Files },
  { to: "/admin/admins", label: "Manage Admins", icon: Users, superOnly: true },
  { to: "/admin/profile", label: "Profile", icon: UserCircle },
];

export function AdminLayout({ children }: { children: ReactNode }) {
  const { user, isAdmin, isSuperAdmin, loading, profile, signOut } = useAuth();
  const navigate = useNavigate();

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading…</div>;
  }
  if (!user) return <Navigate to="/auth" replace />;
  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-center bg-background">
        <div className="max-w-sm">
          <div className="h-14 w-14 rounded-full bg-accent-soft text-accent flex items-center justify-center mx-auto mb-5">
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

  const Sidebar = (
    <aside className="h-full flex flex-col bg-sidebar text-sidebar-foreground w-64">
      <div className="px-5 py-5 border-b border-sidebar-border">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-md bg-sidebar-foreground/10 flex items-center justify-center p-1.5">
            <img src={arrangoIcon} alt="" className="h-full w-full object-contain" />
          </div>
          <img src={arrangoWordmark} alt="Arrango" className="h-6 w-auto object-contain brightness-0 invert" />
        </div>
      </div>

      <NavItems />
      <div className="p-3 border-t border-sidebar-border">
        <div className="px-3 py-2 mb-2">
          <p className="text-sm font-medium truncate">{profile?.name || user.email}</p>
          <p className="text-xs text-sidebar-foreground/60 truncate">
            {isSuperAdmin ? "Super Admin" : "Admin"}
          </p>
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
        <header className="lg:hidden sticky top-0 z-20 bg-background/90 backdrop-blur border-b border-border">
          <div className="flex h-14 sm:h-16 items-center justify-between px-3 sm:px-4">
            <div className="flex items-center gap-2">
              <img src={arrangoIcon} alt="" className="h-8 w-8 object-contain" />
              <img src={arrangoWordmark} alt="Arrango" className="h-5 w-auto object-contain" />
            </div>
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" size="icon" className="h-10 w-10" aria-label="Open menu"><Menu className="h-4 w-4" /></Button>
              </SheetTrigger>
              <SheetContent side="left" className="p-0 w-64 bg-sidebar border-sidebar-border">
                {Sidebar}
              </SheetContent>
            </Sheet>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-10 animate-fade-in">
          <div className="max-w-6xl mx-auto">{children}</div>
        </main>
        <footer className="footer-band py-3 px-4 sm:px-6 lg:px-10">
          <CreditLine inverted />
        </footer>
      </div>
    </div>
  );
}


import { ReactNode } from "react";
import { NavLink, Navigate, useNavigate } from "react-router-dom";
import { LayoutDashboard, Upload, Files, Users, Activity, UserCircle, LogOut, Menu, ShieldCheck } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Brand } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const nav = [
  { to: "/admin", end: true, label: "Overview", icon: LayoutDashboard },
  { to: "/admin/upload", label: "Upload", icon: Upload },
  { to: "/admin/arrangements", label: "Arrangements", icon: Files },
  { to: "/admin/admins", label: "Admins", icon: Users, superOnly: true },
  { to: "/admin/super-admin", label: "Super Admin", icon: ShieldCheck, superOnly: true },
  { to: "/admin/activity", label: "Activity", icon: Activity },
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
      <div className="min-h-screen flex items-center justify-center p-6 text-center">
        <div>
          <h1 className="font-serif text-2xl font-semibold mb-2">Access not permitted</h1>
          <p className="text-muted-foreground mb-6 max-w-sm">
            This account is not registered as an administrator. Please contact your super admin.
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
          <img src="/favicon.png" alt="" className="h-9 w-9 object-contain bg-sidebar-foreground/5 rounded-md p-1" />
          <div className="leading-tight">
            <div className="font-serif text-base font-semibold">KVS Arrangement</div>
            <div className="text-[10px] uppercase tracking-[0.16em] text-sidebar-foreground/60">Admin Console</div>
          </div>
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
    <div className="min-h-screen flex bg-background">
      <div className="hidden lg:block sticky top-0 h-screen">{Sidebar}</div>

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile header */}
        <header className="lg:hidden sticky top-0 z-20 bg-background/90 backdrop-blur border-b border-border">
          <div className="flex h-16 items-center justify-between px-4">
            <Brand size="sm" subtitle="Admin Console" />
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" size="icon"><Menu className="h-4 w-4" /></Button>
              </SheetTrigger>
              <SheetContent side="left" className="p-0 w-64 bg-sidebar border-sidebar-border">
                {Sidebar}
              </SheetContent>
            </Sheet>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-8 lg:p-10 animate-fade-in">
          <div className="max-w-6xl mx-auto">{children}</div>
        </main>
        <footer className="border-t border-border py-4 px-5 sm:px-8 lg:px-10">
          <p className="text-xs text-muted-foreground text-center">
            Developed by <span className="font-medium text-foreground">Nikunj Kumar</span> ·{" "}
            <a href="mailto:nikunj.010218@kvsrodelhi.in" className="text-primary hover:underline">
              nikunj.010218@kvsrodelhi.in
            </a>
          </p>
        </footer>
      </div>
    </div>
  );
}

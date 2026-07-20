// Phase 6 — v2 application shell. Sidebar-driven, responsive, screen-first.
// Keeps v1 completely untouched by living entirely under /v2.
import { ReactNode, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Upload as UploadIcon,
  ClipboardCheck,
  Wand2,
  Send,
  Bell,
  Download,
  Settings,
  Activity,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { V2ContextProvider, useV2 } from "@/v2/lib/context";
import { BlockedBlock, ErrorBlock, LoadingBlock } from "./StateViews";
import { cn } from "@/lib/utils";

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
}

const NAV: NavItem[] = [
  { to: "/v2/admin", label: "Dashboard", icon: LayoutDashboard },
  { to: "/v2/admin/ingestion", label: "Ingestion", icon: UploadIcon },
  { to: "/v2/admin/review", label: "Review", icon: ClipboardCheck },
  { to: "/v2/admin/arrangements", label: "Arrangements", icon: Wand2 },
  { to: "/v2/admin/publish", label: "Publish", icon: Send },
  { to: "/v2/admin/notifications", label: "Notifications", icon: Bell },
  { to: "/v2/admin/exports", label: "Exports", icon: Download },
  { to: "/v2/admin/administration", label: "Administration", icon: Settings },
  { to: "/v2/admin/operations", label: "Operations", icon: Activity },
];

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { session, me } = useV2();
  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-border bg-card">
      <div className="flex items-center gap-2 border-b border-border px-5 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <span className="font-serif text-lg font-bold">K</span>
        </div>
        <div className="min-w-0">
          <p className="truncate font-serif text-sm font-semibold text-foreground">KVS ARRANGO</p>
          <p className="truncate text-[10px] uppercase tracking-wider text-muted-foreground">
            Session {session.code}
          </p>
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto p-3">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/v2/admin"}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )
            }
          >
            <item.icon className="h-4 w-4" aria-hidden />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-border p-3">
        <div className="rounded-md bg-muted/50 px-3 py-2">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Roles</p>
          <p className="mt-0.5 truncate font-mono text-xs text-foreground">
            {me.role_keys?.join(", ") || "—"}
          </p>
        </div>
      </div>
    </aside>
  );
}

function Topbar({ title, onOpenNav }: { title: string; onOpenNav: () => void }) {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const handleSignOut = async () => {
    await signOut();
    navigate("/auth");
  };
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/80 px-4 backdrop-blur sm:px-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={onOpenNav} className="lg:hidden" aria-label="Open navigation">
          <Menu className="h-5 w-5" />
        </Button>
        <h1 className="font-serif text-lg font-semibold text-foreground sm:text-xl">{title}</h1>
      </div>
      <div className="flex items-center gap-3">
        <div className="hidden text-right sm:block">
          <p className="text-sm font-medium text-foreground">{profile?.name || "Administrator"}</p>
          <p className="text-[11px] text-muted-foreground">{profile?.email}</p>
        </div>
        <Button variant="ghost" size="icon" onClick={handleSignOut} aria-label="Sign out">
          <LogOut className="h-4 w-4" />
        </Button>
      </div>
    </header>
  );
}

export function V2Shell({ title, children }: { title: string; children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  return (
    <V2ContextProvider
      fallback={({ loading, error, missingSession, missingIdentity }) => (
        <div className="mx-auto flex min-h-screen w-full max-w-[720px] items-center justify-center p-6">
          {loading ? (
            <LoadingBlock label="Resolving your workspace…" />
          ) : error ? (
            <ErrorBlock title="Could not load workspace" error={error} />
          ) : missingIdentity ? (
            <BlockedBlock
              title="No identity mapped"
              description="Your account is signed in but not linked to a person in this tenant. Ask a Primary Administrator to provision your access."
            />
          ) : missingSession ? (
            <BlockedBlock
              title="No active academic session"
              description="An administrator must activate an academic session before this workspace can be used."
            />
          ) : null}
        </div>
      )}
    >
      {() => (
        <div className="flex min-h-screen bg-background text-foreground">
          {/* Desktop sidebar */}
          <div className="hidden lg:block">
            <Sidebar />
          </div>

          {/* Mobile overlay */}
          {mobileOpen ? (
            <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
              <div
                className="absolute inset-0 bg-foreground/40"
                onClick={() => setMobileOpen(false)}
                aria-hidden
              />
              <div className="absolute inset-y-0 left-0 flex">
                <Sidebar onNavigate={() => setMobileOpen(false)} />
                <button
                  className="mt-4 ml-2 rounded-md bg-background p-2 shadow"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : null}

          <div className="flex min-w-0 flex-1 flex-col">
            <Topbar title={title} onOpenNav={() => setMobileOpen(true)} />
            <main
              key={location.pathname}
              className="flex-1 animate-in fade-in duration-200"
            >
              <div className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
                {children}
              </div>
            </main>
          </div>
        </div>
      )}
    </V2ContextProvider>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            {eyebrow}
          </p>
        ) : null}
        <h2 className="font-serif text-2xl font-semibold text-foreground sm:text-3xl">{title}</h2>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={cn(
        "rounded-lg border border-border bg-card p-5 shadow-sm sm:p-6",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function CardTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h3 className="font-serif text-lg font-semibold text-foreground">{children}</h3>
      {aside}
    </div>
  );
}

export { Link };

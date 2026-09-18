import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

type Role = "super_admin" | "admin" | "pending_admin" | null;

interface AuthCtx {
  user: User | null;
  session: Session | null;
  role: Role;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isPending: boolean;
  loading: boolean;
  profile: { name: string; email: string; avatar_url: string | null; banner_url: string | null; tagline: string | null; last_login: string | null; access_status: string | null; access_note: string | null; rejection_reason: string | null; access_requested_at: string | null; access_reviewed_at: string | null } | null;
  refreshRole: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<Role>(null);
  const [profile, setProfile] = useState<AuthCtx["profile"]>(null);
  const [loading, setLoading] = useState(true);

  const loadRoleAndProfile = async (uid: string) => {
    const [{ data: roles }, { data: prof }] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", uid),
      supabase.from("profiles").select("name,email,avatar_url,banner_url,tagline,last_login,access_status,access_note,rejection_reason,access_requested_at,access_reviewed_at").eq("id", uid).maybeSingle(),
    ]);
    if (roles && roles.length > 0) {
      const hasSuper = roles.some((r) => r.role === "super_admin");
      const hasAdmin = roles.some((r) => r.role === "admin");
      const hasPending = roles.some((r) => r.role === "pending_admin");
      setRole(hasSuper ? "super_admin" : hasAdmin ? "admin" : hasPending ? "pending_admin" : null);
    } else {
      setRole(null);
    }
    if (prof) {
      const signPath = async (path: string | null | undefined) => {
        if (!path) return null;
        if (/^https?:\/\//i.test(path) || path.startsWith("data:") || path.startsWith("blob:")) return path;
        const { data } = await supabase.storage.from("profile-media").createSignedUrl(path, 60 * 60);
        return data?.signedUrl ?? null;
      };
      const [avatarSigned, bannerSigned] = await Promise.all([
        signPath((prof as any).avatar_url),
        signPath((prof as any).banner_url),
      ]);
      setProfile({
        name: (prof as any).name,
        email: (prof as any).email,
        avatar_url: avatarSigned,
        banner_url: bannerSigned,
        tagline: (prof as any).tagline ?? null,
        last_login: (prof as any).last_login ?? null,
        access_status: (prof as any).access_status ?? null,
        access_note: (prof as any).access_note ?? null,
        rejection_reason: (prof as any).rejection_reason ?? null,
        access_requested_at: (prof as any).access_requested_at ?? null,
        access_reviewed_at: (prof as any).access_reviewed_at ?? null,
      });
    }
  };

  useEffect(() => {
    let lastTouch = 0;
    const touchLastLogin = async (uid: string, force = false) => {
      const now = Date.now();
      // Throttle DB writes to at most once per 2 minutes per tab.
      if (!force && now - lastTouch < 2 * 60 * 1000) return;
      lastTouch = now;
      await supabase.from("profiles").update({ last_login: new Date().toISOString() }).eq("id", uid);
    };

    const { data: sub } = supabase.auth.onAuthStateChange((event, sess) => {
      setSession(sess);
      setUser(sess?.user ?? null);
      if (sess?.user) {
        const uid = sess.user.id;
        setTimeout(() => loadRoleAndProfile(uid), 0);
        if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "USER_UPDATED") {
          setTimeout(() => touchLastLogin(uid, event === "SIGNED_IN"), 0);
        }
      } else {
        setRole(null);
        setProfile(null);
      }
    });
    supabase.auth.getSession().then(({ data: { session: sess } }) => {
      setSession(sess);
      setUser(sess?.user ?? null);
      if (sess?.user) {
        const uid = sess.user.id;
        loadRoleAndProfile(uid).finally(() => setLoading(false));
        touchLastLogin(uid, true);
      } else setLoading(false);
    });

    // Heartbeat: refresh last_login when the tab regains focus.
    const onFocus = () => {
      supabase.auth.getSession().then(({ data: { session: s } }) => {
        if (s?.user) touchLastLogin(s.user.id);
      });
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);

    return () => {
      sub.subscription.unsubscribe();
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, []);

  const refreshRole = async () => {
    if (user) await loadRoleAndProfile(user.id);
  };

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.error("Sign out error:", err);
    } finally {
      // Hard reset local state for defense-in-depth against session leaking
      setUser(null);
      setSession(null);
      setRole(null);
      setProfile(null);
    }
  };

  return (
    <Ctx.Provider value={{
      user, session, role,
      isAdmin: role === "admin" || role === "super_admin",
      isSuperAdmin: role === "super_admin",
      isPending: role === "pending_admin",
      loading, profile, refreshRole, signOut,
    }}>
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be used within AuthProvider");
  return c;
};

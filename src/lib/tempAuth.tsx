import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";

interface TempAuthCtx {
  hasAccess: boolean;
  grantAccess: (key: string) => boolean;
  signOut: () => void;
  isLoading: boolean;
}

const STORAGE_KEY = "arrango_temp_session_v1";
const ACCESS_KEY = "arrangocard@2026";

const Ctx = createContext<TempAuthCtx | undefined>(undefined);

export function TempAuthProvider({ children }: { children: ReactNode }) {
  const [hasAccess, setHasAccess] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const session = localStorage.getItem(STORAGE_KEY);
    if (session === "authorized") {
      setHasAccess(true);
      // If we are at the update page but authorized, go to admin
      if (location.pathname === "/service-update") {
        navigate("/admin", { replace: true });
      }
    }
    setIsLoading(false);
  }, [location.pathname, navigate]);

  const grantAccess = (key: string) => {
    if (key === ACCESS_KEY) {
      localStorage.setItem(STORAGE_KEY, "authorized");
      setHasAccess(true);
      return true;
    }
    return false;
  };

  const signOut = () => {
    localStorage.removeItem(STORAGE_KEY);
    setHasAccess(false);
    navigate("/");
  };

  return (
    <Ctx.Provider value={{ hasAccess, grantAccess, signOut, isLoading }}>
      {children}
    </Ctx.Provider>
  );
}

export const useTempAuth = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useTempAuth must be used within TempAuthProvider");
  return c;
};

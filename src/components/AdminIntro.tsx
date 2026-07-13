import { useEffect, useState } from "react";

const SESSION_KEY = "kvs.admin.intro.shown";

export function AdminIntro({ name }: { name?: string | null }) {
  const [phase, setPhase] = useState<"in" | "out" | "done">(() => {
    if (typeof window === "undefined") return "done";
    return sessionStorage.getItem(SESSION_KEY) ? "done" : "in";
  });

  useEffect(() => {
    if (phase !== "in") return;
    sessionStorage.setItem(SESSION_KEY, "1");
    const t1 = window.setTimeout(() => setPhase("out"), 1500);
    const t2 = window.setTimeout(() => setPhase("done"), 2100);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [phase]);

  if (phase === "done") return null;

  const greeting = name ? `Welcome, ${name.split(" ")[0]}` : "Welcome";

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[100] flex items-center justify-center pointer-events-none"
      style={{
        background: "linear-gradient(180deg, #f4f2fb 0%, #eef1fb 100%)",
        opacity: phase === "out" ? 0 : 1,
        transition: "opacity 560ms cubic-bezier(0.4, 0, 0.2, 1)",
      }}
    >
      <div
        className="flex flex-col items-center text-center px-6"
        style={{
          transform: phase === "out" ? "translateY(-6px)" : "translateY(0)",
          transition: "transform 560ms cubic-bezier(0.4, 0, 0.2, 1)",
        }}
      >
        <h1
          className="font-serif text-foreground"
          style={{
            fontSize: "clamp(1.65rem, 3.8vw, 2.4rem)",
            fontWeight: 500,
            letterSpacing: "-0.015em",
            opacity: 0,
            animation: "adminIntroRise 640ms cubic-bezier(0.2, 0.7, 0.2, 1) 80ms forwards",
          }}
        >
          {greeting}
        </h1>
        <div
          className="mt-5 h-px"
          style={{
            width: 0,
            background: "linear-gradient(90deg, transparent, hsl(var(--foreground) / 0.22), transparent)",
            animation: "adminIntroLine 720ms cubic-bezier(0.4, 0, 0.2, 1) 360ms forwards",
          }}
        />
        <p
          className="mt-5 text-muted-foreground"
          style={{
            fontSize: "0.72rem",
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            opacity: 0,
            animation: "adminIntroFade 640ms cubic-bezier(0.2, 0.7, 0.2, 1) 620ms forwards",
          }}
        >
          Frontend &amp; Backend Administration
          <span className="mx-2 opacity-40">·</span>
          Vivek Bahadur Thapa
        </p>
      </div>
      <style>{`
        @keyframes adminIntroRise {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes adminIntroFade {
          to { opacity: 1; }
        }
        @keyframes adminIntroLine {
          to { width: 88px; }
        }
        @media (prefers-reduced-motion: reduce) {
          [aria-hidden="true"] * { animation-duration: 0ms !important; }
        }
      `}</style>
    </div>
  );
}

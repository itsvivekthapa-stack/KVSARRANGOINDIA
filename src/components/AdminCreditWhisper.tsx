import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";

const KEY = "kvs.admin.credit.seen";

/**
 * Subtle one-per-session credit reveal for the Admin area.
 * Slides up from bottom, blue-lavender themed, auto-dismisses.
 * No popup, no blocking UI — a "whisper", not a shout.
 */
export function AdminCreditWhisper() {
  const [show, setShow] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (sessionStorage.getItem(KEY) === "1") return;
    const t1 = setTimeout(() => setShow(true), 550);
    const t2 = setTimeout(() => setLeaving(true), 6200);
    const t3 = setTimeout(() => {
      setShow(false);
      sessionStorage.setItem(KEY, "1");
    }, 6900);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, []);

  if (!show) return null;

  return (
    <div
      className={`fixed z-[60] bottom-4 left-1/2 -translate-x-1/2 sm:left-auto sm:right-6 sm:translate-x-0 pointer-events-none ${leaving ? "animate-fade-out" : "animate-fade-in"}`}
      aria-hidden
    >
      <div className="pointer-events-auto flex items-center gap-3 rounded-full border border-[#dcd6f7] bg-[linear-gradient(135deg,#eef0ff_0%,#f5efff_60%,#faf6ff_100%)] pl-2 pr-4 py-2 shadow-[0_10px_30px_-12px_rgba(90,80,180,0.35)] backdrop-blur">
        <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-[linear-gradient(135deg,#6b6bd6,#9b8cff)] text-white shadow-inner">
          <Sparkles className="h-4 w-4" strokeWidth={2} />
          <span className="absolute inset-0 rounded-full ring-2 ring-white/40 animate-ping opacity-60" />
        </span>
        <div className="leading-tight">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5b4fb4]">
            Admin · Crafted end-to-end
          </p>
          <p className="text-[12px] font-medium text-[#2d2a55]">
            Frontend &amp; Backend by <span className="font-serif font-semibold">Vivek Bahadur Thapa</span>
          </p>
        </div>
      </div>
    </div>
  );
}

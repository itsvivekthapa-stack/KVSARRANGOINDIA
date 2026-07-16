import { useEffect, useState } from "react";
import bannerAsset from "@/assets/maintenance/banner.png.asset.json";

const STORAGE_KEY = "kvs_maintenance_end_ts";

function getEndTs(): number {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const n = Number(stored);
      if (Number.isFinite(n)) return n;
    }
  } catch { /* ignore */ }
  const nowUtc = new Date();
  const istNow = new Date(nowUtc.getTime() + (5 * 60 + 30) * 60_000);
  const y = istNow.getUTCFullYear();
  const m = istNow.getUTCMonth();
  const d = istNow.getUTCDate();
  const endUtc = Date.UTC(y, m, d + 1, 6, 40, 0, 0);
  try { localStorage.setItem(STORAGE_KEY, String(endUtc)); } catch { /* ignore */ }
  return endUtc;
}

const END_TS = getEndTs();

function fmt(ms: number) {
  if (ms < 0) ms = 0;
  const s = Math.floor(ms / 1000);
  return {
    h: Math.floor(s / 3600),
    m: Math.floor((s % 3600) / 60),
    s: s % 60,
  };
}

export function MaintenanceGate({ children }: { children: React.ReactNode }) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const remaining = END_TS - now;
  if (remaining <= 0) {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    return <>{children}</>;
  }

  const { h, m, s } = fmt(remaining);
  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <div className="fixed inset-0 z-[9999] overflow-y-auto bg-white text-slate-900">
      <div className="min-h-full flex flex-col">
        <div className="flex-1 flex items-center justify-center px-6 py-10 sm:py-14">
          <div className="w-full max-w-xl text-center">
            {/* Illustration */}
            <div className="mx-auto w-full max-w-md mb-8 sm:mb-10">
              <img
                src={bannerAsset.url}
                alt=""
                aria-hidden
                draggable={false}
                className="w-full h-auto object-contain select-none"
              />
            </div>

            <p className="text-[10px] sm:text-xs uppercase tracking-[0.32em] font-medium text-slate-400 mb-4">
              KVS ARRANGO
            </p>

            <h1 className="font-serif text-3xl sm:text-4xl md:text-5xl leading-[1.1] font-semibold text-slate-900">
              Currently under
              <br />
              maintenance
            </h1>

            <p className="mt-5 text-sm sm:text-[15px] text-slate-500 leading-relaxed max-w-sm mx-auto">
              We're making a few improvements. Service will resume automatically — no need to refresh.
            </p>

            {/* Countdown */}
            <div className="mt-10 inline-flex items-baseline gap-2 sm:gap-3 font-mono tabular-nums text-slate-900">
              <Digit value={pad(h)} />
              <Colon />
              <Digit value={pad(m)} />
              <Colon />
              <Digit value={pad(s)} />
            </div>
            <p className="mt-3 text-[10px] uppercase tracking-[0.28em] text-slate-400">
              Back by 12:10 PM IST
            </p>
          </div>
        </div>

        <div className="px-6 pb-8 text-center">
          <a
            href="mailto:itsvivekthapa@gmail.com"
            className="text-xs text-slate-400 hover:text-slate-700 transition-colors"
          >
            itsvivekthapa@gmail.com
          </a>
        </div>
      </div>
    </div>
  );
}

function Digit({ value }: { value: string }) {
  return (
    <span className="text-3xl sm:text-4xl font-semibold tracking-tight">{value}</span>
  );
}

function Colon() {
  return <span className="text-2xl sm:text-3xl text-slate-300">:</span>;
}

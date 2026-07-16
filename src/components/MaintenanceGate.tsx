import { useEffect, useState } from "react";
import bannerAsset from "@/assets/maintenance/banner-v2.png.asset.json";
import workersAsset from "@/assets/maintenance/workers-v2.png.asset.json";
import cityAsset from "@/assets/maintenance/city-v2.png.asset.json";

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
  const display = { fontFamily: "'Space Grotesk', system-ui, sans-serif" };
  const body = { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" };

  return (
    <div className="fixed inset-0 z-[9999] overflow-y-auto bg-[#fdfaf3] text-slate-900">
      {/* Full-width banner with headline */}
      <div className="relative w-full">
        <img
          src={bannerAsset.url}
          alt=""
          aria-hidden
          draggable={false}
          className="w-full h-[38vh] sm:h-[44vh] md:h-[52vh] object-cover object-center select-none"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#fdfaf3]/10 to-[#fdfaf3]" />
        <div className="absolute inset-x-0 bottom-0 px-6 pb-6 sm:pb-10 text-center">
          <p
            className="text-[10px] sm:text-xs uppercase tracking-[0.4em] font-bold text-[#d97706] mb-3"
            style={body}
          >
            KVS ARRANGO
          </p>
          <h1
            className="text-4xl sm:text-6xl md:text-7xl font-bold tracking-tight text-slate-900 leading-[0.95]"
            style={display}
          >
            Under maintenance
          </h1>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-5xl mx-auto px-6 pt-8 pb-16">
        <p
          className="text-center text-base sm:text-lg text-slate-600 max-w-xl mx-auto leading-relaxed"
          style={body}
        >
          We're upgrading a few things behind the scenes. The portal will be back automatically, no refresh needed.
        </p>

        {/* Countdown */}
        <div className="mt-10 flex justify-center">
          <div className="inline-flex items-center gap-3 sm:gap-5 bg-white border-2 border-slate-900 rounded-2xl px-6 sm:px-10 py-5 sm:py-6 shadow-[6px_6px_0_0_rgba(15,23,42,1)]">
            <TimeBlock value={pad(h)} label="hrs" body={body} display={display} />
            <span className="text-3xl sm:text-4xl font-bold text-slate-300" style={display}>:</span>
            <TimeBlock value={pad(m)} label="min" body={body} display={display} />
            <span className="text-3xl sm:text-4xl font-bold text-slate-300" style={display}>:</span>
            <TimeBlock value={pad(s)} label="sec" body={body} display={display} />
          </div>
        </div>
        <p
          className="mt-4 text-center text-xs uppercase tracking-[0.3em] font-bold text-slate-500"
          style={body}
        >
          Back by 12:10 PM IST
        </p>

        <div className="mt-12 text-center">
          <a
            href="mailto:itsvivekthapa@gmail.com"
            className="text-sm font-semibold text-slate-500 hover:text-slate-900 transition-colors border-b-2 border-transparent hover:border-slate-900 pb-0.5"
            style={body}
          >
            itsvivekthapa@gmail.com
          </a>
        </div>
      </div>

      {/* Editorial footer with city illustration */}
      <footer className="relative mt-4 w-full">
        {/* Marquee status strip */}
        <div className="border-y-2 border-slate-900 bg-[#f59e0b] overflow-hidden">
          <div className="flex whitespace-nowrap py-3 gap-10 animate-[marquee_40s_linear_infinite]">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="flex items-center gap-10 shrink-0" style={body}>
                <span className="text-sm font-bold uppercase tracking-[0.3em] text-slate-900">Building something better</span>
                <span className="w-2 h-2 rounded-full bg-slate-900" />
                <span className="text-sm font-bold uppercase tracking-[0.3em] text-slate-900">Back by 12:10 PM IST</span>
                <span className="w-2 h-2 rounded-full bg-slate-900" />
                <span className="text-sm font-bold uppercase tracking-[0.3em] text-slate-900">KVS Arrango · Under maintenance</span>
                <span className="w-2 h-2 rounded-full bg-slate-900" />
              </div>
            ))}
          </div>
        </div>

        {/* Illustration on warm gradient */}
        <div className="relative w-full bg-gradient-to-b from-[#fdfaf3] via-[#fce9c9] to-[#f59e0b]">
          <img
            src={cityAsset.url}
            alt=""
            aria-hidden
            draggable={false}
            className="w-full h-auto object-cover object-bottom select-none block mix-blend-multiply"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#f59e0b]/50 via-transparent to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#fdfaf3] to-transparent" />
        </div>

        {/* Glass footer bar */}
        <div className="border-t-2 border-slate-900 bg-white/60 backdrop-blur-xl supports-[backdrop-filter]:bg-white/50">
          <div className="max-w-5xl mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-xs uppercase tracking-[0.35em] font-bold text-slate-900" style={body}>KVS ARRANGO</span>
            <a
              href="mailto:itsvivekthapa@gmail.com"
              className="text-sm font-semibold text-slate-700 hover:text-slate-900 transition-colors border-b border-slate-400 hover:border-slate-900 pb-0.5"
              style={body}
            >
              itsvivekthapa@gmail.com
            </a>
            <span className="text-xs uppercase tracking-[0.35em] font-bold text-slate-500" style={body}>v1.1.23</span>
          </div>
        </div>

      </footer>

    </div>
  );
}


function TimeBlock({
  value,
  label,
  body,
  display,
}: {
  value: string;
  label: string;
  body: React.CSSProperties;
  display: React.CSSProperties;
}) {
  return (
    <div className="flex flex-col items-center">
      <span
        className="text-4xl sm:text-5xl font-bold tabular-nums tracking-tight text-slate-900"
        style={display}
      >
        {value}
      </span>
      <span
        className="mt-1 text-[10px] uppercase tracking-[0.25em] font-bold text-slate-400"
        style={body}
      >
        {label}
      </span>
    </div>
  );
}

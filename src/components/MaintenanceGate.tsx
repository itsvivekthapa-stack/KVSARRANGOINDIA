import { useEffect, useState } from "react";
import { Mail } from "lucide-react";
import bannerAsset from "@/assets/maintenance/banner.png.asset.json";
import workersAsset from "@/assets/maintenance/workers.png.asset.json";
import cityAsset from "@/assets/maintenance/city.png.asset.json";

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

function fmtCountdown(ms: number) {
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

  const { h, m, s } = fmtCountdown(remaining);
  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <div className="fixed inset-0 z-[9999] overflow-y-auto bg-white text-slate-900">
      {/* Banner */}
      <div className="relative w-full overflow-hidden bg-[#fdf3e7] border-b border-[#f0e2ce]">
        <img
          src={bannerAsset.url}
          alt=""
          aria-hidden
          className="w-full h-40 sm:h-56 md:h-72 lg:h-80 object-cover object-center select-none"
          draggable={false}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-white/90" />
      </div>

      <div className="mx-auto max-w-6xl px-5 sm:px-8 pb-16 -mt-8 sm:-mt-14">
        {/* Header card */}
        <div className="relative rounded-2xl bg-white border border-slate-200/70 shadow-[0_20px_60px_-30px_rgba(15,23,42,0.25)] px-6 sm:px-10 py-8 sm:py-10 text-center">
          <p className="text-[10px] sm:text-xs uppercase tracking-[0.28em] font-semibold text-[#e07a3c] mb-4">
            Official Notice · KVS ARRANGO
          </p>
          <h1 className="font-serif text-[26px] sm:text-4xl md:text-5xl leading-[1.1] font-semibold text-slate-900 max-w-3xl mx-auto">
            The site is currently under maintenance
          </h1>
          <p className="mt-4 sm:mt-5 text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl mx-auto">
            We apologize for any inconvenience caused.
            <br className="hidden sm:block" />
            Our team is working hard — we've almost done.
          </p>

          {/* Countdown */}
          <div className="mt-8 inline-flex items-center gap-3 sm:gap-5 rounded-xl bg-slate-50 border border-slate-200 px-4 sm:px-6 py-3 sm:py-4 font-mono tabular-nums">
            <TimeBlock value={pad(h)} label="hrs" />
            <span className="text-2xl sm:text-3xl text-slate-300">:</span>
            <TimeBlock value={pad(m)} label="min" />
            <span className="text-2xl sm:text-3xl text-slate-300">:</span>
            <TimeBlock value={pad(s)} label="sec" />
          </div>
          <p className="mt-3 text-[10px] sm:text-xs uppercase tracking-[0.22em] text-slate-400">
            Estimated Completion · Tomorrow · 12:10 PM IST
          </p>
        </div>

        {/* Two illustration cards */}
        <div className="mt-8 sm:mt-10 grid gap-5 sm:gap-6 md:grid-cols-2">
          <IlloCard
            src={workersAsset.url}
            eyebrow="Behind the scenes"
            title="Our team is on the job"
            body="Engineers are rolling out improvements, refining reliability, and polishing the experience for every teacher and student."
            bg="bg-[#fffbea]"
            accent="text-[#c98a1a]"
          />
          <IlloCard
            src={cityAsset.url}
            eyebrow="Building better"
            title="Upgrading the platform"
            body="Performance, security and stability enhancements are being deployed. Normal service will resume automatically — no action needed."
            bg="bg-[#eaf3ff]"
            accent="text-[#2f6bd8]"
          />
        </div>

        {/* Contact */}
        <div className="mt-10 sm:mt-12 rounded-xl bg-white border border-slate-200 px-5 sm:px-8 py-5 sm:py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.22em] font-semibold text-slate-500">
              For further information you can contact us
            </p>
            <p className="mt-1 text-sm text-slate-600">
              PM SHRI Kendriya Vidyalaya No. 2 · Delhi Cantt · Shift II
            </p>
          </div>
          <a
            href="mailto:itsvivekthapa@gmail.com"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#2f6bd8] hover:text-[#1e4fa8] transition-colors"
          >
            <Mail className="h-4 w-4" />
            itsvivekthapa@gmail.com
          </a>
        </div>
      </div>
    </div>
  );
}

function TimeBlock({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col items-center min-w-[48px] sm:min-w-[64px]">
      <span className="text-2xl sm:text-4xl font-semibold text-slate-900">{value}</span>
      <span className="mt-0.5 text-[9px] sm:text-[10px] uppercase tracking-[0.2em] text-slate-400">
        {label}
      </span>
    </div>
  );
}

function IlloCard({
  src, eyebrow, title, body, bg, accent,
}: { src: string; eyebrow: string; title: string; body: string; bg: string; accent: string }) {
  return (
    <div className="rounded-2xl border border-slate-200/70 bg-white overflow-hidden shadow-[0_10px_30px_-20px_rgba(15,23,42,0.2)]">
      <div className={`${bg} aspect-[4/3] flex items-center justify-center overflow-hidden`}>
        <img
          src={src}
          alt=""
          aria-hidden
          className="w-full h-full object-contain p-4 sm:p-6 select-none"
          draggable={false}
        />
      </div>
      <div className="p-5 sm:p-6">
        <p className={`text-[10px] uppercase tracking-[0.24em] font-semibold ${accent}`}>{eyebrow}</p>
        <h3 className="mt-2 font-serif text-lg sm:text-xl font-semibold text-slate-900">{title}</h3>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">{body}</p>
      </div>
    </div>
  );
}

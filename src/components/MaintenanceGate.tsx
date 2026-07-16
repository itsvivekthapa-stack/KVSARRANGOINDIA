import { useEffect, useState } from "react";
import { motion } from "framer-motion";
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
    <div className="fixed inset-0 z-[9999] overflow-y-auto bg-gradient-to-b from-[#f6f7ff] via-white to-[#f3f0ff] text-slate-900">
      {/* ambient blobs */}
      <div aria-hidden className="pointer-events-none absolute -top-40 -left-40 h-[28rem] w-[28rem] rounded-full bg-[#6b8afd]/15 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute top-1/3 -right-40 h-[32rem] w-[32rem] rounded-full bg-[#a78bfa]/15 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute bottom-0 left-1/3 h-[24rem] w-[24rem] rounded-full bg-[#8ea6ff]/10 blur-3xl" />

      <div className="relative mx-auto w-full max-w-[1600px] px-5 sm:px-8 lg:px-12 xl:px-16 py-8 sm:py-10 lg:py-14">
        {/* top brand row */}
        <div className="flex items-center justify-between mb-8 sm:mb-12">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-gradient-to-br from-[#3b5bdb] to-[#8b5cf6]" />
            <span className="text-[10px] sm:text-xs uppercase tracking-[0.28em] font-semibold text-slate-500">
              KVS ARRANGO
            </span>
          </div>
          <span className="text-[10px] sm:text-xs uppercase tracking-[0.24em] text-slate-400">
            Scheduled Maintenance
          </span>
        </div>

        {/* HERO — banner as focal point */}
        <section className="grid lg:grid-cols-12 gap-10 lg:gap-12 xl:gap-16 items-center">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5 xl:col-span-5 order-2 lg:order-1"
          >
            <h1 className="font-serif text-[34px] sm:text-5xl lg:text-6xl xl:text-[68px] leading-[1.02] tracking-tight font-semibold text-slate-900">
              Building
              <br />
              <span className="bg-gradient-to-r from-[#3b5bdb] to-[#8b5cf6] bg-clip-text text-transparent">
                something better.
              </span>
            </h1>

            <p className="mt-5 sm:mt-6 text-[15px] sm:text-base lg:text-lg text-slate-500 max-w-md leading-relaxed">
              Back automatically at 12:10 PM IST.
            </p>

            {/* Countdown */}
            <div className="mt-8 sm:mt-10 flex items-baseline gap-3 sm:gap-4 font-mono tabular-nums">
              <TimeBlock value={pad(h)} label="hrs" />
              <span className="text-3xl sm:text-4xl text-slate-300">:</span>
              <TimeBlock value={pad(m)} label="min" />
              <span className="text-3xl sm:text-4xl text-slate-300">:</span>
              <TimeBlock value={pad(s)} label="sec" />
            </div>

            {/* progress shimmer */}
            <div className="mt-8 h-1 w-full max-w-sm overflow-hidden rounded-full bg-slate-200/70">
              <div className="h-full w-1/3 rounded-full bg-gradient-to-r from-[#3b5bdb] to-[#8b5cf6] maint-slide" />
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
            className="lg:col-span-7 xl:col-span-7 order-1 lg:order-2 relative"
          >
            {/* halo behind banner */}
            <div aria-hidden className="absolute inset-0 -m-6 sm:-m-10 rounded-[2.5rem] bg-gradient-to-br from-[#3b5bdb]/10 via-transparent to-[#8b5cf6]/10 blur-2xl" />
            <div className="relative rounded-[1.75rem] overflow-hidden bg-white/60 backdrop-blur-sm border border-white/70 shadow-[0_30px_90px_-30px_rgba(59,91,219,0.35)]">
              <img
                src={bannerAsset.url}
                alt=""
                aria-hidden
                draggable={false}
                loading="eager"
                fetchPriority="high"
                className="w-full h-auto aspect-[16/10] object-cover select-none"
              />
            </div>
          </motion.div>
        </section>

        {/* SUPPORTING SPLIT — city + workers, integrated as narrative */}
        <section className="mt-16 sm:mt-24 lg:mt-32 grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7"
          >
            <div className="relative rounded-[1.5rem] overflow-hidden bg-gradient-to-br from-[#eef1ff] to-[#f3edff] border border-white/70 shadow-[0_20px_60px_-30px_rgba(59,91,219,0.3)]">
              <img
                src={cityAsset.url}
                alt=""
                aria-hidden
                draggable={false}
                loading="lazy"
                className="w-full h-auto aspect-[16/10] object-cover select-none"
              />
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.7, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5"
          >
            <p className="text-[10px] uppercase tracking-[0.28em] font-semibold text-[#3b5bdb]">
              In Progress
            </p>
            <h2 className="mt-3 font-serif text-2xl sm:text-3xl lg:text-4xl leading-tight font-semibold text-slate-900">
              Reliability. Speed. Polish.
            </h2>
          </motion.div>
        </section>

        {/* WORKERS — closing note, small & confident */}
        <section className="mt-16 sm:mt-24 lg:mt-32 grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5 lg:col-start-1 order-2 lg:order-1"
          >
            <p className="text-[10px] uppercase tracking-[0.28em] font-semibold text-[#8b5cf6]">
              On the ground
            </p>
            <h2 className="mt-3 font-serif text-2xl sm:text-3xl lg:text-4xl leading-tight font-semibold text-slate-900">
              Hands on. Head down.
            </h2>
            <a
              href="mailto:itsvivekthapa@gmail.com"
              className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-[#3b5bdb] hover:text-[#2f47b0] transition-colors"
            >
              itsvivekthapa@gmail.com
              <span aria-hidden>→</span>
            </a>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.7, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7 order-1 lg:order-2"
          >
            <div className="relative rounded-[1.5rem] overflow-hidden bg-gradient-to-br from-[#f3edff] to-[#eef1ff] border border-white/70 shadow-[0_20px_60px_-30px_rgba(139,92,246,0.3)] aspect-[16/10] flex items-center justify-center">
              <img
                src={workersAsset.url}
                alt=""
                aria-hidden
                draggable={false}
                loading="lazy"
                className="max-w-[75%] max-h-[85%] object-contain select-none"
              />
            </div>
          </motion.div>
        </section>

        {/* footer */}
        <footer className="mt-16 sm:mt-24 lg:mt-28 pt-6 border-t border-slate-200/70 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] uppercase tracking-[0.22em] text-slate-400">
          <span>PM SHRI KV No. 2 · Delhi Cantt · Shift II</span>
          <span>Service resumes automatically</span>
        </footer>
      </div>

      <style>{`
        @keyframes maint-slide {
          0% { transform: translateX(-110%); }
          100% { transform: translateX(410%); }
        }
        .maint-slide { animation: maint-slide 2.2s ease-in-out infinite; }
      `}</style>
    </div>
  );
}

function TimeBlock({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col items-start">
      <span className="text-4xl sm:text-5xl lg:text-6xl font-semibold bg-gradient-to-br from-slate-900 to-slate-600 bg-clip-text text-transparent leading-none">
        {value}
      </span>
      <span className="mt-2 text-[10px] uppercase tracking-[0.24em] text-slate-400">
        {label}
      </span>
    </div>
  );
}

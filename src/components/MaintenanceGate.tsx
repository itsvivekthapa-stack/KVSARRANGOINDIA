import { useEffect, useState } from "react";
import { Mail, Wrench } from "lucide-react";

const STORAGE_KEY = "kvs_maintenance_end_ts";

// Compute the maintenance end time: tomorrow 12:10 PM IST (UTC+5:30).
// Persist in localStorage so refreshes keep the same target.
function getEndTs(): number {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const n = Number(stored);
      if (Number.isFinite(n) && n > Date.now()) return n;
      if (Number.isFinite(n) && n <= Date.now()) return n; // already past → gate disables
    }
  } catch { /* ignore */ }

  // "Tomorrow 12:10 PM IST" relative to now.
  // 12:10 IST == 06:40 UTC.
  const nowUtc = new Date();
  // Get today's date parts in IST
  const istNow = new Date(nowUtc.getTime() + (5 * 60 + 30) * 60_000);
  const y = istNow.getUTCFullYear();
  const m = istNow.getUTCMonth();
  const d = istNow.getUTCDate();
  // Tomorrow IST at 12:10 => UTC 06:40
  const endUtc = Date.UTC(y, m, d + 1, 6, 40, 0, 0);
  try { localStorage.setItem(STORAGE_KEY, String(endUtc)); } catch { /* ignore */ }
  return endUtc;
}

const END_TS = getEndTs();

function fmtCountdown(ms: number) {
  if (ms < 0) ms = 0;
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return { h, m, s: sec };
}

export function MaintenanceGate({ children }: { children: React.ReactNode }) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const remaining = END_TS - now;
  if (remaining <= 0) {
    // Clear stored key so future maintenance windows can be set fresh.
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    return <>{children}</>;
  }

  const { h, m, s } = fmtCountdown(remaining);
  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <div className="fixed inset-0 z-[9999] overflow-y-auto bg-gradient-to-br from-[#eef1ff] via-[#f5f3ff] to-[#eef4ff] text-foreground">
      {/* soft ambient blobs */}
      <div aria-hidden className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-[#6b8afd]/20 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-[#a78bfa]/25 blur-3xl" />

      <div className="relative min-h-full flex items-center justify-center px-5 py-10 sm:py-16">
        <div className="w-full max-w-2xl">
          <div className="rounded-2xl border border-white/60 bg-white/70 backdrop-blur-xl shadow-[0_20px_60px_-20px_rgba(59,91,219,0.35)] p-6 sm:p-10 animate-fade-up">
            <div className="flex items-center gap-3 mb-6">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#3b5bdb] to-[#8b5cf6] text-white shadow-md">
                <Wrench className="h-5 w-5" />
              </span>
              <div>
                <p className="text-[10px] uppercase tracking-[0.22em] font-semibold text-[#3b5bdb]">
                  Official Notice
                </p>
                <p className="text-xs text-muted-foreground">KVS ARRANGO · Scheduled Maintenance</p>
              </div>
            </div>

            <h1 className="font-serif text-2xl sm:text-3xl lg:text-[38px] leading-tight font-semibold text-foreground mb-4">
              KVS ARRANGO is Under Scheduled Maintenance
            </h1>
            <p className="text-sm sm:text-base text-foreground/70 leading-relaxed mb-8">
              Our platform is currently undergoing important updates to improve
              stability, reliability, security, performance, and the overall
              experience for every teacher and student. We appreciate your
              patience — normal service will resume automatically.
            </p>

            {/* Countdown */}
            <div className="rounded-xl border border-[#3b5bdb]/15 bg-white/80 p-5 sm:p-6 mb-6">
              <div className="flex items-center justify-between mb-3">
                <p className="text-[10px] uppercase tracking-[0.2em] font-semibold text-[#3b5bdb]">
                  Time Remaining
                </p>
                <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                  Estimated Completion · Tomorrow · 12:10 PM IST
                </p>
              </div>
              <div className="flex items-baseline gap-3 sm:gap-4 font-mono tabular-nums">
                <TimeBlock value={pad(h)} label="hrs" />
                <span className="text-2xl sm:text-4xl text-[#3b5bdb]/40">:</span>
                <TimeBlock value={pad(m)} label="min" />
                <span className="text-2xl sm:text-4xl text-[#3b5bdb]/40">:</span>
                <TimeBlock value={pad(s)} label="sec" />
              </div>

              {/* Indeterminate animated bar */}
              <div className="mt-5 h-1 w-full overflow-hidden rounded-full bg-[#3b5bdb]/10">
                <div className="h-full w-1/3 rounded-full bg-gradient-to-r from-[#3b5bdb] to-[#8b5cf6] maint-slide" />
              </div>
            </div>

            {/* Ongoing work */}
            <div className="mb-8">
              <p className="text-[10px] uppercase tracking-[0.2em] font-semibold text-[#3b5bdb] mb-3">
                Work In Progress
              </p>
              <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm text-foreground/75">
                {[
                  "Improving overall performance",
                  "Enhancing system reliability",
                  "Bug fixes and optimizations",
                  "Backend improvements",
                  "User experience refinements",
                  "Security enhancements",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="mt-2 inline-block h-1.5 w-1.5 rounded-full bg-gradient-to-br from-[#3b5bdb] to-[#8b5cf6]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Contact */}
            <div className="border-t border-border/60 pt-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <p className="text-xs text-muted-foreground">Need assistance during maintenance?</p>
              <a
                href="mailto:itsvivekthapa@gmail.com"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#3b5bdb] hover:text-[#2f47b0] transition-colors"
              >
                <Mail className="h-4 w-4" />
                itsvivekthapa@gmail.com
              </a>
            </div>
          </div>

          <p className="mt-6 text-center text-[11px] text-muted-foreground">
            PM SHRI Kendriya Vidyalaya No. 2 · Delhi Cantt · Shift II
          </p>
        </div>
      </div>

      <style>{`
        @keyframes maint-slide {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(400%); }
        }
        .maint-slide { animation: maint-slide 1.8s ease-in-out infinite; }
      `}</style>
    </div>
  );
}

function TimeBlock({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-3xl sm:text-5xl font-semibold bg-gradient-to-br from-[#3b5bdb] to-[#8b5cf6] bg-clip-text text-transparent">
        {value}
      </span>
      <span className="mt-1 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
        {label}
      </span>
    </div>
  );
}

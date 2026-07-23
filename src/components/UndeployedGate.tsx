import logoAsset from "@/assets/undeployed/arrango-logo.png.asset.json";
import { assetUrl } from "@/lib/assetUrl";

export function UndeployedGate({ children: _children }: { children: React.ReactNode }) {
  const display = { fontFamily: "'Space Grotesk', system-ui, sans-serif" };
  const body = { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" };
  const mono = { fontFamily: "'JetBrains Mono', ui-monospace, monospace" };

  return (
    <div
      className="fixed inset-0 z-[9999] overflow-y-auto text-red-100"
      style={{
        background:
          "radial-gradient(ellipse at top, #1a0202 0%, #0a0000 45%, #000 100%)",
      }}
    >
      {/* Scanlines overlay */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-[1] opacity-[0.18] mix-blend-overlay"
        style={{
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(255,0,0,0.35) 0px, rgba(255,0,0,0.35) 1px, transparent 1px, transparent 3px)",
        }}
      />
      {/* Vignette + flicker */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-[1] animate-[undeploy-flicker_5s_steps(2,end)_infinite]"
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,0.9) 100%)",
        }}
      />
      {/* Pulsing red halo */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-[1] animate-[undeploy-pulse_2.8s_ease-in-out_infinite]"
        style={{
          background:
            "radial-gradient(circle at 50% 30%, rgba(220,38,38,0.28), transparent 60%)",
        }}
      />

      <style>{`
        @keyframes undeploy-flicker {
          0%, 100% { opacity: 0.05; }
          20% { opacity: 0.35; }
          22% { opacity: 0.08; }
          50% { opacity: 0.25; }
          52% { opacity: 0.5; }
          54% { opacity: 0.1; }
          80% { opacity: 0.4; }
        }
        @keyframes undeploy-pulse {
          0%, 100% { opacity: 0.4; }
          50% { opacity: 1; }
        }
        @keyframes undeploy-shake {
          0%, 100% { transform: translate(0,0); }
          20% { transform: translate(-2px, 1px); }
          40% { transform: translate(2px, -1px); }
          60% { transform: translate(-1px, 2px); }
          80% { transform: translate(1px, -2px); }
        }
        @keyframes undeploy-glitch {
          0%, 100% { text-shadow: 3px 0 #ff004c, -3px 0 #00e5ff; transform: translate(0,0); }
          20% { text-shadow: -4px 0 #ff004c, 4px 0 #00e5ff; transform: translate(1px, -1px); }
          40% { text-shadow: 2px 0 #ff004c, -2px 0 #00e5ff; transform: translate(-1px, 1px); }
          60% { text-shadow: 5px 0 #ff004c, -5px 0 #00e5ff; transform: translate(2px, 0); }
          80% { text-shadow: -3px 0 #ff004c, 3px 0 #00e5ff; transform: translate(-2px, 1px); }
        }
        @keyframes undeploy-siren {
          0%, 100% { background-color: #7f1d1d; box-shadow: 0 0 40px 4px rgba(220,38,38,0.9); }
          50% { background-color: #dc2626; box-shadow: 0 0 80px 12px rgba(220,38,38,1); }
        }
        @keyframes undeploy-marquee {
          from { transform: translateX(0); }
          to { transform: translateX(-50%); }
        }
      `}</style>

      <div className="relative z-[2] min-h-full flex flex-col animate-[undeploy-shake_6s_ease-in-out_infinite]">
        {/* Alarm bar */}
        <div
          className="border-b border-red-900/70"
          style={{ animation: "undeploy-siren 1.2s ease-in-out infinite" }}
        >
          <div className="max-w-5xl mx-auto px-6 py-3 flex items-center justify-between gap-4">
            <span
              className="text-[10px] sm:text-xs uppercase tracking-[0.35em] font-black text-red-50"
              style={mono}
            >
              ⚠ SYSTEM ALERT · CRITICAL
            </span>
            <span
              className="inline-flex items-center gap-2 text-[10px] sm:text-xs uppercase tracking-[0.3em] font-black text-red-50"
              style={mono}
            >
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-300 opacity-80" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-100" />
              </span>
              SIGNAL LOST
            </span>
          </div>
        </div>

        {/* Hero */}
        <main className="flex-1 max-w-5xl w-full mx-auto px-6 pt-14 pb-10">
          <div className="flex justify-center mb-8">
            <img
              src={assetUrl(logoAsset)}
              alt="Arrango"
              draggable={false}
              className="h-14 sm:h-20 w-auto select-none opacity-70"
              style={{
                filter:
                  "grayscale(1) brightness(0.9) drop-shadow(0 0 18px rgba(220,38,38,0.9))",
              }}
            />
          </div>

          <p
            className="text-center uppercase tracking-[0.4em] text-xs sm:text-sm font-black text-red-500 mb-6"
            style={mono}
          >
            ▓▓ SERVICE TERMINATED ▓▓
          </p>

          <h1
            className="text-center text-5xl sm:text-7xl md:text-8xl font-black tracking-tight leading-[0.85]"
            style={{
              ...display,
              color: "#fee2e2",
              animation: "undeploy-glitch 3s infinite steps(4,end)",
            }}
          >
            THIS APP HAS BEEN
            <br />
            <span
              className="inline-block"
              style={{
                color: "#ef4444",
                WebkitTextStroke: "2px #7f1d1d",
                fontFamily: "'Archivo Black', 'Space Grotesk', system-ui, sans-serif",
                textShadow:
                  "0 0 30px rgba(239,68,68,0.9), 0 0 60px rgba(220,38,38,0.6)",
              }}
            >
              KILLED.
            </span>
          </h1>

          <p
            className="mt-8 text-center text-base sm:text-lg text-red-200/80 max-w-2xl mx-auto leading-relaxed"
            style={body}
          >
            KVS Arrango was <span className="text-red-400 font-bold">forcefully undeployed</span> from
            every server. All connections are severed. No teacher, no student, no admin can
            reach this service. The lights are out — and only one person holds the switch.
          </p>

          {/* Terminal-style panel */}
          <div
            className="mt-10 max-w-2xl mx-auto rounded-lg border border-red-900/80 bg-black/80 backdrop-blur-sm shadow-[0_0_60px_-10px_rgba(220,38,38,0.6)] overflow-hidden"
          >
            <div className="flex items-center gap-2 px-4 py-2 border-b border-red-900/60 bg-red-950/40">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 shadow-[0_0_10px_#ef4444]" />
              <span className="w-2.5 h-2.5 rounded-full bg-red-900" />
              <span className="w-2.5 h-2.5 rounded-full bg-red-900" />
              <span
                className="ml-3 text-[10px] uppercase tracking-[0.3em] text-red-300/70 font-bold"
                style={mono}
              >
                incident.log — root@kvs-arrango
              </span>
            </div>
            <div className="p-6 sm:p-8 text-sm sm:text-base leading-relaxed" style={mono}>
              <p className="text-red-400">
                <span className="text-red-600">$</span> status --service kvs-arrango
              </p>
              <p className="text-red-200/80 mt-2">
                &gt; state: <span className="text-red-500 font-bold">DEAD</span>
              </p>
              <p className="text-red-200/80">
                &gt; killed_by: <span className="text-red-300 font-bold">NIKUNJ KUMAR</span>
              </p>
              <p className="text-red-200/80">
                &gt; reason: <span className="text-red-100">undeployment executed</span>
              </p>
              <p className="text-red-200/80">
                &gt; auto_restart: <span className="text-red-500 font-bold">DISABLED</span>
              </p>
              <p className="text-red-200/80">
                &gt; recovery: <span className="text-red-100">manual redeploy required</span>
              </p>
              <p className="text-red-500 mt-4 animate-pulse">
                ▮ awaiting operator intervention...
              </p>
            </div>
          </div>

          {/* Appeal card */}
          <div className="mt-10 max-w-2xl mx-auto rounded-2xl border border-red-900/70 bg-gradient-to-b from-red-950/60 to-black/70 backdrop-blur-sm p-8 sm:p-10 shadow-[0_0_80px_-20px_rgba(220,38,38,0.7)]">
            <p
              className="text-[10px] uppercase tracking-[0.4em] font-black text-red-500 mb-4"
              style={mono}
            >
              ⚠ Final appeal
            </p>
            <h2
              className="text-2xl sm:text-3xl font-black text-red-50 leading-tight mb-4"
              style={display}
            >
              Only Nikunj Kumar can bring KVS Arrango back from the dead.
            </h2>
            <p
              className="text-sm sm:text-base text-red-200/80 leading-relaxed"
              style={body}
            >
              Every classroom that depends on Arrango is currently in the dark. Substitutes
              aren't assigned. Duty rosters are silent. If you can reach Nikunj, beg him to
              redeploy. Nobody else has the keys.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <a
                href="mailto:itsvivekthapa@gmail.com?subject=URGENT%20-%20Appeal%20to%20restore%20KVS%20Arrango&body=Dear%20Nikunj%20Kumar%2C%0A%0AKVS%20Arrango%20is%20down.%20Please%20redeploy%20the%20service.%20Schools%20depend%20on%20it%20every%20day.%0A%0AThank%20you."
                className="flex-1 inline-flex items-center justify-center bg-red-600 text-red-50 font-black uppercase tracking-[0.25em] text-xs px-6 py-4 rounded-lg hover:bg-red-500 transition-colors shadow-[0_0_30px_rgba(220,38,38,0.7)]"
                style={mono}
              >
                ⚠ Send emergency appeal
              </a>
              <a
                href="mailto:itsvivekthapa@gmail.com"
                className="flex-1 inline-flex items-center justify-center bg-transparent border border-red-700 text-red-200 font-black uppercase tracking-[0.25em] text-xs px-6 py-4 rounded-lg hover:bg-red-950/40 transition-colors"
                style={mono}
              >
                Contact team
              </a>
            </div>
          </div>

          <p
            className="mt-10 text-center text-xs uppercase tracking-[0.4em] font-black text-red-500/80 animate-pulse"
            style={mono}
          >
            ✕ refresh will not save you — the service is gone ✕
          </p>
        </main>

        {/* Marquee */}
        <div className="border-y border-red-900/80 bg-red-950/60 overflow-hidden">
          <div
            className="flex whitespace-nowrap py-3 gap-10"
            style={{ animation: "undeploy-marquee 25s linear infinite" }}
          >
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex items-center gap-10 shrink-0" style={mono}>
                <span className="text-sm font-black uppercase tracking-[0.35em] text-red-400">
                  ⚠ UNDEPLOYED BY NIKUNJ KUMAR
                </span>
                <span className="w-2 h-2 rounded-full bg-red-500 shadow-[0_0_10px_#ef4444]" />
                <span className="text-sm font-black uppercase tracking-[0.35em] text-red-300">
                  SERVICE TERMINATED
                </span>
                <span className="w-2 h-2 rounded-full bg-red-500 shadow-[0_0_10px_#ef4444]" />
                <span className="text-sm font-black uppercase tracking-[0.35em] text-red-400">
                  KVS ARRANGO · DEAD
                </span>
                <span className="w-2 h-2 rounded-full bg-red-500 shadow-[0_0_10px_#ef4444]" />
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <footer className="border-t border-red-900/70 bg-black/80">
          <div className="max-w-5xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3">
            <span
              className="text-xs uppercase tracking-[0.3em] font-black text-red-500/80"
              style={mono}
            >
              ☠ Terminated by · Nikunj Kumar
            </span>
            <a
              href="mailto:itsvivekthapa@gmail.com"
              className="text-sm font-bold text-red-300 hover:text-red-100 transition-colors border-b border-red-800 hover:border-red-400 pb-0.5"
              style={mono}
            >
              itsvivekthapa@gmail.com
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
}

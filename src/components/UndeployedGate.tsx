import logoAsset from "@/assets/undeployed/arrango-logo.png.asset.json";
import { assetUrl } from "@/lib/assetUrl";

export function UndeployedGate({ children: _children }: { children: React.ReactNode }) {
  const display = { fontFamily: "'Space Grotesk', system-ui, sans-serif" };
  const body = { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" };

  return (
    <div className="fixed inset-0 z-[9999] overflow-y-auto bg-[#fdfaf3] text-slate-900">
      <div className="min-h-full flex flex-col">
        {/* Top status bar */}
        <div className="border-b-2 border-slate-900 bg-[#0f172a] text-[#fdfaf3]">
          <div className="max-w-5xl mx-auto px-6 py-3 flex items-center justify-between gap-4">
            <span
              className="text-[10px] sm:text-xs uppercase tracking-[0.3em] font-bold"
              style={body}
            >
              KVS Arrango · Status
            </span>
            <span
              className="inline-flex items-center gap-2 text-[10px] sm:text-xs uppercase tracking-[0.25em] font-bold"
              style={body}
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
              </span>
              Offline
            </span>
          </div>
        </div>

        {/* Hero */}
        <main className="flex-1 max-w-5xl w-full mx-auto px-6 pt-14 pb-10">
          <div className="flex justify-center mb-10">
            <img
              src={assetUrl(logoAsset)}
              alt="Arrango"
              draggable={false}
              className="h-14 sm:h-20 w-auto select-none"
            />
          </div>

          <p
            className="text-center uppercase tracking-[0.28em] text-xs sm:text-sm font-bold text-red-700 mb-5"
            style={body}
          >
            Notice · Site Undeployed
          </p>

          <h1
            className="text-center text-5xl sm:text-7xl md:text-8xl font-bold tracking-tight leading-[0.9] text-slate-900"
            style={display}
          >
            This web app has been
            <br />
            <span
              style={{
                color: "transparent",
                WebkitTextStroke: "2px #0f172a",
                fontFamily: "'Archivo Black', 'Space Grotesk', system-ui, sans-serif",
              }}
            >
              taken down.
            </span>
          </h1>

          <p
            className="mt-8 text-center text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed"
            style={body}
          >
            KVS Arrango is temporarily unavailable. The service has been undeployed by the
            engineering team and is not accessible at this time.
          </p>

          {/* Appeal card */}
          <div className="mt-12 max-w-2xl mx-auto bg-white border-2 border-slate-900 rounded-2xl p-8 sm:p-10 shadow-[8px_8px_0_0_rgba(15,23,42,1)]">
            <p
              className="text-[10px] uppercase tracking-[0.3em] font-bold text-slate-500 mb-4"
              style={body}
            >
              Appeal to restore
            </p>
            <h2
              className="text-2xl sm:text-3xl font-bold text-slate-900 leading-tight mb-4"
              style={display}
            >
              Requesting Nikunj Kumar to bring KVS Arrango back online.
            </h2>
            <p
              className="text-sm sm:text-base text-slate-700 leading-relaxed"
              style={body}
            >
              If you rely on KVS Arrango for daily arrangements, please help us appeal.
              This tool supports teachers and staff every single day, and taking it offline
              disrupts real classroom operations. We kindly request Nikunj Kumar to consider
              redeploying the service so schools can continue using it without interruption.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <a
                href="mailto:itsvivekthapa@gmail.com?subject=Appeal%20to%20restore%20KVS%20Arrango&body=Dear%20Nikunj%20Kumar%2C%0A%0AWe%20kindly%20request%20you%20to%20redeploy%20KVS%20Arrango.%20Our%20school%20relies%20on%20it%20daily.%0A%0AThank%20you."
                className="flex-1 inline-flex items-center justify-center bg-slate-900 text-[#fdfaf3] font-bold uppercase tracking-[0.2em] text-xs px-6 py-4 rounded-xl hover:bg-slate-800 transition-colors"
                style={body}
              >
                Send appeal email
              </a>
              <a
                href="mailto:itsvivekthapa@gmail.com"
                className="flex-1 inline-flex items-center justify-center bg-white border-2 border-slate-900 text-slate-900 font-bold uppercase tracking-[0.2em] text-xs px-6 py-4 rounded-xl hover:bg-slate-100 transition-colors"
                style={body}
              >
                Contact team
              </a>
            </div>
          </div>

          <p
            className="mt-10 text-center text-xs uppercase tracking-[0.3em] font-bold text-slate-500"
            style={body}
          >
            No refresh will bring it back — the service must be redeployed
          </p>
        </main>

        {/* Marquee */}
        <div className="border-y-2 border-slate-900 bg-[#f59e0b] overflow-hidden">
          <div className="flex whitespace-nowrap py-3 gap-10 animate-[marquee_40s_linear_infinite]">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="flex items-center gap-10 shrink-0" style={body}>
                <span className="text-sm font-bold uppercase tracking-[0.3em] text-slate-900">
                  Undeployed by Nikunj Kumar
                </span>
                <span className="w-2 h-2 rounded-full bg-slate-900" />
                <span className="text-sm font-bold uppercase tracking-[0.3em] text-slate-900">
                  Appeal to restore service
                </span>
                <span className="w-2 h-2 rounded-full bg-slate-900" />
                <span className="text-sm font-bold uppercase tracking-[0.3em] text-slate-900">
                  KVS Arrango · Offline
                </span>
                <span className="w-2 h-2 rounded-full bg-slate-900" />
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <footer className="border-t-2 border-slate-900 bg-white/60 backdrop-blur-xl">
          <div className="max-w-5xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3">
            <span
              className="text-xs uppercase tracking-[0.25em] font-bold text-slate-500"
              style={body}
            >
              Undeployed by · Nikunj Kumar
            </span>
            <a
              href="mailto:itsvivekthapa@gmail.com"
              className="text-sm font-semibold text-slate-700 hover:text-slate-900 transition-colors border-b border-slate-400 hover:border-slate-900 pb-0.5"
              style={body}
            >
              itsvivekthapa@gmail.com
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
}

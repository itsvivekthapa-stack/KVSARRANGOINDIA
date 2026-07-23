import logoAsset from "@/assets/undeployed/arrango-logo.png.asset.json";
import bannerAsset from "@/assets/undeployed/banner.jpg.asset.json";
import { assetUrl } from "@/lib/assetUrl";
import { toast } from "sonner";

const APPEAL_TO = "nikunjkumar9959@gmail.com";
const APPEAL_SUBJECT = "Appeal to restore KVS Arrango";
const APPEAL_BODY = `Dear Nikunj Kumar,

Please redeploy KVS Arrango. Our school relies on it daily.

Thank you.`;

function isStandalonePWA(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.matchMedia?.("(display-mode: standalone)").matches) return true;
    if (window.matchMedia?.("(display-mode: fullscreen)").matches) return true;
    if (window.matchMedia?.("(display-mode: minimal-ui)").matches) return true;
  } catch {
    /* ignore */
  }
  // iOS Safari
  const nav = navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  // Android TWA / referrer hint
  if (document.referrer?.startsWith("android-app://")) return true;
  return false;
}

function gmailUrl(subject: string, body: string) {
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    APPEAL_TO
  )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function openInBrowser(url: string) {
  // window.open with _blank on installed PWAs breaks out to the system browser.
  const w = window.open(url, "_blank", "noopener,noreferrer");
  if (w) return true;
  // Popup blocked — anchor click fallback (still breaks out of PWA scope).
  try {
    const a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  } catch {
    return false;
  }
}

function openAppealEmail(contactOnly = false) {
  const subject = contactOnly ? "KVS Arrango — Contact" : APPEAL_SUBJECT;
  const body = contactOnly ? "" : APPEAL_BODY;
  const mailto = `mailto:${APPEAL_TO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const gmail = gmailUrl(subject, body);

  // Installed PWA / standalone: mailto rarely works reliably; go straight to
  // Gmail web compose in the system browser so the prefilled email always opens.
  if (isStandalonePWA()) {
    const ok = openInBrowser(gmail);
    toast.success(ok ? "Opening Gmail compose…" : "Couldn't open Gmail", {
      description: ok
        ? `To: ${APPEAL_TO} · Prefilled subject & message`
        : "Please email nikunjkumar9959@gmail.com manually.",
    });
    return;
  }

  // Browser context: try mailto first via hidden iframe; fall back to Gmail
  // web compose in a new tab if no mail handler responds.
  let handled = false;
  const finish = (viaGmail: boolean) => {
    toast.success(viaGmail ? "Opening Gmail compose…" : "Opening your email app…", {
      description: `To: ${APPEAL_TO} · Prefilled subject & message`,
    });
  };

  try {
    const iframe = document.createElement("iframe");
    iframe.style.display = "none";
    document.body.appendChild(iframe);
    const timer = window.setTimeout(() => {
      if (!handled) {
        openInBrowser(gmail);
        finish(true);
      }
      iframe.remove();
    }, 600);
    window.addEventListener(
      "blur",
      () => {
        handled = true;
        window.clearTimeout(timer);
        iframe.remove();
        finish(false);
      },
      { once: true }
    );
    iframe.src = mailto;
  } catch {
    openInBrowser(gmail);
    finish(true);
  }
}

export function UndeployedGate({ children: _children }: { children: React.ReactNode }) {
  const display = { fontFamily: "'Space Grotesk', system-ui, sans-serif" };
  const body = { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" };

  return (
    <div className="fixed inset-0 z-[9999] overflow-y-auto bg-[#fdfaf3] text-slate-900">
      <div className="min-h-full flex flex-col">
        {/* Status bar */}
        <div className="border-b-2 border-slate-900 bg-[#0f172a] text-[#fdfaf3]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3">
            <div className="inline-flex items-center bg-[#fdfaf3] rounded-full px-3 py-1.5 shadow-sm">
              <img
                src={assetUrl(logoAsset)}
                alt="KVS Arrango"
                draggable={false}
                className="h-8 sm:h-10 w-auto select-none"
              />
            </div>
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

        {/* Banner */}
        <div className="relative border-b-2 border-slate-900 overflow-hidden bg-[#0f172a]">
          <img
            src={assetUrl(bannerAsset)}
            alt=""
            aria-hidden
            draggable={false}
            width={1920}
            height={960}
            className="w-full h-40 sm:h-56 md:h-72 lg:h-80 object-cover select-none"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#0f172a]/60" />
          <div className="absolute inset-x-0 bottom-0 px-4 sm:px-6 pb-4 sm:pb-6">
            <div className="max-w-6xl mx-auto">
              <span
                className="inline-block bg-red-600 text-white text-[10px] sm:text-xs uppercase tracking-[0.3em] font-bold px-3 py-1.5 rounded-full"
                style={body}
              >
                Site Undeployed
              </span>
            </div>
          </div>
        </div>

        {/* Hero */}
        <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 pt-10 sm:pt-14 pb-10">
          <h1
            className="text-center text-[2.5rem] leading-[0.95] sm:text-6xl md:text-7xl font-bold tracking-tight text-slate-900"
            style={display}
          >
            Taken
            <br />
            <span
              style={{
                color: "transparent",
                WebkitTextStroke: "2px #0f172a",
                fontFamily: "'Archivo Black', 'Space Grotesk', system-ui, sans-serif",
              }}
            >
              offline.
            </span>
          </h1>

          <p
            className="mt-6 text-center text-sm sm:text-base text-slate-600 max-w-md mx-auto leading-relaxed"
            style={body}
          >
            KVS Arrango is temporarily unavailable.
          </p>

          {/* Appeal card */}
          <div className="mt-10 sm:mt-12 bg-white border-2 border-slate-900 rounded-2xl p-6 sm:p-9 shadow-[6px_6px_0_0_rgba(15,23,42,1)] sm:shadow-[8px_8px_0_0_rgba(15,23,42,1)]">
            <p
              className="text-[10px] uppercase tracking-[0.3em] font-bold text-slate-500 mb-3"
              style={body}
            >
              Appeal to restore
            </p>
            <h2
              className="text-xl sm:text-2xl md:text-3xl font-bold text-slate-900 leading-tight mb-3"
              style={display}
            >
              Bring KVS Arrango back.
            </h2>
            <p
              className="text-sm sm:text-base text-slate-700 leading-relaxed"
              style={body}
            >
              Teachers rely on it every day. Ask Nikunj Kumar to redeploy.
            </p>

            <div className="mt-6 sm:mt-8 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => openAppealEmail()}
                className="flex-1 inline-flex items-center justify-center bg-slate-900 text-[#fdfaf3] font-bold uppercase tracking-[0.2em] text-xs px-5 py-3.5 rounded-xl hover:bg-slate-800 active:scale-[0.98] transition cursor-pointer"
                style={body}
              >
                Send appeal
              </button>
              <button
                type="button"
                onClick={() => openAppealEmail(true)}
                className="flex-1 inline-flex items-center justify-center bg-white border-2 border-slate-900 text-slate-900 font-bold uppercase tracking-[0.2em] text-xs px-5 py-3.5 rounded-xl hover:bg-slate-100 active:scale-[0.98] transition cursor-pointer"
                style={body}
              >
                Contact team
              </button>
            </div>
          </div>
        </main>

        {/* Marquee */}
        <div className="border-y-2 border-slate-900 bg-[#f59e0b] overflow-hidden">
          <div className="flex whitespace-nowrap py-2.5 sm:py-3 gap-8 animate-[marquee_40s_linear_infinite]">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex items-center gap-8 shrink-0" style={body}>
                <span className="text-xs sm:text-sm font-bold uppercase tracking-[0.3em] text-slate-900">
                  Undeployed by Nikunj Kumar
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-slate-900" />
                <span className="text-xs sm:text-sm font-bold uppercase tracking-[0.3em] text-slate-900">
                  Appeal to restore
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-slate-900" />
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <footer className="bg-white/60 backdrop-blur-xl">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2">
            <span
              className="text-[10px] sm:text-xs uppercase tracking-[0.25em] font-bold text-slate-500"
              style={body}
            >
              Undeployed · Nikunj Kumar
            </span>
            <a
              href="mailto:nikunjkumar9959@gmail.com"
              className="text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 transition-colors"
              style={body}
            >
              nikunjkumar9959@gmail.com
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
}

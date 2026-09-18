import logoAsset from "@/assets/undeployed/arrango-logo.png.asset.json";
import bannerAsset from "@/assets/undeployed/banner.jpg.asset.json";
import { assetUrl } from "@/lib/assetUrl";
import { toast } from "sonner";

const APPEAL_TO = "nikunjkumar9959@gmail.com";
const APPEAL_SUBJECT = "Formal Appeal — Please Restore KVS Arrango for Our School";
const APPEAL_BODY = `Dear Mr. Nikunj Kumar,

I hope this message finds you well. I am writing to you on behalf of the staff and students of our school, with a sincere and heartfelt request to please reconsider the current status of KVS Arrango and restore the service at the earliest opportunity.

KVS Arrango is not just a web application to us — it has quietly become a part of our daily school life. Every single working day, our teachers depend on it to manage period arrangements, cover for absent colleagues, prepare duty charts, and keep the academic timetable running without disruption. What used to take hours of manual coordination in the staff room is now handled in minutes, and that time is given back to the classroom, where it truly belongs.

Since the platform has gone offline, we have felt its absence very deeply. Substitution arrangements are once again being written on paper and passed around during the morning assembly. Teachers who were finally free from repetitive clerical work are back to juggling registers, phone calls, and last-minute corrections. Students, in many cases, are the ones who suffer the most — classes start late, periods get merged, and the smooth rhythm of the school day is broken. This is the reality we are living every morning that KVS Arrango is unavailable.

I want to be very honest with you: we understand that there may be valid reasons — technical, administrative, or personal — behind the current takedown, and we deeply respect your position and your work. We are not writing this appeal to complain or to place any blame. We are writing because we genuinely value what you have built, and we simply cannot imagine going back permanently to the old, exhausting way of doing things.

On behalf of our principal, our teachers, and every staff member who has come to rely on this system, I humbly request you to:

  1. Kindly restore access to KVS Arrango at https://kvsarrango.web.app so that our school can resume normal operations.
  2. Share any conditions, concerns, or clarifications you may have — we are more than willing to cooperate, provide information, or make any reasonable adjustment required from our side.
  3. If a permanent restoration is not possible immediately, please consider a temporary reactivation so that our ongoing academic session is not further disturbed.

Nikunj ji, tools like this are rare. They are built with care, and they change how an entire institution functions. Please do not let this effort go to waste for our school. A single decision from you can bring back peace of mind to dozens of teachers and a smoother school day to hundreds of students.

We are ready to speak with you at any time that is convenient — over email, phone, or a video call — to discuss this further and to answer any questions you may have.

Thank you very much for taking the time to read this appeal. We are hopeful, and we trust that you will consider our request with the same kindness and dedication with which KVS Arrango was originally created.

With sincere regards and gratitude,

The Staff & Administration
KVS Arrango User School
https://kvsarrango.web.app`;

function gmailUrl(subject: string, body: string) {
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    APPEAL_TO
  )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function confirmEmailLaunch(contactOnly = false) {
  toast.success("Opening Gmail in your browser…", {
    description: contactOnly
      ? `To: ${APPEAL_TO} · Prefilled subject`
      : `To: ${APPEAL_TO} · Prefilled subject & message`,
  });
}

function isInstalledApp(): boolean {
  if (typeof window === "undefined") return false;

  const standaloneNavigator = navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    window.matchMedia?.("(display-mode: fullscreen)").matches === true ||
    window.matchMedia?.("(display-mode: minimal-ui)").matches === true ||
    standaloneNavigator.standalone === true ||
    document.referrer.startsWith("android-app://")
  );
}

function openEmail(
  event: React.MouseEvent<HTMLAnchorElement>,
  destination: string,
  contactOnly = false,
) {
  confirmEmailLaunch(contactOnly);

  if (!isInstalledApp()) return;

  // Installed PWAs can suppress target=_blank or try to render the destination
  // inside their app window. A top-level, out-of-scope navigation is the
  // standards-based handoff to Android/Windows/macOS' system browser and is not
  // affected by popup blockers because it originates from this user click.
  event.preventDefault();
  window.location.assign(destination);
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
              <a
                href={gmailUrl(APPEAL_SUBJECT, APPEAL_BODY)}
                target="_blank"
                rel="noopener noreferrer external"
                onClick={(event) =>
                  openEmail(event, gmailUrl(APPEAL_SUBJECT, APPEAL_BODY))
                }
                className="flex-1 inline-flex items-center justify-center bg-slate-900 text-[#fdfaf3] font-bold uppercase tracking-[0.2em] text-xs px-5 py-3.5 rounded-xl hover:bg-slate-800 active:scale-[0.98] transition cursor-pointer"
                style={body}
              >
                Send appeal
              </a>
              <a
                href={gmailUrl("KVS Arrango — Contact", "")}
                target="_blank"
                rel="noopener noreferrer external"
                onClick={(event) =>
                  openEmail(event, gmailUrl("KVS Arrango — Contact", ""), true)
                }
                className="flex-1 inline-flex items-center justify-center bg-white border-2 border-slate-900 text-slate-900 font-bold uppercase tracking-[0.2em] text-xs px-5 py-3.5 rounded-xl hover:bg-slate-100 active:scale-[0.98] transition cursor-pointer"
                style={body}
              >
                Contact team
              </a>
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

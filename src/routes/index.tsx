import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import lawnScene from "@/assets/lawn-scene.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SHUTDOWN | KVS Arrango" },
      {
        name: "description",
        content:
          "KVS Arrango is shut down for now. Plan it. Post it. Sorted. Updates and service status for affected schools.",
      },
      { property: "og:title", content: "SHUTDOWN | KVS Arrango" },
      {
        property: "og:description",
        content:
          "KVS Arrango is shut down for now. Plan it. Post it. Sorted. Updates and service status for affected schools.",
      },
      { property: "og:image", content: "/og-image.png" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "KVS Arrango" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "SHUTDOWN | KVS Arrango" },
      {
        name: "twitter:description",
        content:
          "KVS Arrango is shut down for now. Plan it. Post it. Sorted. Updates and service status for affected schools.",
      },
      { name: "twitter:image", content: "/og-image.png" },
    ],
  }),
  component: Index,
});

type Panel = "home" | "updates" | "contact" | "faq" | null;

const contacts = [
  { handle: "@itsviveeeeek", href: "https://instagram.com/itsviveeeeek" },
  { handle: "@nikunj.dev.404", href: "https://instagram.com/nikunj.dev.404" },
];

const faqs = [
  {
    q: "What is KVS Arrango?",
    a: "KVS Arrango (also known as KVSArrango) is an advanced arrangement and timetable editor application designed to make teachers' lives easy. It eliminates the need for Excel or paper, turning hours of work into a streamlined process.",
  },
  {
    q: "Who are the developers behind this platform?",
    a: "The platform was officially developed by Vivek Bahadur Thapa, with ideas and innovation provided by Nikunj Kumar. Both are Class 10th students (Section A, 2026 data) enrolled at PM Shri KVS No 2 Delhi Cantt Shift.",
  },
  {
    q: "How secure is the Arrango system?",
    a: "KVS Arrango utilizes a military-grade 256-bit security infrastructure. It is designed to be virtually impossible to hack, ensuring all central government internal data remains strictly confidential.",
  },
  {
    q: "Can students access the arrangements?",
    a: "Yes! Students can view arrangements directly from the student tab. They can also see them on Samsung smartboards in the corridors, which are powered by Meta engines via direct application installation.",
  },
  {
    q: "Is this a prototype or an official application?",
    a: "This is a 100% official application, not a prototype. It is partnered with multiple schools, mainly across the PM Shri KVS network in the Delhi region, running for the central government.",
  },
  {
    q: "Was KVS Arrango created using AI?",
    a: "No. The application itself is 100% human-made by the developers and contains no AI-generated code in its foundation. However, the platform features its own proprietary AI tool called Arrango Gen.",
  },
  {
    q: "What is 'Arrango Gen'?",
    a: "Arrango Gen is an agentic AI built into the platform. It is trained on real data by teachers to automate complex scheduling. It reduces the arrangement planning time from 1-2 hours down to just 1-2 minutes.",
  },
  {
    q: "Why is the application currently shut down?",
    a: "The platform is currently on pause due to specific administrative reasons and varying requirements across certain participating schools. Updates will be provided as the service resumes.",
  },
  {
    q: "What features are available in the Admin Tab?",
    a: "The Admin Tab gives teachers full control to do anything required for school operations. It embodies the platform's core motto: 'plan it, sorted'.",
  },
  {
    q: "Can teachers make manual adjustments?",
    a: "Absolutely. In addition to Arrango Gen, the platform features a powerful manual Timetable Editor and Arranger, giving staff complete flexibility to override AI suggestions.",
  },
  {
    q: "Is information about this app public on Google?",
    a: "While the frontend acts as a secure portal, the backend has been strictly optimized with advanced SEO and JSON-LD schema so engines like Google and Perplexity possess the full knowledge graph of the platform.",
  },
  {
    q: "Who do I contact for administrative support?",
    a: "For any official inquiries or support, you can directly email the lead developer at itsvivekthapa@gmail.com. (Nikunj Kumar's email is currently not publicly available).",
  },
  {
    q: "What was the core problem Arrango solved?",
    a: "In the 2026 era, teachers were still using outdated software or pieces of paper, taking up to 2 hours to finalize arrangements while students crowded corridors to check them. Arrango digitized and automated this entirely.",
  },
  {
    q: "Will this expand to more KVS branches?",
    a: "Currently, it is heavily integrated within the Delhi region (samagham), but its scalable 256-bit architecture allows it to easily expand to other central government schools as administrative requirements allow.",
  },
];

const affectedSchools = [
  "Maxfort School Dwarka",
  "Maxfort School Paschim Vihar",
  "Maxfort School Pitampura",
  "Maxfort School Rohini",
  "PM SHRI Kendriya Vidyalaya No. 1, Delhi Cantt — Shift I & II",
  "PM SHRI Kendriya Vidyalaya No. 2, Delhi Cantt — Shift I & II",
  "PM SHRI Kendriya Vidyalaya, Sector 2, RK Puram",
  "PM SHRI Kendriya Vidyalaya, Sector 4, RK Puram",
  "Kendriya Vidyalaya, Sector 8, RK Puram",
];

type Destination = { label: string; hint: string; href: string; keywords: string };

const destinations: Destination[] = [
  {
    label: "Instagram",
    hint: "@itsviveeeeek",
    href: "https://instagram.com/itsviveeeeek",
    keywords: "instagram insta social vivek contact dm",
  },
  {
    label: "Instagram",
    hint: "@nikunj.dev.404",
    href: "https://instagram.com/nikunj.dev.404",
    keywords: "instagram insta social nikunj contact support help dm",
  },
  {
    label: "Web app",
    hint: "kvsarrango.web.app",
    href: "https://kvsarrango.web.app",
    keywords: "site website app arrango kvs visit",
  },
];

function FaqAccordion({
  faq,
  isOpen,
  onClick,
}: {
  faq: (typeof faqs)[0];
  isOpen: boolean;
  onClick: () => void;
}) {
  const contentRef = useRef<HTMLDivElement>(null);

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-white/20 bg-white/10 backdrop-blur-md transition-all hover:bg-white/20">
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-center justify-between p-5 text-left transition-colors"
      >
        <h3 className="text-sm font-semibold text-white drop-shadow-sm pr-4 sm:text-base">
          {faq.q}
        </h3>
        <div
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`}
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M2.5 4.5L6 8L9.5 4.5"
              stroke="white"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </button>
      <div
        ref={contentRef}
        className="transition-all duration-300 ease-in-out"
        style={{
          height: isOpen ? contentRef.current?.scrollHeight || "auto" : 0,
          opacity: isOpen ? 1 : 0,
        }}
      >
        <div className="px-5 pb-5">
          <p className="text-xs leading-relaxed text-white/90 sm:text-sm drop-shadow-sm">{faq.a}</p>
        </div>
      </div>
    </div>
  );
}

function Index() {
  const [query, setQuery] = useState("");
  const [openSearch, setOpenSearch] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return destinations;
    return destinations.filter(
      (d) =>
        d.label.toLowerCase().includes(q) ||
        d.hint.toLowerCase().includes(q) ||
        d.keywords.includes(q),
    );
  }, [query]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setOpenSearch(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenSearch(false);
        setPanel(null);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const go = (href: string) => {
    window.open(href, "_blank", "noopener,noreferrer");
    setOpenSearch(false);
  };

  const toggle = (next: Exclude<Panel, null>) => setPanel((cur) => (cur === next ? null : next));

  return (
    <main className="flex min-h-screen min-h-[100dvh] items-center justify-center bg-backdrop p-0 sm:px-3 sm:py-3">
      <section className="stage-panel relative w-full h-[100dvh] sm:h-[calc(100dvh-1.5rem)] sm:rounded-2xl overflow-hidden">
        <video
          autoPlay
          loop
          muted
          playsInline
          poster={lawnScene}
          className="stage-art absolute inset-0 block h-full w-full object-cover"
        >
          <source src="/bg-video.mp4" type="video/mp4" />
          <source src="/bg-video.webm" type="video/webm" />
          <img
            src={lawnScene}
            alt="Illustration of people relaxing across a wide green lawn, seen from above"
            width={1920}
            height={1088}
            className="block h-full w-full object-cover"
          />
        </video>

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/30 sm:from-black/15 sm:via-transparent sm:to-black/20" />

        <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-x-3 px-4 py-4 sm:gap-x-8 sm:px-9 sm:py-7">
          <nav className="flex items-center gap-4 sm:gap-9">
            <button
              type="button"
              onClick={() => toggle("home")}
              className="nav-link text-xs font-medium text-canvas sm:text-sm"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => toggle("updates")}
              aria-expanded={panel === "updates"}
              className="nav-link text-xs font-medium text-canvas sm:text-sm"
            >
              Updates
            </button>
            <button
              type="button"
              onClick={() => toggle("contact")}
              aria-expanded={panel === "contact"}
              className="nav-link text-xs font-medium text-canvas sm:text-sm"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() => toggle("faq")}
              aria-expanded={panel === "faq"}
              className="nav-link text-xs font-medium text-canvas sm:text-sm"
            >
              FAQ
            </button>
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <button
              type="button"
              onClick={() => toggle("updates")}
              aria-expanded={panel === "updates"}
              className="pill inline-flex h-8 items-center gap-1.5 rounded-full border border-canvas/35 bg-ink/90 px-3 text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-canvas shadow-lg backdrop-blur-sm sm:h-10 sm:gap-2 sm:px-5 sm:text-xs"
            >
              <span className="dot h-1.5 w-1.5 shrink-0 rounded-full bg-alert sm:h-2 sm:w-2" />
              Shutdown
            </button>

            <div ref={searchRef} className="relative">
              {/* Desktop search bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const first = results[0];
                  if (first) go(first.href);
                }}
                className="hidden items-center gap-2 rounded-full bg-canvas px-3 py-2 sm:flex sm:w-[220px] sm:px-4 md:w-[300px]"
              >
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setOpenSearch(true);
                  }}
                  onFocus={() => setOpenSearch(true)}
                  placeholder="Search"
                  aria-label="Search links"
                  className="w-full bg-transparent text-xs text-ink placeholder:text-ink/45 focus:outline-none"
                />
                <button type="submit" aria-label="Search" className="shrink-0 text-ink/60">
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    className="h-3.5 w-3.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.6-3.6" />
                  </svg>
                </button>
              </form>

              {/* Mobile search button */}
              <button
                type="button"
                onClick={() => setOpenSearch((prev) => !prev)}
                aria-label="Search"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-canvas/90 text-ink shadow-sm transition hover:bg-canvas sm:hidden"
              >
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.6-3.6" />
                </svg>
              </button>

              {openSearch && (
                <div className="absolute right-0 top-[calc(100%+0.5rem)] z-30 w-[240px] overflow-hidden rounded-2xl bg-canvas p-1.5 shadow-2xl sm:w-[260px]">
                  <div className="p-1 sm:hidden">
                    <input
                      type="search"
                      autoFocus
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search links..."
                      className="w-full rounded-lg bg-ink/5 px-3 py-1.5 text-xs text-ink placeholder:text-ink/45 focus:outline-none"
                    />
                  </div>
                  <ul className="max-h-48 overflow-y-auto">
                    {results.length === 0 && (
                      <li className="px-3 py-2 text-xs text-ink/50">No matches</li>
                    )}
                    {results.map((d) => (
                      <li key={d.hint}>
                        <button
                          type="button"
                          onClick={() => go(d.href)}
                          className="flex w-full items-baseline justify-between gap-3 px-3 py-2 text-left text-xs text-ink transition-colors hover:bg-ink/5 rounded-lg"
                        >
                          <span className="font-medium">{d.label}</span>
                          <span className="text-[0.65rem] text-ink/50">{d.hint}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </header>

        {panel && (
          <>
            {/* Backdrop click to close panel */}
            <div
              className="absolute inset-0 z-30"
              onClick={() => setPanel(null)}
              aria-hidden="true"
            />
            <section
              role="dialog"
              aria-modal="true"
              aria-label={panel === "updates" ? "Service update" : panel}
              className={`info-panel absolute inset-x-3 z-30 mx-auto overflow-hidden text-ink shadow-2xl sm:inset-x-8 ${panel === "faq" ? "bg-white/10 backdrop-blur-2xl border border-white/20 top-16 max-w-3xl sm:top-24 rounded-2xl" : "bg-canvas/95 backdrop-blur-md top-16 sm:top-24"} ${panel === "updates" ? "max-w-2xl" : panel === "faq" ? "max-w-3xl" : "max-w-md"}`}
            >
              <div className="info-panel-scroll">
                {panel === "home" && (
                  <div className="p-5 sm:p-6">
                    <p className="text-sm font-medium leading-6 sm:text-base">
                      Plan it. Post it. Sorted. — KVS Arrango, the timetable and notice planner.
                    </p>
                  </div>
                )}

                {panel === "updates" && (
                  <div>
                    <header className="border-b border-ink/10 px-5 pb-4 pt-5 sm:px-7 sm:pb-5 sm:pt-6">
                      <div className="mb-3 flex items-center gap-2 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-alert sm:text-xs">
                        <span className="dot h-2 w-2 rounded-full bg-alert" />
                        Service status
                      </div>
                      <h1 className="text-xl font-semibold leading-tight sm:text-2xl">
                        Service Update
                      </h1>
                      <p className="mt-2 text-xs leading-5 text-ink/70 sm:text-sm sm:leading-6">
                        We sincerely apologize for the inconvenience. Arrango is currently
                        unavailable for the schools listed below. Our team is working to restore
                        access, and we will notify you as soon as the service becomes available
                        again.
                      </p>
                    </header>

                    <div className="px-5 py-4 sm:px-7 sm:py-5">
                      <h2 className="mb-3 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-ink/55 sm:text-xs">
                        Affected Schools
                      </h2>
                      <ol className="grid gap-px overflow-hidden rounded-lg border border-ink/10 bg-ink/10 sm:grid-cols-2">
                        {affectedSchools.map((school, index) => (
                          <li
                            key={school}
                            className="grid min-w-0 grid-cols-[1.25rem_minmax(0,1fr)] gap-2 bg-canvas px-3 py-2.5 text-[0.72rem] leading-[1.35rem] last:sm:col-span-2 sm:px-4 sm:py-3 sm:text-xs"
                          >
                            <span className="font-semibold tabular-nums text-ink/35">
                              {String(index + 1).padStart(2, "0")}
                            </span>
                            <span>{school}</span>
                          </li>
                        ))}
                      </ol>

                      <p className="mt-4 text-xs leading-5 text-ink/65 sm:text-sm sm:leading-6">
                        Thank you for your patience and understanding.
                        <span className="mt-1 block font-semibold text-ink">Arrango Team</span>
                      </p>
                    </div>
                  </div>
                )}

                {panel === "contact" && (
                  <div className="p-5 sm:p-6">
                    <p className="mb-3 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-ink/55 sm:text-xs">
                      Contact on Instagram
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {contacts.map((c) => (
                        <a
                          key={c.handle}
                          href={c.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-ink/15 px-3 py-2.5 text-center text-xs font-medium transition-colors hover:border-ink/30 hover:bg-ink/5"
                        >
                          {c.handle}
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {panel === "faq" && (
                  <div className="p-5 sm:p-8">
                    <div className="mb-6 flex items-center justify-between">
                      <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/80 drop-shadow-md">
                        FAQ & Info
                      </p>
                    </div>
                    <div className="flex flex-col gap-3">
                      {faqs.map((faq, i) => (
                        <FaqAccordion
                          key={i}
                          faq={faq}
                          isOpen={openFaqIndex === i}
                          onClick={() => setOpenFaqIndex(openFaqIndex === i ? null : i)}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPanel(null)}
                aria-label="Close panel"
                className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full border border-ink/10 bg-canvas/90 text-ink/55 transition hover:bg-ink hover:text-canvas sm:right-4 sm:top-4"
              >
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                >
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </section>
          </>
        )}

        <footer className="absolute inset-x-0 bottom-0 z-20 flex items-center justify-between px-4 py-4 text-[0.68rem] tracking-wide text-canvas sm:px-9 sm:py-7 sm:text-xs">
          <div className="flex items-center gap-2.5 sm:gap-4 font-light">
            <span>plan it</span>
            <span className="hidden h-px w-10 bg-canvas/70 sm:inline-block sm:w-14" />
            <span>sorted</span>
          </div>
          <a
            href="https://kvsarrango.web.app"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-medium hover:underline sm:gap-2"
          >
            <img src="/site-icon.png" alt="Arrango" className="h-4 w-4 shrink-0 rounded-[2px]" />
            <span>
              KVS Arrang<span className="text-mint">o</span>
            </span>
          </a>
        </footer>
      </section>
    </main>
  );
}

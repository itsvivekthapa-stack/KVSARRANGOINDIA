import "./shutdown.css";

export default function ShutdownPage() {
  return (
    <main className="sd-page">
      <section className="sd-card">
        <h1>KVS ARRANGO SERVICE NOTICE</h1>

        <p className="notice-text">
          KVS Arrango is currently offline due to administrative requirements
          for <strong>PM SHRI KVS No. 2, Delhi Cantt. (Shift I &amp; II)</strong>.
        </p>

        <p className="notice-sub">
          The web app will remain unavailable until further notice.
          We apologize for the inconvenience.
        </p>

        {/* EXACT DISCONNECTED CABLE ILLUSTRATION */}
        <div className="illustration-box">
          <svg
            className="cable-svg"
            viewBox="0 0 900 130"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            {/* Left blue cable */}
            <path
              d="M 0 65 L 310 65 C 330 65 340 85 360 85 L 380 85"
              stroke="#38BDF8"
              strokeWidth="12"
              strokeLinecap="round"
            />

            {/* Plug */}
            <rect
              x="380"
              y="50"
              width="24"
              height="70"
              rx="4"
              fill="#0284C7"
            />

            <rect
              x="404"
              y="40"
              width="38"
              height="90"
              rx="6"
              fill="#0369A1"
            />

            <rect
              x="412"
              y="40"
              width="10"
              height="90"
              fill="#38BDF8"
              opacity="0.5"
            />

            <rect
              x="442"
              y="55"
              width="22"
              height="14"
              rx="3"
              fill="#0284C7"
            />

            <rect
              x="442"
              y="91"
              width="22"
              height="14"
              rx="3"
              fill="#0284C7"
            />

            {/* Disconnected particles */}
            <circle cx="475" cy="35" r="4" fill="#FF7A00" />
            <circle cx="490" cy="98" r="5" fill="#38BDF8" />
            <circle cx="468" cy="90" r="3" fill="#10B981" />

            {/* Green socket */}
            <path
              d="
                M 495 55
                L 505 45
                L 565 45
                C 575 45 575 115 565 115
                L 505 115
                L 495 105 Z
              "
              fill="#059669"
            />

            <rect
              x="520"
              y="45"
              width="18"
              height="70"
              fill="#10B981"
            />

            <rect
              x="565"
              y="55"
              width="18"
              height="50"
              rx="4"
              fill="#047857"
            />

            {/* Right green cable */}
            <path
              d="
                M 583 80
                L 605 80
                C 625 80 635 65 655 65
                L 900 65
              "
              stroke="#10B981"
              strokeWidth="12"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Footer */}
        <footer className="footer-grid">
          <div className="contact-group">
            <span className="contact-label">
              Contact Updates:
            </span>

            <div className="contact-links">
              <a
                href="https://instagram.com/itsviveeeeek"
                target="_blank"
                rel="noopener noreferrer"
                className="contact-tag"
              >
                📩 @itsviveeeeek
              </a>

              <a
                href="https://instagram.com/nikunj.dev.404"
                target="_blank"
                rel="noopener noreferrer"
                className="contact-tag"
              >
                📩 @nikunj.dev.404
              </a>
            </div>
          </div>

          <div className="meta-info">
            <div className="tagline">
              Plan it. Post it. Sorted.
            </div>

            <div className="web-url">
              Visit:{" "}
              <a
                href="https://kvsarrango.web.app"
                target="_blank"
                rel="noopener noreferrer"
              >
                kvsarrango.web.app
              </a>
            </div>
          </div>
        </footer>
      </section>
    </main>
  );
}

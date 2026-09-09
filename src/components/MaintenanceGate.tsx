import React from "react";

interface MaintenanceGateProps {
  children?: React.ReactNode;
}

export function MaintenanceGate({ children }: MaintenanceGateProps) {
  // ============================================================
  // MAINTENANCE MODE
  // This permanently blocks the entire application UI.
  // All routes/pages are replaced by this notice.
  // ============================================================

  return (
    <>
      <style>{`
        * {
          box-sizing: border-box;
        }

        html,
        body,
        #root {
          margin: 0;
          width: 100%;
          min-height: 100%;
        }

        body {
          background: #EDF2F7;
          font-family: Montserrat, Inter, system-ui, -apple-system,
            BlinkMacSystemFont, "Segoe UI", sans-serif;
        }

        .maintenance-page {
          min-height: 100vh;
          min-height: 100dvh;
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 32px;
          background: #EDF2F7;
        }

        .maintenance-card {
          width: 100%;
          max-width: 1050px;
          background: #ffffff;
          border: 1px solid #E2E8F0;
          border-radius: 24px;
          padding: clamp(28px, 5vw, 64px);
          box-shadow:
            0 20px 60px rgba(15, 23, 42, 0.08),
            0 4px 16px rgba(15, 23, 42, 0.04);
          text-align: center;
        }

        .maintenance-title {
          margin: 0;
          color: #1A202C;
          font-size: clamp(28px, 5vw, 58px);
          line-height: 1.05;
          font-weight: 900;
          letter-spacing: -0.045em;
        }

        .maintenance-main {
          max-width: 850px;
          margin: 28px auto 0;
          color: #4A5568;
          font-size: clamp(16px, 2vw, 21px);
          line-height: 1.65;
          font-weight: 500;
        }

        .maintenance-sub {
          max-width: 760px;
          margin: 12px auto 0;
          color: #718096;
          font-size: clamp(14px, 1.7vw, 18px);
          line-height: 1.6;
        }

        .cable-wrapper {
          width: 100%;
          max-width: 700px;
          margin: 42px auto 38px;
          overflow: hidden;
        }

        .cable {
          width: 100%;
          height: auto;
          display: block;
        }

        .maintenance-footer {
          border-top: 1px solid #E2E8F0;
          padding-top: 28px;
          margin-top: 10px;
        }

        .contact-title {
          color: #1A202C;
          font-weight: 800;
          font-size: 15px;
          margin-bottom: 12px;
        }

        .contact-links {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 12px;
          flex-wrap: wrap;
        }

        .contact-link {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 48px;
          padding: 10px 18px;
          border: 1px solid #E2E8F0;
          border-radius: 12px;
          color: #4A5568;
          text-decoration: none;
          font-size: 14px;
          font-weight: 700;
          transition: all 0.2s ease;
        }

        .contact-link:hover {
          color: #FF7A00;
          border-color: #FF7A00;
          transform: translateY(-1px);
        }

        .brand-line {
          margin-top: 28px;
          color: #718096;
          font-size: 14px;
          line-height: 1.6;
        }

        .brand-line strong {
          color: #1A202C;
        }

        .website {
          margin-top: 6px;
          color: #FF7A00;
          font-weight: 800;
        }

        @media (max-width: 768px) {
          .maintenance-page {
            padding: 18px;
          }

          .maintenance-card {
            border-radius: 20px;
            padding: 30px 22px;
          }

          .cable-wrapper {
            margin: 32px auto;
          }

          .maintenance-footer {
            padding-top: 22px;
          }
        }

        @media (max-width: 480px) {
          .maintenance-page {
            padding: 10px;
          }

          .maintenance-card {
            border-radius: 18px;
            padding: 28px 16px;
          }

          .maintenance-title {
            font-size: 29px;
          }

          .maintenance-main {
            margin-top: 20px;
            font-size: 15px;
            line-height: 1.55;
          }

          .maintenance-sub {
            font-size: 14px;
          }

          .cable-wrapper {
            margin: 28px auto;
          }

          .contact-links {
            flex-direction: column;
            width: 100%;
          }

          .contact-link {
            width: 100%;
            min-height: 48px;
          }
        }

        /* Samsung Smart Boards / large touch displays */
        @media (min-width: 1200px) and (pointer: coarse) {
          .maintenance-page {
            padding: 60px;
          }

          .maintenance-card {
            max-width: 1250px;
            padding: 70px;
          }

          .maintenance-title {
            font-size: clamp(52px, 5vw, 78px);
          }

          .maintenance-main {
            font-size: 24px;
          }

          .maintenance-sub {
            font-size: 20px;
          }

          .contact-link {
            min-height: 52px;
            padding: 12px 22px;
          }
        }

        @media (min-width: 1800px) {
          .maintenance-card {
            max-width: 1400px;
          }
        }

        /* Short laptop screens */
        @media (min-width: 700px) and (max-height: 750px) {
          .maintenance-page {
            padding: 18px;
          }

          .maintenance-card {
            padding: 28px 40px;
          }

          .cable-wrapper {
            margin: 24px auto;
          }

          .maintenance-main {
            margin-top: 16px;
          }
        }
      `}</style>

      <main className="maintenance-page">
        <section
          className="maintenance-card"
          aria-labelledby="maintenance-title"
        >
          <h1 id="maintenance-title" className="maintenance-title">
            KVS ARRANGO SERVICE NOTICE
          </h1>

          <p className="maintenance-main">
            KVS Arrango is currently offline due to administrative
            requirements for PM SHRI KVS No. 2, Delhi Cantt. (Shift I &amp;
            II).
          </p>

          <p className="maintenance-sub">
            The web app will remain unavailable until further notice. We
            apologize for the inconvenience.
          </p>

          <div className="cable-wrapper" aria-hidden="true">
            <svg
              className="cable"
              viewBox="0 0 800 250"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* Left plug */}
              <rect
                x="55"
                y="88"
                width="130"
                height="74"
                rx="18"
                fill="#2563EB"
              />

              <rect
                x="75"
                y="108"
                width="75"
                height="34"
                rx="8"
                fill="#DBEAFE"
              />

              <rect
                x="25"
                y="108"
                width="45"
                height="12"
                rx="6"
                fill="#2563EB"
              />

              <rect
                x="25"
                y="130"
                width="45"
                height="12"
                rx="6"
                fill="#2563EB"
              />

              {/* Broken cable */}
              <path
                d="M185 125 C250 125 275 65 335 65"
                stroke="#22C55E"
                strokeWidth="16"
                strokeLinecap="round"
              />

              <path
                d="M465 185 C535 185 550 125 615 125"
                stroke="#22C55E"
                strokeWidth="16"
                strokeLinecap="round"
              />

              {/* Gap */}
              <path
                d="M335 65 L365 82"
                stroke="#22C55E"
                strokeWidth="16"
                strokeLinecap="round"
              />

              <path
                d="M435 168 L465 185"
                stroke="#22C55E"
                strokeWidth="16"
                strokeLinecap="round"
              />

              {/* Right socket */}
              <rect
                x="615"
                y="88"
                width="130"
                height="74"
                rx="18"
                fill="#22C55E"
              />

              <rect
                x="645"
                y="108"
                width="70"
                height="34"
                rx="8"
                fill="#DCFCE7"
              />

              {/* Orange sparks */}
              <circle cx="375" cy="78" r="7" fill="#FF7A00" />
              <circle cx="405" cy="105" r="5" fill="#FF7A00" />
              <circle cx="430" cy="72" r="6" fill="#FF7A00" />
              <circle cx="450" cy="125" r="5" fill="#FF7A00" />

              {/* Blue particles */}
              <circle cx="350" cy="125" r="5" fill="#2563EB" />
              <circle cx="390" cy="155" r="6" fill="#2563EB" />
              <circle cx="425" cy="175" r="4" fill="#2563EB" />
            </svg>
          </div>

          <footer className="maintenance-footer">
            <div className="contact-title">Contact Updates:</div>

            <div className="contact-links">
              <a
                className="contact-link"
                href="https://instagram.com/itsviveeeeek"
                target="_blank"
                rel="noopener noreferrer"
              >
                @itsviveeeeek
              </a>

              <a
                className="contact-link"
                href="https://instagram.com/nikunj.dev.404"
                target="_blank"
                rel="noopener noreferrer"
              >
                @nikunj.dev.404
              </a>
            </div>

            <div className="brand-line">
              <strong>Plan it. Post it. Sorted.</strong>
              <div className="website">kvsarrango.web.app</div>
            </div>
          </footer>
        </section>
      </main>
    </>
  );
}

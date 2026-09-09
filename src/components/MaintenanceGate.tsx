import React from "react";

export function MaintenanceGate({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-[9999] overflow-y-auto bg-[#EDF2F7] text-[#1A202C]">
      <main
        className="
          min-h-full
          flex
          items-center
          justify-center
          p-3
          sm:p-4
          md:p-6
          lg:p-10
        "
      >
        <div
          className="
            w-full
            max-w-[1050px]
            bg-white
            rounded-[clamp(16px,2vw,28px)]
            shadow-[0_20px_40px_-15px_rgba(0,0,0,0.07)]
            border
            border-white
            px-5
            py-8
            sm:px-8
            sm:py-10
            md:px-12
            md:py-14
            lg:px-[clamp(3rem,5vw,4.5rem)]
            lg:py-[clamp(3rem,5vw,4.5rem)]
            text-center
          "
        >
          {/* Heading */}

          <h1
            className="
              mx-auto
              max-w-[20ch]
              text-[clamp(1.8rem,4vw,3.5rem)]
              font-black
              tracking-[-0.03em]
              leading-[1.15]
              text-[#1A202C]
              mb-5
            "
            style={{
              fontFamily:
                "'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
            }}
          >
            KVS ARRANGO SERVICE NOTICE
          </h1>

          {/* Main Notice */}

          <p
            className="
              mx-auto
              max-w-[48ch]
              text-[clamp(1rem,1.5vw,1.35rem)]
              font-medium
              leading-[1.6]
              text-[#4A5568]
              mb-3
            "
            style={{
              fontFamily:
                "'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
            }}
          >
            KVS Arrango is currently offline due to administrative
            requirements for{" "}
            <strong className="font-extrabold text-[#1A202C]">
              PM SHRI KVS No. 2, Delhi Cantt. (Shift I &amp; II)
            </strong>
            .
          </p>

          {/* Sub Notice */}

          <p
            className="
              mx-auto
              max-w-[44ch]
              text-[clamp(0.875rem,1.2vw,1.1rem)]
              font-medium
              leading-[1.5]
              text-[#718096]
            "
            style={{
              fontFamily:
                "'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
            }}
          >
            The web app will remain unavailable until further notice.
            We apologize for the inconvenience.
          </p>

          {/* Disconnected Cable Illustration */}

          <div
            className="
              w-full
              max-w-[850px]
              mx-auto
              my-[clamp(2rem,4vh,3.5rem)]
            "
          >
            <svg
              className="w-full h-auto block"
              viewBox="0 0 900 130"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              {/* Left Cable */}

              <path
                d="M 0 65 L 310 65 C 330 65 340 85 360 85 L 380 85"
                stroke="#38BDF8"
                strokeWidth="12"
                strokeLinecap="round"
              />

              {/* Male Plug */}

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

              {/* Disconnected Particles */}

              <circle
                cx="475"
                cy="35"
                r="4"
                fill="#FF7A00"
              />

              <circle
                cx="490"
                cy="98"
                r="5"
                fill="#38BDF8"
              />

              <circle
                cx="468"
                cy="90"
                r="3"
                fill="#10B981"
              />

              {/* Right Socket */}

              <path
                d="
                  M 495 55
                  L 505 45
                  L 565 45
                  C 575 45 575 115 565 115
                  L 505 115
                  L 495 105
                  Z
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

              {/* Right Cable */}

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

          <footer
            className="
              w-full
              border-t
              border-[#E2E8F0]
              pt-6
              md:pt-8
              flex
              items-center
              justify-between
              gap-6
              flex-wrap
            "
          >
            {/* Contacts */}

            <div
              className="
                flex
                items-center
                gap-5
                flex-wrap
              "
            >
              <span
                className="
                  text-[clamp(0.85rem,1.1vw,1rem)]
                  font-semibold
                  text-[#718096]
                "
              >
                Contact Updates:
              </span>

              <div className="flex gap-2 flex-wrap">
                <a
                  href="https://instagram.com/itsviveeeeek"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="
                    min-h-[44px]
                    inline-flex
                    items-center
                    px-3
                    py-2
                    rounded-lg
                    text-[#FF7A00]
                    font-bold
                    text-[clamp(0.9rem,1.1vw,1.05rem)]
                    no-underline
                    transition-opacity
                    hover:opacity-80
                    active:opacity-70
                  "
                >
                  📩 @itsviveeeeek
                </a>

                <a
                  href="https://instagram.com/nikunj.dev.404"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="
                    min-h-[44px]
                    inline-flex
                    items-center
                    px-3
                    py-2
                    rounded-lg
                    text-[#FF7A00]
                    font-bold
                    text-[clamp(0.9rem,1.1vw,1.05rem)]
                    no-underline
                    transition-opacity
                    hover:opacity-80
                    active:opacity-70
                  "
                >
                  📩 @nikunj.dev.404
                </a>
              </div>
            </div>

            {/* Website */}

            <div
              className="
                text-right
                text-[clamp(0.85rem,1.1vw,1rem)]
              "
            >
              <div className="font-extrabold text-[#1A202C] mb-1">
                Plan it. Post it. Sorted.
              </div>

              <div className="text-[#718096] font-medium">
                Visit:{" "}
                <a
                  href="https://kvsarrango.web.app"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="
                    min-h-[44px]
                    inline-flex
                    items-center
                    px-1
                    text-[#1A202C]
                    font-bold
                    no-underline
                    hover:text-[#FF7A00]
                    transition-colors
                  "
                >
                  kvsarrango.web.app
                </a>
              </div>
            </div>
          </footer>
        </div>
      </main>

      {/* Mobile */}

      <style>{`
        @media (max-width: 768px) {
          footer {
            flex-direction: column !important;
            justify-content: center !important;
            text-align: center !important;
          }

          footer > div {
            justify-content: center;
            text-align: center;
          }
        }

        @media (max-width: 480px) {
          footer {
            gap: 18px !important;
          }

          footer > div:first-child {
            flex-direction: column;
            gap: 6px;
          }

          footer > div:last-child {
            text-align: center !important;
          }

          .contact-links {
            width: 100%;
          }
        }

        /* Samsung Smart Board / large touch displays */
        @media (min-width: 1200px) and (pointer: coarse) {
          main {
            padding: clamp(32px, 4vw, 64px);
          }

          main > div {
            max-width: 1200px;
            padding: clamp(48px, 5vw, 72px);
          }

          main h1 {
            font-size: clamp(3rem, 4vw, 4.2rem);
          }

          main p {
            font-size: clamp(1.15rem, 1.5vw, 1.4rem);
          }

          main footer a {
            min-height: 52px;
          }
        }

        /* Short laptop screens */
        @media (min-width: 700px) and (max-height: 750px) {
          main > div {
            padding-top: 32px;
            padding-bottom: 32px;
          }

          main > div > div {
            margin-top: 28px;
            margin-bottom: 28px;
          }
        }

        /* Very small phones */
        @media (max-width: 360px) {
          main {
            padding: 8px;
          }

          main > div {
            padding: 28px 16px;
          }

          main h1 {
            font-size: 1.5rem;
          }
        }
      `}</style>
    </div>
  );
}

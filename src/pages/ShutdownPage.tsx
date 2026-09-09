import { useRef, useState } from "react";
import SupportModal from "@/components/SupportModal";

export const CONFIG = {
  upiId: "9818905784@ybl",
  recipientName: "KVS Arrango",
  currency: "INR",
  minAmount: 1,
  maxAmount: 100000,
};

export default function ShutdownPage() {
  const [open, setOpen] = useState(false);
  const supportRef = useRef<HTMLButtonElement>(null);

  return (
    <main
      style={{
        minHeight: "100vh",
        minHeight: "100dvh",
        width: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "32px",
        background: "#EDF2F7",
        fontFamily:
          'Montserrat, Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        boxSizing: "border-box",
      }}
    >
      <section
        style={{
          width: "100%",
          maxWidth: "1050px",
          background: "#fff",
          border: "1px solid #E2E8F0",
          borderRadius: "24px",
          padding: "clamp(28px, 5vw, 64px)",
          boxShadow:
            "0 20px 60px rgba(15,23,42,.08), 0 4px 16px rgba(15,23,42,.04)",
          textAlign: "center",
          boxSizing: "border-box",
        }}
      >
        <h1
          style={{
            margin: 0,
            color: "#1A202C",
            fontSize: "clamp(28px, 5vw, 58px)",
            lineHeight: 1.05,
            fontWeight: 900,
            letterSpacing: "-0.045em",
          }}
        >
          KVS ARRANGO SERVICE NOTICE
        </h1>

        <p
          style={{
            maxWidth: "850px",
            margin: "28px auto 0",
            color: "#4A5568",
            fontSize: "clamp(16px, 2vw, 21px)",
            lineHeight: 1.65,
            fontWeight: 500,
          }}
        >
          KVS Arrango is currently offline due to administrative requirements
          for PM SHRI KVS No. 2, Delhi Cantt. (Shift I &amp; II).
        </p>

        <p
          style={{
            maxWidth: "760px",
            margin: "12px auto 0",
            color: "#718096",
            fontSize: "clamp(14px, 1.7vw, 18px)",
            lineHeight: 1.6,
          }}
        >
          The web app will remain unavailable until further notice. We
          apologize for the inconvenience.
        </p>

        {/* Disconnected cable illustration */}
        <div
          style={{
            width: "100%",
            maxWidth: "700px",
            margin: "42px auto 38px",
            overflow: "hidden",
          }}
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 800 250"
            width="100%"
            height="auto"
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

            {/* Left cable */}
            <path
              d="M185 125 C250 125 275 65 335 65"
              stroke="#22C55E"
              strokeWidth="16"
              strokeLinecap="round"
            />

            {/* Right cable */}
            <path
              d="M465 185 C535 185 550 125 615 125"
              stroke="#22C55E"
              strokeWidth="16"
              strokeLinecap="round"
            />

            {/* Broken ends */}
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

            {/* Orange particles */}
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

        {/* Footer */}
        <div
          style={{
            borderTop: "1px solid #E2E8F0",
            paddingTop: "28px",
            marginTop: "10px",
          }}
        >
          <div
            style={{
              color: "#1A202C",
              fontWeight: 800,
              fontSize: "15px",
              marginBottom: "12px",
            }}
          >
            Contact Updates:
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "12px",
              flexWrap: "wrap",
            }}
          >
            <a
              href="https://instagram.com/itsviveeeeek"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                minHeight: "48px",
                padding: "10px 18px",
                border: "1px solid #E2E8F0",
                borderRadius: "12px",
                color: "#4A5568",
                textDecoration: "none",
                fontSize: "14px",
                fontWeight: 700,
              }}
            >
              @itsviveeeeek
            </a>

            <a
              href="https://instagram.com/nikunj.dev.404"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                minHeight: "48px",
                padding: "10px 18px",
                border: "1px solid #E2E8F0",
                borderRadius: "12px",
                color: "#4A5568",
                textDecoration: "none",
                fontSize: "14px",
                fontWeight: 700,
              }}
            >
              @nikunj.dev.404
            </a>
          </div>

          <div
            style={{
              marginTop: "28px",
              color: "#718096",
              fontSize: "14px",
              lineHeight: 1.6,
            }}
          >
            <strong style={{ color: "#1A202C" }}>
              Plan it. Post it. Sorted.
            </strong>

            <div
              style={{
                marginTop: "6px",
                color: "#FF7A00",
                fontWeight: 800,
              }}
            >
              kvsarrango.web.app
            </div>
          </div>
        </div>
      </section>

      {open && (
        <SupportModal
          onClose={() => {
            setOpen(false);
            supportRef.current?.focus();
          }}
        />
      )}
    </main>
  );
}

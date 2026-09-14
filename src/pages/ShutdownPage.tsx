import { useRef, useState } from "react";
import SupportModal from "@/components/SupportModal";
import shutdownIllustration from "@/assets/shutdown.jpg.asset.json";
import "./shutdown.css";

export const CONFIG = {
  upiId: "918905784@ybl",
  recipientName: "KVS Arrango",
  currency: "INR",
  minAmount: 1,
  maxAmount: 100000,
} as const;

export default function ShutdownPage() {
  const [supportOpen, setSupportOpen] = useState(false);
  const supportButtonRef = useRef<HTMLButtonElement>(null);

  const closeSupport = () => {
    setSupportOpen(false);
    window.requestAnimationFrame(() => supportButtonRef.current?.focus());
  };

  return (
    <main className="sd-page">
      <div className="sd-content">
        <div className="sd-illustration-wrap">
          <img
            className="sd-illustration"
            src={shutdownIllustration.url}
            alt=""
            width="736"
            height="1308"
          />
        </div>

        <section className="sd-message" aria-labelledby="shutdown-title">
          <h1 id="shutdown-title">SHUTDOWN</h1>
          <p>This website has been shut down.</p>

          <button
            type="button"
            className="sd-retry"
            aria-label="Retry loading the website"
            onClick={() => window.location.reload()}
          >
            RETRY
          </button>

          <button
            ref={supportButtonRef}
            type="button"
            className="sd-support"
            onClick={() => setSupportOpen(true)}
          >
            Support us ☕
          </button>
        </section>
      </div>

      {supportOpen ? <SupportModal onClose={closeSupport} /> : null}
    </main>
  );
}
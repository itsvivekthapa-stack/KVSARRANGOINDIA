import { useRef, useState } from "react";
import shutdownArt from "@/assets/shutdown.jpg.asset.json";
import SupportModal from "@/components/SupportModal";
import "./shutdown.css";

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
    <main className="sd-page">
      <div className="sd-main">
        <div className="sd-art-wrap">
          <img className="sd-art" src={shutdownArt.url} alt="" width={736} height={1308} />
        </div>
        <h1 className="sd-title">SHUTDOWN</h1>
        <p className="sd-msg">This website has been shut down.</p>
        <button
          type="button"
          className="sd-retry"
          aria-label="Retry loading the website"
          onClick={() => window.location.reload()}
        >
          RETRY
        </button>
      </div>

      <button ref={supportRef} type="button" className="sd-support" onClick={() => setOpen(true)}>
        Support us ☕
      </button>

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

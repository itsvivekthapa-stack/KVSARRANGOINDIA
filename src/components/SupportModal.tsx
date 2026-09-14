import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { CONFIG } from "@/pages/ShutdownPage";

const buildUri = (amount?: string) =>
  `upi://pay?pa=${CONFIG.upiId}&pn=${encodeURIComponent(CONFIG.recipientName)}${
    amount ? `&am=${amount}` : ""
  }&cu=${CONFIG.currency}`;

/** Returns the normalised amount string when valid, otherwise null. */
const normalise = (raw: string): string | null => {
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < CONFIG.minAmount || n > CONFIG.maxAmount) return null;
  const fixed = n.toFixed(2);
  return fixed.replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
};

export default function SupportModal({ onClose }: { onClose: () => void }) {
  const [amount, setAmount] = useState("");
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const valid = normalise(amount);
  const invalid = amount.length > 0 && !valid;

  useEffect(() => {
    let alive = true;
    void QRCode.toDataURL(buildUri(valid ?? undefined), {
      margin: 4,
      width: 480,
      errorCorrectionLevel: "M",
      color: { dark: "#252842", light: "#FFFFFF" },
    }).then((url) => {
      if (alive) setQr(url);
    });
    return () => {
      alive = false;
    };
  }, [valid]);

  // Scroll lock
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // Initial focus only on wider, non-touch screens
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 768px) and (hover: hover)").matches;
    if (wide) inputRef.current?.focus();
    else dialogRef.current?.focus();
  }, []);

  // Escape + focus trap
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      const nodes = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input, [href], [tabindex]:not([tabindex="-1"])',
      );
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === dialogRef.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const onAmountChange = (raw: string) => {
    let v = raw.replace(/[^\d.]/g, "");
    const parts = v.split(".");
    if (parts.length > 2) v = `${parts[0]}.${parts.slice(1).join("")}`;
    const [i, d] = v.split(".");
    v = d === undefined ? i : `${i}.${d.slice(0, 2)}`;
    setAmount(v);
  };

  const pay = useCallback(() => {
    if (!valid) return;
    window.location.href = buildUri(valid);
  }, [valid]);

  const copy = async () => {
    const done = () => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    };
    try {
      await navigator.clipboard.writeText(CONFIG.upiId);
      done();
    } catch {
      const ta = document.createElement("textarea");
      ta.value = CONFIG.upiId;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        done();
      } finally {
        document.body.removeChild(ta);
      }
    }
  };

  return (
    <div className="sd-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="sd-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sd-dialog-title"
        ref={dialogRef}
        tabIndex={-1}
      >
        <button type="button" className="sd-close" aria-label="Close support payment dialog" onClick={onClose}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>

        <h2 className="sd-dialog-title" id="sd-dialog-title">
          Support {CONFIG.recipientName}
        </h2>

        <label className="sd-label" htmlFor="sd-amount">
          Amount
        </label>
        <div className={`sd-field${invalid ? " sd-field-invalid" : ""}`}>
          <span className="sd-rupee" aria-hidden="true">
            ₹
          </span>
          <input
            id="sd-amount"
            ref={inputRef}
            className="sd-input"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            aria-invalid={invalid || undefined}
            onChange={(e) => onAmountChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                pay();
              }
            }}
          />
        </div>

        <p className="sd-error" role="status" aria-live="polite">
          {invalid ? `Enter an amount from ₹${CONFIG.minAmount} to ₹${CONFIG.maxAmount}.` : ""}
        </p>

        <button type="button" className="sd-pay" disabled={!valid} onClick={pay}>
          PAY VIA UPI
        </button>

        <p className="sd-scan">or scan to pay</p>
        {qr && <img className="sd-qr" src={qr} alt={`UPI QR code for ${CONFIG.recipientName}`} />}

        <p className="sd-upi">UPI ID: {CONFIG.upiId}</p>
        <button type="button" className="sd-copy" onClick={copy} aria-live="polite">
          {copied ? "COPIED" : "COPY UPI ID"}
        </button>
      </div>
    </div>
  );
}

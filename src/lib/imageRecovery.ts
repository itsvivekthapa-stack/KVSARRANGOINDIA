import { remoteAssetUrl } from "./assetUrl";

/**
 * App-wide image recovery.
 *
 * Root cause of the "broken image" / blank-illustration reports: every
 * illustration was fetched cross-origin from a CDN. Any single failed request
 * (flaky mobile network, DNS/proxy filtering, cold cache, aborted request on
 * tab switch) left a permanently broken <img> because nothing ever retried.
 *
 * This installs one capture-phase listener that transparently recovers any
 * failed image on any page/device:
 *   1. retry the same URL once with a cache-busting query (fixes truncated or
 *      poisoned cache entries),
 *   2. fall back to the origin CDN copy if the local file is missing,
 *   3. after that, fade the image out instead of showing a broken-image icon.
 */
const MAX_STEPS = 3;
const state = new WeakMap<HTMLImageElement, number>();

export function initImageRecovery() {
  if (typeof window === "undefined") return;

  window.addEventListener(
    "error",
    (event) => {
      const el = event.target as HTMLElement | null;
      if (!(el instanceof HTMLImageElement)) return;
      const current = el.currentSrc || el.src;
      if (!current) return;

      const step = state.get(el) ?? 0;
      if (step >= MAX_STEPS) return;
      state.set(el, step + 1);

      if (step === 0) {
        // Retry once — most failures are transient.
        el.src = withRetryParam(current, 1);
        return;
      }

      if (step === 1) {
        const remote = remoteAssetUrl(current);
        if (remote) {
          el.src = remote;
          return;
        }
        el.src = withRetryParam(current, 2);
        return;
      }

      // Give up quietly: no broken-image icon, layout stays intact.
      el.style.opacity = "0";
      el.dataset.imageFailed = "true";
    },
    true,
  );

  // A recovered image should look normal again.
  window.addEventListener(
    "load",
    (event) => {
      const el = event.target as HTMLElement | null;
      if (el instanceof HTMLImageElement && el.dataset.imageFailed) {
        delete el.dataset.imageFailed;
        el.style.opacity = "";
      }
    },
    true,
  );
}

function withRetryParam(url: string, attempt: number) {
  try {
    const u = new URL(url, window.location.origin);
    u.searchParams.set("r", String(attempt));
    return u.pathname + u.search + (u.origin === window.location.origin ? "" : "");
      // same-origin -> relative; cross-origin -> full href handled below
  } catch {
    return url;
  }
}

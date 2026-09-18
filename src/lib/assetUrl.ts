// Resolves illustration URLs for the app.
//
// Images are vendored into `public/media/<asset_id>/<filename>` at build time
// (see scripts/sync-assets.mjs), so the browser loads them from this app's own
// origin — no third-party CDN dependency, works offline via the service worker,
// and immune to network filtering that used to cause broken/blank images.
//
// If a local copy is ever missing, `remoteAssetUrl()` provides the origin
// fallback used by the runtime image-recovery handler.
const REMOTE_BASE = "https://project--11377c13-da51-44b3-868b-7f6d8fc98b53-dev.lovable.app";
const CDN_PREFIX = "/__l5e/";

function raw(input: string | { url: string }): string {
  return typeof input === "string" ? input : input?.url ?? "";
}

/** Same-origin URL for an asset pointer (preferred). */
export function assetUrl(input: string | { url: string }): string {
  const value = raw(input);
  if (!value) return value;
  if (/^(https?:)?\/\//i.test(value) || value.startsWith("data:") || value.startsWith("blob:")) return value;
  if (value.startsWith(CDN_PREFIX)) {
    // /__l5e/assets-v1/<id>/<file> -> /media/<id>/<file>
    const rel = value.split("/").slice(3).join("/");
    return `/media/${rel}`;
  }
  return value;
}

/** Absolute origin URL used as a last-resort fallback for a local asset path. */
export function remoteAssetUrl(localOrCdnPath: string): string | null {
  if (!localOrCdnPath) return null;
  let pathname = localOrCdnPath;
  try {
    if (/^https?:\/\//i.test(localOrCdnPath)) pathname = new URL(localOrCdnPath).pathname;
  } catch {
    /* noop */
  }
  if (pathname.startsWith("/media/")) {
    return `${REMOTE_BASE}${CDN_PREFIX}assets-v1/${pathname.slice("/media/".length)}`;
  }
  if (pathname.startsWith(CDN_PREFIX)) return REMOTE_BASE + pathname;
  return null;
}

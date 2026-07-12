// Resolves Lovable Assets CDN URLs so they work on any host (Firebase, custom domains, etc.).
// Lovable's `/__l5e/...` path is only served by *.lovable.app. For other hosts we prepend
// an absolute base pointing at the published Lovable app.
const LOVABLE_CDN_BASE = "https://kvsarrango.lovable.app";

export function assetUrl(input: string | { url: string }): string {
  const raw = typeof input === "string" ? input : input.url;
  if (!raw) return raw;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith("/__l5e/")) {
    if (typeof window !== "undefined") {
      const host = window.location.hostname;
      if (host.endsWith(".lovable.app") || host === "localhost" || host === "127.0.0.1") {
        return raw;
      }
    }
    return LOVABLE_CDN_BASE + raw;
  }
  return raw;
}

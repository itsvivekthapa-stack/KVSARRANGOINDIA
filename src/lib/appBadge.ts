// App icon badge (Web App Badging API) + favicon/title fallback.
// Priority: navigator.setAppBadge → favicon canvas overlay → document.title.

const BASE_FAVICON = "/favicon.png?v=8";
const TITLE_STRIP_RE = /^\(\d+\)\s+/;

let cachedBaseImg: HTMLImageElement | null = null;

function loadBaseIcon(): Promise<HTMLImageElement> {
  if (cachedBaseImg) return Promise.resolve(cachedBaseImg);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => { cachedBaseImg = img; resolve(img); };
    img.onerror = reject;
    img.src = BASE_FAVICON;
  });
}

function setFaviconHref(href: string) {
  const links = document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]');
  if (links.length === 0) {
    const l = document.createElement("link");
    l.rel = "icon";
    l.href = href;
    document.head.appendChild(l);
    return;
  }
  links.forEach((l) => {
    // Only override the small favicon; leave large PWA icons alone if sized 192/512
    const size = l.getAttribute("sizes") || "";
    if (!size || size === "any" || size === "16x16" || size === "32x32") {
      l.href = href;
    }
  });
}

async function drawFaviconBadge(count: number) {
  try {
    const img = await loadBaseIcon();
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, size, size);
    if (count > 0) {
      const r = 18;
      const cx = size - r + 2;
      const cy = r - 2;
      // white ring for contrast
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
      ctx.fillStyle = "#ef4444";
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 22px system-ui, -apple-system, Segoe UI, sans-serif";
      const label = count > 9 ? "9+" : String(count);
      ctx.fillText(label, cx, cy + 1);
    }
    setFaviconHref(canvas.toDataURL("image/png"));
  } catch {
    /* ignore */
  }
}

function applyTitleBadge(count: number) {
  const clean = document.title.replace(TITLE_STRIP_RE, "");
  document.title = count > 0 ? `(${count}) ${clean}` : clean;
}

let currentCount = -1;

export async function setAppBadge(count: number) {
  if (count === currentCount) return;
  currentCount = count;
  // 1. Native badging API (Chromium: Android PWA, Windows, macOS, ChromeOS)
  try {
    const nav = navigator as Navigator & {
      setAppBadge?: (n?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (count > 0 && nav.setAppBadge) {
      await nav.setAppBadge(count);
    } else if (count === 0 && nav.clearAppBadge) {
      await nav.clearAppBadge();
    }
  } catch {
    /* ignore */
  }
  // 2. Favicon overlay + 3. Title prefix (always run — visible in browser tabs)
  await drawFaviconBadge(count);
  applyTitleBadge(count);
}

export function clearAppBadge() {
  return setAppBadge(0);
}

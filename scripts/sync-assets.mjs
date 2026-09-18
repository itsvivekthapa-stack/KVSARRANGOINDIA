#!/usr/bin/env node
/**
 * Vendors every CDN-hosted illustration into `public/media/` so the app serves
 * its images from its own origin (kvsarrango.web.app) instead of depending on a
 * third-party CDN at runtime.
 *
 * Why: cross-origin images were the single point of failure behind "broken
 * image" icons and blank placeholders on some devices/networks (CDN hiccup,
 * captive portals, corporate DNS filtering, aggressive mobile proxies).
 * Downloading them at build time makes them same-origin, cacheable forever and
 * offline-friendly via the service worker.
 *
 * Runs automatically before `npm run dev` and `npm run build`.
 */
import { createWriteStream } from "node:fs";
import { mkdir, readdir, readFile, stat } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import path from "node:path";

const ROOT = process.cwd();
const SRC_DIRS = [path.join(ROOT, "src", "assets")];
const OUT_DIR = path.join(ROOT, "public", "media");
// Stable asset origin for this project (immutable host, unaffected by renames).
const ASSET_HOST = "https://project--11377c13-da51-44b3-868b-7f6d8fc98b53-dev.lovable.app";
const REMOTE_BASE = process.env.ASSET_ORIGIN || ASSET_HOST;

async function walk(dir) {
  const out = [];
  let entries = [];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(full)));
    else if (e.name.endsWith(".asset.json")) out.push(full);
  }
  return out;
}

async function exists(p) {
  try {
    const s = await stat(p);
    return s.size > 0;
  } catch {
    return false;
  }
}

async function download(url, dest, attempt = 1) {
  const res = await fetch(url, { redirect: "follow" });
  const ctype = res.headers.get("content-type") || "";
  if (!res.ok || !res.body || ctype.startsWith("text/html")) {
    if (attempt < 3) {
      await new Promise((r) => setTimeout(r, 400 * attempt));
      return download(url, dest, attempt + 1);
    }
    throw new Error(`HTTP ${res.status}`);
  }
  await mkdir(path.dirname(dest), { recursive: true });
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest));
}

const pointers = (await Promise.all(SRC_DIRS.map(walk))).flat();
let fetched = 0;
let cached = 0;
let failed = 0;

await Promise.all(
  pointers.map(async (file) => {
    let meta;
    try {
      meta = JSON.parse(await readFile(file, "utf8"));
    } catch {
      return;
    }
    const url = meta?.url;
    if (typeof url !== "string" || !url.startsWith("/__l5e/")) return;
    // /__l5e/assets-v1/<id>/<filename>  ->  public/media/<id>/<filename>
    const rel = url.split("/").slice(3).join("/");
    const dest = path.join(OUT_DIR, rel);
    if (await exists(dest)) {
      cached++;
      return;
    }
    // Try every known source: explicit origin, the local dev server (which
    // serves the same asset paths), then the hosted origin.
    const origins = [REMOTE_BASE, ASSET_HOST]
      .filter((o, i, a) => o && a.indexOf(o) === i);
    let lastErr;
    for (const origin of origins) {
      try {
        await download(origin + url, dest);
        fetched++;
        return;
      } catch (err) {
        lastErr = err;
      }
    }
    failed++;
    console.warn(`[assets] could not vendor ${rel}: ${lastErr?.message} (runtime fallback will be used)`);
  }),
);

console.log(`[assets] ${pointers.length} pointers · ${fetched} downloaded · ${cached} cached · ${failed} failed`);

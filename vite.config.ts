import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import legacy from "@vitejs/plugin-legacy";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
    // Universal-compatibility build. Ships a modern ES bundle for up-to-date
    // browsers AND an ES5 + polyfilled fallback bundle for anything old —
    // Android 4.x WebView, IE 11, ancient Chrome/Firefox on school laptops,
    // low-RAM devices whose browsers never auto-update. The right bundle is
    // chosen automatically via <script type="module"> vs. <script nomodule>.
    legacy({
      targets: [
        "defaults",
        "not IE 11",
        "Chrome >= 49",
        "Firefox >= 52",
        "Safari >= 10",
        "Android >= 5",
        "iOS >= 10",
      ],
      modernPolyfills: true,
      renderLegacyChunks: true,
      polyfills: [
        "es.promise",
        "es.symbol",
        "es.array.iterator",
        "es.object.assign",
        "es.string.includes",
        "es.array.includes",
        "es.array.find",
        "es.array.flat",
        "es.array.flat-map",
        "es.object.entries",
        "es.object.values",
        "es.object.from-entries",
        "es.string.pad-start",
        "es.string.pad-end",
        "web.url",
        "web.url-search-params",
      ],
    }),
    // Offline-capable PWA. Registration is guarded by src/pwa/registerSW.ts —
    // this plugin only emits the SW file. Dev SW is disabled to keep Lovable
    // preview safe; injectRegister:null means our wrapper is the only registrar.
    VitePWA({
      strategies: "generateSW",
      registerType: "autoUpdate",
      injectRegister: null,
      filename: "sw.js",
      manifest: false, // we ship public/manifest.webmanifest by hand
      devOptions: { enabled: false },
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,webp,woff2}"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [
          /^\/~oauth/,
          /^\/api\//,
          /^\/functions\//,
        ],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        // Activate fixes immediately after download so installed Android and
        // desktop PWAs do not remain pinned to an older cached app version.
        skipWaiting: true,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        runtimeCaching: [
          {
            // HTML navigations — always try network first so new deploys are
            // seen immediately; fall back to cache when offline / slow.
            urlPattern: ({ request }) => request.mode === "navigate",
            handler: "NetworkFirst",
            options: {
              cacheName: "html-navigations",
              networkTimeoutSeconds: 3,
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 7 },
            },
          },
          {
            // Google Fonts stylesheets
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: "StaleWhileRevalidate",
            options: { cacheName: "google-fonts-stylesheets" },
          },
          {
            // Google Fonts webfont files
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts-webfonts",
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // CDN images (Lovable asset host + published origin)
            urlPattern: ({ url }) =>
              /\/(assets-v1|assets|arrango-|apple-touch-|favicon)/.test(url.pathname) &&
              /\.(png|jpe?g|webp|svg|gif|ico)$/i.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "images",
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Supabase / Lovable Cloud read APIs — network first, short fallback
            urlPattern: /\/(rest|functions|storage)\/v1\/.*/i,
            handler: "NetworkFirst",
            options: {
              cacheName: "api",
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 5 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "@tanstack/react-query", "@tanstack/query-core"],
  },
  build: {
    target: "es2018",
    cssTarget: ["chrome61", "firefox60", "safari11"],
    minify: "esbuild",
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ["react", "react-dom", "react-router-dom", "@tanstack/react-query"],
          ui: ["@radix-ui/react-accordion", "@radix-ui/react-alert-dialog", "@radix-ui/react-avatar", "@radix-ui/react-checkbox", "@radix-ui/react-dialog", "@radix-ui/react-dropdown-menu", "@radix-ui/react-label", "@radix-ui/react-popover", "@radix-ui/react-select", "@radix-ui/react-tabs", "@radix-ui/react-toast", "@radix-ui/react-tooltip"],
          charts: ["recharts"],
          utils: ["date-fns", "lucide-react", "zod", "clsx", "tailwind-merge"],
        },
      },
    },
    sourcemap: false,
    reportCompressedSize: false,
  },
}));

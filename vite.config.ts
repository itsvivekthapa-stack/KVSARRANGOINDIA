import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import legacy from "@vitejs/plugin-legacy";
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
        "not IE 11", // full IE11 is unusable with React 18 runtime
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
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "@tanstack/react-query", "@tanstack/query-core"],
  },
  build: {
    // Smaller, safer minification that works cleanly with the legacy
    // plugin's Babel output and doesn't inline modern syntax that would
    // then need re-transpiling.
    target: "es2018",
    cssTarget: ["chrome61", "firefox60", "safari11"],
    minify: "terser",
    terserOptions: {
      compress: {
        passes: 2,
        drop_debugger: true,
      },
    },
  },
}));

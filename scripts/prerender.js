import fs from "node:fs";
import path from "node:path";

async function main() {
  console.log("Generating static index.html for Firebase Hosting deployment...");

  const serverPath = path.resolve(".output/server/index.mjs");
  if (!fs.existsSync(serverPath)) {
    console.error("Server bundle not found at .output/server/index.mjs");
    process.exit(1);
  }

  const server = await import(serverPath);
  const req = new Request("http://localhost/");
  const env = {
    ASSETS: {
      fetch: () => new Response(null, { status: 404 }),
    },
  };
  const ctx = {
    waitUntil: () => {},
  };

  const res = await server.default.fetch(req, env, ctx);
  if (res.status !== 200) {
    throw new Error(`Server returned status ${res.status}`);
  }

  let html = await res.text();

  // Ensure title and meta tags are pristine
  if (!html.includes("<title>")) {
    html = html.replace("<head>", "<head><title>SHUTDOWN PAGE FOR ARRANGO | KVS Arrango</title>");
  }

  const outPublic = path.resolve(".output/public");
  fs.mkdirSync(outPublic, { recursive: true });

  const indexPath = path.join(outPublic, "index.html");
  fs.writeFileSync(indexPath, html, "utf-8");
  console.log(`Successfully wrote ${html.length} bytes to ${indexPath}`);

  // Also write 404.html and 200.html for fallback SPA routing
  fs.writeFileSync(path.join(outPublic, "200.html"), html, "utf-8");
  fs.writeFileSync(path.join(outPublic, "404.html"), html, "utf-8");

  // Mirror to dist/ for platforms expecting dist
  const distDir = path.resolve("dist");
  fs.mkdirSync(distDir, { recursive: true });
  fs.cpSync(outPublic, distDir, { recursive: true });
  console.log("Successfully mirrored public output to dist/");
}

main().catch((err) => {
  console.error("Prerender error:", err);
  process.exit(1);
});

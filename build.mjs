/*
 * Home Hub — build
 * Run with:  npm run build      (or: node build.mjs)
 *
 * Bundles src/main.jsx (the app + React) with esbuild into ONE self-contained
 * index.html at the project root. No CDN, no in-browser compiling: the page
 * opens instantly and works offline (weather and AI still need internet).
 */
import { build } from "esbuild";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = dirname(fileURLToPath(import.meta.url));
const version = readFileSync(join(root, "src/core/version.js"), "utf8").match(/APP_VERSION = "([^"]+)"/)[1];

const result = await build({
  entryPoints: [join(root, "src/main.jsx")],
  bundle: true,
  write: false,
  format: "iife",
  minify: true,
  target: ["chrome100", "safari15", "firefox100"],
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "none",
  logLevel: "warning",
});
// The Poppins font, built into the page so it looks right with no internet (SIL Open Font Licence: assets/fonts/).
const fontFaces = [400, 500, 600].map((w) => {
  const b64 = readFileSync(join(root, "assets/fonts", `poppins-latin-${w}-normal.woff2`)).toString("base64");
  return `@font-face { font-family: 'Poppins'; font-style: normal; font-weight: ${w}; font-display: swap; src: url(data:font/woff2;base64,${b64}) format('woff2'); }`;
}).join("\n");
// The iPhone home-screen icon, built into the page (1.38.0). The iPhone fetches a linked icon without the family's
// sign-in, so Cloudflare Access turned it away and the iPhone made its own icon from a screenshot instead.
const touchIcon = readFileSync(join(root, "assets/apple-touch-icon.png")).toString("base64");
// Keep the inline <script> from being closed early by any string inside the bundle.
const js = result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");

const html = `<!DOCTYPE html>
<html lang="en-AU">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="theme-color" content="#EAF3FC" />
<title>Home Hub v${version}</title>
<link rel="manifest" href="manifest.webmanifest" crossorigin="use-credentials" />
<link rel="apple-touch-icon" sizes="180x180" href="data:image/png;base64,${touchIcon}" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-title" content="Home Hub" />
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='0.9em' font-size='90'>🏠</text></svg>" />
<style>
${fontFaces}
  html, body { margin: 0; padding: 0; background: #EAF3FC; }
  #boot { font-family: system-ui, sans-serif; color: #5F6B7E; padding: 40px; font-size: 15px; }
</style>
</head>
<body>
<div id="root"><div id="boot">Starting Home Hub…</div></div>
<script>
${js}
</script>
</body>
</html>
`;
writeFileSync(join(root, "index.html"), html);
// Same page for the online version (served by the Cloudflare Worker from public/).
mkdirSync(join(root, "public"), { recursive: true });
writeFileSync(join(root, "public", "index.html"), html);
// Online only: the alert worker, the app manifest and home-screen icons (assets/ → public/).
for (const f of ["sw.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "privacy.html"]) {
  copyFileSync(join(root, "assets", f), join(root, "public", f));
}
console.log(`Built index.html (v${version}, ${(html.length / 1024).toFixed(0)} KB)`);

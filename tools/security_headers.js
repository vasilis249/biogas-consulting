#!/usr/bin/env node
// Content-Security-Policy + Subresource Integrity for a single-file page (GitHub Pages sends no
// headers, so both live in the HTML):
//   • every <script src="…"> that is a local file gets integrity="sha384-…"
//   • every inline <script> gets its sha256 in script-src — nothing else may run: no injected
//     <script>, no onclick="…", no javascript: URLs, no eval
//   • the CSP <meta> right after <meta charset> is (re)written
//
//   node tools/security_headers.js            rewrite index.html
//   node tools/security_headers.js --check    fail if index.html is out of date (CI / tests)
// demo/build.js calls apply() for the demo page.
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");

const b64 = (alg, data) => crypto.createHash(alg).update(data).digest("base64");
const META_RE = /<meta http-equiv="Content-Security-Policy" content="[^"]*">\n?/;

// connect: hosts the page talks to (the Supabase project); img: extra image sources
function policy({ scriptHashes, connect = [], img = [] }) {
  return [
    "default-src 'none'",
    `script-src 'self' ${scriptHashes.map(h => `'sha256-${h}'`).join(" ")}`,
    "style-src 'self' 'unsafe-inline'",                // style="…" attributes; CSS cannot run script
    `img-src 'self' data: blob: ${img.join(" ")}`.trim(),
    "font-src 'self'",
    `connect-src 'self' ${connect.join(" ")}`.trim(),
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");
}

function apply(html, { baseDir, connect, img }) {
  // SRI for local scripts
  html = html.replace(/<script src="([^"]+)"( integrity="[^"]*")?( crossorigin="[^"]*")?><\/script>/g, (m, src) => {
    if (/^https?:/i.test(src)) throw new Error(`security headers: external script ${src} — vendor it under lib/vendor/`);
    const file = path.join(baseDir, src);
    return `<script src="${src}" integrity="sha384-${b64("sha384", fs.readFileSync(file))}"></script>`;
  });
  // hashes of inline scripts, exactly as the browser sees them (text between the tags)
  const scriptHashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => b64("sha256", m[1]));
  if (/\son[a-z]+="/i.test(html.replace(/<script>[\s\S]*?<\/script>/g, "")))
    throw new Error("security headers: inline event handler (onclick=\"…\") in the markup — the CSP blocks it; use addEventListener / data-go");
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy({ scriptHashes, connect, img })}">\n`;
  html = html.replace(META_RE, "");
  if (!html.includes('<meta charset="utf-8">\n')) throw new Error('security headers: <meta charset="utf-8"> not found');
  return html.replace('<meta charset="utf-8">\n', `<meta charset="utf-8">\n${meta}`);
}

// the production page: its Supabase project comes from the built-in config
function applyIndex(html, baseDir) {
  const url = (html.match(/const HARDCODED_URL = "([^"]*)";/) || [])[1];
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url || "")) throw new Error("security headers: HARDCODED_URL is not a Supabase project URL");
  const host = url.replace(/^https:\/\//, "");
  return apply(html, { baseDir, connect: [`https://${host}`, `wss://${host}`], img: [`https://${host}`] });
}

module.exports = { apply, applyIndex, policy };

if (require.main === module) {
  const root = path.join(__dirname, ".."), file = path.join(root, "index.html");
  const cur = fs.readFileSync(file, "utf8"), next = applyIndex(cur, root);
  if (process.argv.includes("--check")) {
    if (cur !== next) { console.error("✘ index.html: CSP / SRI hashes out of date — run: node tools/security_headers.js"); process.exit(1); }
    console.log("✔ index.html: CSP and SRI hashes up to date");
  } else {
    fs.writeFileSync(file, next);
    console.log(cur === next ? "index.html: already up to date" : "index.html: CSP and SRI hashes updated");
  }
}

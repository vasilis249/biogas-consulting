#!/usr/bin/env node
// Builds demo/index.html = the real app (../index.html) wired to the in-memory
// mock Supabase client (demo/mock.js). No backend, no keys.
//   node demo/build.js
"use strict";
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
let html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const mock = fs.readFileSync(path.join(__dirname, "mock.js"), "utf8");
const red3 = fs.readFileSync(path.join(root, "lib", "red3.js"), "utf8");

function replaceOnce(from, to, what) {
  const n = typeof from === "string" ? html.split(from).length - 1 : (html.match(from) ? 1 : 0);   // regex: first match
  if (n !== 1) throw new Error(`demo build: expected exactly one ${what}, found ${n}`);
  html = html.replace(from, to);
}
// the real supabase-js is replaced by the mock (xlsx stays: Excel export works in the demo)
replaceOnce(/<script src="lib\/vendor\/supabase-js-[^"]+"[^>]*><\/script>\n?/, "", "supabase-js <script>");
// the vendored xlsx stays in lib/vendor/: point at it from wherever this page is written
// (demo/index.html → ../lib/vendor/…, also for DEMO_OUT builds elsewhere)
const xlsxSrc = () => path.relative(path.dirname(outFile), path.join(root, "lib", "vendor")).split(path.sep).join("/");
// lib/red3.js is a sibling of index.html in the repo but not of demo/index.html,
// so inline it (the file stays the single source of truth for the unit tests).
replaceOnce(/<script src="lib\/red3\.js"[^>]*><\/script>/, `<script>\n${red3}\n</script>`, "red3 <script>");
replaceOnce(/const HARDCODED_URL = "[^"]*";/, 'const HARDCODED_URL = "demo://local";', "HARDCODED_URL");
replaceOnce(/const HARDCODED_KEY = "[^"]*";/, 'const HARDCODED_KEY = "demo-anon-key";', "HARDCODED_KEY");
replaceOnce(/<title>[^<]*<\/title>/, "<title>BioGas — DEMO</title>", "<title>");
replaceOnce("<body>", `<body>
<div style="position:fixed;bottom:12px;right:12px;z-index:90;background:#b5663f;color:#fff;font:700 12px/1 -apple-system,Segoe UI,Roboto,sans-serif;padding:7px 11px;border-radius:999px;box-shadow:0 4px 14px rgba(0,0,0,.18)" title="Δεδομένα επίδειξης στη μνήμη — επαναφορά με refresh">DEMO · δεδομένα επίδειξης</div>`, "<body>");
// global emergency-card templates: parsed from db/seed.sql so the demo shows exactly what a fresh install seeds
const seed = fs.readFileSync(path.join(root, "db", "seed.sql"), "utf8");
const cardsSql = seed.slice(seed.indexOf("insert into public.emergency_cards"));
const cards = [...cardsSql.matchAll(/\(null, '([a-z_]+)', '((?:[^']|'')*)',\s*E'((?:[^']|'')*)', (\d+)\)/g)]
  .map(m => ({ scenario: m[1], title: m[2].replace(/''/g, "'"), steps: m[3].replace(/''/g, "'").replace(/\\n/g, "\n"), sort_order: Number(m[4]) }));
if (cards.length !== 8) throw new Error(`demo build: expected 8 emergency cards in db/seed.sql, found ${cards.length}`);
const mockWithCards = mock.replace("/*__EMERGENCY_CARDS__*/[]", JSON.stringify(cards));
if (mockWithCards === mock) throw new Error("demo build: emergency-card placeholder not found in mock.js");
// Optional: a plant's real daily report (JSON from tools/import_daily_report.py) replaces the synthetic
// data. Such a build contains private operating data: it is written to DEMO_OUT (default
// demo/private/index.html, git-ignored), never to the committed demo/index.html.
let mockFinal = mockWithCards, outFile = path.join(__dirname, "index.html");
if (process.env.DEMO_DATA) {
  const real = fs.readFileSync(process.env.DEMO_DATA, "utf8");
  JSON.parse(real);                                                     // fail early on a broken file
  mockFinal = mockWithCards.replace("/*__REAL_DATA__*/null", () => real);
  if (mockFinal === mockWithCards) throw new Error("demo build: real-data placeholder not found in mock.js");
  outFile = process.env.DEMO_OUT || path.join(__dirname, "private", "index.html");
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
}
replaceOnce(/<script src="lib\/vendor\/(xlsx-[^"]+)"[^>]*><\/script>/, `<script src="${xlsxSrc()}/$1"></script>`, "xlsx <script>");
const idx = html.lastIndexOf("<script>");          // the app script is the last one
if (idx < 0) throw new Error("demo build: app <script> not found");
html = html.slice(0, idx) + "<script>\n" + mockFinal + "\n</script>\n" + html.slice(idx);

// CSP + SRI for this page: its own inline scripts (mock, red3, app); no network at all
html = require(path.join(root, "tools", "security_headers.js")).apply(html, { baseDir: path.dirname(outFile), connect: [], img: [] });
fs.writeFileSync(outFile, html);
console.log(`${path.relative(root, outFile)} built (${(html.length / 1024).toFixed(0)} KB)${process.env.DEMO_DATA ? " — REAL DATA, do not publish" : ""}`);

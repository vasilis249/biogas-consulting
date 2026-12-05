// The real app page (index.html, production config) without a backend: served over http like
// GitHub Pages, every request to the Supabase project is intercepted.
//   node tests/e2e/login_page.mjs
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import path from "node:path";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const html = readFileSync(path.join(root, "index.html"), "utf8");
const PROJECT = html.match(/const HARDCODED_URL = "([^"]+)";/)[1];
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8" };
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/framer.html") { res.writeHead(200, { "content-type": TYPES[".html"] }); return res.end('<!doctype html><title>evil</title><iframe src="/index.html" width="800" height="600"></iframe>'); }
  const f = path.join(root, path.normalize(decodeURIComponent(u.pathname)).replace(/^([/\\])+/, ""));
  if (!f.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(f); res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); res.end(b); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}`, APP = BASE + "/index.html";

const browser = await chromium.launch();
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("  ✔", name); } catch (e) { failed++; console.log("  ✘", name, "\n   ", e.message); } };
try {
  const page = await browser.newPage();
  const violations = [], errors = [];
  page.on("console", m => { if (/Content Security Policy|integrity/i.test(m.text())) violations.push(m.text()); });
  page.on("pageerror", e => errors.push(e.message));
  let tokenBody = null, mode = "down";
  await page.route(u => u.href.startsWith(PROJECT), async r => {
    if (r.request().url().includes("/auth/v1/token")) tokenBody = r.request().postDataJSON();
    if (mode === "down") return r.abort();
    return r.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: "invalid_grant", error_description: "Invalid login credentials", code: "invalid_credentials", msg: "Invalid login credentials" }) });
  });
  await page.goto(APP);
  await page.waitForSelector("#login:not(.hidden)", { timeout: 15000 });

  await check("no Supabase settings screen or button — the project is built in", async () => {
    assert.equal(await page.$("#setup"), null); assert.equal(await page.$("#li-reconf"), null);
    assert.equal(await page.$("#su-url"), null);
  });
  await check("the real supabase-js and xlsx run under the CSP, with SRI, no violation", async () => {
    assert.equal(await page.evaluate(() => typeof window.supabase?.createClient), "function");
    assert.equal(await page.evaluate(() => typeof window.XLSX), "object");
    assert.deepEqual(violations, []); assert.deepEqual(errors, []);
  });
  await check("unreachable Supabase → plain-language message instead of «Failed to fetch»", async () => {
    await page.fill("#li-email", "x@example.com"); await page.fill("#li-pass", "secret123"); await page.click("#li-submit");
    await page.waitForFunction(() => /Δεν υπάρχει σύνδεση με το Supabase/.test(document.querySelector("#login-msg").textContent), null, { timeout: 15000 });
  });
  await check("a username signs in as <name>@users.biogas.invalid; wrong password → plain message", async () => {
    mode = "reject"; tokenBody = null;
    await page.fill("#li-email", "Plant1"); await page.fill("#li-pass", "wrong-pass-1"); await page.click("#li-submit");
    await page.waitForFunction(() => /Λάθος στοιχεία σύνδεσης/.test(document.querySelector("#login-msg").textContent), null, { timeout: 15000 });
    assert.equal(tokenBody && tokenBody.email, "plant1@users.biogas.invalid");
    assert.deepEqual(violations, []);
  });
  await check("settings saved by older versions are removed", async () => {
    await page.evaluate(() => { localStorage.setItem("lp-url", "https://evil.example"); localStorage.setItem("lp-key", "x"); });
    await page.reload(); await page.waitForSelector("#login:not(.hidden)");
    assert.equal(await page.evaluate(() => localStorage.getItem("lp-url")), null);
  });
  await check("an expired e-mail link shows a plain message and the hash is cleaned", async () => {
    await page.goto("about:blank"); await page.goto(APP + "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired");
    await page.waitForFunction(() => /έχει λήξει/.test(document.querySelector("#login-msg").textContent), null, { timeout: 15000 });
    assert.equal(await page.evaluate(() => location.hash), "");
  });
  await check("inside someone else's frame the page stays hidden and breaks out to the top window", async () => {
    const p2 = await browser.newPage();
    await p2.route(u => u.href.startsWith(PROJECT), r => r.abort());
    await p2.goto(BASE + "/framer.html");
    await p2.waitForURL(APP, { timeout: 10000 });          // the top window now shows the app itself
    await p2.close();
  });
} finally { await browser.close(); server.close(); }
if (failed) { console.log(`${failed} LOGIN PAGE CHECK(S) FAILED`); process.exit(1); }
console.log("ALL LOGIN PAGE CHECKS PASSED");

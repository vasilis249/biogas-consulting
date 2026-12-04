// First-run setup form of the real app (index.html, no backend configured):
// dashboard links are turned into the API URL and secret keys are refused.
//   node tests/e2e/setup_form.mjs
import { chromium } from "playwright";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { existsSync, readFileSync, writeFileSync, mkdtempSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// The page loads supabase-js from the CDN. Where the CDN is unreachable (sandboxes), point
// SUPABASE_JS_FILE at a local copy of the same version's dist/umd/supabase.js (npm pack @supabase/supabase-js@2.45.4).
const localLib = process.env.SUPABASE_JS_FILE && existsSync(process.env.SUPABASE_JS_FILE) ? readFileSync(process.env.SUPABASE_JS_FILE) : null;
// The setup form only shows when no project is built in: test a copy with the hardcoded config blanked.
const work = mkdtempSync(path.join(tmpdir(), "setup-form-"));
writeFileSync(path.join(work, "index.html"), readFileSync(path.join(root, "index.html"), "utf8")
  .replace(/const HARDCODED_URL = "[^"]*";/, 'const HARDCODED_URL = "";').replace(/const HARDCODED_KEY = "[^"]*";/, 'const HARDCODED_KEY = "";'));
symlinkSync(path.join(root, "lib"), path.join(work, "lib"));
const browser = await chromium.launch();
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("  ✔", name); } catch (e) { failed++; console.log("  ✘", name, "\n   ", e.message); } };
try {
  const page = await browser.newPage();
  await page.route(/^https?:\/\//, r => {                  // only the CDN; every Supabase call fails like an unreachable server
    const u = r.request().url();
    if (localLib && u.includes("/supabase-js@")) return r.fulfill({ body: localLib, contentType: "application/javascript" });
    return u.includes("cdn.jsdelivr.net") ? r.continue() : r.abort();
  });
  await page.goto(pathToFileURL(path.join(work, "index.html")).href);
  await page.waitForSelector("#setup:not(.hidden)", { timeout: 15000 });
  const hasLib = await page.evaluate(() => !!window.supabase);
  const ref = "abcdefghij0123456789";
  const jwt = role => ["e30", Buffer.from(JSON.stringify({ role })).toString("base64url"), "sig"].join(".");
  const save = async (url, key) => {
    await page.fill("#su-url", url); await page.fill("#su-key", key); await page.click("#su-save");
    return { url: await page.inputValue("#su-url"), msg: await page.textContent("#setup-msg"), stored: await page.evaluate(() => localStorage.getItem("lp-url")) };
  };

  await check("service_role JWT is refused and not stored", async () => {
    const r = await save(`https://${ref}.supabase.co`, jwt("service_role"));
    assert.match(r.msg, /μυστικό κλειδί/); assert.equal(r.stored, null);
  });
  await check("sb_secret_ key is refused", async () => {
    const r = await save(`https://${ref}.supabase.co`, "sb_secret_xxxxxxxx");
    assert.match(r.msg, /μυστικό κλειδί/); assert.equal(r.stored, null);
  });
  await check("a non-https value is refused", async () => {
    const r = await save("my project", jwt("anon"));
    assert.match(r.msg, /https:\/\/xxxx\.supabase\.co/); assert.equal(r.stored, null);
  });
  await check("dashboard link becomes the API URL and is saved with the anon key", async () => {
    const r = await save(`https://supabase.com/dashboard/project/${ref}/settings/api`, jwt("anon"));
    assert.equal(r.url, `https://${ref}.supabase.co`); assert.equal(r.stored, `https://${ref}.supabase.co`);
  });
  if (!hasLib) console.log("  - skipped 3 login checks: supabase-js not loaded (set SUPABASE_JS_FILE)");
  else {
    await check("unreachable Supabase → plain-language message instead of «Failed to fetch»", async () => {
      await page.waitForSelector("#login:not(.hidden)", { timeout: 15000 });
      await page.fill("#li-email", "x@example.com"); await page.fill("#li-pass", "secret123"); await page.click("#li-submit");
      await page.waitForFunction(() => /Δεν υπάρχει σύνδεση με το Supabase/.test(document.querySelector("#login-msg").textContent), null, { timeout: 15000 });
    });
    await check("a dashboard link saved by an older version is repaired on load", async () => {
      await page.evaluate(r => localStorage.setItem("lp-url", `https://supabase.com/dashboard/project/${r}`), ref);
      await page.reload(); await page.waitForSelector("#login:not(.hidden)", { timeout: 15000 });
      await page.click("#li-reconf");
      assert.equal(await page.inputValue("#su-url"), `https://${ref}.supabase.co`);
    });
    await check("an expired e-mail link shows a plain message and the hash is cleaned", async () => {
      await page.goto("about:blank"); await page.goto(pathToFileURL(path.join(work, "index.html")).href + "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired");
      await page.waitForFunction(() => /έχει λήξει/.test(document.querySelector("#login-msg").textContent), null, { timeout: 15000 });
      assert.equal(await page.evaluate(() => location.hash), "");
    });
  }
  await check("bare project ref is accepted", async () => {
    await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector("#setup:not(.hidden)");
    const r = await save(ref.toUpperCase(), "sb_publishable_xxxxxxxx");
    assert.equal(r.stored, `https://${ref}.supabase.co`);
  });
} finally { await browser.close(); rmSync(work, { recursive: true, force: true }); }
console.log(failed ? `${failed} SETUP CHECK(S) FAILED` : "ALL SETUP FORM CHECKS PASSED");
process.exit(failed ? 1 : 0);

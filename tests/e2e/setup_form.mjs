// First-run setup form of the real app (index.html, no backend configured):
// dashboard links are turned into the API URL and secret keys are refused.
//   node tests/e2e/setup_form.mjs
import { chromium } from "playwright";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const browser = await chromium.launch();
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("  ✔", name); } catch (e) { failed++; console.log("  ✘", name, "\n   ", e.message); } };
try {
  const page = await browser.newPage();
  await page.route(/^https?:\/\//, r => r.request().url().includes("cdn.jsdelivr.net") ? r.continue() : r.abort());
  await page.goto(pathToFileURL(path.join(root, "index.html")).href);
  await page.waitForSelector("#setup:not(.hidden)", { timeout: 15000 });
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
  await check("bare project ref is accepted", async () => {
    await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector("#setup:not(.hidden)");
    const r = await save(ref.toUpperCase(), "sb_publishable_xxxxxxxx");
    assert.equal(r.stored, `https://${ref}.supabase.co`);
  });
} finally { await browser.close(); }
console.log(failed ? `${failed} SETUP CHECK(S) FAILED` : "ALL SETUP FORM CHECKS PASSED");
process.exit(failed ? 1 : 0);

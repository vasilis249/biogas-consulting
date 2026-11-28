// The demo can load a plant's own daily report (tools/import_daily_report.py → JSON) instead of the
// synthetic data. Uses a small FAKE fixture — real plant data never enters the repository.
//   node --test tests/demo_real_data.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const out = path.join(mkdtempSync(path.join(tmpdir(), "biogas-real-")), "index.html");
execFileSync("node", ["demo/build.js"], { cwd: root, env: { ...process.env, DEMO_DATA: "tests/fixtures/daily_report_sample.json", DEMO_OUT: out } });

test("real-data build replaces the synthetic data and computes the derived quantities", async () => {
  assert.ok(readFileSync(out, "utf8").includes("Δοκιμαστική Μονάδα (fixture)"));
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto("file://" + out);
  await page.waitForTimeout(1200);
  const s = await page.evaluate(() => { const D = window.__BIOGAS_DEMO_DB__;
    const p = D.production.find(r => r.log_date === "2026-11-25");
    return { units: D.units.length, samples: D.samples.length, digestate: D.digestate.length, prod: D.production.length, feed: D.feeding.length,
      tomato: D.feedstocks.find(f => f.id === "fs-r-tomato"), p, kwhTh: D.production.filter(r => r.kwh_th != null).length,
      vol: D.units[0].digester_m3, unitNotes: D.units[0].notes }; });
  const fd = await page.evaluate(async () => (await sb.from("feeding_daily").select("*").eq("feed_date", "2026-11-27")).data[0]);
  s.olr = fd.olr; s.hrt = fd.hrt;
  assert.equal(s.units, 1);
  assert.equal(s.vol, 8000, "total volume of the 3 digesters");
  assert.match(s.unitNotes, /Χ1 3\.000 m³, Χ2 3\.000 m³, Χ3 2\.000 m³/);
  const vs = 100 * 0.08 * 0.80 + 30 * 0.33 * 0.95;             // cow + maize silage, registry TS/VS
  assert.ok(Math.abs(s.olr - vs * 1000 / 8000) < 0.01, `OLR on total volume (${s.olr})`);
  assert.ok(Math.abs(s.hrt - 8000 / 130) < 0.1, `HRT on total volume (${s.hrt})`);
  assert.equal(s.samples + s.digestate, 0, "synthetic lab / digestate wiped");
  assert.equal(s.prod, 8);
  assert.equal(s.feed, 19);
  assert.match(s.tomato.notes, /να επιβεβαιωθούν/, "unmapped substrate added with indicative values, flagged");
  assert.equal(s.p.kwh_el, 16000);
  assert.equal(s.p.biogas_m3, Math.round(16000 / (0.40 * 9.97 * 0.51)), "biogas derived from electricity (η_el 40%)");
  assert.match(s.p.notes, /Στάση μηχανής/);
  assert.match(s.p.notes, /Ιχνοστοιχεία 20 kg/);
  assert.equal(s.kwhTh, 0, "no thermal data invented");
  await page.evaluate(() => go("opsreport"));
  await page.waitForTimeout(800);
  const th = await page.$$eval(".stat", t => (t.find(x => x.querySelector(".k").textContent === "Θερμική ενέργεια") || {}).textContent);
  assert.match(th, /—/, "unmetered heat shows «—», not 0");
  assert.deepEqual(errors, []);
  await browser.close();
});

test("the committed demo keeps the synthetic data", () => {
  const html = readFileSync(path.join(root, "demo/index.html"), "utf8");
  assert.ok(!html.includes("Δοκιμαστική Μονάδα (fixture)"));
  assert.ok(html.includes("/*__REAL_DATA__*/null"));
});

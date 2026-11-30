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
  try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto("file://" + out);
  await page.waitForTimeout(1200);
  const s = await page.evaluate(() => { const D = window.__BIOGAS_DEMO_DB__;
    const p = D.production.find(r => r.log_date === "2026-11-25");
    return { units: D.units.length, samples: D.samples.length, digestate: D.digestate.length, prod: D.production.length, feed: D.feeding.length,
      tomato: D.feedstocks.find(f => f.id === "fs-r-tomato"), p, kwhTh: D.production.filter(r => r.kwh_th != null).length,
      vol: D.units[0].digester_m3, unitNotes: D.units[0].notes, dg: D.units[0].digesters, eta: D.units[0].eta_el,
      maize: D.feedstocks.find(f => f.id === "fs-p-corn_silage"), globalMaize: D.feedstocks.find(f => f.id === "fs-maize"),
      feedMaize: (D.feeding.find(f => f.feed_date === "2026-11-20" && f.mass_t === 30) || {}).feedstock_id }; });
  const fd = await page.evaluate(async () => (await sb.from("feeding_daily").select("*").eq("feed_date", "2026-11-27")).data[0]);
  s.olr = fd.olr; s.hrt = fd.hrt;
  assert.equal(s.units, 1);
  assert.equal(s.vol, 8000, "total volume of the 3 digesters");
  assert.deepEqual(s.dg.map(d => d.volume_m3), [3000, 3000, 2000], "the 3 digesters are kept as a list (plant view)");
  assert.match(s.unitNotes, /Χ1 3\.000 m³, Χ2 3\.000 m³, Χ3 2\.000 m³/);
  const vs = 100 * 0.08 * 0.80 + 30 * 0.35 * 0.94;             // cow (catalogue) + maize silage (plant values)
  assert.ok(Math.abs(s.olr - vs * 1000 / 8000) < 0.01, `OLR on total volume (${s.olr})`);
  assert.ok(Math.abs(s.hrt - 8000 / 130) < 0.1, `HRT on total volume (${s.hrt})`);
  assert.equal(s.samples + s.digestate, 0, "synthetic lab / digestate wiped");
  assert.equal(s.prod, 8);
  assert.equal(s.feed, 19);
  assert.equal(s.tomato.tenant_id !== null, true, "substrate missing from the catalogue added as the plant's own");
  assert.match(s.tomato.notes, /Τιμές της μονάδας/, "…and its values come from the plant's own data when given");
  assert.equal(s.p.kwh_el, 16000);
  assert.equal(s.p.biogas_m3, Math.round(16000 / (0.42 * 9.97 * 0.51)), "biogas derived from electricity with the plant's η_el 42%");
  assert.equal(s.eta, 0.42);
  // plant's own substrate data: a plant copy of the global maize entry, the own tomato entry updated
  assert.equal(s.maize.tenant_id !== null && s.maize.ts_pct === 35 && s.maize.vs_pct === 94 && s.maize.bmp === 370, true);
  assert.equal(s.maize.price_eur_t, Math.round(0.45 * 0.35 * 0.94 * 370 * 100) / 100, "€/m³ CH₄ → €/t");
  assert.equal(s.globalMaize.ts_pct, 33, "global catalogue untouched");
  assert.equal(s.tomato.ts_pct, 7);
  assert.equal(s.feedMaize, "fs-p-corn_silage", "feeding points at the plant's own entry");
  assert.match(s.p.notes, /Στάση μηχανής/);
  assert.match(s.p.notes, /Ιχνοστοιχεία 20 kg/);
  assert.equal(s.kwhTh, 0, "no thermal data invented");
  await page.evaluate(() => go("opsreport"));
  await page.waitForTimeout(800);
  const th = await page.$$eval(".stat", t => (t.find(x => x.querySelector(".k").textContent === "Θερμική ενέργεια") || {}).textContent);
  assert.match(th, /—/, "unmetered heat shows «—», not 0");
  assert.deepEqual(errors, []);
  } finally { await browser.close(); }      // a failed assertion must not leave the browser (and the test) hanging
});

test("the committed demo keeps the synthetic data", () => {
  const html = readFileSync(path.join(root, "demo/index.html"), "utf8");
  assert.ok(!html.includes("Δοκιμαστική Μονάδα (fixture)"));
  assert.ok(html.includes("/*__REAL_DATA__*/null"));
});

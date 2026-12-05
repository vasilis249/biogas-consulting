// End-to-end smoke test of the BioGas demo (demo/index.html, mock backend).
//   node demo/build.js && node tests/e2e/demo_smoke.mjs        (needs: npm i -D playwright)
//   SHOTS=/some/dir node tests/e2e/demo_smoke.mjs                 → also writes screenshots
import { chromium } from "playwright";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// served over http like GitHub Pages (Subresource Integrity cannot be checked on file:// pages)
import http from "node:http";
import { readFile } from "node:fs/promises";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json" };
const server = http.createServer(async (req, res) => {
  const p = path.normalize(decodeURIComponent(new globalThis.URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
  const f = path.join(root, p);
  if (!f.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(f); res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); res.end(b); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const URL = `http://127.0.0.1:${server.address().port}/demo/index.html`;
const SHOTS = process.env.SHOTS;
const fails = [];
const check = (cond, msg) => { console.log(`${cond ? "  ✔" : "  ✘"} ${msg}`); if (!cond) fails.push(msg); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1320, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
const errors = [];
page.on("pageerror", e => errors.push(e.message));
const dialogs = [];
let dismissNext = false;                                  // set to answer the next confirm() with «Άκυρο»
page.on("dialog", d => { dialogs.push(d.message()); if (dismissNext) { dismissNext = false; return d.dismiss(); } return d.accept(); });
const shot = async name => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + ".png") }); };
const db = (fn, ...args) => page.evaluate(fn, ...args);
const go = async view => { await page.click(`.nav-item[data-view="${view}"]`); await sleep(700); };
const openAlerts = () => db(() => window.__BIOGAS_DEMO_DB__.alerts.filter(a => !a.resolved_at));
const badge = () => page.$eval("#alert-badge", b => b.classList.contains("hidden") ? 0 : Number(b.textContent));

await page.goto(URL, { waitUntil: "load" });
await sleep(1200);

console.log("Security: CSP blocks injected script; libraries pass SRI");
{
  const r = await page.evaluate(async () => {
    const v = []; document.addEventListener("securitypolicyviolation", e => v.push(e.violatedDirective));
    const d = document.createElement("div"); d.innerHTML = '<img src="data:," onerror="window.__pwned=1">'; document.body.append(d);
    const sc = document.createElement("script"); sc.textContent = "window.__pwned2=1"; document.body.append(sc);
    setTimeout("window.__pwned3=1", 0);                          // string → eval: needs 'unsafe-eval'
    await new Promise(res => setTimeout(res, 300)); d.remove(); sc.remove();
    return { p1: window.__pwned, p2: window.__pwned2, p3: window.__pwned3, v, xlsx: typeof XLSX, framed: !!document.getElementById("anti-frame") };
  });
  check(!r.p1 && !r.p2 && !r.p3 && r.v.length >= 3, `injected onerror / <script> / eval do not run (violations: ${r.v.join(", ")})`);
  check(r.xlsx === "object" && !r.framed, "vendored xlsx loaded with SRI; anti-framing guard lifted in the top window");
}
console.log("Σήμερα (dashboard)");
const dashTiles = await page.$$eval(".stat", s => s.map(x => [x.querySelector(".k").textContent, x.querySelector(".v").textContent]));
const activeTile = dashTiles.find(t => t[0] === "Ενεργοί συναγερμοί");
check(activeTile && Number(activeTile[1]) === (await openAlerts()).length, `alarm tile matches open alarms (${activeTile && activeTile[1]})`);
check(!dashTiles.some(t => /δειγμάτων|Δείγματα τον μήνα/.test(t[0])), "lab sample-count tiles removed");
check(/MWh/.test((dashTiles.find(t => t[0] === "Ηλ. ενέργεια χθες") || [])[1] || ""), "yesterday's MWh on top");
check((await page.$$("#dash-units .uc")).length === 2, "one card per digester");
const card = u => `#dash-units .uc[data-unit="${u}"]`;
check(/Κανονικά/.test(await page.textContent(`${card("un1")} .light`)) && /Κρίσιμο/.test(await page.textContent(`${card("un2")} .light`)),
  "traffic light per digester (Χ1 normal, Χ2 critical) with a text label");
const acid = await page.$eval(`${card("un2")} .uc-issues`, e => { const d = [...e.querySelectorAll("details")].find(x => /οξίνιση/.test(x.textContent));
  return d ? d.querySelectorAll("li").length : 0; });
check(acid >= 5, `Χ2 acidification signals grouped into one diagnosis (${acid} ενδείξεις)`);
check((await page.$$(`${card("un2")} svg.spark`)).length >= 6, "8-week sparklines per digester");
check(/↑/.test(await page.textContent(`${card("un2")} tr[data-code="fos_tac"]`)), "FOS/TAC shows a rising-trend arrow");
check(/kg N\/ha/.test(await page.textContent("#dash-plant")), "plant-wide alarms (digestate N) listed separately");
check((await badge()) > 0, `nav badge shows unacknowledged alarms (${await badge()})`);
await shot("1-dashboard");

console.log("Feeding planner");
await go("feeding");
check((await page.$$("#pl-lines tbody tr")).length > 0, "planner pre-loaded with the latest feeding");
check(/Βάση: τροφοδοσία/.test(await page.textContent("#pl-basis")), "basis note shown");
await page.selectOption("#pl-recipe", "rc2");
await sleep(400);
check(await page.$eval("#pl-unit", s => s.value) === "un2", "loading a recipe switches to its digester");
const tile = async k => page.$$eval(".stat", (s, k) => { const t = s.find(x => x.querySelector(".k").textContent === k);
  return t ? { v: t.querySelector(".v").textContent, c: t.querySelector(".v").style.color } : null; }, k);
const olrNormal = await tile("OLR (kg VS/m³·d)");
check(olrNormal && Math.abs(Number(olrNormal.v) - 3.94) < 0.2, `recipe OLR ≈ 3.9 (${olrNormal && olrNormal.v})`);
await shot("2-feeding-recipe");
const maizeIdx = await page.$$eval("#pl-lines .pl-fs", s => s.findIndex(x => x.value === "fs-maize"));
await page.fill(`#pl-lines .pl-mass[data-i="${maizeIdx}"]`, "40");
await sleep(300);
const olrHigh = await tile("OLR (kg VS/m³·d)");
check(Number(olrHigh.v) > 5 && olrHigh.c.includes("--high"), `overloaded mix → OLR ${olrHigh.v} shown in red`);
check(/Υψηλό οργανικό φορτίο/.test(await page.textContent("#pl-warn")), "planner explains the overload risk");
await shot("3-feeding-overload");
const today = await page.$eval("#pl-date", d => d.value);
await page.click("#pl-commit");
await sleep(600);
let olrAlarm = (await openAlerts()).find(a => a.metric === "OLR" && a.unit_id === "un2");
check(olrAlarm && olrAlarm.severity === "critical", "recording it escalates the OLR alarm to critical (server-side rule)");
check(olrAlarm && !olrAlarm.emailed_at && !olrAlarm.acknowledged_at, "escalation resets e-mail / acknowledgement state");
check((await page.$$("#fl-body tbody tr")).length > 0, "feeding log refreshed");
await page.fill(`#pl-lines .pl-mass[data-i="${maizeIdx}"]`, "25");
await sleep(200);
await page.click("#pl-commit");
// the second commit prompts a replace-confirm; wait for the mock to reflect it rather than guessing a delay
let fedToday = 0;
for (let i = 0; i < 20; i++) {
  const m = await db(t => { const r = window.__BIOGAS_DEMO_DB__.feeding.filter(f => f.unit_id === "un2" && f.feed_date === t);
    return { n: r.length, maize: (r.find(x => x.feedstock_id === "fs-maize") || {}).mass_t }; }, today);
  fedToday = m.n;
  if (m.n === 5 && m.maize === 25) break;
  await sleep(150);
}
check(fedToday === 5, `re-recording the same day replaces it (5 rows, got ${fedToday})`);
olrAlarm = (await openAlerts()).find(a => a.metric === "OLR" && a.unit_id === "un2");
check(!olrAlarm, "back to OLR 3.9 → OLR alarm resolved automatically");

console.log("Feedstocks");
await go("feedstocks");
check((await page.$$("#fs-body tbody tr")).length >= 14, "registry lists global + own feedstocks");
await page.click('#fs-body [data-copy="fs-maize"]');
await sleep(300);
check(/m³ CH₄ \/ t/.test(await page.textContent("#fs-yield")), "live methane-yield preview in the form");
await page.fill("#fs-ts", "35");
await page.click(".modal .foot .btn.primary");
await sleep(600);
const own = await db(() => window.__BIOGAS_DEMO_DB__.feedstocks.filter(f => f.tenant_id && f.name === "Ενσίρωμα αραβοσίτου").length);
check(own === 1, "«Προσαρμογή» creates the tenant's own version");
await shot("4-feedstocks");

console.log("Digestate");
await go("digestate");
check((await page.$$("#dg-ytd tbody tr")).length === 3, "yearly nitrogen balance per recipient");
const digBefore = await db(() => window.__BIOGAS_DEMO_DB__.digestate.length);
await page.click("#dg-new");
await sleep(500);
check((await page.inputValue("#dgf-n")) !== "", "nutrients pre-filled from the latest digestate analysis");
await page.fill("#dgf-mass", "40");
await page.fill("#dgf-rec", "Αγρόκτημα Νικολάου");
await page.fill("#dgf-area", "25");
await page.click(".modal .foot .btn.primary");
await sleep(600);
check((await db(() => window.__BIOGAS_DEMO_DB__.digestate.length)) === digBefore + 1, "digestate movement recorded");
await shot("5-digestate");

console.log("Mass & energy balance");
await go("massbalance");
await sleep(300);
const mbTile = async k => page.$$eval(".stat", (s, k) => { const t = s.find(x => x.querySelector(".k").textContent === k);
  return t ? t.querySelector(".v").textContent : null; }, k);
// previous full month: complete feeding / production / weekly digestate transfers
const prevMonth = await page.evaluate(() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); });
await page.fill("#mb-month", prevMonth);
await page.dispatchEvent("#mb-month", "change");
await sleep(700);
const closure = parseFloat(await mbTile("Κλείσιμο ισοζυγίου"));
check(closure > 85 && closure < 110, `mass balance closes for ${prevMonth} (${closure}%)`);
const eta = parseFloat(await mbTile("η ηλεκτρ. ΣΗΘ"));
check(Math.abs(eta - 40) < 1.5, `CHP electrical efficiency from metered data ≈ 40% (${eta}%)`);
const vsr = parseFloat(await mbTile("Απομάκρυνση VS"));
check(vsr > 30 && vsr < 85, `VS removal (Van Kleeck) computed (${vsr}%)`);
check(!!(await page.$("#mb-flow svg")), "mass-flow diagram rendered");
check((await page.$$("#mb-feed tbody tr")).length >= 5, "inputs broken down by feedstock");
await page.selectOption("#mb-unit", "un1");
await sleep(600);
const u1 = parseFloat(await mbTile("Απομάκρυνση VS"));
check(u1 > vsr, `healthy Χωνευτής 1 removes more VS than the plant average (${u1}% > ${vsr}%)`);
await shot("5b-mass-balance");

console.log("Sustainability (RED III)");
await go("red3");
await sleep(300);
const r3Tile = async k => page.$$eval(".stat", (s, k) => { const t = s.find(x => x.querySelector(".k").textContent === k);
  return t ? t.querySelector(".v").textContent : null; }, k);
const r3Saving = async () => { const v = (await r3Tile("Μείωση GHG (τμήμα)")) || (await r3Tile("Μείωση GHG")); return v ? parseFloat(v) : null; };
await page.selectOption("#r3-unit", "un2");                   // commissioned 2024 → 80% threshold
await sleep(700);
check((await r3Tile("Όριο 29(10)")) === "80%", `2024 plant → Article 29(10) threshold 80% (${await r3Tile("Όριο 29(10)")})`);
check(/άρθρο 29\(10\)\(d\)/.test(await page.textContent("#r3-thr")), "threshold rule cites the commissioning-date clause");
check((await page.$$("#r3-mix tbody tr")).length >= 3, "feedstock mix broken down by RED III class");
check(/maize whole plant/.test(await page.textContent("#r3-mix")), "maize class carries its Annex VI default emission value");
const savOpen = await r3Saving();
check(savOpen > 0 && savOpen < 100, `default-method GHG saving computed for the supported mix (${savOpen}%)`);
check(/Απαιτείται πραγματικός υπολογισμός/.test(await page.textContent("#r3-verdict")), "non-default feedstocks flag an actual-calculation requirement");
await shot("8-red3");
await page.selectOption("#r3-dgst", "close");                // gas-tight storage ⇒ higher saving
await sleep(600);
const savClose = await r3Saving();
check(savClose > savOpen, `gas-tight digestate raises the saving (${savOpen}% → ${savClose}%)`);
check((await page.$$("#r3-scen tbody tr")).length === 2, "scenario grid compares open vs close storage");
await page.selectOption("#r3-unit", "un1");                   // pre-2021 small plant → 80% not in force yet
await sleep(700);
check((await r3Tile("Όριο 29(10)")) === "—" && /Δεν ισχύει ακόμη/.test(await page.textContent("#r3-thr")),
  "pre-2021 plant: 80% threshold not yet in force (Article 29(10)(h))");

console.log("Alarms");
await go("alerts");
const before = await badge();
check((await page.$$eval("#al-body thead th", h => h.map(x => x.textContent))).includes("Από"), "alarm list shows «since when» (created_at)");
const ackId = await page.$eval("[data-ack]", b => b.dataset.ack);
await page.click("[data-ack]");
await sleep(300);
await page.fill("#ack-c", "Ενημερώθηκε ο μηχανικός — νέο FOS/TAC αύριο");
await page.click(".modal .foot .btn.primary");
await sleep(600);
check((await badge()) === before - 1, `acknowledging decrements the badge (${before} → ${await badge()})`);
const acked = await db(id => window.__BIOGAS_DEMO_DB__.alerts.find(a => a.id === id), ackId);
check(acked.ack_comment === "Ενημερώθηκε ο μηχανικός — νέο FOS/TAC αύριο" && !!acked.acknowledged_by, "acknowledgement stores who and the comment");
check(/Ενημερώθηκε ο μηχανικός/.test(await page.textContent("#al-body")), "comment shown in the alarm list");
await page.click('[data-af="all"]');
await sleep(500);
check(/Επιλύθηκε/.test(await page.textContent("#al-body")), "history shows resolved alarms");
check((await page.$$("#al-recips tbody tr")).length === 3, "e-mail recipients listed");
await page.click('[data-af="open"]');
await sleep(400);
await shot("6-alerts");

console.log("Operator review — P1 fixes");
const waitFor = async (fn, ms = 3000) => { for (let t = 0; t < ms; t += 100) { if (await fn()) return true; await sleep(100); } return false; };
// (1) planner: switching digester loads THAT digester's latest ration
await go("feeding");
const latestIds = unit => db(u => { const F = window.__BIOGAS_DEMO_DB__.feeding.filter(f => f.unit_id === u);
  const last = F.map(f => f.feed_date).sort().pop(); return F.filter(f => f.feed_date === last).map(f => f.feedstock_id).sort().join(","); }, unit);
const planIds = () => page.$$eval("#pl-lines .pl-fs", s => s.map(x => x.value).sort().join(","));
await page.selectOption("#pl-unit", "un1");
await waitFor(async () => (await planIds()) === (await latestIds("un1")));
check((await planIds()) === (await latestIds("un1")), "switching to Χωνευτής 1 loads its own latest ration");
check(/Χωνευτής 1/.test(await page.textContent("#pl-basis")), "basis note names the selected digester");
const olr1 = (await tile("OLR (kg VS/m³·d)")).v;
await page.selectOption("#pl-unit", "un2");
await waitFor(async () => (await planIds()) === (await latestIds("un2")));
check((await planIds()) === (await latestIds("un2")), "switching back to Χωνευτής 2 replaces the lines (no carry-over)");
check((await tile("OLR (kg VS/m³·d)")).v !== olr1, `OLR recomputed for the selected digester (${olr1} → ${(await tile("OLR (kg VS/m³·d)")).v})`);

// (2)(3) production form: limits, flare hours, one log per digester/day, default = yesterday
await go("production");
check((await page.$$eval("#pr-body thead th", h => h.map(x => x.textContent))).includes("Ώρες πυρσού"), "production table shows flare hours");
const yesterday = await page.evaluate(() => daysAgoDate(1));
const prodRows = (u, d) => db(({ u, d }) => window.__BIOGAS_DEMO_DB__.production.filter(r => r.unit_id === u && r.log_date === d), { u, d });
const prodCount = () => db(() => window.__BIOGAS_DEMO_DB__.production.length);
const nProd = await prodCount();
await page.click("#pr-new");
await sleep(300);
check((await page.inputValue("#prf-date")) === yesterday, `new log defaults to yesterday (${yesterday})`);
await page.selectOption("#prf-u", "un1");
await page.fill("#prf-ch4", "531"); await page.fill("#prf-h", "31"); await page.fill("#prf-gas", "-500"); await page.fill("#prf-el", "1080000");
await page.click(".modal .foot .btn.primary");
await sleep(300);
const prodErr = await page.textContent("#prf-msg");
check(/CH₄ 531/.test(prodErr) && /Ώρες ΣΗΘ 31/.test(prodErr) && /αρνητικό/.test(prodErr) && /μέγιστο δυνατό της ΣΗΘ/.test(prodErr),
  "typos rejected with a reason each (CH₄ 531 %, 31 h, −500 m³, 1.08 GWh on a 500 kW CHP)");
check((await prodCount()) === nProd && !!(await page.$(".modal")), "nothing saved, form stays open for correction");
await page.fill("#prf-ch4", "52.8"); await page.fill("#prf-h", "21"); await page.fill("#prf-gas", "9800"); await page.fill("#prf-el", "10200");
await page.fill("#prf-flare", "2.5");
dialogs.length = 0;
dismissNext = true;                                        // «Άκυρο» on the replace prompt → nothing changes
await page.click(".modal .foot .btn.primary");
await sleep(400);
check(dialogs.some(m => /Υπάρχει ήδη εγγραφή/.test(m) && /Αντικατάσταση/.test(m)), "existing day → «replace?» prompt");
check((await prodRows("un1", yesterday))[0].flare_hours !== 2.5, "declining the prompt keeps the existing log");
await page.click(".modal .foot .btn.primary");               // accept this time
await waitFor(async () => !(await page.$(".modal")));
const rowsY = await prodRows("un1", yesterday);
check(rowsY.length === 1 && rowsY[0].flare_hours === 2.5 && rowsY[0].ch4_pct === 52.8, "accepting replaces it — still one log, flare hours stored");
check((await prodCount()) === nProd, `no duplicate production rows (${await prodCount()} = ${nProd})`);
const dbDup = await page.evaluate(async d => (await sb.from("production").insert({ tenant_id: state.tenantId, unit_id: "un1", log_date: d })).error, yesterday);
check(dbDup && dbDup.code === "23505", "backend rejects a second log for the same digester/day (unique key)");
const dbChk = await page.evaluate(async () => (await sb.from("production").insert({ tenant_id: state.tenantId, unit_id: "un1", log_date: "2020-01-01", ch4_pct: 531 })).error);
check(dbChk && dbChk.code === "23514", "backend rejects CH₄ 531 % (check constraint)");

// (4) dates follow the plant's clock, not UTC (night shift at 00:30 Athens time)
{
  const ctx = await browser.newContext({ timezoneId: "Europe/Athens" });
  const p2 = await ctx.newPage();
  await p2.goto(URL, { waitUntil: "load" });
  await sleep(800);
  const r = await p2.evaluate(() => { const t = new Date("2026-11-24T22:30:00Z"); return { local: localDate(t), utc: t.toISOString().slice(0, 10) }; });
  check(r.local === "2026-11-25" && r.utc === "2026-11-24", `00:30 Athens → ${r.local} (UTC would give ${r.utc})`);
  await ctx.close();
}

// (5) digestate: warn BEFORE exceeding 170 kg N/ha
await go("digestate");
const nDig = await db(() => window.__BIOGAS_DEMO_DB__.digestate.length);
await page.click("#dg-new");
await sleep(500);
await page.selectOption("#dgf-dest", "field");
await page.fill("#dgf-rec", "Συνεταιρισμός Λάρισας — Τεμ. 4");
await page.fill("#dgf-mass", "200");
await sleep(200);
const ytdHint = await page.textContent("#dgf-ytd");
check(/Υπέρβαση ορίου/.test(ytdHint) && /του ορίου 170/.test(ytdHint), `form shows the year total incl. this application (${(ytdHint.match(/= ([\d.]+ kg N\/ha)/) || [])[1]})`);
dialogs.length = 0;
dismissNext = true;
await page.click(".modal .foot .btn.primary");
await sleep(400);
check(dialogs.some(m => /kg N\/ha/.test(m) && /Αποθήκευση παρόλα αυτά/.test(m)), "saving over the limit asks for confirmation");
check((await db(() => window.__BIOGAS_DEMO_DB__.digestate.length)) === nDig, "declining keeps the application unsaved");
dialogs.length = 0;
await page.fill("#dgf-rec", "Παπαδόπουλος Γ. — Αγροτεμάχιο 12");
await page.fill("#dgf-mass", "5");
await sleep(150);
check(!/Υπέρβαση/.test(await page.textContent("#dgf-ytd")), "a field within the limit shows no excess warning");
await page.click(".modal .foot .btn.primary");
await waitFor(async () => !(await page.$(".modal")));
check(dialogs.length === 0 && (await db(() => window.__BIOGAS_DEMO_DB__.digestate.length)) === nDig + 1, "within the limit → saved without a prompt");

// (6) operators cannot change digesters or alarm limits (mirrors RLS of 0010)
await page.evaluate(() => { state.profile = { ...state.profile, role: "operator", is_platform_admin: false }; });
await go("units");
check(!(await page.$("#btn-new-unit")) && !(await page.$("#units-body [data-del]")) && !(await page.$("#units-body [data-edit]")), "operator: no create/edit/delete on digesters");
await go("params");
check(!(await page.$("#btn-new-param")) && !(await page.$("#params-body [data-copy]")), "operator: alarm limits are read-only");
await go("production");
check(!!(await page.$("#pr-new")), "operator still records production");
await page.evaluate(() => { state.profile = { ...state.profile, role: "admin", is_platform_admin: true }; });
await go("units");
check(!!(await page.$("#units-body [data-del]")), "admin keeps digester management");

// (7) an invisible toast never swallows taps
check((await page.$eval("#toast", t => getComputedStyle(t).pointerEvents)) === "none", "toast has pointer-events:none");
await shot("9-production-form");

console.log("Wave A — trends, state-aware planner, daily readings");
const allAlerts = () => db(() => window.__BIOGAS_DEMO_DB__.alerts);
{
  const A = await allAlerts();
  const trend = A.find(a => a.unit_id === "un2" && a.metric === "FOS/TAC (τάση)");
  const abs = A.find(a => a.unit_id === "un2" && a.metric === "FOS/TAC");
  check(!!trend && !trend.resolved_at, "FOS/TAC trend alarm open on Χ2");
  check(trend && abs && trend.created_at < abs.created_at,
    `trend alarm came before the absolute one (${trend && trend.created_at.slice(0, 10)} < ${abs && abs.created_at.slice(0, 10)})`);
  check(A.some(a => a.unit_id === "un2" && a.metric === "CH₄ % (τάση)" && !a.resolved_at), "falling-CH₄ (3 days) alarm on Χ2");
  check(!A.some(a => a.unit_id === "un1" && a.metric === "Ώρες ΣΗΘ"), "planned CHP maintenance on Χ1 raised no availability alarm");
}
await go("feeding");
await page.selectOption("#pl-unit", "un2");
await waitFor(async () => /Ασταθής/.test(await page.textContent("#pl-state")));
check(/Ασταθής/.test(await page.textContent("#pl-state")) && /FOS\/TAC/.test(await page.textContent("#pl-state")), "planner shows Χ2 is unstable next to OLR/HRT");
await waitFor(async () => (await page.$$("#pl-lines .pl-mass")).length > 0);
for (const el of await page.$$("#pl-lines .pl-mass")) { const v = Number(await el.inputValue()); await el.fill(String(Math.round(v * 0.6 * 10) / 10)); }
await sleep(300);
const planInfo = (await page.$("#pl-info")) ? await page.textContent("#pl-info") : "";
check(/σωστή κίνηση/.test(planInfo) && !/σταδιακή/.test(await page.textContent("#pl-warn")), "cutting an unstable digester is endorsed, not warned against");
check(/εύπεπτα/.test(planInfo), "planner suggests cutting the fast-acidifying substrates first");
await page.fill("#pl-note", "Κόψιμο 40% λόγω FOS/TAC 0,55");
await page.click("#pl-commit");
await waitFor(async () => (await db(() => window.__BIOGAS_DEMO_DB__.feeding_notes.filter(n => n.unit_id === "un2").length)) >= 3);
const today2 = await page.$eval("#pl-date", d => d.value);
check(await db(t => (window.__BIOGAS_DEMO_DB__.feeding_notes.find(n => n.unit_id === "un2" && n.feed_date === t) || {}).note === "Κόψιμο 40% λόγω FOS/TAC 0,55", today2),
  "the reason for the change is stored with the feeding day");
await waitFor(async () => /Κόψιμο 40%/.test(await page.textContent("#fl-body")));
check(/📝 Κόψιμο 40%/.test(await page.textContent("#fl-body")), "feeding log shows the note");

await go("production");
check((await page.$$eval("#pr-body thead th", h => h.map(x => x.textContent))).includes("°C"), "production table shows the daily temperature");
const todayD = await page.evaluate(() => localDate());
await page.click("#pr-new"); await sleep(300);
await page.fill("#prf-date", todayD); await page.selectOption("#prf-u", "un2");
await page.fill("#prf-ch4", "49"); await page.fill("#prf-h", "23"); await page.fill("#prf-temp", "38");
await page.click(".modal .foot .btn.primary");
await waitFor(async () => !(await page.$(".modal")));
const tAl = (await openAlerts()).find(a => a.unit_id === "un2" && a.metric === "Θερμοκρασία χωνευτή");
check(tAl && tAl.severity === "critical" && /έλεγχος θέρμανσης/.test(tAl.message), `−2 °C in a day → critical heating alarm (${tAl && tAl.message.slice(0, 60)}…)`);
await page.click("#pr-new"); await sleep(300);
await page.fill("#prf-date", todayD); await page.selectOption("#prf-u", "un1");
await page.fill("#prf-h", "12"); await page.check("#prf-planned");
await page.click(".modal .foot .btn.primary");
await waitFor(async () => !(await page.$(".modal")));
check(!(await openAlerts()).some(a => a.unit_id === "un1" && a.metric === "Ώρες ΣΗΘ"), "12 h with «προγραμματισμένη στάση» → no CHP alarm");
check(/🔧/.test(await page.textContent("#pr-body")), "planned stop marked in the production list");

await go("params");
check(/\+0,05 σε 14 ημ\./.test(await page.textContent("#params-body")), "FOS/TAC trend rule visible in Parameters");
await shot("10-today");

console.log("Wave B — shift, incidents, emergency, maintenance");
await go("dashboard");
check(/Φίλτρο ενεργού άνθρακα \(αποθείωση\): οφείλεται/.test(await page.textContent(`${card("un2")}`)), "Σήμερα: overdue CHP service shown on Χ2");
check(/📌 Εκκρεμότητες/.test(await page.textContent(`${card("un2")}`)), "Σήμερα: open shift items shown per digester");

await go("shift");
await waitFor(async () => /Αυτόματη σύνοψη/.test(await page.textContent("#sh-summary")));
await page.selectOption("#sh-shift", "morning");
await page.fill("#sh-date", await page.evaluate(() => daysAgoDate(1)));
await page.dispatchEvent("#sh-date", "change");
await waitFor(async () => /Τροφοδοσία|Συναγερμός|Παραγωγή/.test(await page.textContent("#sh-summary")));
check(/Τροφοδοσία|Συναγερμός|Παραγωγή/.test(await page.textContent("#sh-summary")), "automatic shift summary lists what happened in that shift");
await page.click("#sh-addsum");
await page.fill("#sh-body", (await page.inputValue("#sh-body")) + "\nΠαραδίδω: Χ2 υπό παρακολούθηση.");
const nLog = await db(() => window.__BIOGAS_DEMO_DB__.shift_log.length);
await page.click("#sh-save");
await waitFor(async () => (await db(() => window.__BIOGAS_DEMO_DB__.shift_log.length)) === nLog + 1);
const lastLog = await db(() => window.__BIOGAS_DEMO_DB__.shift_log.slice(-1)[0]);
check(lastLog.shift === "morning" && /Σύνοψη/.test(lastLog.body) && /Παραδίδω/.test(lastLog.body), "hand-over saved with the summary and the note");
await page.fill("#tk-title", "Έλεγχος στάθμης δεξαμενής χωνεύματος");
await page.click("#tk-add");
await waitFor(async () => /στάθμης δεξαμενής/.test(await page.textContent("#sh-tasks")));
check((await page.$$("#sh-tasks li")).length === 3, "open items carry over (2 from earlier shifts + 1 new)");
await page.click('#sh-tasks li:first-child [data-done]');
await waitFor(async () => (await page.$$("#sh-tasks li")).length === 2);
check((await db(() => window.__BIOGAS_DEMO_DB__.shift_tasks.filter(t => t.done_at).length)) === 1, "«✓ Έγινε» closes an item");

await go("incidents");
check(/Trip ΣΗΘ/.test(await page.textContent("#inc-body")) && /1 h 15/.test(await page.textContent("#inc-body")), "past incident listed with its duration");
await page.click("#inc-new"); await sleep(300);
await page.selectOption("#if-kind", "gas_leak"); await page.selectOption("#if-sev", "emergency"); await page.selectOption("#if-unit", "un2");
await page.fill("#if-title", "Μυρωδιά αερίου στο αντλιοστάσιο Χ2");
await page.click(".modal .foot .btn.primary");
await waitFor(async () => !(await page.$(".modal")));
let incAl = (await openAlerts()).find(a => a.kind === "incident");
check(incAl && incAl.severity === "critical" && /ΕΚΤΑΚΤΗ ΑΝΑΓΚΗ ΣΕ ΕΞΕΛΙΞΗ/.test(incAl.message), "emergency incident in progress → critical alarm for everyone");
await page.click('#inc-body tbody tr:first-child [data-iedit]'); await sleep(300);
await page.click("#if-now"); await page.fill("#if-act", "Απομόνωση, έλεγχος με ανιχνευτή, σφίξιμο φλάντζας.");
await page.click(".modal .foot .btn.primary");
await waitFor(async () => !(await page.$(".modal")));
check(!(await openAlerts()).some(a => a.kind === "incident"), "closing the incident resolves its alarm");
const [popup] = await Promise.all([page.waitForEvent("popup"), page.click('#inc-body tbody tr:first-child [data-irep]')]);
await popup.waitForLoadState();
check(/Αναφορά συμβάντος/.test(await popup.textContent("body")) && /σφίξιμο φλάντζας/.test(await popup.textContent("body")), "printable incident report (PDF via print)");
await popup.close();

await go("emergency");
check((await page.$$("#em-cards details")).length === 8, "8 emergency cards (from db/seed.sql)");
check(!!(await page.$('#em-contacts a[href="tel:112"]')) && !!(await page.$('#em-contacts a[href="tel:199"]')), "one-tap call buttons (tel:)");
const firstCall = await page.$eval("#em-contacts .contact:first-child .call", e => e.textContent);
check(/112/.test(firstCall), "emergency numbers listed first");
await page.click('#em-cards details[data-scenario="gas_leak"] summary');
check(/ATEX/.test(await page.textContent('#em-cards details[data-scenario="gas_leak"]')), "card opens with its steps");
await page.click('#em-cards details[data-scenario="gas_leak"] [data-card]'); await sleep(300);
await page.fill("#cf-steps", "Βήμα της μονάδας 1\nΒήμα της μονάδας 2");
await page.click(".modal .foot .btn.primary");
await waitFor(async () => /της μονάδας/.test(await page.textContent('#em-cards details[data-scenario="gas_leak"]')));
check((await db(() => window.__BIOGAS_DEMO_DB__.emergency_cards.filter(c => c.scenario === "gas_leak").length)) === 2, "«Προσαρμογή» keeps the template and adds the plant's own card");

await go("maintenance");
check(/Οφείλεται/.test(await page.textContent("#mt-body")) && /ΟΚ/.test(await page.textContent("#mt-body")), "service status by running hours (due / ok)");
check(/υπέρβαση/.test(await page.textContent("#mt-body")), "overdue shows hours over the interval");
check(await page.evaluate(() => [maintState({ hours_left: 9, interval_hours: 1000 }), maintState({ hours_left: 500, interval_hours: 1000 }), maintState({ hours_left: -1, interval_hours: 1000 })].join()) === "warn,ok,crit",
  "«σύντομα» = last 10 % of the interval (min 50 h)");
await page.click('#mt-body [data-mdone="mp4"]'); await sleep(300);
await page.fill("#sf-notes", "Αλλαγή ενεργού άνθρακα 2 m³");
await page.click(".modal .foot .btn.primary");
await waitFor(async () => (await db(() => window.__BIOGAS_DEMO_DB__.maintenance_log.length)) === 2);
check(await db(() => window.__BIOGAS_DEMO_DB__.maintenance_plans.find(p => p.id === "mp4").last_done_on) === await page.evaluate(() => localDate()),
  "logging the service resets its hour counter");
await page.evaluate(() => { state.profile = { ...state.profile, role: "operator", is_platform_admin: false }; });
await go("emergency");
check(!(await page.$("#ct-new")) && !(await page.$("#em-cards [data-card]")), "operator: contacts & cards read-only");
await go("maintenance");
check(!(await page.$("#mt-new")) && !!(await page.$("#mt-body [data-mdone]")), "operator logs services but cannot change plans");
await page.evaluate(() => { state.profile = { ...state.profile, role: "admin", is_platform_admin: true }; });
await shot("11-emergency");

console.log("Wave D — menu, terminology, lab entry, operations report");
const groups = await page.$$eval("#sidebar .nav-group", g => g.map(x => x.textContent.trim()));
check(groups.join("|") === "Βάρδια|Ανάλυση / σύμβουλος|Διαχείριση", `menu grouped for the shift (${groups.join(" · ")})`);
const shiftItems = await page.$$eval("#sidebar .nav-item[data-view]", n => n.slice(0, 10).map(x => x.dataset.view));
check(shiftItems[0] === "dashboard" && shiftItems.includes("emergency") && !shiftItems.includes("red3") && !shiftItems.includes("massbalance"),
  "consultant pages (RED III, balance) moved out of the shift group");
check(/Συναγερμοί/.test(await page.textContent('.nav-item[data-view="alerts"]')) && /Χωνευτές/.test(await page.textContent('.nav-item[data-view="units"]')), "operator terminology (Συναγερμοί, Χωνευτές)");
await go("bulk");
const nParams = () => page.$$eval("#b-grid input[data-pid]", i => i.length);
await page.selectOption("#b-kind", "digester"); await sleep(150);
check((await nParams()) === 7, `digester sample → 7 parameters (${await nParams()})`);
await page.selectOption("#b-kind", "biogas"); await sleep(150);
check((await nParams()) === 4, `gas sample → 4 parameters (${await nParams()})`);
check(!(await page.$$eval("#b-kind option", o => o.map(x => x.value))).some(v => ["leaf", "soil", "fruit", "reservoir"].includes(v)), "agronomy sample types removed");
const past = await page.evaluate(() => daysAgoDate(3));
await page.fill("#b-date", past);
await page.fill('#b-grid input[data-pid="p-h2s"]', "280");
await page.click("#b-save");
await waitFor(async () => (await db(() => window.__BIOGAS_DEMO_DB__.analyses.filter(a => a.parameter_id === "p-h2s" && a.value === 280).length)) === 1);
const mAt = await db(() => window.__BIOGAS_DEMO_DB__.analyses.find(a => a.parameter_id === "p-h2s" && a.value === 280).measured_at);
check(await page.evaluate(([m, d]) => localDate(new Date(m)) === d, [mAt, past]), `a late entry is dated on the sample day, not today (${mAt.slice(0, 10)})`);
await go("opsreport");
await waitFor(async () => !!(await page.$("#or-units tbody tr")));
const opsMonth = await page.inputValue("#or-month");
const sumKwh = await db(m => window.__BIOGAS_DEMO_DB__.production.filter(r => String(r.log_date).startsWith(m)).reduce((s, r) => s + (Number(r.kwh_el) || 0), 0), opsMonth);
const opsMwh = parseFloat((await page.$$eval(".stat", s => (s.find(x => x.querySelector(".k").textContent === "Ηλεκτρική ενέργεια") || {}).textContent || ""))
  .replace(/[^\d.,]/g, "").replace(",", "."));
check(Math.abs(opsMwh - sumKwh / 1000) < 0.06, `operations report: MWh = Σ daily logs (${opsMwh} vs ${(sumKwh / 1000).toFixed(1)})`);
check((await page.$$("#or-units tbody tr")).length === 2 && /Ώρες πυρσού/.test(await page.textContent("#or-body")), "per-digester table with CHP & flare hours");
{ // every incident that started in the report month is listed (seed incidents are relative to today, so compare with the data)
  const titles = await db(m => window.__BIOGAS_DEMO_DB__.incidents.filter(i => String(i.started_at).slice(0, 7) === m).map(i => i.title), opsMonth);
  const orText = await page.textContent("#or-body");
  check(titles.length > 0 && titles.every(t => orText.includes(t)), `incidents of the month included (${titles.length})`);
}

console.log("UI — plant view & digesters");
await go("dashboard");
await waitFor(async () => !!(await page.$("#dash-scene svg.plant-scene")));
check((await page.$$("#dash-scene a.tank")).length === 2, "3D plant view draws one tank per digester");
check(/Κρίσιμο/.test(await page.$eval("#dash-scene svg desc", d => d.textContent)), "scene states are text too, not colour only");
check((await page.$$("#sidebar .nav-item .ic svg")).length >= 20, "menu uses consistent line icons (no emoji)");
await page.click('#dash-scene a.tank[href="#uc-un2"]', { force: true });   // the dome «breathes», so it is never «stable»
await sleep(300);
check(await page.evaluate(() => location.hash) === "#uc-un2", "clicking a digester opens its card");
await go("units");
await page.click('#units-body [data-edit="un1"]'); await sleep(300);
await page.click("#u-dg-add"); await page.fill("#u-dg .dg-row:last-child .dg-name", "Χ1-Α"); await page.fill("#u-dg .dg-row:last-child .dg-vol", "1500");
await page.click("#u-dg-add"); await page.fill("#u-dg .dg-row:last-child .dg-name", "Χ1-Β"); await page.fill("#u-dg .dg-row:last-child .dg-vol", "1000");
check((await page.inputValue("#u-vol")) === "2500" && await page.$eval("#u-vol", e => e.readOnly), "digester list fills the total volume");
await page.click(".modal .foot .btn.primary");
await waitFor(async () => !(await page.$(".modal")));
const un1 = await db(() => window.__BIOGAS_DEMO_DB__.units.find(u => u.id === "un1"));
check(un1.digesters.length === 2 && un1.digester_m3 === 2500, "plant saved with its 2 digesters (total 2.500 m³)");
await go("dashboard");
await waitFor(async () => (await page.$$("#dash-scene a.tank")).length === 3);
check((await page.$$("#dash-scene a.tank")).length === 3, "the view now shows 3 tanks (2 + 1)");

console.log("Time charts — every log on a time axis");
const tc = sel => page.$eval(sel, e => ({ marks: e.querySelectorAll(".tc-col, .tc-plot path[stroke], .tc-plot circle, .tc-mark").length,
  legend: [...e.querySelectorAll(".tc-key")].map(k => k.textContent), empty: (e.querySelector(".tc-plot .empty") || {}).textContent || "",
  label: (e.querySelector(".tc-plot svg") || { getAttribute: () => "" }).getAttribute("aria-label") || "" }));
const tipText = () => page.$eval(".tc-tip", t => t.classList.contains("hidden") ? "" : t.textContent);
const count = t => db(t => window.__BIOGAS_DEMO_DB__[t].length, t);
const views = { feeding: "#fl-chart", production: "#pr-chart", bulk: "#lab-chart", digestate: "#dg-chart", alerts: "#al-chart",
  shift: "#sh-chart", incidents: "#inc-chart", maintenance: "#mt-chart" };
for (const [v, sel] of Object.entries(views)) {
  await go(v); await waitFor(async () => (await page.$(`${sel} .tc-plot svg, ${sel} .tc-plot .empty`)) !== null, 4000);
  const c = await tc(sel);
  check(c.marks > 0 && !c.empty, `${v}: time chart drawn (${c.marks} marks)`);
}
// feeding: the tooltip of the latest day equals the logged tonnes of that day (keyboard focus = same readout as hover)
await go("feeding"); await waitFor(async () => (await page.$("#fl-chart .tc-col")) !== null);
await page.focus("#fl-chart .tc-scroll svg"); await sleep(150);
const head = await page.$eval(".tc-tip-h", e => e.textContent);
const [dd, mm, yy] = head.match(/(\d+)\/(\d+)\/(\d+)/).slice(1).map(Number), dayIso = `${yy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
const dbT = await db(d => window.__BIOGAS_DEMO_DB__.feeding.filter(f => f.feed_date === d).reduce((s, f) => s + Number(f.mass_t), 0), dayIso);
const tipT = parseFloat((await page.$eval(".tc-tip-r.tot b", e => e.textContent)).replace(/\./g, "").replace(",", "."));
check(Math.abs(tipT - dbT) < 0.2, `feeding tooltip total = logged tonnes of ${head} (${tipT} vs ${dbT.toFixed(1)} t)`);
check((await tc("#fl-chart")).legend.length >= 2, "feeding: legend names every substrate (identity is never colour-only)");
await page.keyboard.press("ArrowLeft"); await sleep(100);
check((await page.$eval(".tc-tip-h", e => e.textContent)) !== head, "← moves the readout to the previous day");
await page.click('#fl-chart [data-days="30"]'); await sleep(200);
check(await page.$eval('#fl-chart [data-days="30"]', b => b.getAttribute("aria-pressed")) === "true"
  && await db(() => localStorage.getItem("tc-days-feeding")) === "30", "range «30 ημ.» selected and remembered");
check(/^(Δευτέρα|Τρίτη|Τετάρτη|Πέμπτη|Παρασκευή|Σάββατο|Κυριακή) \d+\/\d+\/\d{4}$/.test(head), `readout is one day, with its weekday («${head}»)`);
await page.click('#fl-chart [data-days="365"]'); await sleep(300);
const sc365 = await page.$eval("#fl-chart .tc-scroll", s => ({ w: s.scrollWidth, c: s.clientWidth, l: s.scrollLeft }));
const colW = await page.$eval("#fl-chart .tc-col", c => c.getBBox().width);
check(sc365.w > sc365.c && sc365.l > 0 && colW >= 7, `12 months stay per day: the plot scrolls (${sc365.w}px), opens on the latest days, columns ${colW.toFixed(0)}px wide`);
await page.click('#fl-chart [data-days="30"]'); await sleep(200);
await page.click("#fl-chart .tc-tbl"); await sleep(200);
const tRows = await page.$$eval("#fl-chart .tc-table tbody tr", r => r.length);
check(tRows > 0 && (await page.$eval("#fl-chart .tc-table th", t => t.textContent)) === "Ημ/νία", `table view lists the days (${tRows} rows)`);
await page.click("#fl-chart .tc-tbl");
const tabs = await page.$$eval("#fl-chart [data-metric]", t => t.map(x => x.textContent));
await page.click('#fl-chart [data-metric="un1"]'); await sleep(300);
const leg1 = (await tc("#fl-chart")).legend;
check(tabs.includes("Χωνευτής 1") && leg1.length >= 1, `per-digester tab (${leg1.length} substrates on Χωνευτής 1)`);
const colOf = async name => page.$$eval("#fl-chart .tc-key", (k, n) => { const x = k.find(e => e.textContent === n); return x && x.querySelector("i").style.background; }, name);
const c1 = await colOf(leg1[0]); await page.click('#fl-chart [data-metric=""]'); await sleep(300);
check(c1 && c1 === await colOf(leg1[0]), "a substrate keeps its colour when the tab changes");
// production: metric tabs → lines for CH₄ %
await go("production"); await waitFor(async () => (await page.$("#pr-chart .tc-col")) !== null);
await page.click('#pr-chart [data-metric="ch4_pct"]'); await sleep(300);
const ch4 = await tc("#pr-chart");
check(await page.$$eval("#pr-chart .tc-plot path[stroke]", p => p.length) === 2 && ch4.legend.join() === "Χωνευτής 1,Χωνευτής 2", "production: CH₄ % as one line per digester");
await page.click('#pr-chart [data-metric="chp_hours"]'); await sleep(300);
check((await tc("#pr-chart")).legend.some(l => /≥ 20 h/.test(l)), "CHP hours show the alarm limit (≥ 20 h) as the green band");
// lab: FOS/TAC by default, band from the parameter, readout snaps to a sampled day
await go("bulk"); await waitFor(async () => (await page.$("#lab-chart .tc-plot svg")) !== null, 4000);
check(/FOS\/TAC/.test(await page.$eval('#lab-chart [data-metric].on', b => b.textContent)), "lab chart opens on FOS/TAC");
check((await tc("#lab-chart")).legend.includes("Ιδανικό εύρος"), "lab chart shows the ideal range band");
await page.focus("#lab-chart .tc-scroll svg"); await page.keyboard.press("ArrowLeft"); await sleep(150);
check(!/Χωρίς καταχώρηση/.test(await tipText()) && /Χωνευτής/.test(await tipText()), "lab readout jumps between sampled days");
// alerts: today's column = alarms opened today
await go("alerts"); await waitFor(async () => (await page.$("#al-chart .tc-col")) !== null);
await page.focus("#al-chart .tc-scroll svg"); await sleep(150);
const alHead = await page.$eval(".tc-tip-h", e => e.textContent);
const alDay = alHead.match(/(\d+)\/(\d+)\/(\d+)/).slice(1).map(Number), alIso = `${alDay[2]}-${String(alDay[1]).padStart(2, "0")}-${String(alDay[0]).padStart(2, "0")}`;
const alDb = await db(d => window.__BIOGAS_DEMO_DB__.alerts.filter(a => localDate(new Date(a.created_at)) === d).length, alIso);
check(alDb > 0 && (await tipText()).includes(String(alDb)), `alarms chart: ${alHead} = ${alDb} alarm(s) opened`);
// alarms: acknowledged alarms get ✎ (comment), admins can delete
await waitFor(async () => (await page.$("#al-body [data-ack]")) !== null);
const alId = await page.$eval("#al-body [data-ack]", b => b.dataset.ack);
await page.click(`#al-body [data-ack="${alId}"]`); await sleep(300); await page.fill("#ack-c", "Ενημερώθηκε ο μηχανικός"); await page.click(".modal .foot .btn.primary"); await sleep(600);
await waitFor(async () => (await page.$(`#al-body [data-al-edit="${alId}"]`)) !== null);
await page.click(`#al-body [data-al-edit="${alId}"]`); await sleep(300);
check(await page.inputValue("#ack-c") === "Ενημερώθηκε ο μηχανικός", "alarm comment opens for editing with the saved text");
await page.fill("#ack-c", "Ενημερώθηκε ο μηχανικός — νέο δείγμα 08:00"); await page.click(".modal .foot .btn.primary"); await sleep(600);
check(await db(id => window.__BIOGAS_DEMO_DB__.alerts.find(a => a.id === id).ack_comment, alId) === "Ενημερώθηκε ο μηχανικός — νέο δείγμα 08:00", "alarm comment edited");
const nAl = await count("alerts"); await page.click(`#al-body [data-al-del="${alId}"]`); await sleep(600);
check(await count("alerts") === nAl - 1 && dialogs.some(d => /θα ξανανοίξει/.test(d)), "alarm deleted (the confirmation warns an active one reopens if the cause remains)");
// shift: a new task appears as its own lane
await go("shift"); await waitFor(async () => (await page.$("#sh-chart .tc-mark")) !== null);
await sleep(1600);                                         // past the «just mounted» guard
await page.fill("#tk-title", "Έλεγχος αναδευτήρα Χ1 (γράφημα)"); await page.click("#tk-add");
await waitFor(async () => /αναδευτήρα Χ1/.test(await page.$eval("#sh-chart", e => e.textContent)), 4000);
check(/αναδευτήρα Χ1/.test(await page.$eval("#sh-chart", e => e.textContent)), "shift: a new task shows up in the timeline");
await go("maintenance"); await waitFor(async () => (await page.$("#mt-chart .tc-plot svg")) !== null);
const plans = await db(() => window.__BIOGAS_DEMO_DB__.maintenance_plans.length);
check(await page.$$eval("#mt-chart .tc-lane", l => l.length) === plans, `maintenance: one lane per task (${plans})`);

console.log("More than 1 000 rows (Supabase returns at most 1 000 per request)");
// 1 200 older feeding rows placed first: with a single request the recent days would fall outside the first 1 000
const bulkN = await page.evaluate(() => { const D = window.__BIOGAS_DEMO_DB__, rows = [];
  for (let d = 60; d < 360; d++) for (const fs of ["fs-maize", "fs-cattle", "fs-pig", "fs-whey"])
    rows.push({ id: `bulk-${d}-${fs}`, tenant_id: state.tenantId, unit_id: "un1", feed_date: daysAgoDate(d), feedstock_id: fs, mass_t: 10, created_at: new Date().toISOString() });
  D.feeding.unshift(...rows); return D.feeding.length; });
const capped = await page.evaluate(async () => (await sb.from("feeding").select("id").eq("tenant_id", state.tenantId).limit(50000)).data.length);
const paged = await page.evaluate(async () => (await sb.from("feeding").select("id").eq("tenant_id", state.tenantId).all()).data.length);
check(capped === 1000 && paged === bulkN, `the demo caps a request at 1 000 rows like Supabase; .all() pages through all ${bulkN}`);
await go("feeding"); await page.click('#fl-chart [data-days="30"]'); await waitFor(async () => (await page.$("#fl-chart .tc-col")) !== null);
await page.focus("#fl-chart .tc-scroll svg"); await sleep(150);
const bHead = await page.$eval(".tc-tip-h", e => e.textContent), bDay = bHead.match(/(\d+)\/(\d+)\/(\d+)/).slice(1).map(Number);
const bIso = `${bDay[2]}-${String(bDay[1]).padStart(2, "0")}-${String(bDay[0]).padStart(2, "0")}`;
const bDb = await db(d => window.__BIOGAS_DEMO_DB__.feeding.filter(f => f.feed_date === d).reduce((s, f) => s + Number(f.mass_t), 0), bIso);
const bTip = parseFloat((await page.$eval(".tc-tip-r.tot b", e => e.textContent)).replace(/\./g, "").replace(",", "."));
check(Math.abs(bTip - bDb) < 0.2, `with > 1 000 rows the latest days are still charted (${bHead}: ${bTip} t = ${bDb.toFixed(1)} t)`);
await page.click('#fl-chart [data-days="365"]'); await page.click("#fl-chart .tc-tbl"); await sleep(300);
const bDays = await page.$$eval("#fl-chart .tc-table tbody tr", r => r.length);
check(bDays >= 330, `12 months: every logged day is in the chart (${bDays} days)`);
await page.click("#fl-chart .tc-tbl"); await page.click('#fl-chart [data-days="30"]');
await page.evaluate(() => { const D = window.__BIOGAS_DEMO_DB__; D.feeding = D.feeding.filter(f => !String(f.id).startsWith("bulk-")); });

console.log("Click a day in the chart → the day in detail, editable");
{ // planner: a calibrated forecast tile next to the raw «Αναμ. ηλεκτρ.»
  await go("feeding"); await waitFor(async () => /MWh/.test(await page.$eval("#pl-fc-tile", e => e.textContent).catch(() => "")), 5000);
  check(/Πρόβλεψη παραγωγής≈ [\d.,]+ MWh/.test((await page.$eval("#pl-fc-tile", e => e.textContent)).replace(/\s+/g, " ")), "planner: «Πρόβλεψη παραγωγής» for the planned day");
}
{
const isoFromTitle = t => { const M = { Ιανουαρίου: 1, Φεβρουαρίου: 2, Μαρτίου: 3, Απριλίου: 4, Μαΐου: 5, Ιουνίου: 6, Ιουλίου: 7, Αυγούστου: 8, Σεπτεμβρίου: 9, Οκτωβρίου: 10, Νοεμβρίου: 11, Δεκεμβρίου: 12 };
  const m = t.match(/(\d+) (\S+) (\d{4})/); return `${m[3]}-${String(M[m[2]]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`; };
await go("feeding"); await waitFor(async () => (await page.$("#fl-chart .tc-col")) !== null);
check(/Πάτα σε μια ημέρα/.test(await page.$eval("#fl-chart .tc-note", e => e.textContent)), "the chart says a day can be opened");
await page.focus("#fl-chart .tc-scroll svg"); await page.keyboard.press("ArrowLeft"); await page.keyboard.press("ArrowLeft"); await page.keyboard.press("Enter");
await waitFor(async () => (await page.$(".modal .dm-unit")) !== null);
const fTitle = await page.$eval(".modal h3", e => e.textContent), fDay = isoFromTitle(fTitle);
const unitsShown = await page.$$eval(".modal .dm-unit", s => s.map(x => x.dataset.unit));
const dbUnits = await db(d => [...new Set(window.__BIOGAS_DEMO_DB__.feeding.filter(f => f.feed_date === d).map(f => f.unit_id))], fDay);
check(/^Τροφοδοσία — /.test(fTitle) && unitsShown.length === dbUnits.length, `Enter opens «${fTitle}» with every digester fed that day (${unitsShown.length})`);
await waitFor(async () => (await page.$(".modal .dm-fc")) !== null, 4000);
const fcTxt = await page.$eval(".modal .dm-fc", e => e.textContent.replace(/\s+/g, " ")).catch(() => "");
check(/Πρόβλεψη παραγωγής: ≈ [\d.,]+ MWh/.test(fcTxt) && /πιθανό εύρος [\d.,]+–[\d.,]+ MWh/.test(fcTxt) && /Πραγματική: [\d.,]+ MWh/.test(fcTxt),
  "the day window forecasts the production (range, and the actual next to it)");
const secInfo = await page.$$eval(".modal .dm-unit", s => s.map(x => [x.dataset.unit, x.querySelectorAll(".dm-m").length]));
const dmU = (secInfo.find(x => x[1] > 0) || secInfo[0])[0], sec = `.modal .dm-unit[data-unit="${dmU}"]`;
const before = await db(({ d, u }) => window.__BIOGAS_DEMO_DB__.feeding.filter(f => f.feed_date === d && f.unit_id === u).map(f => [f.feedstock_id, Number(f.mass_t)]), { d: fDay, u: dmU });
const firstFs = before[0][0];
await page.fill(`${sec} .dm-m[data-i="0"]`, "12.5"); await page.dispatchEvent(`${sec} .dm-m[data-i="0"]`, "change"); await sleep(200);
await page.selectOption(`${sec} select`, "fs-glycerin"); await page.fill(`${sec} input[placeholder="t"]`, "1.5"); await page.click(`${sec} [data-add]`); await sleep(200);
if (before.length > 1) { await page.click(`${sec} [data-rm="1"]`); await sleep(200); }
await page.fill(`${sec} .dm-note`, "Διόρθωση από το διάγραμμα"); await page.click(`${sec} [data-save]`); await sleep(800);
const after = await db(({ d, u }) => window.__BIOGAS_DEMO_DB__.feeding.filter(f => f.feed_date === d && f.unit_id === u).map(f => [f.feedstock_id, Number(f.mass_t)]), { d: fDay, u: dmU });
const note = await db(({ d, u }) => (window.__BIOGAS_DEMO_DB__.feeding_notes.find(n => n.feed_date === d && n.unit_id === u) || {}).note, { d: fDay, u: dmU });
check(after.find(r => r[0] === firstFs)?.[1] === 12.5 && after.some(r => r[0] === "fs-glycerin" && r[1] === 1.5)
  && after.length === before.length - (before.length > 1 ? 1 : 0) + 1 && note === "Διόρθωση από το διάγραμμα",
  `in the window: tonnes changed, a substrate added and one removed, note saved (${before.length} → ${after.length} lines)`);
check((await page.$(".modal .dm-unit")) !== null && /12,5|12\.5/.test(await page.$eval(sec, e => e.innerHTML)), "the window stays open with the saved values");
await page.click(`${sec} [data-delday]`); await sleep(800);
check(!(await db(({ d, u }) => window.__BIOGAS_DEMO_DB__.feeding.some(f => f.feed_date === d && f.unit_id === u), { d: fDay, u: dmU })), "«Διαγραφή ημέρας» removes that digester's feeding of the day");
await page.click(".modal .foot .btn"); await sleep(300);
// production: click a column → window → delete one record, ✎ opens the usual form
await go("production"); await waitFor(async () => (await page.$("#pr-chart .tc-col")) !== null);
const pBox = await (await page.$("#pr-chart .tc-scroll")).boundingBox();
await page.mouse.click(pBox.x + pBox.width * 0.7, pBox.y + 120); await waitFor(async () => (await page.$(".modal .dm-unit")) !== null);
const pDay = isoFromTitle(await page.$eval(".modal h3", e => e.textContent));
const pRows = await db(d => window.__BIOGAS_DEMO_DB__.production.filter(r => r.log_date === d).length, pDay);
check(/^Παραγωγή — /.test(await page.$eval(".modal h3", e => e.textContent)) && (await page.$$(".modal [data-del]")).length === pRows,
  `click on a production column opens the day with ✎ / ✕ for each record (${pRows})`);
const kwhShown = await page.$eval(".modal .dm-kv", e => e.textContent);
const kwhDb = await db(d => window.__BIOGAS_DEMO_DB__.production.find(r => r.log_date === d).kwh_el, pDay);
check(kwhShown.includes(Math.round(kwhDb).toLocaleString("el-GR")), "the window shows the recorded values (kWh)");
await page.click(".modal [data-del]"); await sleep(800);
check(await db(d => window.__BIOGAS_DEMO_DB__.production.filter(r => r.log_date === d).length, pDay) === pRows - 1, "a production record deleted from the window");
await page.click(".modal [data-edit]"); await sleep(400);
check(await page.inputValue("#prf-date") === pDay, "✎ opens the production form on that day");
await page.click(".modal .head .btn"); await sleep(200);
}

console.log("Every chart opens its entries; «Όλα» shows every year");
{
const modalTitle = () => page.$eval(".modal h3", e => e.textContent);
const closeModal = async () => { await page.click(".modal .head .btn"); await sleep(200); };
const enterOnChart = async host => { await page.focus(`${host} .tc-scroll svg`); await sleep(120); await page.keyboard.press("Enter");
  await waitFor(async () => (await page.$(".modal h3")) !== null); };
// lab: the day's samples with their analyses; ✎ saves and the window comes back; ✕ removes one
await go("bulk"); await waitFor(async () => (await page.$("#lab-chart .tc-scroll svg")) !== null); await sleep(1600);
await enterOnChart("#lab-chart"); await waitFor(async () => (await page.$(".modal .dm-unit, .modal .empty:not(:empty)")) !== null);
check(/^Αναλύσεις — /.test(await modalTitle()) && (await page.$$(".modal .dm-unit[data-sample]")).length > 0 && (await page.$(".modal tr.dm-hl")) !== null,
  "lab chart: Enter opens the day's samples, the charted parameter highlighted");
const lSec = ".modal .dm-unit[data-sample]", lId = await page.$eval(`${lSec} [data-dan-edit]`, b => b.dataset.danEdit);
await page.click(`${lSec} [data-dan-edit="${lId}"]`); await sleep(300); await page.fill("#a-value", "4.321"); await page.click(".modal .foot .btn.primary"); await sleep(800);
check(await db(id => window.__BIOGAS_DEMO_DB__.analyses.find(a => a.id === id).value, lId) === 4.321 && /^Αναλύσεις — /.test(await modalTitle()),
  "✎ on an analysis saves and returns to the day's window");
const nAn = await count("analyses"); await page.click(`.modal [data-dan-del="${lId}"]`); await sleep(700);
check(await count("analyses") === nAn - 1, "✕ deletes the analysis from the window");
await closeModal();
// digestate
await go("digestate"); await waitFor(async () => (await page.$("#dg-chart .tc-col")) !== null); await sleep(1600);
await enterOnChart("#dg-chart"); await waitFor(async () => (await page.$(".modal .dm-unit, .modal .empty")) !== null);
const gDay = await db(t => { const M = { Ιανουαρίου: 1, Φεβρουαρίου: 2, Μαρτίου: 3, Απριλίου: 4, Μαΐου: 5, Ιουνίου: 6, Ιουλίου: 7, Αυγούστου: 8, Σεπτεμβρίου: 9, Οκτωβρίου: 10, Νοεμβρίου: 11, Δεκεμβρίου: 12 };
  const m = t.match(/(\d+) (\S+) (\d{4})/); return `${m[3]}-${String(M[m[2]]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`; }, await modalTitle());
const gN = await db(d => window.__BIOGAS_DEMO_DB__.digestate.filter(r => r.log_date === d).length, gDay);
check(/^Χώνευμα — /.test(await modalTitle()) && gN > 0 && (await page.$$(".modal [data-del]")).length === gN, `digestate chart: the day's movements, ✎ / ✕ on each (${gN})`);
await page.click(".modal [data-del]"); await sleep(700);
check(await db(d => window.__BIOGAS_DEMO_DB__.digestate.filter(r => r.log_date === d).length, gDay) === gN - 1, "a digestate movement deleted from the window");
await page.click(".modal [data-edit]").catch(() => {}); await sleep(300);
if (await page.$("#dgf-date")) check(await page.inputValue("#dgf-date") === gDay, "✎ opens the digestate form on that movement");
await closeModal();
// alarms
await go("alerts"); await waitFor(async () => (await page.$("#al-chart .tc-col")) !== null); await sleep(1600);
await enterOnChart("#al-chart"); await waitFor(async () => (await page.$(".modal .dm-unit, .modal .empty")) !== null);
check(/^Συναγερμοί — /.test(await modalTitle()) && (await page.$$(".modal .dm-unit")).length > 0, "alarms chart: the alarms opened that day");
await closeModal();
// lanes: a dot / bar opens the record
const laneOpen = async (host, re, what) => {
  const marks = await page.$$(`${host} .tc-mark.tc-clickable`);
  check(marks.length > 0, `${what}: dots / bars are clickable (${marks.length})`); if (!marks.length) return false;
  await marks[marks.length - 1].focus(); await page.keyboard.press("Enter"); await waitFor(async () => (await page.$(".modal h3")) !== null);
  const t = await modalTitle(); check(re.test(t), `${what}: Enter opens «${t}»`); return true; };
await go("shift"); await waitFor(async () => (await page.$("#sh-chart .tc-mark")) !== null);
if (await laneOpen("#sh-chart", /^(Παράδοση βάρδιας|Εκκρεμότητα) — /, "shift timeline")) {
  check((await page.$$(".modal .dm-act .btn")).length >= 2, "the record has its actions (✎ / ✕ …)"); await closeModal(); }
await go("maintenance"); await waitFor(async () => (await page.$("#mt-chart .tc-mark")) !== null);
if (await laneOpen("#mt-chart", /^Συντήρηση — /, "maintenance timeline")) {
  const nMl = await count("maintenance_log"); await page.click(".modal .dm-act .btn.danger"); await sleep(700);
  check(await count("maintenance_log") === nMl - 1 && (await page.$(".modal")) === null, "a service record deleted from its window"); }
await go("incidents"); await waitFor(async () => (await page.$("#inc-chart .tc-mark")) !== null);
if (await laneOpen("#inc-chart", /^Συμβάν — /, "incidents timeline")) { await page.click(".modal .dm-act .btn.primary"); await sleep(300);
  check((await page.$("#if-kind")) !== null, "✎ opens the incident form"); await closeModal(); }
// «Όλα»: a feeding entry three years ago appears only there
const old = await db(() => { const d = daysAgoDate(3 * 365 + 20); window.__BIOGAS_DEMO_DB__.feeding.push({ id: "old-1", tenant_id: state.tenantId, unit_id: "un1",
  feed_date: d, feedstock_id: "fs-maize", mass_t: 7, created_at: new Date().toISOString() }); return d; });
await go("feeding"); await waitFor(async () => (await page.$("#fl-chart .tc-col")) !== null);
const tblDays = async () => { await page.click("#fl-chart .tc-tbl"); await sleep(300);
  const r = await page.$$eval("#fl-chart .tc-table tbody tr", r => r.map(x => x.cells[0].textContent)); await page.click("#fl-chart .tc-tbl"); return r; };
const oldDmy = old.split("-").reverse().join("/");
await page.click('#fl-chart [data-days="365"]'); await sleep(400);
check(!(await tblDays()).some(d => d.includes(oldDmy)), "12 months: an entry three years ago is outside the chart");
await page.click('#fl-chart [data-days="all"]'); await waitFor(async () => !(await page.$("#fl-chart.tc-busy")), 4000); await sleep(400);
const allDays = await tblDays();
check(await page.$eval('#fl-chart [data-days="all"]', b => b.getAttribute("aria-pressed") === "true" || b.classList.contains("on")) && allDays.some(d => d.includes(oldDmy)),
  `«Όλα» loads every year — the chart starts on ${oldDmy}`);
const wAll = await page.$eval("#fl-chart .tc-scroll svg", s => s.getBoundingClientRect().width);
check(wAll > 1100 * 10, `«Όλα» keeps one column per day with horizontal scroll (${Math.round(wAll)} px)`);
await page.click('#fl-chart [data-days="30"]'); await sleep(300);
await db(() => { const D = window.__BIOGAS_DEMO_DB__; D.feeding = D.feeding.filter(f => f.id !== "old-1"); });
}

console.log("Sign-in by username; change password");
check(await page.evaluate(() => loginEmail(" Plant1 ") === "plant1@users.biogas.invalid" && loginEmail("a@b.gr") === "a@b.gr"
  && shownLogin("plant1@users.biogas.invalid") === "plant1" && shownLogin("a@b.gr") === "a@b.gr" && isUsernameLogin("plant1") && !isUsernameLogin("a@b.gr")),
  "a username signs in as <name>@users.biogas.invalid and is shown as the name");
await page.evaluate(() => go("security")); await sleep(500);
await page.click("#btn-pass"); await sleep(200);
check(/Νέος κωδικός/.test(await page.$eval(".modal h3", e => e.textContent)), "Ασφάλεια → «Αλλαγή κωδικού» opens the new-password form");
await page.click(".modal .head .btn"); await sleep(200);

console.log("Edit & delete on every entry");
const T0 = () => db(() => window.__BIOGAS_DEMO_DB__);
const saveModal = async () => { await page.click(".modal .foot .btn.primary"); await sleep(500); };
// shift hand-over
await go("shift"); await waitFor(async () => (await page.$("#sh-log [data-sl-edit]")) !== null);
const sl = await page.$eval("#sh-log [data-sl-edit]", b => b.dataset.slEdit);
await page.click(`#sh-log [data-sl-edit="${sl}"]`); await sleep(300);
await page.fill("#sle-body", "Διορθωμένη παράδοση: Χ2 υπό παρακολούθηση."); await saveModal();
check(await db(id => window.__BIOGAS_DEMO_DB__.shift_log.find(e => e.id === id).body, sl) === "Διορθωμένη παράδοση: Χ2 υπό παρακολούθηση.", "shift hand-over edited");
const nSl = await count("shift_log"); await page.click(`#sh-log [data-sl-del="${sl}"]`); await sleep(500);
check(await count("shift_log") === nSl - 1 && dialogs.some(d => /Αρχείο ενεργειών/.test(d)), "shift hand-over deleted after a confirmation that names the audit log");
// open task: edit → done → closed list → reopen → delete
await waitFor(async () => (await page.$("#sh-tasks [data-tk-edit]")) !== null);
const tk = await page.$eval("#sh-tasks [data-tk-edit]", b => b.dataset.tkEdit);
await page.click(`#sh-tasks [data-tk-edit="${tk}"]`); await sleep(300);
await page.fill("#tke-title", "Έλεγχος αναδευτήρα Χ1 — αλλαγή ρουλεμάν"); await page.selectOption("#tke-unit", "un1"); await saveModal();
const tkRow = () => db(id => window.__BIOGAS_DEMO_DB__.shift_tasks.find(t => t.id === id), tk);
check((await tkRow()).title === "Έλεγχος αναδευτήρα Χ1 — αλλαγή ρουλεμάν" && (await tkRow()).unit_id === "un1", "open task edited (title, digester)");
await page.click(`#sh-tasks [data-done="${tk}"]`); await sleep(500);
await waitFor(async () => (await page.$(`#sh-tasks .task-closed [data-reopen="${tk}"]`)) !== null);
check((await page.$(`#sh-tasks .task-closed [data-reopen="${tk}"]`)) !== null, "closed tasks of the last 14 days listed");
await page.click("#sh-tasks .task-closed summary"); await page.click(`#sh-tasks [data-reopen="${tk}"]`); await sleep(500);
check((await tkRow()).done_at === null, "a closed task can be reopened");
const nTk = await count("shift_tasks"); await page.click(`#sh-tasks [data-tk-del="${tk}"]`); await sleep(500);
check(await count("shift_tasks") === nTk - 1, "task deleted");
// incident: delete clears its alarm
await go("incidents"); await waitFor(async () => (await page.$("#inc-body [data-idel]")) !== null);
const openInc = await db(() => (window.__BIOGAS_DEMO_DB__.incidents.find(i => !i.ended_at && i.severity !== "minor") || {}).id);
const delInc = openInc || await page.$eval("#inc-body [data-idel]", b => b.dataset.idel);
await page.click(`#inc-body [data-idel="${delInc}"]`); await sleep(600);
check(!(await db(id => window.__BIOGAS_DEMO_DB__.incidents.some(i => i.id === id), delInc)), "incident deleted");
if (openInc) check(!(await openAlerts()).some(a => a.kind === "incident"), "deleting an ongoing incident clears its alarm");
// maintenance log: edit the date → «τελευταία» follows; delete → recomputed
await go("maintenance"); await waitFor(async () => (await page.$("#mt-log [data-ml-edit]")) !== null);
const ml = await page.$eval("#mt-log [data-ml-edit]", b => b.dataset.mlEdit);
const mlPlan = await db(id => window.__BIOGAS_DEMO_DB__.maintenance_log.find(l => l.id === id).plan_id, ml);
await page.click(`#mt-log [data-ml-edit="${ml}"]`); await sleep(300);
const newDone = await db(() => daysAgoDate(2)); await page.fill("#sf-date", newDone); await page.fill("#sf-h", "41400"); await saveModal();
const lastDone = () => db(id => window.__BIOGAS_DEMO_DB__.maintenance_plans.find(p => p.id === id).last_done_on, mlPlan);
check(await lastDone() === newDone, `maintenance record edited — plan «last done» follows (${newDone})`);
await waitFor(async () => (await page.$(`#mt-log [data-ml-del="${ml}"]`)) !== null);
await page.click(`#mt-log [data-ml-del="${ml}"]`); await sleep(600);
const expLast = await db(id => window.__BIOGAS_DEMO_DB__.maintenance_log.filter(l => l.plan_id === id).map(l => l.done_on).sort().pop() || null, mlPlan);
check(!(await db(id => window.__BIOGAS_DEMO_DB__.maintenance_log.some(l => l.id === id), ml)) && await lastDone() === expLast, "maintenance record deleted — «last done» recomputed");
// sample: edit details (measurements follow the date), edit an analysis, delete the sample with its analyses
await go("samples"); await waitFor(async () => (await page.$("#samples-body tbody tr")) !== null);
await page.click("#samples-body tbody tr"); await sleep(700);
const sid = await db(() => state.sample.id);
await page.click("#btn-edit-sample"); await sleep(300);
const sDate = await db(() => daysAgoDate(3)); await page.fill("#sx-date", sDate); await page.fill("#sx-notes", "Δείγμα από τον πυθμένα"); await saveModal();
const sRow = await db(id => window.__BIOGAS_DEMO_DB__.samples.find(s => s.id === id), sid);
const anDates = await db(id => [...new Set(window.__BIOGAS_DEMO_DB__.analyses.filter(a => a.sample_id === id).map(a => localDate(new Date(a.measured_at))))], sid);
check(sRow.taken_at === sDate && sRow.notes === "Δείγμα από τον πυθμένα" && anDates.length <= 1 && (!anDates.length || anDates[0] === sDate), "sample edited; its measurements moved to the new date");
if (await page.$("#an-body [data-an-edit]")) {
  const an = await page.$eval("#an-body [data-an-edit]", b => b.dataset.anEdit);
  await page.click(`#an-body [data-an-edit="${an}"]`); await sleep(300); await page.fill("#a-value", "7.45"); await saveModal();
  check(await db(id => window.__BIOGAS_DEMO_DB__.analyses.find(a => a.id === id).value, an) === 7.45, "analysis value edited");
}
await page.click("#btn-del-sample"); await sleep(700);
check(!(await db(id => window.__BIOGAS_DEMO_DB__.samples.some(s => s.id === id) || window.__BIOGAS_DEMO_DB__.analyses.some(a => a.sample_id === id), sid)), "sample deleted together with its analyses");
// emergency card: a plant version can be reverted to the template
const dupCard = await page.evaluate(async () => {
  const own = window.__BIOGAS_DEMO_DB__.emergency_cards.some(c => c.tenant_id === state.tenantId && c.scenario === "gas_leak");
  const r = await sb.from("emergency_cards").insert({ tenant_id: state.tenantId, scenario: "gas_leak", sort_order: 1, title: "Διαρροή βιοαερίου (μονάδας)", steps: "1. Βήμα μονάδας" });
  return { own, err: r.error && r.error.code }; });
check(!dupCard.own || dupCard.err === "23505", "one plant version per emergency scenario (unique, as in the database)");
await go("emergency"); await waitFor(async () => (await page.$("#em-cards [data-cardreset]")) !== null);
await page.click('#em-cards details[data-scenario="gas_leak"] summary'); await page.click("#em-cards [data-cardreset]"); await sleep(500);
check(!(await db(() => window.__BIOGAS_DEMO_DB__.emergency_cards.some(c => c.tenant_id && c.scenario === "gas_leak"))), "plant version of an emergency card reverted to the template");
await go("feeding"); await waitFor(async () => (await page.$("#fl-body [data-open]")) !== null);
check(/Επεξεργασία/.test(await page.$eval("#fl-body [data-open]", b => b.textContent)), "feeding days: «✎ Επεξεργασία» and ✕ on every day");

console.log("English & mobile");
await page.evaluate(() => localStorage.setItem("lp-lang", "en"));
await page.reload({ waitUntil: "load" });
await sleep(1200);
const nav = await page.$$eval(".nav-item[data-view]", n => n.map(x => x.textContent));
check(["Feeding", "Digestate", "Alarms", "Feedstocks", "Shift", "Emergency", "Operations report"].every(w => nav.some(t => t.includes(w))), "new menu items translated");
await page.evaluate(() => localStorage.setItem("lp-lang", "el"));
await page.setViewportSize({ width: 390, height: 844 });
await page.reload({ waitUntil: "load" });
await sleep(1000);
await page.evaluate(() => go("feeding"));
await sleep(800);
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check(overflow <= 1, `no horizontal page scroll on a phone (overflow ${overflow}px)`);
await page.evaluate(() => go("alerts"));
await sleep(800);
const ackBox = await page.$eval("[data-ack]", b => { const r = b.getBoundingClientRect(); return { left: r.left, right: r.right, h: r.height }; });
check(ackBox.left >= 0 && ackBox.right <= 390 && ackBox.h >= 44, `phone: alarms as cards, «Επιβεβαίωση» on screen and ≥ 44 px (right ${Math.round(ackBox.right)}, h ${Math.round(ackBox.h)})`);
const fs = await page.$eval("input, select", e => parseFloat(getComputedStyle(e).fontSize));
check(fs >= 16, `phone: form fields ≥ 16 px, no iOS zoom (${fs}px)`);
await shot("7-mobile-feeding");

await page.setViewportSize({ width: 390, height: 844 });
{ await page.evaluate(() => feedingDayModal(daysAgoDate(4))); await waitFor(async () => (await page.$(".modal .dm-unit")) !== null);
const dmR = await page.evaluate(() => Math.max(...[...document.querySelectorAll(".modal .dm-unit button, .modal .dm-m")].map(e => e.getBoundingClientRect().right)));
check(dmR <= 390, `phone: every control of the day window is on screen (rightmost ${Math.round(dmR)} px)`);
await page.evaluate(() => { document.querySelector("#modal-root").innerHTML = ""; });
const rightmost = () => page.evaluate(() => Math.max(...[...document.querySelectorAll(".modal button, .modal td, .modal dd")].map(e => e.getBoundingClientRect().right)));
const labDay = await page.evaluate(() => window.__BIOGAS_DEMO_DB__.samples.filter(s => s.taken_at).map(s => s.taken_at).sort().pop());
await page.evaluate(d => labDayModal(d), labDay); await waitFor(async () => (await page.$(".modal .dm-unit")) !== null);
const lR = await rightmost(); check(lR <= 390, `phone: the lab day window fits (rightmost ${Math.round(lR)} px)`);
await page.evaluate(() => { const D = window.__BIOGAS_DEMO_DB__, i = D.incidents[0]; if (i) incidentItem(i); }); await sleep(300);
const iR = await rightmost(); check(iR <= 390, `phone: a record window from a timeline fits (rightmost ${Math.round(iR)} px)`);
await page.evaluate(() => { document.querySelector("#modal-root").innerHTML = ""; }); }
console.log("Edit / delete buttons reachable without scrolling");
for (const W of [1280, 1024, 390]) {
  await page.setViewportSize({ width: W, height: 800 }); const off = [];
  for (const v of ["production", "feeding", "digestate", "alerts", "incidents", "maintenance", "feedstocks", "units", "params", "users", "finance", "shift"]) {
    await page.evaluate(v => go(v), v); await sleep(900);
    const n = await page.evaluate(() => [...document.querySelectorAll("#main table button")].filter(x => /✎|✕|Επεξεργασία|Επιβεβαίωση|Έγινε/.test(x.textContent)).filter(x => {
      const r = x.getBoundingClientRect(), c = x.closest("table").parentElement.getBoundingClientRect();
      return r.width && (r.left < Math.max(0, c.left) - 0.5 || r.right > Math.min(innerWidth, c.right) + 0.5); }).length);
    if (n) off.push(`${v}: ${n}`);
  }
  check(!off.length, `${W}px: every ✎ / ✕ visible without sideways scrolling${off.length ? " — off-screen: " + off.join(", ") : ""}`);
}
check(errors.length === 0, `no JavaScript errors${errors.length ? ": " + errors.join(" | ") : ""}`);
await browser.close(); server.close();
console.log(fails.length ? `\n${fails.length} CHECK(S) FAILED` : "\nALL DEMO E2E CHECKS PASSED");
process.exit(fails.length ? 1 : 0);

#!/usr/bin/env node
// Records the Greek walkthrough video of the platform from the synthetic demo (demo/index.html).
//   node demo/build.js && node tools/record_demo_video.mjs OUT.mp4
// The browser is captured frame by frame (CDP screencast) and streamed into ffmpeg at a constant
// 30 fps, so text stays sharp. Captions, a visible cursor and a spotlight are drawn in the page.
// Every caption and title card is narrated by a Greek male voice (Microsoft neural voice
// el-GR-NestorasNeural via `pip install edge-tts`, which calls speech.platform.bing.com); each caption
// stays on screen until its narration ends. Pass --no-voice for a silent video with captions only.
// Needs: Playwright + Chromium, ffmpeg with libx264, edge-tts (for the voice).
import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, renameSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const URL = pathToFileURL(path.join(root, "demo/index.html")).href;
const args = process.argv.slice(2);
const VOICE = args.includes("--no-voice") ? null : (process.env.DEMO_VOICE || "el-GR-NestorasNeural");
const OUT = path.resolve(args.find(a => !a.startsWith("--")) || "biogas_demo.mp4");
const work = mkdtempSync(path.join(tmpdir(), "biogas-video-"));
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ------------------------------------------------------------------------------ narration --
// Captions are written to be read; speak() rewrites abbreviations and symbols so they are heard right.
const SPOKEN = [
  [/^\d+\s*·\s*/, ""], [/\s*[·—]\s*/g, ", "], [/π\.χ\./g, "για παράδειγμα"], [/ & /g, " και "],
  [/Συντήρηση ΣΗΘ/g, "Συντήρηση μηχανής συμπαραγωγής"], [/(?<=^|\s)η ΣΗΘ/g, "η μηχανή συμπαραγωγής"], [/της ΣΗΘ/g, "της μηχανής συμπαραγωγής"], [/ΣΗΘ/g, "συμπαραγωγής"],
  [/\s*\((OLR|HRT)\)/g, ""], [/OLR, HRT/g, "οργανικό φορτίο, χρόνο παραμονής"],
  [/FOS\/TAC/g, "φος-τακ"], [/VFA/g, "πτητικά λιπαρά οξέα"], [/\bpH\b/g, "πεχά"],
  [/CH₄/g, "μεθάνιο"], [/Τα KPIs/g, "Οι δείκτες"], [/ \/ /g, " ή "], [/σε 3D/g, "σε τρισδιάστατη απεικόνιση"],
  [/\+0,05/g, "κατά 0,05"], [/RED III/g, "ρεντ τρία"], [/29\(10\)/g, "29, παράγραφος 10"],
  [/\s*\(Van Kleeck\)/g, " κατά Βαν Κλικ"], [/PDF/g, "πι-ντι-εφ"], [/Excel/g, "Έξελ"], [/email/g, "ιμέιλ"],
  [/BioGas Portal/g, "Μπάιογκας Πόρταλ"], [/\s*\(([^)]*)\)/g, ", $1,"], [/,\s*([.:,])/g, "$1"],
];
const speak = t => SPOKEN.reduce((s, [re, to]) => s.replace(re, to), t).replace(/\s+/g, " ").trim();
const cardSpeech = (title, sub, note) => [title, sub, note && !note.includes("·") ? note : ""].filter(Boolean).map(s => s.replace(/[.\s]+$/, "") + ".").join(" ");
const ttsDir = path.join(tmpdir(), "biogas-tts-cache");
const clips = new Map();                                     // spoken text -> { file, ms }
function tts(text) {
  if (!VOICE || !text) return null;
  if (clips.has(text)) return clips.get(text);
  mkdirSync(ttsDir, { recursive: true });
  const file = path.join(ttsDir, createHash("sha1").update(VOICE + "|" + text).digest("hex") + ".mp3");
  const duration = f => { try { return Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], { stdio: ["ignore", "pipe", "ignore"] }).toString()) || 0; } catch { return 0; } };
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  for (let attempt = 1; !existsSync(file); attempt++) {     // write to a temp file and keep it only if it decodes
    const part = file + ".part";
    try { execFileSync("edge-tts", ["--voice", VOICE, "--text", text, "--write-media", part, ...(proxy ? ["--proxy", proxy] : [])], { stdio: "ignore" }); } catch {}
    if (duration(part) > 0.3) renameSync(part, file);
    else { rmSync(part, { force: true }); if (attempt >= 3) throw new Error(`narration failed (${VOICE}): ${text}`); }
  }
  const ms = Math.round(1000 * duration(file));
  const clip = { file, ms }; clips.set(text, clip); return clip;
}
function prepareNarration() {                                // synthesize every line up front, so recording time is not spent waiting
  if (!VOICE) return;
  const src = readFileSync(fileURLToPath(import.meta.url), "utf8");
  for (const m of src.matchAll(/S\.(?:cap|chapter)\("([^"]+)"/g)) tts(speak(m[1]));
  for (const m of src.matchAll(/S\.card\("([^"]*)",\s*"([^"]*)",\s*"([^"]*)"/g)) tts(speak(cardSpeech(m[1], m[2], m[3])));
  console.log(`narration: ${clips.size} lines, ${(([...clips.values()].reduce((a, c) => a + c.ms, 0)) / 1000).toFixed(0)} s of speech`);
}

// ------------------------------------------------------------------ overlay (runs in the page) --
const OVERLAY = () => {
  if (document.getElementById("rec-layer")) return;
  const st = document.createElement("style");
  st.textContent = `
  #rec-layer{position:fixed;inset:0;pointer-events:none;z-index:2147483000;font-family:Inter,"Segoe UI",Roboto,Arial,sans-serif}
  #rec-cursor{position:fixed;left:-60px;top:-60px;width:26px;height:26px;transform:translate(-4px,-3px);transition:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}
  .rec-ripple{position:fixed;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;border:3px solid #2fa36b;animation:recrip .6s ease-out forwards}
  @keyframes recrip{from{transform:scale(.4);opacity:1}to{transform:scale(3.4);opacity:0}}
  #rec-cap{position:fixed;left:50%;bottom:34px;transform:translate(-50%,12px);max-width:min(1120px,calc(100vw - 48px));width:max-content;
    background:rgba(23,32,27,.93);color:#fff;border-radius:14px;padding:16px 26px 18px;opacity:0;transition:opacity .35s,transform .35s;box-shadow:0 10px 30px rgba(0,0,0,.25)}
  #rec-cap.on{opacity:1;transform:translate(-50%,0)}
  #rec-cap .ch{font-size:13px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#8fd3ad;margin-bottom:6px}
  #rec-cap .tx{font-size:21px;line-height:1.45;font-weight:500}
  #rec-spot{position:fixed;border:3px solid #2fa36b;border-radius:12px;box-shadow:0 0 0 4000px rgba(10,20,15,.32);opacity:0;transition:all .45s ease}
  #rec-spot.on{opacity:1}
  #rec-card{position:fixed;inset:0;background:#1f4d35;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;
    opacity:0;transition:opacity .6s;text-align:center;padding:40px}
  #rec-card.on{opacity:1}
  #rec-layer.carding #rec-cursor{display:none}
  #rec-card .lg{width:64px;height:64px;border-radius:16px;background:#fff;display:grid;place-items:center}
  #rec-card h1{margin:0;font-size:60px;letter-spacing:-1px;font-weight:700}
  #rec-card p{margin:0;font-size:26px;color:#d6ebde;max-width:900px;line-height:1.4}
  #rec-card small{font-size:16px;color:#a9cdb8;letter-spacing:.08em;text-transform:uppercase}
  @media (max-width:600px){ #rec-cap{bottom:18px;padding:12px 16px 14px} #rec-cap .tx{font-size:16px} #rec-cap .ch{font-size:11px} }`;
  document.head.append(st);
  const L = document.createElement("div"); L.id = "rec-layer";
  L.innerHTML = `<div id="rec-spot"></div><div id="rec-cap"><div class="ch"></div><div class="tx"></div></div><div id="rec-card"></div>
    <svg id="rec-cursor" viewBox="0 0 24 24"><path d="M4 2l15 11-6.5 1.2L16 21l-3 1.4-3.5-6.8L4 20z" fill="#fff" stroke="#17201b" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
  document.body.append(L);
  const cur = L.querySelector("#rec-cursor");
  addEventListener("mousemove", e => { cur.style.left = e.clientX + "px"; cur.style.top = e.clientY + "px"; }, true);
  addEventListener("mousedown", e => { const r = document.createElement("div"); r.className = "rec-ripple";
    r.style.left = e.clientX + "px"; r.style.top = e.clientY + "px"; L.append(r); setTimeout(() => r.remove(), 700); }, true);
  const badge = [...document.body.children].find(d => /DEMO/.test(d.textContent || "") && d.style.position === "fixed"); if (badge) badge.style.display = "none";
};

// ----------------------------------------------------------------------------- recording --
async function record(name, { width, height, dsf, mobile }, script) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dsf, isMobile: !!mobile, hasTouch: !!mobile });
  const page = await ctx.newPage();
  page.on("dialog", d => d.accept());
  page.on("pageerror", e => console.error("pageerror:", e.message));
  await page.goto(URL); await sleep(1500);
  await page.evaluate(OVERLAY);
  const file = path.join(work, name + ".mp4");
  const ow = 1920, oh = 1080;
  const vf = mobile ? `scale=-2:1010,pad=${ow}:${oh}:(ow-iw)/2:(oh-ih)/2:color=0xE9EDE9` : `scale=${ow}:${oh}:flags=lanczos`;
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", "30", "-i", "-",
    "-vf", vf + ",format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-r", "30", file], { stdio: ["pipe", "inherit", "inherit"] });
  const cdp = await ctx.newCDPSession(page);
  let latest = null, written = 0; const t0 = Date.now();
  cdp.on("Page.screencastFrame", async f => { latest = Buffer.from(f.data, "base64"); try { await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }); } catch {} });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: Math.round(width * dsf), maxHeight: Math.round(height * dsf) });
  const tick = setInterval(() => {                          // constant 30 fps from wall time
    if (!latest) return;
    const due = Math.floor((Date.now() - t0) * 30 / 1000);
    while (written < due) { ff.stdin.write(latest); written++; }
  }, 15);
  const voice = [];                                          // { at: ms from the first frame, file }
  const S = helpers(page, mobile, (clip, delay = 0) => { if (clip) voice.push({ at: Date.now() - t0 + delay, file: clip.file }); });
  try { await script(S, page); }
  finally {
    clearInterval(tick); await cdp.send("Page.stopScreencast").catch(() => {});
    ff.stdin.end(); await new Promise(r => ff.on("close", r)); await browser.close();
  }
  console.log(`${name}: ${(written / 30).toFixed(1)} s, ${voice.length} narrated lines`);
  return withAudio(file, voice, written / 30);
}

// Lays the narration clips on the video at the moments they were cued. Every part gets an audio
// track (silence if nothing is said) so the parts can be joined without re-encoding.
function withAudio(video, voice, seconds) {
  const out = video.replace(/\.mp4$/, "_av.mp4");
  const inputs = voice.flatMap(v => ["-i", v.file]);
  const chains = voice.map((v, i) => `[${i + 1}:a]aresample=48000,aformat=channel_layouts=mono,adelay=${Math.max(0, v.at)}:all=1[a${i}]`);
  const mix = voice.length
    ? `${chains.join(";")};${voice.map((_, i) => `[a${i}]`).join("")}amix=inputs=${voice.length}:normalize=0:duration=longest,apad,atrim=0:${seconds.toFixed(3)},aformat=sample_rates=48000:channel_layouts=stereo[aout]`
    : `anullsrc=r=48000:cl=stereo,atrim=0:${seconds.toFixed(3)}[aout]`;
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", video, ...inputs, "-filter_complex", mix,
    "-map", "0:v", "-map", "[aout]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", out]);
  return out;
}

function helpers(page, mobile, cue) {
  let mx = 200, my = 200, chapter = "", spokenChapter = "";
  const center = async sel => {
    const h = await page.waitForSelector(sel, { state: "attached", timeout: 15000 });
    await h.evaluate(e => e.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" }));
    await sleep(650);
    const b = await h.boundingBox();
    return { h, b, x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const S = {
    sleep,
    chapter: c => { chapter = c; },
    async cap(text, ms = 3200) {
      await page.evaluate(([c, t]) => { const el = document.getElementById("rec-cap");
        el.querySelector(".ch").textContent = c; el.querySelector(".tx").textContent = t; el.classList.add("on"); }, [chapter, text]);
      let speech = 0;                                        // the first caption of a chapter is preceded by its name
      if (chapter && chapter !== spokenChapter) { const c = tts(speak(chapter)); spokenChapter = chapter;
        if (c) { cue(c, 250); speech = 250 + c.ms + 350; } }
      const v = tts(speak(text)); if (v) { cue(v, speech + 250); speech += 250 + v.ms + 700; }
      await sleep(Math.max(ms, speech));
    },
    async hide() { await page.evaluate(() => document.getElementById("rec-cap").classList.remove("on")); await sleep(300); },
    async card(title, sub, note, ms = 4200) {
      await page.evaluate(([t, s, n]) => { const c = document.getElementById("rec-card");
        c.innerHTML = `<div class="lg"><svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="#1f4d35" stroke-width="2" stroke-linecap="round"><path d="M6 20V11a6 6 0 0 1 12 0v9M4 20h16"/></svg></div>
          <h1>${t}</h1>${s ? `<p>${s}</p>` : ""}${n ? `<small>${n}</small>` : ""}`; c.classList.add("on");
        document.getElementById("rec-layer").classList.add("carding"); }, [title, sub, note]);
      const v = tts(speak(cardSpeech(title, sub, note))); if (v) cue(v, 700);
      await sleep(Math.max(ms, v ? 700 + v.ms + 900 : 0));
      await page.evaluate(() => { document.getElementById("rec-card").classList.remove("on"); document.getElementById("rec-layer").classList.remove("carding"); }); await sleep(700);
    },
    async move(x, y, steps = 28) {
      for (let i = 1; i <= steps; i++) { const t = i / steps, e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        await page.mouse.move(mx + (x - mx) * e, my + (y - my) * e); await sleep(14); }
      mx = x; my = y;
    },
    async point(sel) { const { x, y } = await center(sel); await S.move(x, y); await sleep(250); },
    async click(sel, opts = {}) {
      const { x, y } = await center(sel); await S.move(x, y); await sleep(200);
      await page.mouse.down(); await sleep(70); await page.mouse.up();
      if (opts.force) await page.$eval(sel, e => e.dispatchEvent(new MouseEvent("click", { bubbles: true })));
      await sleep(opts.after ?? 900);
    },
    async type(sel, text, opts = {}) {
      await S.click(sel, { after: 250 });
      if (opts.clear !== false) { await page.fill(sel, ""); }
      await page.type(sel, String(text), { delay: opts.delay ?? 55 }); await sleep(opts.after ?? 450);
    },
    async select(sel, value) { await S.click(sel, { after: 200 }); await page.selectOption(sel, value); await sleep(900); },
    async spot(sel, ms = 0, pad = 8) {
      const { b } = await center(sel);
      await page.evaluate(([b, p]) => { const s = document.getElementById("rec-spot");
        Object.assign(s.style, { left: b.x - p + "px", top: b.y - p + "px", width: b.width + 2 * p + "px", height: b.height + 2 * p + "px" }); s.classList.add("on"); }, [b, pad]);
      if (ms) { await sleep(ms); await S.unspot(); }
    },
    async unspot() { await page.evaluate(() => document.getElementById("rec-spot").classList.remove("on")); await sleep(350); },
    async nav(view) {
      if (mobile) { await S.click("#menu-btn", { after: 600 }); }
      await S.click(`.nav-item[data-view="${view}"]`, { after: 1300 });
    },
  };
  return S;
}

// ------------------------------------------------------------------------------- scenes --
const desktop = async (S, page) => {
  await S.card("BioGas Portal", "Οδηγός πλοήγησης και λειτουργίας", "Πλατφόρμα λειτουργίας μονάδων βιοαερίου · δεδομένα επίδειξης", 5200);

  S.chapter("01 · Σήμερα");
  await S.cap("Η αρχική οθόνη δείχνει με μια ματιά την κατάσταση της μονάδας — τον πρωινό γύρο σε λιγότερο από ένα λεπτό.", 4200);
  await S.spot("#dash-scene"); await S.cap("Η μονάδα σε 3D: οι χωνευτές σε κλίμακα όγκου, η ΣΗΘ και ο πυρσός. Η γραμμή αερίου κινείται όσο δουλεύει η μηχανή.", 5200); await S.unspot();
  await S.point('#dash-scene a.tank[href="#uc-un1"]'); await S.cap("Κάθε χωνευτής δείχνει την κατάσταση με χρώμα και λέξη: Κανονικά, Προσοχή, Κρίσιμο.", 4000);
  await S.spot("#dash-stats"); await S.cap("Χθεσινή ηλεκτρική ενέργεια, διαθεσιμότητα ΣΗΘ και ενεργοί συναγερμοί.", 3800); await S.unspot();
  await S.click('#dash-scene a.tank[href="#uc-un2"]', { force: true, after: 1200 });
  await S.cap("Με ένα κλικ σε χωνευτή ανοίγει η κάρτα του, με όλα τα στοιχεία της ημέρας.", 3800);
  await S.spot('#uc-un2 .uc-kpis'); await S.cap("Ενέργεια, ώρες ΣΗΘ, μεθάνιο, θερμοκρασία, οργανικό φορτίο (OLR) και χρόνος παραμονής (HRT).", 4600); await S.unspot();
  await S.click('#uc-un2 details.issue summary', { after: 900 });
  await S.spot('#uc-un2 .uc-issues'); await S.cap("Οι συναγερμοί ομαδοποιούνται σε διάγνωση — εδώ «Πιθανή οξίνιση / υπερφόρτωση» — μαζί με τι να κάνετε.", 5200); await S.unspot();
  await S.spot('#uc-un2 .uc-lab'); await S.cap("Τελευταίες αναλύσεις με βελάκι τάσης και διάγραμμα 8 εβδομάδων. Η πράσινη ζώνη είναι το ιδανικό εύρος.", 5000); await S.unspot();
  await S.hide();

  S.chapter("02 · Τροφοδοσία");
  await S.nav("feeding");
  await S.cap("Ο σχεδιασμός σιτηρεσίου υπολογίζει ζωντανά OLR, HRT, αναμενόμενο μεθάνιο, ηλεκτρική ενέργεια και κόστος.", 4600);
  await S.select("#pl-unit", "un2");
  await S.spot("#pl-state"); await S.cap("Μαζί φορτώνεται η κατάσταση του χωνευτή: FOS/TAC, VFA και pH με την τάση τους.", 4200); await S.unspot();
  const first = '#pl-lines .pl-mass[data-i="0"]';
  const v = Number(await page.inputValue(first)) || 30;
  await S.type(first, Math.round(v * 0.6), { after: 600 });
  await S.spot("#pl-stats"); await S.cap("Κάθε αλλαγή ποσότητας ξαναϋπολογίζει αμέσως όλους τους δείκτες.", 3800); await S.unspot();
  if (await page.$("#pl-info")) { await S.spot("#pl-info"); await S.cap("Σε ασταθή χωνευτή, η μείωση φόρτισης επιβεβαιώνεται ως σωστή κίνηση και προτείνεται τι να κοπεί πρώτα.", 5000); await S.unspot(); }
  await S.type("#pl-note", "Μείωση φόρτισης λόγω ανόδου FOS/TAC");
  await S.cap("Η αιτία της αλλαγής καταγράφεται μαζί με την τροφοδοσία της ημέρας.", 3400);
  await S.click("#pl-commit", { after: 1500 });
  await S.spot("#fl-body"); await S.cap("Το ημερολόγιο τροφοδοσίας συγκρίνει την πραγματική με την αναμενόμενη απόδοση κάθε ημέρας.", 4400); await S.unspot();
  await S.hide();

  S.chapter("03 · Παραγωγή");
  await S.nav("production");
  await S.cap("Η ημερήσια εγγραφή λειτουργίας: ενέργεια, ώρες ΣΗΘ και πυρσού, μεθάνιο και θερμοκρασία.", 4200);
  await S.click("#pr-new", { after: 900 });
  await S.cap("Η φόρμα προτείνει τη χθεσινή ημέρα και ελέγχει τα φυσικά όρια πριν την αποθήκευση.", 4000);
  const today = await page.evaluate(() => localDate());
  await page.fill("#prf-date", today); await S.select("#prf-u", "un1");
  await S.type("#prf-ch4", "531");
  await S.click(".modal .foot .btn.primary", { after: 900 });
  await S.spot("#prf-msg"); await S.cap("Μια λάθος πληκτρολόγηση (CH₄ 531%) απορρίπτεται με σαφή εξήγηση.", 4000); await S.unspot();
  await S.type("#prf-ch4", "53.4"); await S.type("#prf-h", "23.5"); await S.type("#prf-el", "11650"); await S.type("#prf-temp", "40.8");
  await S.click(".modal .foot .btn.primary", { after: 1400 });
  await S.cap("Μία εγγραφή ανά χωνευτή και ημέρα — η βάση δεν επιτρέπει διπλοεγγραφές. Τα KPIs του μήνα ενημερώνονται αμέσως.", 4900);
  await S.hide();

  S.chapter("04 · Εργαστήριο");
  await S.nav("bulk");
  await S.cap("Καταχώριση αναλύσεων: ο τύπος δείγματος φέρνει μόνο τις σχετικές παραμέτρους.", 4000);
  await S.select("#b-kind", "digester");
  await S.type('#b-grid input[data-pid="p-fos_tac"]', "0.33"); await S.type('#b-grid input[data-pid="p-ph_dig"]', "7.6"); await S.type('#b-grid input[data-pid="p-vfa"]', "1250");
  await S.cap("Με την αποθήκευση ελέγχονται αμέσως τα όρια και οι τάσεις — π.χ. άνοδος FOS/TAC +0,05 σε 14 ημέρες.", 4600);
  await S.click("#b-save", { after: 1600 });
  await S.hide();

  S.chapter("05 · Συναγερμοί");
  await S.nav("alerts");
  await S.cap("Οι συναγερμοί ανοίγουν και κλείνουν αυτόματα από τα δεδομένα. Φαίνεται από πότε ισχύει ο καθένας.", 4400);
  await S.click("#al-body [data-ack]", { after: 800 });
  await S.type("#ack-c", "Ενημερώθηκε ο μηχανικός — νέο δείγμα αύριο το πρωί");
  await S.cap("Η επιβεβαίωση καταγράφει ποιος την έκανε και τι ενέργεια ακολουθεί.", 3800);
  await S.click(".modal .foot .btn.primary", { after: 1400 });
  if (await page.$("#al-recips")) { await S.spot("#al-recips"); await S.cap("Οι παραλήπτες λαμβάνουν συνοπτικό email για κάθε νέο ή κλιμακούμενο συναγερμό.", 4000); await S.unspot(); }
  await S.hide();

  S.chapter("06 · Βάρδια");
  await S.nav("shift");
  await S.spot("#sh-summary"); await S.cap("Η παράδοση βάρδιας ξεκινά από αυτόματη σύνοψη: τροφοδοσίες, παραγωγή, συναγερμοί και συμβάντα της βάρδιας.", 5000); await S.unspot();
  await S.click("#sh-addsum", { after: 500 });
  await S.type("#sh-body", "\nΠαραδίδω: Χωνευτής 2 υπό στενή παρακολούθηση.", { clear: false });
  await S.click("#sh-save", { after: 1200 });
  await S.type("#tk-title", "Δείγμα FOS/TAC Χωνευτή 2 αύριο 08:00");
  await S.click("#tk-add", { after: 1100 });
  await S.spot("#sh-tasks"); await S.cap("Οι εκκρεμότητες μεταφέρονται από βάρδια σε βάρδια μέχρι να κλείσουν.", 4000); await S.unspot();
  await S.hide();

  S.chapter("07 · Συμβάντα");
  await S.nav("incidents");
  await S.cap("Καταγραφή συμβάντων για επιθεώρηση και ασφαλιστική, με διάρκεια, ενέργειες και φωτογραφία.", 4200);
  await S.click("#inc-new", { after: 800 });
  await S.select("#if-kind", "chp_trip"); await S.select("#if-sev", "major"); await S.select("#if-unit", "un1");
  await S.type("#if-title", "Στάση ΣΗΘ — υψηλή θερμοκρασία ψύξης");
  await S.click(".modal .foot .btn.primary", { after: 1300 });
  await S.cap("Σοβαρό συμβάν σε εξέλιξη εμφανίζεται ως συναγερμός σε όλους· κλείνει μόλις δηλωθεί η λήξη. Κάθε συμβάν βγάζει αναφορά PDF.", 5200);
  await S.hide();

  S.chapter("08 · Συντήρηση ΣΗΘ");
  await S.nav("maintenance");
  await S.spot("#mt-body"); await S.cap("Οι εργασίες συντήρησης μετρούν μόνες τους τις ώρες λειτουργίας από την παραγωγή — ποια οφείλεται, ποια πλησιάζει.", 5200); await S.unspot();
  await S.click('#mt-body [data-mdone="mp4"]', { after: 700 });
  await S.type("#sf-notes", "Αλλαγή ενεργού άνθρακα");
  await S.click(".modal .foot .btn.primary", { after: 1300 });
  await S.cap("Με την καταγραφή της εργασίας ο μετρητής ωρών μηδενίζει.", 3400);
  await S.hide();

  S.chapter("09 · Έκτακτη ανάγκη");
  await S.nav("emergency");
  await S.spot("#em-contacts"); await S.cap("Τηλέφωνα έκτακτης ανάγκης με ένα πάτημα από το κινητό.", 3800); await S.unspot();
  await S.click('#em-cards details[data-scenario="gas_leak"] summary', { after: 900 });
  await S.spot('#em-cards details[data-scenario="gas_leak"]'); await S.cap("Κάρτες ενεργειών ανά σενάριο — η μονάδα τις προσαρμόζει στο δικό της σχέδιο έκτακτης ανάγκης.", 5000); await S.unspot();
  await S.hide();

  S.chapter("10 · Αναφορά λειτουργίας");
  await S.nav("opsreport");
  await S.cap("Μηνιαία αναφορά για τον ιδιοκτήτη και τις δηλώσεις: ενέργεια, ώρες ΣΗΘ και πυρσού, διαθεσιμότητα, πληρότητα εγγραφών.", 5200);
  await S.spot("#or-units"); await S.cap("Ανά χωνευτή — και εξαγωγή σε Excel ή εκτύπωση με ένα κλικ.", 3800); await S.unspot();
  await S.point("#or-xlsx"); await S.sleep(800);
  await S.hide();

  S.chapter("11 · Ισοζύγιο μάζας & ενέργειας");
  await S.nav("massbalance");
  const prev = await page.evaluate(() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return localMonth(d); });
  await page.fill("#mb-month", prev); await page.dispatchEvent("#mb-month", "change"); await S.sleep(1200);
  await S.cap("Κλείσιμο ισοζυγίου, απομάκρυνση οργανικής ουσίας (Van Kleeck) και βαθμοί απόδοσης της ΣΗΘ.", 4900);
  await S.spot("#mb-flow"); await S.cap("Η ροή μάζας από τα υποστρώματα στο βιοαέριο και το χώνευμα.", 3800); await S.unspot();
  await S.hide();

  S.chapter("12 · Αειφορία — RED III");
  await S.nav("red3");
  await S.select("#r3-unit", "un2");
  await S.cap("Μείωση εκπομπών με τις επίσημες τιμές της Οδηγίας RED III, έναντι του ορίου του άρθρου 29(10).", 4900);
  await S.select("#r3-dgst", "close");
  await S.spot("#r3-scen"); await S.cap("Σενάρια: π.χ. η αεροστεγής αποθήκευση χωνεύματος αυξάνει σημαντικά τη μείωση εκπομπών.", 4600); await S.unspot();
  await S.hide();

  S.chapter("13 · Διαχείριση");
  await S.nav("units");
  await S.click("#units-body [data-edit]", { after: 900 });
  await S.type("#u-eta", "42");
  await S.click("#u-dg-add", { after: 300 }); await S.type("#u-dg .dg-row:last-child .dg-name", "Κύριος χωνευτής"); await S.type("#u-dg .dg-row:last-child .dg-vol", "1500");
  await S.click("#u-dg-add", { after: 300 }); await S.type("#u-dg .dg-row:last-child .dg-name", "Μεταχωνευτής"); await S.type("#u-dg .dg-row:last-child .dg-vol", "1000");
  await S.spot("#u-dg", 0, 10); await S.cap("Κάθε μονάδα ορίζει τους χωνευτές της — ο συνολικός όγκος υπολογίζεται μόνος του — τον βαθμό απόδοσης της μηχανής και τα στοιχεία RED III.", 5600); await S.unspot();
  await S.click(".modal .head .btn", { after: 700 });
  await S.nav("feedstocks");
  await S.cap("Ο κατάλογος υποστρωμάτων: ξηρά και οργανική ουσία, δυναμικό μεθανίου, κόστος — με τις τιμές της μονάδας.", 4600);
  await S.nav("params");
  await S.cap("Όρια συναγερμών και συναγερμοί τάσης ανά παράμετρο. Τα αλλάζει μόνο ο διαχειριστής.", 4400);
  await S.nav("users");
  await S.cap("Χρήστες ανά μονάδα με ρόλους: διαχειριστής, χειριστής, αναγνώστης — με προσκλήσεις και έλεγχο δύο βημάτων.", 4900);
  await S.nav("audit");
  await S.cap("Το αρχείο ενεργειών καταγράφει κάθε αλλαγή: ποιος, τι και πότε.", 3800);
  await S.hide();
};

const phone = async (S, page) => {
  S.chapter("14 · Στο κινητό");
  await S.cap("Η ίδια εφαρμογή στο κινητό του χειριστή.", 3200);
  await S.point("#dash-scene"); await S.sleep(600);
  await page.evaluate(() => document.querySelector(".main").scrollBy({ top: 520, behavior: "smooth" })); await S.sleep(1200);
  await S.cap("Κάρτες αντί για πίνακες και μεγάλα κουμπιά — άνετα και με γάντια.", 3600);
  await S.nav("alerts");
  await S.cap("Συναγερμοί και επιβεβαίωση με ένα πάτημα.", 3200);
  await S.nav("emergency");
  await S.cap("Και τα τηλέφωνα έκτακτης ανάγκης πάντα διαθέσιμα.", 3200);
  await S.hide();
};

const outro = async S => {
  await S.card("BioGas Portal", "Λειτουργία, παρακολούθηση και συμμόρφωση της μονάδας σε ένα σημείο.", "Ευχαριστούμε", 5200);
};

prepareNarration();
const parts = [];
parts.push(await record("1_desktop", { width: 1600, height: 900, dsf: 1.2 }, desktop));
parts.push(await record("2_phone", { width: 390, height: 844, dsf: 2.6, mobile: true }, phone));
parts.push(await record("3_outro", { width: 1600, height: 900, dsf: 1.2 }, outro));
const list = path.join(work, "list.txt");
writeFileSync(list, parts.map(p => `file '${p}'`).join("\n"));
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list, "-c:v", "copy",
  ...(VOICE ? ["-af", "loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000"] : []), "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", OUT]);
rmSync(work, { recursive: true, force: true });
console.log("video:", OUT);

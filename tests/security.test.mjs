// Static security checks of the shipped pages (node --test tests/security.test.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const root = new URL("..", import.meta.url).pathname;
const index = readFileSync(root + "index.html", "utf8"), demo = readFileSync(root + "demo/index.html", "utf8");
const csp = html => (html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/) || [])[1] || "";

test("index.html: CSP and SRI hashes are current", () => {
  execFileSync("node", [root + "tools/security_headers.js", "--check"], { stdio: "pipe" });
});
test("demo/index.html: built with the current app (CSP matches)", () => {
  const { apply } = require(root + "tools/security_headers.js");
  assert.equal(csp(apply(demo, { baseDir: root + "demo", connect: [], img: [] })), csp(demo));
});
for (const [name, html] of [["index.html", index], ["demo/index.html", demo]]) {
  test(`${name}: strict CSP`, () => {
    const p = csp(html);
    assert.match(p, /default-src 'none'/); assert.match(p, /object-src 'none'/); assert.match(p, /base-uri 'none'/);
    assert.doesNotMatch(p, /script-src[^;]*'unsafe-(inline|eval)'/);
    assert.doesNotMatch(p, /script-src[^;]*(https?:|\*)/, "no third-party script origin");
  });
  test(`${name}: no external scripts or stylesheets, every script file pinned with SRI`, () => {
    assert.doesNotMatch(html, /<script src="https?:/); assert.doesNotMatch(html, /<link[^>]+rel="stylesheet"[^>]+href="https?:/);
    for (const m of html.matchAll(/<script src="[^"]+"([^>]*)>/g)) assert.match(m[1], /integrity="sha384-/);
  });
  test(`${name}: no inline event handlers, referrer off, anti-framing`, () => {
    assert.doesNotMatch(html.replace(/<script>[\s\S]*?<\/script>/g, ""), /\son[a-z]+="/i);
    assert.match(html, /<meta name="referrer" content="no-referrer">/);
    assert.match(html, /<style id="anti-frame">/);
  });
}
test("index.html: only the publishable key, never a secret one", () => {
  assert.doesNotMatch(index, /sb_secret_[A-Za-z0-9]/);
  for (const jwt of index.match(/eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) || [])
    assert.notEqual(JSON.parse(Buffer.from(jwt.split(".")[1], "base64url")).role, "service_role");
});

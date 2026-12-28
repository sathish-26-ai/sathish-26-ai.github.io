// Private counter, run in plain Node (no wrangler): the bundle with a stand-in Durable Object store.
// WORKER_MAIN=src/index.js is not supported here (src imports JSON); this always checks dist/interview-me.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { countHit, readStats, sameSecret } from "../src/core.js";

const memStore = () => {
  const m = new Map();
  return {
    m,
    get: async (k) => m.get(k), put: async (k, v) => void m.set(k, v), deleteAll: async () => m.clear(),
    delete: async (k) => { for (const x of [].concat(k)) m.delete(x); },
    list: async ({ prefix = "" } = {}) => new Map([...m].filter(([k]) => k.startsWith(prefix)).sort()),
  };
};

test("countHit counts events and people, caps a visitor, and forgets yesterday's hashes", async () => {
  const st = memStore(), d1 = Date.UTC(2026, 11, 28, 5), d2 = d1 + 86400000;
  assert.equal(await countHit(st, { event: "visit", visitor: "a", now: d1 }), true);
  await countHit(st, { event: "visit", visitor: "a", now: d1 });
  await countHit(st, { event: "visit", visitor: "b", now: d1 });
  await countHit(st, { event: "open", visitor: "a", now: d1 });
  assert.equal(await countHit(st, { event: "nonsense", visitor: "a", now: d1 }), false);
  for (let i = 0; i < 5; i++) await countHit(st, { event: "open", visitor: "spam", now: d1, perVisitorDay: 3 });
  let s = await readStats(st, d1, 2);
  assert.deepEqual(s.total.visit, { count: 3, people: 2 });
  assert.deepEqual(s.total.open, { count: 4, people: 2 });
  assert.equal(s.since, "2026-12-28");
  await countHit(st, { event: "visit", visitor: "a", now: d2 });
  assert.equal([...st.m.keys()].filter((k) => k.startsWith("seen:")).length, 1, "only today's visitor hash is kept");
  s = await readStats(st, d2, 2);
  assert.deepEqual(s.days[0].visit, { count: 1, people: 1 });
  assert.deepEqual(s.days[1].visit, { count: 3, people: 2 });
  assert.deepEqual(s.total.visit, { count: 4, people: 3 });
  assert.ok(!JSON.stringify([...st.m]).includes("1.2.3.4"));
});

test("sameSecret matches only the exact key", async () => {
  assert.equal(await sameSecret("abc", "abc"), true);
  assert.equal(await sameSecret("abd", "abc"), false);
  assert.equal(await sameSecret("", "abc"), false);
  assert.equal(await sameSecret("abc", undefined), false);
});

async function loadBundle(extra = {}) {
  const code = readFileSync(new URL("../dist/interview-me.js", import.meta.url), "utf8").replace(
    'import { DurableObject } from "cloudflare:workers";',
    "class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }");
  const f = mkdtempSync(tmpdir() + "/iv-") + "/w.mjs";
  writeFileSync(f, code);
  const mod = await import(f);
  const objs = new Map();
  const GUARD = { idFromName: (n) => n, get: (id) => objs.get(id) || objs.set(id, new mod.Guard({ storage: memStore() }, {})).get(id) };
  const env = { GUARD, ADMIN_KEY: "s3cret-key", ALLOWED_ORIGIN: "https://sathish-26-ai.github.io", TEST_AI: "echo", TTS: "off", ...extra };
  const waits = [];
  const call = async (path, init = {}, ip = "1.2.3.4") => {
    const r = await mod.default.fetch(new Request("https://w.example" + path, { ...init, headers: { "CF-Connecting-IP": ip, ...(init.headers || {}) } }), env, { waitUntil: (p) => waits.push(p) });
    await Promise.all(waits);
    return r;
  };
  return { call };
}

const SITE = { Origin: "https://sathish-26-ai.github.io" };

test("bundle: clicks count, only the admin key reads them, the stats page is served", async () => {
  const { call } = await loadBundle();
  assert.equal((await call("/hit", { method: "POST", body: "visit", headers: SITE })).status, 204);
  assert.equal((await call("/hit", { method: "POST", body: "open", headers: SITE })).status, 204);
  assert.equal((await call("/hit", { method: "POST", body: "open", headers: SITE }, "5.6.7.8")).status, 204);
  assert.equal((await call("/hit", { method: "POST", body: "open", headers: { Origin: "https://evil.example" } })).status, 403);
  assert.equal((await call("/hit", { method: "POST", body: "ask", headers: SITE })).status, 400, "the page can't fake questions");
  const asked = await call("/ask", { method: "POST", headers: { ...SITE, "content-type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "What does Sathish do?" }] }) });
  assert.equal(asked.status, 200);

  assert.equal((await call("/stats.json")).status, 401);
  assert.equal((await call("/stats.json", { headers: { Authorization: "Bearer wrong" } })).status, 401);
  const r = await call("/stats.json", { headers: { Authorization: "Bearer s3cret-key" } });
  assert.equal(r.status, 200);
  const s = await r.json();
  assert.deepEqual(s.total.open, { count: 2, people: 2 });
  assert.deepEqual(s.total.visit, { count: 1, people: 1 });
  assert.deepEqual(s.total.ask, { count: 1, people: 1 });
  assert.equal(s.days.length, 14);

  const page = await call("/stats");
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /Interview me counts/);
  assert.ok(!html.includes("s3cret-key"));
  assert.equal((await call("/health")).status, 200);
});

test("bundle: natural voice still works after the rebuild", async () => {
  const { call } = await loadBundle({ TTS: "on", TEST_TTS: "fake" });
  const g = await call("/greeting.mp3");
  assert.equal(g.status, 200);
  assert.equal(g.headers.get("content-type"), "audio/mpeg");
  const a = await (await call("/ask", { method: "POST", headers: { ...SITE, "content-type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "hi" }], voice: true }) })).json();
  assert.ok(a.answer && a.audio);
});

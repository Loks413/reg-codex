#!/usr/bin/env node
/*
 * verify.mjs — checks every official source link in data.json is reachable,
 * then stamps the result (last checked date, live count, any dead links).
 *
 * This is the "updates before it's displayed" step: run it in CI on every deploy
 * (and on a weekly cron). Vercel then serves the freshly verified data.json, so
 * the page always shows an honest "checked <date>" trust signal.
 *
 * Requires Node 18+ (global fetch). No dependencies.
 *   node verify.mjs            # check + stamp, never fails the build
 *   node verify.mjs --strict   # exit 1 if any link is unreachable
 */
import { readFile, writeFile } from "node:fs/promises";

const DATA_PATH = new URL("./data.json", import.meta.url);
const TIMEOUT_MS = 15000;
const CONCURRENCY = 6;
const STRICT = process.argv.includes("--strict");

const data = JSON.parse(await readFile(DATA_PATH, "utf8"));

// map each unique URL back to the entry codes that use it (handy for triage)
const byUrl = {};
for (const e of data.entries) {
  if (!e.src) continue;
  (byUrl[e.src] ||= []).push(e.code);
}
const urls = Object.keys(byUrl);
console.log(`Checking ${urls.length} unique source links (timeout ${TIMEOUT_MS}ms)...\n`);

async function check(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    // Many government servers reject HEAD, so use GET and follow redirects.
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: ctrl.signal,
      headers: { "user-agent": "reg-codex-linkcheck/1.0 (+portfolio project)" }
    });
    clearTimeout(timer);
    return { url, status: res.status, ok: res.status < 400 };
  } catch (err) {
    clearTimeout(timer);
    return { url, status: 0, ok: false, error: String(err && err.name || err) };
  }
}

const results = [];
for (let i = 0; i < urls.length; i += CONCURRENCY) {
  const batch = urls.slice(i, i + CONCURRENCY);
  const settled = await Promise.all(batch.map(check));
  for (const r of settled) {
    const tag = r.ok ? "ok " : "DEAD";
    console.log(`  ${tag} [${r.status || r.error}] ${r.url}`);
  }
  results.push(...settled);
}

const dead = results
  .filter(r => !r.ok)
  .map(r => ({ url: r.url, status: r.status, error: r.error || null, entries: byUrl[r.url] }));
const ok = results.length - dead.length;
const today = new Date().toISOString().slice(0, 10);

data.meta = data.meta || {};
data.meta.lastChecked = today;
data.meta.linksTotal = results.length;
data.meta.linksOk = ok;
data.meta.dead = dead;

await writeFile(DATA_PATH, JSON.stringify(data, null, 2) + "\n", "utf8");

console.log(`\n${ok}/${results.length} links live — stamped data.json (checked ${today}).`);
if (dead.length) {
  console.log(`\n${dead.length} need a look (a 403 can be bot-blocking, not a real break):`);
  for (const d of dead) console.log(`  [${d.status || d.error}] ${d.entries.join(", ")} -> ${d.url}`);
}
if (STRICT && dead.length) {
  console.error("\n--strict: failing because some links are unreachable.");
  process.exit(1);
}

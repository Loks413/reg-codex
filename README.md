# EU Pharmaceutical Regulatory Codex

A curated, **self-verifying** reference index of the EU pharmaceutical regulatory framework — from the founding Directives and EudraLex Volume 4 (GMP) through GDP, clinical trials, pharmacovigilance, the pharmacopoeias, ICH quality guidelines and the ISO standards that support them.

It is built to answer one question fast: **which instrument governs what I'm doing, and in what order of authority.** A hierarchy cover explains how the layers relate, a guided "which to follow" picker maps an activity to its instruments, and a searchable index links each one to its specific official document.

## Why this isn't just a web search

A search engine returns everything, live, ranked by popularity. This does the opposite — it is a small, vetted set with three things search can't give you:

- **Hierarchy.** It encodes which layer overrides which (binding law > guidelines you're inspected against > adopted ICH > voluntary ISO), so you know how to resolve a conflict.
- **Task-to-instrument mapping.** "Sterile manufacturing" resolves to Annex 1, then qualification/validation, then ICH Q9, then ISO 14644 — the ordering a newcomer lacks.
- **Scope and trust.** Every link points to the official source (EUR-Lex, European Commission, EMA, EDQM, USP, ISO), and each EudraLex annex deep-links to *its own* PDF rather than a shared landing page.

The honest tradeoff of a curated index is staleness. This project addresses that directly (below).

## How "verified before it's displayed" works

A static page in a browser **cannot** scrape the EC / EUR-Lex / ICH sites live — those servers don't send CORS headers, and there's no public "current annex list" API. So verification happens at **build time**, not in the visitor's browser:

1. `verify.mjs` fetches every unique source URL in `data.json`, follows redirects, and records the HTTP status.
2. It stamps `data.json` with `lastChecked`, `linksOk / linksTotal`, and a list of any `dead` links (with the affected entry codes).
3. The site header shows that stamp — e.g. *"✓ 53/53 sources live · checked 2026-07-06"* — or flags links that need review.
4. On Vercel this runs as the **build command**, so every deploy serves freshly verified data. A weekly GitHub Action re-runs it between deploys and commits the refreshed stamp, which triggers a redeploy.

A `403` from a government server usually means bot-blocking rather than a broken link, so the verifier is **non-strict by default** (it never fails a deploy) and simply surfaces anything worth a human glance. Use `--strict` to fail the build on any unreachable link.

## Project structure

```
index.html                     Presentation + interaction (loads data.json)
data.json                      All content: entries, categories, tiers, activities, meta
verify.mjs                     Link checker; stamps data.json (Node 18+, no deps)
manifest.json                  PWA manifest — makes the app installable
sw.js                          Service worker — offline cache
icons/                         App icons (192, 512, maskable, apple-touch, favicon)
package.json                   "build" = node verify.mjs
.github/workflows/verify.yml   Weekly re-verification + redeploy
```

Content is fully separated from presentation, so updating a regulation means editing `data.json` only.

## Install as an app (PWA)

The Codex is a Progressive Web App, so once deployed over HTTPS (Vercel does this automatically) it can be installed to a phone or desktop home screen and **used offline** — handy for reference on-site or in an audit room with no signal.

- **Install:** open the deployed URL, then use the browser's install control (an install icon in the desktop address bar, or "Add to Home Screen" on mobile). The app also shows an "Install app" button when the browser reports it's installable.
- **Offline:** a service worker (`sw.js`) precaches the app shell and `data.json`. The index and guidance work with no connection; `data.json` refreshes in the background when you're back online, so the "checked" stamp stays current. Official-source links, being external documents, still need a connection to open.
- **Requirements:** service workers require HTTPS (or `localhost`). They won't register from a `file://` path — serve the folder (see below).

## Deploy on Vercel

1. Push this folder to a GitHub repo and import it at [vercel.com/new](https://vercel.com/new).
2. Project settings:
   - **Framework preset:** Other
   - **Build command:** `npm run build`  (runs `verify.mjs`, which stamps `data.json`)
   - **Output directory:** `.`  (the repo root — it's a static site)
3. Deploy. The build verifies links first, then Vercel serves the static files.

> Vercel's build runs in the cloud with open network access, so it can reach the EU sites that a browser (and some sandboxes) cannot.

## Run locally

`index.html` fetches `data.json`, so it must be served over HTTP — opening the file directly hits the browser's `file://` fetch restriction.

```bash
npm run preview        # serves the folder at http://localhost:3000
# or:  npx serve .     # or:  python3 -m http.server
node verify.mjs        # check links and refresh the stamp
```

## Maintaining it

- **Add or edit a regulation:** edit `data.json` (`entries` array). Fields: `code`, `title`, `cat`, `status`, `statusLabel`, `scope`, `detail`, `applies`, `points`, `related`, `kw` (search keywords), `src` (official URL).
- **Add a category or activity:** extend `categories` / `groupOrder` / `activities` in `data.json`.
- **Keep links honest:** let CI do it, or run `node verify.mjs` before publishing.

## Scope and limitations

- Entries are **plain-language orientation summaries**, not the legal text. Cite the official source, not this index.
- Pharmacopoeia (Ph. Eur., USP-NF, BP) and ISO texts are copyrighted and sold under licence; links point to the publisher's catalogue, not full text.
- EC document IDs can change when an annex is re-published; the verifier is what catches that.
- ICH (beyond the EU-adopted Q9) and the GVP modules currently link to their hub pages rather than each individual PDF — a straightforward next extension.

## License

Code is free to reuse. The linked regulatory and standards documents remain the property of their respective publishers.

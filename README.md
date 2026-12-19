# Personal Portfolio Website

Ashar Farooq's personal website: a static, single-page site (built on a [BootstrapMade](https://bootstrapmade.com/) template) with About, Skills, Resume, Portfolio and Major Life Happenings sections, plus an "Ask me" chat about Ashar. Hosted on Vercel.

Live site: https://asharfarooq.xyz

## Features

- Sidebar with in-page navigation and social/profile icon links.
- Portfolio cards with technology filters and lightbox screenshots.
- "Recent work" block filled at load time by `assets/js/recent.js` from the AI portfolio's `projects.json`; it stays hidden if that fetch fails.
- "Ask me" chat (`assets/js/ask.js`) backed by a Vercel serverless function, `api/ask.js`, which streams answers from the Anthropic Messages API using this page plus public data from the `ashar-mcp` repo.

## Tech stack

- HTML, CSS, vanilla JavaScript
- Vendored libraries in `assets/vendor/`: Bootstrap, Bootstrap Icons, Boxicons, AOS, GLightbox, Isotope, Typed.js
- Vercel (static hosting, `api/ask.js` serverless function, redirects in `vercel.json`)

## Running locally

No build step or `package.json`. Serve the repository root:

```bash
python3 -m http.server 8000   # http://localhost:8000
```

The "Ask me" chat needs the `/api/ask` function, which only runs on Vercel (or `vercel dev`) with `ANTHROPIC_API_KEY` set and a shared Upstash Redis store (`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`, or the `KV_REST_API_URL` and `KV_REST_API_TOKEN` that Vercel's Upstash integration sets). Without the store the function returns 503 and never calls Anthropic. The store holds the per-IP limit (20 questions per 10 minutes) and a global daily cap shared by every instance (`ASK_DAILY_LIMIT`, default 300). Optional: `ANTHROPIC_MODEL`, `ANTHROPIC_BASE_URL`, `ASHAR_DATA_BASE`, `ASK_HISTORY_SECRET` (signs answers so the page cannot forge assistant turns; defaults to a key derived from `ANTHROPIC_API_KEY`).

Tests for `api/ask.js` (Node's built-in test runner, no install needed):

```bash
node --test
```

## Project structure

```
index.html        The whole site
assets/css/       style.css, ask.css
assets/js/        main.js, ask.js, recent.js
assets/img/       Profile, favicon and portfolio images
assets/vendor/    Third-party libraries
api/ask.js        "Ask me" serverless function
test/             Tests for api/ask.js
vercel.json       Function config and redirects
```

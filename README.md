# Personal Portfolio Website

Ashar Farooq's personal website: a static site (built on a [BootstrapMade](https://bootstrapmade.com/) template) with About, Skills, Resume, Portfolio and Major Life Happenings sections, a standalone `/now` page, and an "Ask me" chat about Ashar. Hosted on Vercel.

Live site: https://asharfarooq.xyz

## Features

- Sidebar with in-page navigation, social/profile icon links, and a `/now` link in the footer.
- Standalone `/now` page (`now/index.html`) covering current work, side projects, reading, and travel.
- About section travel counts (countries and US states) filled at load time by `assets/js/main.js` from `farooqashar/farooqashar`'s `data/travel.json` (synced weekly from Notion).
- Portfolio cards with technology filters and lightbox screenshots.
- "Recent work" block filled at load time by `assets/js/recent.js` from the AI portfolio's `projects.json`; it stays hidden if that fetch fails.
- "Ask me" chat (`assets/js/ask.js`) backed by a Vercel serverless function, `api/ask.js`, which streams answers from the Anthropic Messages API using this page plus public JSON from the `ashar-mcp` repo and `farooqashar/farooqashar`'s `data/travel.json`.

## Tech stack

- HTML, CSS, vanilla JavaScript
- Vendored libraries in `assets/vendor/`: Bootstrap, Bootstrap Icons, Boxicons, AOS, GLightbox, Isotope, Typed.js
- Vercel (static hosting, `api/ask.js` serverless function, redirects in `vercel.json`)

## Running locally

No build step or `package.json`. Serve the repository root:

```bash
python3 -m http.server 8000   # http://localhost:8000
```

The "Ask me" chat needs the `/api/ask` function, which only runs on Vercel (or `vercel dev`) with `ANTHROPIC_API_KEY` set. Optional: `ANTHROPIC_MODEL`, `ANTHROPIC_BASE_URL`, `ASHAR_DATA_BASE`, `ASHAR_VISITED_URL`.

Tests for `api/ask.js` and the `/now` page (Node's built-in test runner, no install needed):

```bash
node --test
```

## Project structure

```
index.html        Main portfolio page
now/              Standalone /now page (index.html)
assets/css/       style.css, ask.css, now.css
assets/js/        main.js, ask.js, recent.js
assets/img/       Profile, favicon and portfolio images
assets/vendor/    Third-party libraries
api/ask.js        "Ask me" serverless function
test/             Tests for api/ask.js (ask.test.js) and /now (now.test.js)
vercel.json       Function config and redirects
```

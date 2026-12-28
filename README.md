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

The "Ask me" chat needs the `/api/ask` function, which runs on Vercel or with `vercel dev`. Set these environment variables:

- **Required:** `ANTHROPIC_API_KEY` and one Redis credential pair: `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` (Upstash Redis) or `KV_REST_API_URL` + `KV_REST_API_TOKEN` (Vercel KV). The shared store enforces the per-IP and daily limits. Without it configured, the chat returns HTTP 503 ("The chat is not configured yet.").
- **Optional:**
  - `ANTHROPIC_MODEL` (defaults to `claude-haiku-5-5`) and `ANTHROPIC_BASE_URL` (defaults to `https://api.anthropic.com`).
  - `ASHAR_DATA_BASE` overrides the base URL for the public `ashar-mcp` timeline and travel data. `ASHAR_VISITED_URL` overrides the URL for the public profile repo's `data/travel.json`.
  - `ASK_DAILY_LIMIT` caps paid calls across all visitors (default: 300 per UTC day).
  - `ASK_HISTORY_SECRET` is the HMAC secret for signed chat history. It falls back to `ANTHROPIC_API_KEY` when unset, so rotating the API key in that case invalidates existing signed history.

For `POSTHOG_KEY` and `POSTHOG_HOST`, see [Homepage experiment](#homepage-experiment).

## Homepage experiment

1. In [PostHog Experiments](https://app.posthog.com/experiments) (or [PostHog EU](https://eu.posthog.com/experiments)), create a web experiment with flag key `homepage-v86-experiment`. Use 100% rollout eligibility and two variant keys: `control` at 90%, `v86` at 10%. Keep the default exposure event, `$feature_flag_called`.
2. Set the primary conversion metric to visitors who perform `goal_click` after exposure. Use event property `goal` to break out `project`, `resume`, and `contact`.
3. In [PostHog project settings](https://app.posthog.com/settings/project) (or [EU project settings](https://eu.posthog.com/settings/project)), copy the **Project API Key**, not a personal API key. In the portfolio's Vercel project under **Settings → Environment Variables**, set that value as `POSTHOG_KEY` for Production (and Preview if needed for analytics). For an EU project, also set `POSTHOG_HOST=https://eu.i.posthog.com`; US is the default. Vercel applies environment changes to new deployments.
4. Check `/?variant=v86` and `/?variant=control` on the preview deployment. QA overrides neither change assignments nor send experiment analytics. Launch the experiment after deploying to production. The homepage rechecks PostHog using the same visitor ID on each request; if the flag is off, PostHog is unavailable, or the key is missing, visitors see the current site without recording an exposure.

The homepage is served at `/` in both variants. `/v86/index.html` is also available for standalone visual testing without experiment analytics.

### Tests

Tests for the experiment, `api/ask.js`, and the `/now` page (Node's built-in test runner, no install needed):

```bash
node --test
```

## Project structure

```
index.html        Main portfolio page
middleware.js     Sticky homepage experiment routing
v86/              Alternate homepage (static HTML, CSS and JS)
now/              Standalone /now page (index.html)
assets/css/       style.css, ask.css, now.css
assets/js/        main.js, ask.js, recent.js, ab-analytics.js
assets/img/       Profile, favicon and portfolio images
assets/vendor/    Third-party libraries
api/ask.js        "Ask me" serverless function
api/ph-config.js  Public PostHog browser configuration
test/             Tests for the homepage experiment (ab.test.js), api/ask.js (ask.test.js), and /now (now.test.js)
vercel.json       Function config and redirects
```



# Agent Rules <!-- tessl-managed -->

@.tessl/RULES.md follow the [instructions](.tessl/RULES.md)

## Editing index.html

- The sidebar navigation menu (`<nav id="navbar">`) holds only in-page section links (`#mainTop`, `#about`, `#resume`, `#portfolio`, `#life`). Do not add external links or new menu entries there unless the issue explicitly asks for a menu item.
- Put a new external profile or booking link in the sidebar icon row (`<div class="social-links">` under the profile picture). Build it like the other entries: `target="_blank"`, `rel="noopener"`, a class named for the destination, a `title` and a matching `aria-label`, and a Boxicons `<i class="bx ...">` icon.
- When a change adds or removes items in a row of repeated items (the `.social-links` icon row, the Skills `.skill-group` blocks, Portfolio cards), look at the rendered section before opening the PR. Where several items share a line, the last line should not hold a single item, and items in the same line should line up. A layout that puts one item per line by design passes. Each Skills `.skill-group` is `col-12` at every width: at 992px and wider its heading sits in a fixed 270px column beside the tags, so check that the headings line up with their first row of tags. Portfolio cards (`col-lg-4 col-md-6`) stack one per line at the 390px check. The icon row wraps at five icons per line (`max-width` on `#header .profile .social-links` in `assets/css/style.css`), so an eleventh icon would sit alone: adjust that rule in the same PR rather than leaving it. Say in the PR description how the row looks after the change.
- Each Portfolio card (`.portfolio-item` under `#portfolio`) carries one `filter-*` class for every filter in `#portfolio-flters` that its `.portfolio-tech` line names, and no others: React and Next.js → `filter-react`; Node.js and Express → `filter-node`; Flask → `filter-flask` and `filter-python`; Python and Django → `filter-python`; Vue → `filter-vue`; APIs and GraphQL → `filter-apis`. Tech with no filter (PHP, Angular, Arduino, Unity) needs no class. When you add or edit a card, its tech line or a filter, update the classes in the same PR and click each affected filter in the browser.
- When an issue leaves placement open, use the icon row and say so in the PR description.

## Checking the page in a browser

- No browser is preinstalled. For any layout, CSS or JS change, install Playwright once in `/tmp`, outside the repo: `(mkdir -p /tmp/pw && cd /tmp/pw && npm init -y >/dev/null && npm i playwright@1 pngjs pixelmatch && npx playwright install --with-deps chromium)` (about 40s). The parentheses run it in a subshell, so your shell stays in the repo. `--with-deps` is required, or Chromium fails to launch for missing system libraries.
- Serve the repo with `python3 -m http.server 8765 --directory "$(git rev-parse --show-toplevel)" & SERVER=$!` and stop it with `kill $SERVER` as its own command. Never use `pkill -f http.server`: the pattern matches your own shell's command line and kills it, skipping everything chained after it.
- Check desktop (1440px) and phone (390px) widths.
- Pillow (PIL) is not installed. To compare before/after screenshots, use `cmp before.png after.png` when you expect identical bytes, and otherwise use `pixelmatch` with `pngjs` from `/tmp/pw`. `pixelmatch` is an ES module, so import it: `(cd /tmp/pw && node --input-type=module -e "import fs from 'fs'; import {PNG} from 'pngjs'; import pixelmatch from 'pixelmatch'; const [a, b] = process.argv.slice(1).map(f => PNG.sync.read(fs.readFileSync(f))); if (a.width !== b.width || a.height !== b.height) throw new Error('sizes differ'); console.log(pixelmatch(a.data, b.data, null, a.width, a.height, {threshold: 0.1}), 'of', a.width * a.height, 'pixels differ')" /tmp/before.png /tmp/after.png)` (checked with pngjs 7.0.0 and pixelmatch 8.0.0). Report the changed-pixel count in the PR description.

## Ask-me chat (api/ask.js)

- `api/ask.js` ends every streamed answer with exactly one marker. It sends `DONE_MARK` only when `message_stop` arrived, nothing failed, and `stop_reason` is in `COMPLETE_STOPS` (`end_turn`, `stop_sequence`). Otherwise it sends `FAIL_MARK`, including for an early end of stream, `max_tokens` and `refusal`.
- Never treat reaching the end of the stream as success by itself.
- A finished answer is `text + SIG_MARK + signature + DONE_MARK`. The signature is an HMAC over the question and the answer, and the page sends it back as `sig` on that assistant turn. The server drops any assistant turn without a valid signature, together with the question before it.
- The marker values (`DONE_MARK`, `FAIL_MARK`, `SIG_MARK`) are copied in `api/ask.js`, `assets/js/ask.js` and `test/ask.test.js`, so change all three together.
- Every paid call must pass the shared Redis counters (per-IP limit and the global `ASK_DAILY_LIMIT`). Keep the function failing closed (503) when the store is not configured or unavailable.
- After changing `api/ask.js`, run `node --test` from the repository root. It needs no install (there is no `package.json`). Do not use `node --test test/`, which runs no tests on Node 22+. Report the pass/fail counts in the PR.

## Line endings

- Files in this repo do not all share one line ending (at the time of writing `assets/js/main.js` is CRLF, `index.html` and `assets/css/style.css` are LF). Check a file with `file <path>` before editing and keep its existing endings.
- When editing with Python, open files with `newline=""` (or in binary mode) so CRLF is not rewritten, and use `\r\n` in replacement text for CRLF files.
- Before committing, run `git diff --stat` and check it only counts the lines you changed, not the whole file.

## Writing instructions (AGENTS.md, README.md, code comments)

- Before committing a shell command to AGENTS.md, README.md or a code comment, run it exactly as written, in the order the text gives, in one shell started from the directory it names (the repository root unless it says otherwise). Put the commands and their results in the PR description. A command suggested in the issue is not verified: if it fails, write the one that works and say in the PR why it differs.
- Before committing a rule about existing markup or layout (for example a bullet under `## Editing index.html`), check it against the current `index.html` and the rendered page at 1440px and 390px. Name in the PR any existing item the rule would flag. If the rule flags a layout that is fine by design, fix the rule, not the page.
- This applies to documentation-only PRs too: "no layout change, so no browser check" does not cover a new layout rule.

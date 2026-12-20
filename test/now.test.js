const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function readPage(...parts) {
  return fs.readFileSync(path.join(__dirname, "..", ...parts), "utf8");
}

test("the personal homepage links to a standalone /now page", () => {
  const home = readPage("index.html");
  const now = readPage("now", "index.html");

  assert.match(home, /<a\b[^>]*href="\/now"[^>]*>\/now<\/a>/);
  assert.match(home, /<footer\b[^>]*>[\s\S]*?href="\/now"[\s\S]*?<\/footer>/);
  assert.doesNotMatch(home, /<nav\b[^>]*>(?:(?!<\/nav>)[\s\S])*?href="\/now"/);
  assert.match(
    now,
    /<link\b[^>]*rel="canonical"[^>]*href="https:\/\/asharfarooq\.xyz\/now"/
  );
  assert.match(now, /<h1>Now<\/h1>/);
  assert.match(now, /<a\b[^>]*href="\/"[^>]*>/);
  assert.match(now, /Last updated: <time datetime="\d{4}-\d{2}">[^<]+<\/time>/);
  assert.match(now, /<a\b[^>]*href="https:\/\/nownownow\.com\/"/);
});

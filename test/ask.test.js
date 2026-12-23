// Tests for api/ask.js. Run with `node --test` (or `node --test test/*.test.js`) from the repository root.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const HANDLER = path.join(__dirname, '..', 'api', 'ask.js');
const DONE_MARK = '\u0000OK';
const FAIL_MARK = '\u0000ERR';

process.env.ANTHROPIC_API_KEY = 'test-key';

function load(model) {
  if (model) process.env.ANTHROPIC_MODEL = model;
  else delete process.env.ANTHROPIC_MODEL;
  delete require.cache[HANDLER];
  return require(HANDLER);
}

function sse(events) {
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

function answer(stopReason) {
  return sse([
    { type: 'message_start', message: {} },
    { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } },
    { type: 'content_block_stop', index: 0 },
    { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'He has worked on several projects, including' } },
    { type: 'content_block_stop', index: 1 },
    { type: 'message_delta', delta: { stop_reason: stopReason }, usage: {} },
    { type: 'message_stop' },
  ]);
}

// Serves the profile JSON files and the Messages API stream, and records the Messages API request body.
function stubFetch(stream) {
  const calls = [];
  global.fetch = async (url, opts) => {
    if (String(url).endsWith('/v1/messages')) {
      calls.push(JSON.parse(opts.body));
      return new Response(stream, { status: 200 });
    }
    return new Response('{}', { status: 200 });
  };
  return calls;
}

let ip = 0;
async function ask(handler) {
  const req = { method: 'POST', headers: { 'x-forwarded-for': `10.0.0.${++ip}` }, body: { messages: [{ role: 'user', content: 'What has he built?' }] } };
  let out = '';
  const res = {
    writableEnded: false,
    statusCode: 200,
    on() {},
    status(code) { this.statusCode = code; return this; },
    json(body) { out = JSON.stringify(body); this.writableEnded = true; return this; },
    writeHead(code) { this.statusCode = code; },
    write(chunk) { out += chunk; },
    end(chunk = '') { out += chunk; this.writableEnded = true; },
  };
  await handler(req, res);
  return { status: res.statusCode, body: out };
}

for (const stopReason of ['max_tokens', 'refusal', null]) {
  test(`stop_reason ${stopReason} ends with FAIL_MARK and is logged`, async (t) => {
    const handler = load();
    stubFetch(answer(stopReason));
    const logged = [];
    t.mock.method(console, 'error', (...args) => logged.push(args.map(String).join(' ')));
    const { status, body } = await ask(handler);
    assert.strictEqual(status, 200);
    assert.ok(body.endsWith(FAIL_MARK), JSON.stringify(body));
    assert.ok(logged.some((l) => l.includes(`stop_reason: ${stopReason}`)), logged.join('\n'));
  });
}

for (const stopReason of ['end_turn', 'stop_sequence']) {
  test(`stop_reason ${stopReason} ends with DONE_MARK`, async () => {
    const handler = load();
    stubFetch(answer(stopReason));
    const { body } = await ask(handler);
    assert.strictEqual(body, `He has worked on several projects, including${DONE_MARK}`);
  });
}

test('default model request has a larger max_tokens and low effort', async () => {
  const handler = load();
  const calls = stubFetch(answer('end_turn'));
  await ask(handler);
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].model, 'claude-haiku-5-5');
  assert.ok(calls[0].max_tokens >= 2000, `max_tokens ${calls[0].max_tokens}`);
  assert.strictEqual(calls[0].output_config?.effort, 'low');
});

test('models that reject effort get no output_config.effort', async () => {
  for (const model of ['claude-haiku-4-5', 'claude-sonnet-4-5', 'claude-3-5-haiku-latest']) {
    const handler = load(model);
    const calls = stubFetch(answer('end_turn'));
    await ask(handler);
    assert.strictEqual(calls[0].model, model);
    assert.strictEqual(calls[0].output_config?.effort, undefined, model);
  }
  load();
});

test('profile strips page markup and decodes supported entities once', async (t) => {
  const handler = load();
  const calls = stubFetch(answer('end_turn'));
  t.mock.method(console, 'error', () => {});
  t.mock.method(fs, 'readFileSync', () => [
    '<!DOCTYPE html><!-- ignore > this -->',
    '<NAV aria-label="primary"><nav>nested menu</nav>',
    '<script>const tag = "</nav>";</script>home menu</NAV>',
    '<SCRIPT>if (x < y) ignored();</SCRIPT ><style>.hidden { display: none }</style>',
    '<p title="a > b">Research&nbsp;&amp; Design&#39;s work &rsquo;24</p>',
    '<nav-card>Recent projects</nav-card><br>',
    '<p>&amp;lt; &amp;amp; &amp;#39; &copy;</p>',
  ].join('\n'));
  await ask(handler);
  const website = calls[0].system[1].text.split('\n\n')[0];
  assert.strictEqual(website, [
    'PROFILE:',
    'WEBSITE (asharfarooq.xyz):',
    "Research & Design's work '24",
    'Recent projects',
    '&lt; &amp; &#39; &copy;',
  ].join('\n'));
});

test('profile handles a page without visible text', async (t) => {
  const handler = load();
  const calls = stubFetch(answer('end_turn'));
  t.mock.method(console, 'error', () => {});
  t.mock.method(fs, 'readFileSync', () => '<nav>Menu</nav><script>ignored');
  await ask(handler);
  assert.strictEqual(calls[0].system[1].text.split('\n\n')[0], 'PROFILE:\nWEBSITE (asharfarooq.xyz):');
});

test('an unreadable page returns the upstream failure response', async (t) => {
  const handler = load();
  const calls = stubFetch(answer('end_turn'));
  t.mock.method(console, 'error', () => {});
  t.mock.method(fs, 'readFileSync', () => { throw new Error('index.html unreadable'); });
  const { status, body } = await ask(handler);
  assert.strictEqual(status, 502);
  assert.deepStrictEqual(JSON.parse(body), { error: 'Something went wrong. Try again.' });
  assert.strictEqual(calls.length, 0);
});

test('profile includes the places-visited lists synced from Notion', async (t) => {
  const handler = load();
  const visited = {
    countries: { count: 2, names: ['Moldova', 'USA'] },
    us_states: { count: 1, names: ['New York'] },
    cities: { count: 2, names: ['Cambridge', 'Cambridge'] },
    airports: { count: 1, names: ['JFK'] },
    airlines: { count: 1, names: ['LOT'] },
  };
  const calls = [];
  global.fetch = async (url, opts) => {
    if (String(url).endsWith('/v1/messages')) {
      calls.push(JSON.parse(opts.body));
      return new Response(answer('end_turn'), { status: 200 });
    }
    if (String(url).includes('/farooqashar/farooqashar/')) return new Response(JSON.stringify(visited), { status: 200 });
    return new Response('{}', { status: 200 });
  };
  t.mock.method(console, 'error', () => {});
  await ask(handler);
  const profileText = calls[0].system[1].text;
  assert.ok(profileText.includes('PLACES VISITED'), profileText.slice(0, 300));
  assert.ok(profileText.includes('Countries (2): Moldova, USA'));
  assert.ok(profileText.includes('Cities (2): Cambridge, Cambridge'));
});

test('an empty places-visited file is left out instead of reported as zero places', async (t) => {
  const handler = load();
  const calls = stubFetch(answer('end_turn'));
  t.mock.method(console, 'error', () => {});
  await ask(handler);
  assert.ok(!calls[0].system[1].text.includes('PLACES VISITED'));
});

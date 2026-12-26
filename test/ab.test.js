const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const configHandler = require('../api/ph-config');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const middlewareModule = import('../middleware.js');
const flagKey = 'homepage-v86-experiment';
const url = 'https://asharfarooq.xyz/';
const cannotFetch = () => assert.fail('PostHog should not be called');
const captureScript = read('assets/js/ab-analytics.js');

test('middleware runs at the homepage only and preserves the URL on a first v86 assignment', async () => {
  const { config, createMiddleware } = await middlewareModule;
  assert.deepEqual(config, { matcher: '/' });
  let distinctId;
  const handler = createMiddleware({
    env: { POSTHOG_KEY: 'test-key', POSTHOG_HOST: 'https://eu.i.posthog.com/' },
    fetcher: async (endpoint, options) => {
      assert.equal(endpoint, 'https://eu.i.posthog.com/decide?v=3');
      assert.equal(options.method, 'POST');
      assert.equal(options.headers['Content-Type'], 'application/json');
      const body = JSON.parse(options.body);
      assert.equal(body.api_key, 'test-key');
      distinctId = body.distinct_id;
      assert.match(distinctId, /^[a-f0-9-]{36}$/);
      assert.equal(options.signal.aborted, false);
      return Response.json({ featureFlags: { [flagKey]: 'v86' } });
    },
  });
  const result = await handler(new Request(url + '?source=test'));
  assert.equal(result.headers.get('x-middleware-rewrite'), url + 'v86/index.html?source=test');
  assert.equal(result.headers.get('location'), null);
  assert.equal(result.headers.get('cache-control'), 'private, no-store');
  const suffix = '; Max-Age=31536000; Path=/; SameSite=Lax; Secure';
  assert.deepEqual(result.headers.getSetCookie(), [
    'ab_distinct_id=' + distinctId + suffix,
    'ab_variant=v86' + suffix,
  ]);
});

test('returning visitors are re-evaluated with the same ID and flag disablement clears their variant', async () => {
  const { createMiddleware } = await middlewareModule;
  const id = 'old-id';
  let flag = 'v86';
  let evaluations = 0;
  const handler = createMiddleware({
    env: { POSTHOG_KEY: 'test-key' },
    fetcher: async (_, options) => {
      assert.equal(JSON.parse(options.body).distinct_id, id);
      evaluations++;
      return Response.json({ featureFlags: { [flagKey]: flag } });
    },
  });
  const suffix = '; Path=/; SameSite=Lax; Secure';
  const request = (previous) => new Request(url + '?variant=unknown', {
    headers: { cookie: 'ab_distinct_id=' + id + (previous ? '; ab_variant=' + previous : '') },
  });
  for (const [previous, current] of [[undefined, 'v86'], ['v86', 'v86'], ['v86', 'control'], ['control', 'control'], ['v86', false]]) {
    flag = current;
    const result = await handler(request(previous));
    const treatment = current === 'v86';
    assert.equal(result.headers.get('x-middleware-next'), treatment ? null : '1');
    assert.equal(result.headers.get('x-middleware-rewrite'), treatment ? url + 'v86/index.html?variant=unknown' : null);
    assert.deepEqual(result.headers.getSetCookie(), [
      current ? 'ab_variant=' + current + '; Max-Age=31536000' + suffix : 'ab_variant=; Max-Age=0' + suffix,
    ]);
  }
  assert.equal(evaluations, 5);
});

test('QA overrides leave cookies unchanged and do not evaluate PostHog', async () => {
  const { createMiddleware } = await middlewareModule;
  const handler = createMiddleware({ env: { POSTHOG_KEY: 'test-key' }, fetcher: cannotFetch });
  for (const [cookieVariant, query, expected] of [
    ['control', '?variant=v86', 'v86'], ['v86', '?variant=control', 'control'],
  ]) {
    const result = await handler(new Request(url + query, {
      headers: { cookie: 'ab_distinct_id=old-id; ab_variant=' + cookieVariant },
    }));
    assert.deepEqual(result.headers.getSetCookie(), []);
    assert.equal(result.headers.get('x-middleware-next'), expected === 'control' ? '1' : null);
    assert.equal(result.headers.get('x-middleware-rewrite'), expected === 'v86' ? url + 'v86/index.html' + query : null);
  }
  for (const target of ['?variant=v86', 'v86/index.html', 'api/ph-config']) {
    const result = await handler(new Request(url + target));
    assert.deepEqual(result.headers.getSetCookie(), []);
    if (target !== '?variant=v86') assert.equal(result.headers.get('x-middleware-next'), '1');
  }
});

test('without a project key visitors remain unassigned and stale variant cookies are cleared', async () => {
  const { createMiddleware } = await middlewareModule;
  const handler = createMiddleware({ env: {}, fetcher: cannotFetch });
  for (const [cookie, newId, expired] of [
    ['', true, false], ['ab_variant=v86', true, true], ['ab_distinct_id=x; ab_variant=invalid', false, true],
  ]) {
    const result = await handler(new Request('http://localhost/', { headers: { cookie } }));
    assert.equal(result.headers.get('x-middleware-next'), '1');
    const cookies = result.headers.getSetCookie();
    if (newId) assert.match(cookies.shift(), /^ab_distinct_id=[a-f0-9-]+; Max-Age=31536000; Path=\/; SameSite=Lax$/);
    assert.deepEqual(cookies, expired ? ['ab_variant=; Max-Age=0; Path=/; SameSite=Lax'] : []);
  }
});

test('unsupported flag values, HTTP errors, invalid JSON and network errors leave visitors unassigned', async () => {
  const { decideVariant } = await middlewareModule;
  for (const fetcher of [
    async () => Response.json({ featureFlags: { [flagKey]: true } }),
    async () => Response.json({ featureFlags: { [flagKey]: 'other-variant' } }),
    async () => Response.json({}),
    async () => new Response(null, { status: 503 }),
    async () => new Response('not json'),
    async () => { throw new Error('network error'); },
  ]) {
    assert.equal(await decideVariant('id', 'key', 'https://us.i.posthog.com', fetcher), null);
  }
});

test('an unanswered PostHog request is aborted after the 800 ms timeout', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { decideVariant } = await middlewareModule;
  let signal;
  const result = decideVariant('id', 'key', 'https://us.i.posthog.com', (_, options) => {
    signal = options.signal;
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
  });
  t.mock.timers.tick(799);
  assert.equal(signal.aborted, false);
  t.mock.timers.tick(1);
  assert.equal(signal.aborted, true);
  assert.equal(await result, null);
});

test('configuration only returns the public project key, host and experiment key', (t) => {
  const saved = [process.env.POSTHOG_KEY, process.env.POSTHOG_HOST];
  t.after(() => ['POSTHOG_KEY', 'POSTHOG_HOST'].forEach((name, i) => {
    if (saved[i] === undefined) delete process.env[name];
    else process.env[name] = saved[i];
  }));
  for (const [key, host] of [[undefined, undefined], ['public-key', 'https://eu.i.posthog.com']]) {
    if (key) process.env.POSTHOG_KEY = key;
    else delete process.env.POSTHOG_KEY;
    if (host) process.env.POSTHOG_HOST = host;
    else delete process.env.POSTHOG_HOST;
    configHandler({}, {
      setHeader(name, value) { assert.deepEqual([name, value], ['Cache-Control', 'public, max-age=300']); },
      status(code) { assert.equal(code, 200); return this; },
      json(body) { assert.deepEqual(body, { key: key || null, host: host || 'https://us.i.posthog.com', flagKey }); },
    });
  }
});

test('both pages load experiment analytics and all v86 goal links are labeled', () => {
  const control = read('index.html');
  const treatment = read('v86/index.html');
  for (const html of [control, treatment]) assert.match(html, /<script src="\/assets\/js\/ab-analytics.js" defer><\/script>/);
  assert.match(treatment, /<body data-ab-variant="v86">/);
  for (const [, asset] of treatment.matchAll(/(?:src|href)="\/(assets\/[^"]+|[^"]+\.pdf)"/g)) {
    assert.ok(fs.existsSync(path.join(__dirname, '..', asset)), asset + ' does not exist');
  }
  const links = treatment.match(/<a href=[^>]+>/g);
  for (const link of links) assert.match(link, /data-ab-goal="(?:project|resume|contact)" data-ab-label="[^"]+"/);
  for (const goal of ['project', 'resume', 'contact']) {
    assert.ok(links.some((link) => link.includes('data-ab-goal="' + goal + '"')));
  }
  for (const object of ['laptop', 'folder', 'diploma', 'passport', 'note', 'phone']) {
    assert.ok(treatment.includes('aria-controls="v086-panel-' + object + '"'));
    assert.ok(treatment.includes('aria-labelledby="v086-tab-' + object + '"'));
  }
});

function runAnalytics({ variant = 'v86', pathname = '/', search = '', cookie, getConfig } = {}) {
  const window = {};
  const scripts = [];
  let click;
  const requests = [];
  vm.runInNewContext(captureScript, {
    window, URLSearchParams, location: { pathname, search },
    fetch(url) {
      requests.push(url);
      return getConfig ? getConfig() : Promise.resolve(Response.json({
        key: 'public-key', host: 'https://us.i.posthog.com', flagKey,
      }));
    },
    document: {
      cookie: cookie ?? 'ab_distinct_id=test-id; ab_variant=' + variant,
      body: { dataset: variant === 'v86' ? { abVariant: variant } : {} },
      head: { append: (script) => scripts.push(script.src) },
      createElement: () => ({ addEventListener() {} }),
      addEventListener: (_, callback) => { click = callback; },
      removeEventListener: () => { click = undefined; },
    },
  });
  return {
    window, scripts, requests,
    click(link) { click?.({ target: { closest: () => link } }); },
    listening() { return Boolean(click); },
  };
}

test('the SDK uses the assigned ID and records exposure before queued and subsequent goals', async () => {
  const state = runAnalytics();
  const link = { dataset: { abGoal: 'resume', abLabel: 'Résumé PDF' }, href: url + 'resume.pdf' };
  state.click(link);
  await new Promise(setImmediate);
  state.click(link);
  const [[key, config, name]] = state.window.posthog._i;
  const [[, event, exposure], [, click, properties], [, laterClick]] = state.window.posthog;
  assert.deepEqual(state.requests, ['/api/ph-config']);
  assert.deepEqual(state.scripts, ['https://us-assets.i.posthog.com/static/array.js']);
  assert.equal(key, 'public-key');
  assert.equal(name, 'posthog');
  assert.equal(config.bootstrap.distinctID, 'test-id');
  assert.equal(config.bootstrap.featureFlags[flagKey], 'v86');
  assert.equal(event, '$feature_flag_called');
  assert.equal(exposure.$feature_flag_response, 'v86');
  assert.equal(click, 'goal_click');
  assert.deepEqual({ ...properties }, {
    goal: 'resume', variant: 'v86', label: 'Résumé PDF', href: url + 'resume.pdf', ['$feature/' + flagKey]: 'v86',
  });
  assert.equal(laterClick, 'goal_click');
});

test('control delegates goal clicks to existing and dynamically inserted links', async () => {
  const state = runAnalytics({ variant: 'control', pathname: '/index.html', getConfig: async () => Response.json({
    key: 'key', host: 'https://eu.i.posthog.com/', flagKey,
  }) });
  await new Promise(setImmediate);
  for (const [matches, href] of [
    [['#recent-work a'], 'https://project.test/'],
    [['a[href$=".pdf"]'], url + 'cv.pdf'],
    [['.social-links a'], 'https://linkedin.com/'],
    [['.social-links a', '.social-links a.ai-portfolio'], 'https://ai.asharfarooq.xyz/'],
    [['.social-links a', '.social-links a.reading-shelf'], 'https://reading.asharfarooq.xyz/'],
    [['.social-links a', '.social-links a.ai-radar'], 'https://tools.asharfarooq.xyz/'],
    [['a[href="#about"]'], url + '#about'],
  ]) {
    state.click({
      href, dataset: {}, title: 'Link title',
      matches: (selectors) => selectors.split(', ').some((selector) => matches.includes(selector)),
      closest: () => null, querySelector: () => null, getAttribute: () => null,
    });
  }
  assert.deepEqual(state.scripts, ['https://eu-assets.i.posthog.com/static/array.js']);
  assert.deepEqual(Array.from(state.window.posthog).slice(1).map((call) => call[2].goal), [
    'project', 'resume', 'contact', 'project', 'project', 'project',
  ]);
});

test('analytics ignores QA, non-homepage and unassigned visits, and fails silently without configuration', async () => {
  for (const options of [
    { search: '?variant=v86' }, { search: '?variant=control' },
    { pathname: '/v86/index.html' }, { cookie: 'ab_distinct_id=test-id; ab_variant=control' }, { cookie: '' },
    { variant: 'control', cookie: 'ab_distinct_id=test-id' },
    { variant: 'control', cookie: 'ab_distinct_id=test-id; ab_variant=invalid' },
  ]) {
    const state = runAnalytics(options);
    assert.deepEqual(state.requests, []);
    assert.equal(state.listening(), false);
  }
  for (const getConfig of [
    async () => Response.json({ key: null }), async () => new Response(null, { status: 500 }),
    async () => { throw new Error('network failure'); },
  ]) {
    const state = runAnalytics({ getConfig });
    await new Promise(setImmediate);
    assert.deepEqual(state.scripts, []);
    assert.equal(state.listening(), false);
  }
});

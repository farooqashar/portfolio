const FLAG_KEY = 'homepage-v86-experiment';
const DEFAULT_HOST = 'https://us.i.posthog.com';
const COOKIE_AGE = 31536000;

function validVariant(value) {
  return value === 'control' || value === 'v86';
}

function readCookie(header, name) {
  return (header || '').split(';').map((part) => part.trim())
    .find((part) => part.startsWith(name + '='))?.slice(name.length + 1);
}

export async function decideVariant(distinctId, key, host, fetcher = fetch) {
  if (!key) return 'control';

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 800);
  try {
    const response = await fetcher(host.replace(/\/+$/, '') + '/decide?v=3', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: key, distinct_id: distinctId }),
      signal: controller.signal,
    });
    if (!response.ok) return 'control';

    const data = await response.json();
    return data?.featureFlags?.[FLAG_KEY] === 'v86' ? 'v86' : 'control';
  } catch {
    return 'control';
  } finally {
    clearTimeout(timeout);
  }
}

export function createMiddleware({ env = process.env, fetcher = fetch } = {}) {
  return async function middleware(request) {
    const url = new URL(request.url);
    if (url.pathname !== '/') return new Response(null, { headers: { 'x-middleware-next': '1' } });

    const headers = new Headers({ 'Cache-Control': 'private, no-store' });
    const override = url.searchParams.get('variant');
    const cookies = request.headers.get('cookie');
    let distinctId = readCookie(cookies, 'ab_distinct_id');
    let variant = readCookie(cookies, 'ab_variant');

    if (validVariant(override)) {
      variant = override;
    } else if (!distinctId || !validVariant(variant)) {
      distinctId = crypto.randomUUID();
      variant = await decideVariant(distinctId, env.POSTHOG_KEY, env.POSTHOG_HOST || DEFAULT_HOST, fetcher);
      const attributes = `; Max-Age=${COOKIE_AGE}; Path=/; SameSite=Lax${url.protocol === 'https:' ? '; Secure' : ''}`;
      headers.append('Set-Cookie', 'ab_distinct_id=' + distinctId + attributes);
      headers.append('Set-Cookie', 'ab_variant=' + variant + attributes);
    }

    if (variant === 'v86') {
      url.pathname = '/v86/index.html';
      headers.set('x-middleware-rewrite', url.href);
    } else {
      headers.set('x-middleware-next', '1');
    }
    return new Response(null, { headers });
  };
}

export default createMiddleware();
export const config = { matcher: '/' };

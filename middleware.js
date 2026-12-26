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
  if (!key) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 800);
  try {
    const response = await fetcher(host.replace(/\/+$/, '') + '/decide?v=3', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: key, distinct_id: distinctId }),
      signal: controller.signal,
    });
    if (!response.ok) return null;

    const data = await response.json();
    const variant = data?.featureFlags?.[FLAG_KEY];
    return validVariant(variant) ? variant : null;
  } catch {
    return null;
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
    let variant = override;

    if (!validVariant(override)) {
      const existingId = readCookie(cookies, 'ab_distinct_id');
      const distinctId = existingId || crypto.randomUUID();
      variant = await decideVariant(distinctId, env.POSTHOG_KEY, env.POSTHOG_HOST || DEFAULT_HOST, fetcher);
      const previousVariant = readCookie(cookies, 'ab_variant');
      const attributes = `; Path=/; SameSite=Lax${url.protocol === 'https:' ? '; Secure' : ''}`;
      if (!existingId) {
        headers.append('Set-Cookie', `ab_distinct_id=${distinctId}; Max-Age=${COOKIE_AGE}${attributes}`);
      }
      if (variant) {
        headers.append('Set-Cookie', `ab_variant=${variant}; Max-Age=${COOKIE_AGE}${attributes}`);
      } else if (previousVariant !== undefined) {
        headers.append('Set-Cookie', 'ab_variant=; Max-Age=0' + attributes);
      }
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

(() => {
  const params = new URLSearchParams(location.search);
  if (!['/', '/index.html'].includes(location.pathname) || ['control', 'v86'].includes(params.get('variant'))) return;

  function readCookie(name) {
    return document.cookie.split(';').map((part) => part.trim())
      .find((part) => part.startsWith(name + '='))?.slice(name.length + 1);
  }

  const distinctId = readCookie('ab_distinct_id');
  const variant = readCookie('ab_variant');
  const renderedVariant = document.body.dataset.abVariant || 'control';
  if (!distinctId || !['control', 'v86'].includes(variant) || variant !== renderedVariant) return;

  function controlGoal(link) {
    if (link.matches('a[href*="Resume"], a[href$=".pdf"]')) return 'resume';
    if (link.matches('.social-links a.ai-portfolio, .social-links a.reading-shelf, .social-links a.ai-radar')) return 'project';
    if (link.matches('.social-links a, a[href^="mailto:"], a[href*="cal.com"], a[href*="calendly"]')) return 'contact';
    if (link.matches('#portfolio a, #recent-work a')) return 'project';
  }

  function goalClick(event) {
    const link = event.target.closest?.('a[href]');
    if (!link) return;
    const goal = link.dataset.abGoal || (variant === 'control' && controlGoal(link));
    if (!goal) return;
    const label = link.dataset.abLabel || link.closest('.portfolio-item')?.querySelector('h3')?.textContent ||
      link.querySelector('.recent-text b')?.textContent || link.getAttribute('aria-label') ||
      link.title || link.textContent.trim() || link.href;
    return { goal, variant, label, href: link.href };
  }

  let capture;
  const pending = [];
  function onClick(event) {
    const goal = goalClick(event);
    if (!goal) return;
    if (capture) capture(goal);
    else pending.push(goal);
  }
  document.addEventListener('click', onClick, true);

  async function initialize() {
    const response = await fetch('/api/ph-config');
    if (!response.ok) return;
    const { key, host, flagKey } = await response.json();
    if (!key) return;

    const apiHost = host.replace(/\/+$/, '');
    const assetsHost = /^https:\/\/(us|eu)\.i\.posthog\.com$/.test(apiHost)
      ? apiHost.replace('.i.posthog.com', '-assets.i.posthog.com')
      : apiHost;

    if (!window.posthog?.init) {
      const queue = [];
      queue._i = [];
      queue.init = (token, options) => queue._i.push([token, options, 'posthog']);
      queue.capture = (...args) => queue.push(['capture', ...args]);
      queue.__SV = 1;
      window.posthog = queue;

      const script = document.createElement('script');
      script.async = true;
      script.src = assetsHost + '/static/array.js';
      script.addEventListener('error', () => document.removeEventListener('click', onClick, true), { once: true });
      document.head.append(script);
    }

    window.posthog.init(key, {
      api_host: apiHost,
      bootstrap: { distinctID: distinctId, featureFlags: { [flagKey]: variant } },
      persistence: 'memory',
      person_profiles: 'never',
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      disable_session_recording: true,
      advanced_disable_feature_flags: true,
    });
    window.posthog.capture('$feature_flag_called', {
      $feature_flag: flagKey,
      $feature_flag_response: variant,
    });
    capture = (goal) => window.posthog.capture('goal_click', {
      ...goal,
      ['$feature/' + flagKey]: variant,
    }, { send_instantly: true, transport: 'sendBeacon' });
    for (const goal of pending.splice(0)) capture(goal);
    return true;
  }

  initialize().catch(() => {}).then((ready) => {
    if (!ready) document.removeEventListener('click', onClick, true);
  });
})();

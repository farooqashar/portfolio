// "Recent work": hand-picked projects from the AI portfolio's projects.json, shown at the top of Portfolio.
// Any failure leaves the block hidden, so the earlier projects below are all that shows.
(function () {
  var BASE = 'https://ai.asharfarooq.xyz/';
  var box = document.getElementById('recent-work');
  if (!box || !window.fetch) return;
  var grid = box.querySelector('.recent-grid');
  var more = box.querySelector('.recent-more');
  // Project ids to show, in this order. Ids missing from the feed are skipped.
  // The first SHOWN cards are always visible; the rest open with the "Show more" button.
  var SHOWN = 12;
  var PICKS = ['ashar-mcp', 'ai-evals', 'otrace', 'decision-whiteboard', 'ashistant', 'bifrost-gateway', 'ashar-cli', 'lirr-live', 'reading-shelf', 'tried-stack-tools', 'ashar-travel', 'ashar-things',
    'lirr-3d', 'linkedin-wrapped', 'website-lab', 'agent-army', 'nyc-bike-ride', 'server-status', 'feedback-relay', 'image-chat', 'flight-log', 'news-wrapped', 'blob-arena', 'kb-ai-agents'];
  // Projects that aren't on the AI portfolio. If the feed adds one of these ids, the feed's version is used.
  var EXTRA = [
    { id: 'ai-evals', title: 'AI-Evals', glyph: 'E', color: '#2A6F97', url: 'https://github.com/farooqashar/AI-Evals', summary: 'An evaluation harness for AI chatbots that combines deterministic checks with a calibrated LLM judge.' },
    { id: 'otrace', title: "OTrace (MIT master's thesis)", glyph: 'O', color: '#8A1538', url: 'https://hdl.handle.net/1721.1/162691', summary: 'A protocol, API and web app for tracing how open banking data is shared.' },
    { id: 'bifrost-gateway', title: 'LLM Gateway Deployment', glyph: 'G', color: '#3B7A57', url: 'https://github.com/farooqashar/bifrost-gateway', summary: 'Repeatable setup, backup and restore for a self-hosted Bifrost LLM gateway on any small Linux VM.' },
  ];

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }
  // Entries link to their live site, else their repo, else the AI portfolio. Relative urls are pages on the AI portfolio.
  function link(p) {
    var candidates = [p.url, p.repo];
    for (var i = 0; i < candidates.length; i++) {
      if (typeof candidates[i] !== 'string' || !candidates[i]) continue;
      try {
        var u = new URL(candidates[i], BASE);
        if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
      } catch (e) {}
    }
    return BASE;
  }
  function color(c) {
    return /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#149ddd';
  }

  fetch(BASE + 'projects.json')
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    })
    .then(function (projects) {
      var byId = {};
      EXTRA.concat(Array.isArray(projects) ? projects : []).forEach(function (p) {
        if (p && p.id && p.title) byId[p.id] = p;
      });
      var picked = PICKS.map(function (id) { return byId[id]; }).filter(Boolean);
      if (!picked.length) return;
      grid.innerHTML = picked.map(function (p, i) {
        return '<a class="recent-card"' + (i >= SHOWN ? ' hidden' : '') + ' target="_blank" rel="noopener" href="' + esc(link(p)) + '">' +
          '<span class="recent-glyph" style="background:' + color(p.color) + '" aria-hidden="true">' + esc(p.glyph || p.title.charAt(0)) + '</span>' +
          '<span class="recent-text"><b>' + esc(p.title) + '</b><small>' + esc(p.summary || '') + '</small></span>' +
          '</a>';
      }).join('');
      var extra = [].slice.call(grid.children, SHOWN);
      if (more && extra.length) {
        var setOpen = function (open) {
          extra.forEach(function (card) { card.hidden = !open; });
          more.setAttribute('aria-expanded', String(open));
          more.textContent = open ? 'Show fewer' : 'Show ' + extra.length + ' more';
          if (window.AOS) AOS.refresh();
        };
        more.addEventListener('click', function () {
          var open = more.getAttribute('aria-expanded') !== 'true';
          setOpen(open);
          if (open) extra[0].focus();
        });
        setOpen(false);
        more.hidden = false;
      }
      box.hidden = false;
      if (window.AOS) AOS.refresh();
    })
    .catch(function () {});
})();

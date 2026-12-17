// Search AI Guard - shared URL logic.
// Loaded in the page world before main-world.js (and by the Node test).
// Given a URL, returns the "safe" web-only URL to go to instead,
// or null if the URL is fine. We only ever look at URLs, never at
// Google's page markup or class names.
(function () {
  'use strict';

  const GOOGLE_HOSTS = ['google.com', 'www.google.com'];
  const SAFE_HOME = 'https://www.google.com/webhp?udm=14';

  function isPath(path, prefix) {
    return path === prefix || path.startsWith(prefix + '/');
  }

  // href: link or URL to check (may be relative)
  // base: page URL used to resolve relative links
  // blockShopping: true to also catch Google Shopping
  function fixUrl(href, base, blockShopping) {
    let u;
    try { u = new URL(href, base); } catch (e) { return null; }

    if (blockShopping && u.hostname === 'shopping.google.com') return SAFE_HOME;
    if (!GOOGLE_HOSTS.includes(u.hostname)) return null;

    const path = u.pathname;
    const p = u.searchParams;

    // google.com/ai (AI Mode landing page)
    if (isPath(path, '/ai')) {
      const q = p.get('q');
      return q ? 'https://www.google.com/search?q=' + encodeURIComponent(q) + '&udm=14' : SAFE_HOME;
    }

    // google.com/shopping
    if (blockShopping && isPath(path, '/shopping')) return SAFE_HOME;

    if (path === '/search') {
      const udm = p.get('udm');
      const isAiMode = udm === '50';
      const isShop = blockShopping && (udm === '28' || p.get('tbm') === 'shop');
      if (isAiMode || isShop) {
        if (p.get('tbm') === 'shop') p.delete('tbm');
        p.set('udm', '14'); // keeps q, safe, and everything else
        return u.href;
      }
    }
    return null;
  }

  const api = Object.freeze({ fixUrl, SAFE_HOME });
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api; // Node test
  } else if (!globalThis.SearchAIGuard) {
    Object.defineProperty(globalThis, 'SearchAIGuard', { value: api, writable: false, configurable: false });
  }
})();

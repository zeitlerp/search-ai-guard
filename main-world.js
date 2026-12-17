// Search AI Guard - Layer 1 Prevent (runs in the page "MAIN" world).
// Google switches to AI Mode inside the open page by rewriting the
// address bar (history.pushState) instead of loading a new page, so
// network rules never see it. We hook those calls here, before any
// Google script runs, and send the tab to the web-only (udm=14) URL.
(function () {
  'use strict';
  const SAG = globalThis.SearchAIGuard;
  if (!SAG) return;

  // The isolated content script publishes the admin settings as
  // data-sag-* attributes on <html>. Missing = on (safe default).
  function setting(name) {
    const el = document.documentElement;
    return !el || el.dataset[name] !== '0';
  }

  // Returns the safe URL if `url` must not be shown, else null.
  function check(url) {
    if (!setting('sagPrevent')) return null;
    return SAG.fixUrl(String(url), location.href, setting('sagShop'));
  }

  // 1) Wrap pushState / replaceState on the prototype.
  for (const name of ['pushState', 'replaceState']) {
    const original = History.prototype[name];
    History.prototype[name] = function (state, title, url) {
      if (url !== undefined && url !== null) {
        const safe = check(url);
        if (safe) { location.replace(safe); return; }
      }
      return original.apply(this, arguments);
    };
  }

  // 2) Back/forward into an AI Mode entry.
  window.addEventListener('popstate', function () {
    const safe = check(location.href);
    if (safe) location.replace(safe);
  });

  // 3) Navigation API (catches navigation.navigate() and anything else
  //    that slips past the hooks above).
  if (window.navigation) {
    window.navigation.addEventListener('navigate', function (e) {
      const safe = check(e.destination.url);
      if (!safe) return;
      if (e.cancelable) e.preventDefault();
      location.replace(safe);
    });
  }

  // 4) Clicks on AI Mode / Shopping links. Capture phase on window,
  //    registered before Google's scripts, so we run first.
  window.addEventListener('click', function (e) {
    const a = e.composedPath().find(function (n) { return n instanceof HTMLAnchorElement && n.href; });
    if (!a) return;
    const safe = check(a.href);
    if (!safe) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    location.assign(safe);
  }, true);

  // 5) In case the page itself loaded as AI Mode (e.g. Layer 2 is off).
  const safe = check(location.href);
  if (safe) location.replace(safe);
})();

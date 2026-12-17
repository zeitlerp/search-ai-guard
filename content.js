// Search AI Guard - settings bridge + Layer 4 Cleanup.
// Runs in the extension's isolated world at document_start.
// Page-world scripts can't read the admin policy, so this script reads
// it and publishes the switches as data-sag-* attributes on <html>.
(function () {
  'use strict';

  // Safe defaults until the admin policy is read.
  const cfg = { preventLayer: true, cleanupLayer: true, blockShopping: true };

  // Share settings with main-world.js via attributes on <html>.
  function publish() {
    const el = document.documentElement;
    if (!el) return;
    el.dataset.sagPrevent = cfg.preventLayer ? '1' : '0';
    el.dataset.sagShop = cfg.blockShopping ? '1' : '0';
  }

  function applyPolicy(policy) {
    for (const key of Object.keys(cfg)) {
      if (typeof policy[key] === 'boolean') cfg[key] = policy[key];
    }
    publish();
    if (cfg.cleanupLayer) sweep(document);
  }

  publish();
  chrome.storage.managed.get(null).then(applyPolicy).catch(function () {});
  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== 'managed') return;
    chrome.storage.managed.get(null).then(applyPolicy).catch(function () {});
  });

  // ---- Layer 4: hide leftover AI Mode / Shopping links ----
  // Matched by link URL only, never by Google class names.
  // We hide (not delete) so Google's own scripts don't break.
  const AI_LINKS = ['a[href*="udm=50"]'];
  const SHOP_LINKS = ['a[href*="udm=28"]', 'a[href*="tbm=shop"]', 'a[href*="shopping.google.com"]'];

  function hide(a) {
    // If the link is the only child of a role=listitem/link wrapper
    // (e.g. a tab), hide the wrapper too. Otherwise just the link.
    const p = a.parentElement;
    const role = p && p.getAttribute('role');
    const target = (p && (role === 'listitem' || role === 'link') && p.children.length === 1) ? p : a;
    target.style.setProperty('display', 'none', 'important');
    target.setAttribute('data-sag-hidden', '');
  }

  function sweep(root) {
    if (!cfg.cleanupLayer || !root.querySelectorAll) return;
    const selector = AI_LINKS.concat(cfg.blockShopping ? SHOP_LINKS : []).join(',');
    root.querySelectorAll(selector).forEach(function (a) {
      if (!a.hasAttribute('data-sag-hidden')) hide(a);
    });
  }

  // Batch DOM changes and sweep once per microtask.
  let queued = false;
  new MutationObserver(function () {
    if (queued || !cfg.cleanupLayer) return;
    queued = true;
    queueMicrotask(function () { queued = false; sweep(document); });
  }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
})();

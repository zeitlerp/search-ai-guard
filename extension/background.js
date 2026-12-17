// Search AI Guard - service worker.
// Reads the admin policy (Google Admin console -> managed storage)
// and turns the network rulesets on or off to match.
'use strict';

// Used when no policy is set. Backstop stays off until tested.
const DEFAULTS = {
  preventLayer: true,   // content scripts read this themselves
  rewriteLayer: true,
  backstopLayer: false,
  cleanupLayer: true,   // content scripts read this themselves
  blockShopping: true,
  allowlist: []         // placeholder for future DPA vendor allowlist
};

async function getConfig() {
  let policy = {};
  try { policy = await chrome.storage.managed.get(null); } catch (e) { /* no policy */ }
  const cfg = Object.assign({}, DEFAULTS);
  for (const key of Object.keys(DEFAULTS)) {
    if (typeof policy[key] === typeof DEFAULTS[key]) cfg[key] = policy[key];
  }
  return cfg;
}

async function applyConfig() {
  const cfg = await getConfig();
  const wanted = { rewrite: cfg.rewriteLayer, shopping: cfg.blockShopping, backstop: cfg.backstopLayer };
  const enableRulesetIds = Object.keys(wanted).filter(function (id) { return wanted[id]; });
  const disableRulesetIds = Object.keys(wanted).filter(function (id) { return !wanted[id]; });
  await chrome.declarativeNetRequest.updateEnabledRulesets({ enableRulesetIds, disableRulesetIds });
  console.log('Search AI Guard config', cfg);
}

chrome.runtime.onInstalled.addListener(applyConfig);
chrome.runtime.onStartup.addListener(applyConfig);
chrome.storage.onChanged.addListener(function (changes, area) {
  if (area === 'managed') applyConfig();
});
applyConfig(); // also on every service-worker wake-up

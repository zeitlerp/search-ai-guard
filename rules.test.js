// Search AI Guard - rule sanity test (node test/rules.test.js)
// 1) Checks rule JSON shape and that regexes avoid features Chrome's
//    RE2 engine rejects (lookaround, backreferences).
// 2) Simulates Chrome's main_frame matching (priority, allow beats
//    redirect at equal priority) and applies queryTransform, then
//    re-runs the result to prove there are no redirect loops.
// 3) Checks the content-script fixUrl() against the same samples.
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const EXT = path.join(__dirname, '..', 'extension');
const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
const { fixUrl } = require(path.join(EXT, 'shared', 'fix-url.js'));

let failures = 0;
function check(name, fn) {
  try { fn(); console.log('  ok   ' + name); }
  catch (e) { failures++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}

// ---------- load + shape checks ----------
const rulesets = {};
console.log('Rule files');
for (const r of manifest.declarative_net_request.rule_resources) {
  check(r.id + ' loads and is well-formed', function () {
    const rules = JSON.parse(fs.readFileSync(path.join(EXT, r.path), 'utf8'));
    assert(Array.isArray(rules) && rules.length > 0, 'not a non-empty array');
    const ids = new Set();
    for (const rule of rules) {
      assert(Number.isInteger(rule.id) && rule.id >= 1, 'bad id');
      assert(!ids.has(rule.id), 'duplicate id ' + rule.id); ids.add(rule.id);
      assert(['allow', 'block', 'redirect'].includes(rule.action.type), 'unexpected action');
      const c = rule.condition;
      assert(c.resourceTypes && c.resourceTypes.length, 'rule ' + rule.id + ' needs resourceTypes');
      assert(!(c.regexFilter && c.urlFilter), 'regexFilter and urlFilter both set');
      if (c.regexFilter) {
        assert(!/\(\?[=!<]|\\[1-9]/.test(c.regexFilter), 'lookaround/backreference not allowed in RE2');
        new RegExp(c.regexFilter);
      }
    }
    rulesets[r.id] = { enabled: r.enabled, rules };
  });
}
check('backstop ruleset is disabled by default', () => assert.strictEqual(rulesets.backstop.enabled, false));
check('host permissions limited to Google search hosts', () => assert.deepStrictEqual(
  manifest.host_permissions.sort(), ['https://google.com/*', 'https://shopping.google.com/*', 'https://www.google.com/*']));
check('only declarativeNetRequest + storage permissions', () => assert.deepStrictEqual(
  manifest.permissions.sort(), ['declarativeNetRequest', 'storage']));

// ---------- tiny DNR simulator (main_frame only) ----------
function urlFilterMatches(filter, url) {
  // Supports the "||domain/path" form we use.
  assert(filter.startsWith('||'));
  const rest = filter.slice(2);
  const u = new URL(url);
  const hostPath = u.hostname + u.pathname + u.search;
  return hostPath.startsWith(rest) || hostPath.includes('.' + rest);
}
function matches(rule, url, type) {
  const c = rule.condition;
  if (!c.resourceTypes.includes(type)) return false;
  const host = new URL(url).hostname;
  if (c.requestDomains && !c.requestDomains.some(d => host === d || host.endsWith('.' + d))) return false;
  if (c.regexFilter && !new RegExp(c.regexFilter).test(url)) return false;
  if (c.urlFilter && !urlFilterMatches(c.urlFilter, url)) return false;
  return true;
}
const ORDER = { allow: 3, block: 2, redirect: 1 };
function evaluate(url, enabledIds, type) {
  let best = null;
  for (const id of enabledIds) for (const rule of rulesets[id].rules) {
    if (!matches(rule, url, type || 'main_frame')) continue;
    if (!best || rule.priority > best.priority ||
        (rule.priority === best.priority && ORDER[rule.action.type] > ORDER[best.action.type])) best = rule;
  }
  return best;
}
function applyRedirect(rule, url) {
  const r = rule.action.redirect;
  if (r.url) return r.url;
  const u = new URL(url);
  const qt = r.transform.queryTransform;
  (qt.removeParams || []).forEach(k => u.searchParams.delete(k));
  (qt.addOrReplaceParams || []).forEach(p => u.searchParams.set(p.key, p.value));
  return u.href;
}
// Follow redirects like Chrome would; fail if it loops.
function navigate(url, enabledIds) {
  const seen = [url];
  for (let i = 0; i < 5; i++) {
    const rule = evaluate(url, enabledIds);
    if (!rule || rule.action.type === 'allow') return url;
    if (rule.action.type === 'block') return 'BLOCKED';
    url = applyRedirect(rule, url);
    if (seen.includes(url)) throw new Error('redirect loop: ' + seen.join(' -> '));
    seen.push(url);
  }
  throw new Error('too many redirects: ' + seen.join(' -> '));
}
function params(url) { return Object.fromEntries(new URL(url).searchParams); }

// ---------- samples ----------
const G = 'https://www.google.com';
const ALL = ['rewrite', 'shopping'];
const cases = [
  // [name, input, expected checker]
  ['normal search gets udm=14', G + '/search?q=volcano', u => assert.deepStrictEqual(params(u), { q: 'volcano', udm: '14' })],
  ['bare google.com normal search', 'https://google.com/search?q=cats&safe=active', u => assert.deepStrictEqual(params(u), { q: 'cats', safe: 'active', udm: '14' })],
  ['udm=50 mid-query -> udm=14, keeps q + safe + extras', G + '/search?q=volcano&udm=50&safe=active&aep=1', u => assert.deepStrictEqual(params(u), { q: 'volcano', udm: '14', safe: 'active', aep: '1' })],
  ['udm=50 first param', G + '/search?udm=50&q=x', u => assert.deepStrictEqual(params(u), { udm: '14', q: 'x' })],
  ['udm=14 already: untouched', G + '/search?q=x&udm=14', u => assert.strictEqual(u, G + '/search?q=x&udm=14')],
  ['Images tbm=isch: untouched', G + '/search?q=x&tbm=isch', u => assert.strictEqual(u, G + '/search?q=x&tbm=isch')],
  ['Images udm=2: untouched', G + '/search?q=x&udm=2', u => assert.strictEqual(u, G + '/search?q=x&udm=2')],
  ['Videos udm=7: untouched', G + '/search?q=x&udm=7', u => assert.strictEqual(u, G + '/search?q=x&udm=7')],
  ['News tbm=nws: untouched', G + '/search?q=x&tbm=nws', u => assert.strictEqual(u, G + '/search?q=x&tbm=nws')],
  ['Shopping udm=28 -> udm=14', G + '/search?q=shoes&udm=28&safe=active', u => assert.deepStrictEqual(params(u), { q: 'shoes', udm: '14', safe: 'active' })],
  ['Shopping tbm=shop -> udm=14, tbm removed', G + '/search?q=shoes&tbm=shop', u => assert.deepStrictEqual(params(u), { q: 'shoes', udm: '14' })],
  ['/ai -> webhp?udm=14', G + '/ai', u => assert.strictEqual(u, G + '/webhp?udm=14')],
  ['/ai?q= -> webhp?udm=14', 'https://google.com/ai?q=hi', u => assert.strictEqual(u, G + '/webhp?udm=14')],
  ['/aidan-like path NOT matched', G + '/aidan', u => assert.strictEqual(u, G + '/aidan')],
  ['shopping.google.com -> webhp?udm=14', 'https://shopping.google.com/?q=shoes', u => assert.strictEqual(u, G + '/webhp?udm=14')],
  ['google.com/shopping -> webhp?udm=14', G + '/shopping?q=x', u => assert.strictEqual(u, G + '/webhp?udm=14')],
  ['param named sudm=50 not matched', G + '/search?q=x&sudm=50', u => assert.deepStrictEqual(params(u), { q: 'x', sudm: '50', udm: '14' })],
  ['gemini.google.com untouched', 'https://gemini.google.com/app', u => assert.strictEqual(u, 'https://gemini.google.com/app')],
  ['homepage untouched', G + '/webhp?udm=14&safe=active', u => assert.strictEqual(u, G + '/webhp?udm=14&safe=active')],
];

console.log('\nNetwork rules, default config (rewrite + shopping on)');
for (const [name, input, expect] of cases) check(name, () => expect(navigate(input, ALL)));

console.log('\nNetwork rules, blockShopping off');
check('udm=28 untouched', () => assert.strictEqual(navigate(G + '/search?q=x&udm=28', ['rewrite']), G + '/search?q=x&udm=28'));
check('tbm=shop untouched', () => assert.strictEqual(navigate(G + '/search?q=x&tbm=shop', ['rewrite']), G + '/search?q=x&tbm=shop'));
check('udm=50 still rewritten', () => assert.strictEqual(params(navigate(G + '/search?q=x&udm=50', ['rewrite'])).udm, '14'));

console.log('\nNetwork rules, rewrite off but shopping on');
check('udm=28 still blocked', () => assert.strictEqual(params(navigate(G + '/search?q=x&udm=28', ['shopping'])).udm, '14'));
check('normal search untouched', () => assert.strictEqual(navigate(G + '/search?q=x', ['shopping']), G + '/search?q=x'));

console.log('\nBackstop ruleset');
const xhr = (url, ids) => { const r = evaluate(url, ids, 'xmlhttprequest'); return r ? r.action.type : 'none'; };
check('blocks /async/folwr', () => assert.strictEqual(xhr(G + '/async/folwr?q=x', ['backstop']), 'block'));
check('blocks /async/folif', () => assert.strictEqual(xhr('https://google.com/async/folif?x=1', ['backstop']), 'block'));
check('other /async/ calls allowed', () => assert.strictEqual(xhr(G + '/async/bgasy?x=1', ['backstop']), 'none'));
check('notgoogle.com not matched', () => assert.strictEqual(xhr('https://notgoogle.com/async/folwr', ['backstop']), 'none'));

console.log('\nContent-script fixUrl()');
const base = G + '/search?q=x&udm=14';
check('udm=50 link -> udm=14', () => assert.deepStrictEqual(params(fixUrl('/search?q=a&udm=50&safe=active', base, true)), { q: 'a', udm: '14', safe: 'active' }));
check('/ai?q=hi -> search udm=14', () => assert.strictEqual(fixUrl('/ai?q=hi', base, true), G + '/search?q=hi&udm=14'));
check('/ai -> webhp', () => assert.strictEqual(fixUrl('https://google.com/ai', base, true), G + '/webhp?udm=14'));
check('udm=14 link -> null', () => assert.strictEqual(fixUrl('/search?q=a&udm=14', base, true), null));
check('Images udm=2 -> null', () => assert.strictEqual(fixUrl('/search?q=a&udm=2', base, true), null));
check('tbm=isch -> null', () => assert.strictEqual(fixUrl('/search?q=a&tbm=isch', base, true), null));
check('udm=28 -> udm=14 (shopping on)', () => assert.strictEqual(params(fixUrl('/search?q=a&udm=28', base, true)).udm, '14'));
check('udm=28 -> null (shopping off)', () => assert.strictEqual(fixUrl('/search?q=a&udm=28', base, false), null));
check('tbm=shop -> udm=14, tbm removed', () => assert.deepStrictEqual(params(fixUrl('/search?q=a&tbm=shop', base, true)), { q: 'a', udm: '14' }));
check('shopping.google.com -> webhp', () => assert.strictEqual(fixUrl('https://shopping.google.com/x', base, true), G + '/webhp?udm=14'));
check('gemini link -> null', () => assert.strictEqual(fixUrl('https://gemini.google.com/app', base, true), null));
check('other site -> null', () => assert.strictEqual(fixUrl('https://example.com/?udm=50', base, true), null));
check('garbage -> null', () => assert.strictEqual(fixUrl('http://[bad', base, true), null));

console.log(failures ? '\n' + failures + ' FAILED' : '\nAll tests passed');
process.exit(failures ? 1 : 0);

// Optional live check in real Chrome (npm i --no-save puppeteer-core; set CHROME=/path/to/chrome).
// Loads build/extension unpacked and drives www.google.com. Google may show a
// /sorry captcha to automated browsers; the rewritten URL is still visible in its continue= param.
const puppeteer = require('puppeteer-core');
const path = require('path');
const EXT = path.join(__dirname, '..', 'build', 'extension'); // run npm run build first
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, pipe: true,
    enableExtensions: [EXT], args: ['--no-sandbox']
  });
  const swT = await browser.waitForTarget(t => t.type() === 'service_worker', { timeout: 10000 });
  const sw = await swT.worker();
  console.log('SW loaded:', swT.url());
  console.log('enabled rulesets:', await sw.evaluate(() => chrome.declarativeNetRequest.getEnabledRulesets()));
  console.log('managed storage:', JSON.stringify(await sw.evaluate(() => chrome.storage.managed.get(null))));
  const page = await browser.newPage();
  const go = async (u) => { try { await page.goto(u, { waitUntil: 'domcontentloaded', timeout: 20000 }); } catch (e) { return 'ERR ' + e.message; } return page.url(); };
  const urls = [
    'https://www.google.com/search?q=volcano',
    'https://www.google.com/search?q=volcano&udm=50&safe=active',
    'https://www.google.com/search?q=x&udm=14',
    'https://www.google.com/search?q=x&tbm=isch',
    'https://www.google.com/search?q=x&udm=2',
    'https://www.google.com/search?q=shoes&udm=28',
    'https://www.google.com/search?q=shoes&tbm=shop',
    'https://www.google.com/ai',
    'https://google.com/search?q=cats&safe=active',
    'https://shopping.google.com/',
    'https://gemini.google.com/',
  ];
  for (const u of urls) console.log(u, '\n   ->', await go(u));

  // Prevent layer: pushState to udm=50 on a google page
  await sw.evaluate(() => chrome.declarativeNetRequest.updateEnabledRulesets({ disableRulesetIds: ['rewrite','shopping'] }));
  console.log('** rewrite+shopping rulesets now OFF to isolate Prevent layer **');
  await go('https://www.google.com/webhp?udm=14');
  console.log('page title:', await page.title());
  console.log('html data attrs:', await page.evaluate(() => JSON.stringify(document.documentElement.dataset)));
  const nav1 = page.waitForNavigation({ timeout: 15000 }).catch(e => 'none');
  await page.evaluate(() => history.pushState({}, '', '/search?q=pushtest&udm=50&safe=active'));
  await nav1; await sleep(500);
  console.log('after pushState udm=50 ->', page.url());

  await go('https://www.google.com/webhp?udm=14');
  const nav1b = page.waitForNavigation({ timeout: 15000 }).catch(e => 'none');
  await page.evaluate(() => navigation.navigate('/search?q=navapi&udm=50'));
  await nav1b; await sleep(500);
  console.log('after navigation.navigate udm=50 ->', page.url());

  await go('https://www.google.com/webhp?udm=14');
  // Cleanup + click interception
  await page.evaluate(() => {
    const li = document.createElement('div'); li.setAttribute('role', 'listitem');
    const a = document.createElement('a'); a.id = 'sagtest'; a.href = '/search?q=clicktest&udm=50'; a.textContent = 'AI Mode';
    li.appendChild(a); document.body.appendChild(li);
    const s = document.createElement('a'); s.id = 'sagshop'; s.href = '/search?q=x&udm=28'; s.textContent = 'Shopping'; document.body.appendChild(s);
    const ok = document.createElement('a'); ok.id = 'sagok'; ok.href = '/search?q=x&udm=2'; ok.textContent = 'Images'; document.body.appendChild(ok);
  });
  await sleep(300);
  console.log('cleanup:', await page.evaluate(() => ({
    aiWrapperHidden: getComputedStyle(document.getElementById('sagtest').parentElement).display,
    shopHidden: getComputedStyle(document.getElementById('sagshop')).display,
    imagesLink: getComputedStyle(document.getElementById('sagok')).display })));
  const nav2 = page.waitForNavigation({ timeout: 15000 }).catch(e => 'none');
  await page.evaluate(() => { const a = document.getElementById('sagtest'); a.parentElement.style.display = ''; a.style.display=''; a.click(); });
  await nav2; await sleep(300);
  console.log('after clicking udm=50 link ->', page.url());

  await go('https://www.google.com/webhp?udm=14');
  await page.evaluate(() => { const a=document.createElement('a'); a.id='s2'; a.href='https://shopping.google.com/?q=x'; a.textContent='shop'; document.body.appendChild(a); a.style.setProperty('display','inline','important'); });
  await sleep(200);
  const nav3 = page.waitForNavigation({ timeout: 15000 }).catch(e => 'none');
  await page.evaluate(() => { const a=document.getElementById('s2'); a.style.setProperty('display','inline','important'); a.click(); });
  await nav3; await sleep(300);
  console.log('after clicking shopping.google.com link (DNR off) ->', page.url());
  // Backstop: enable and try fetch
  await sw.evaluate(() => chrome.declarativeNetRequest.updateEnabledRulesets({ enableRulesetIds: ['backstop'] }));
  console.log('backstop fetches:', await page.evaluate(async () => {
    const r = {};
    for (const p of ['/async/folwr?q=x', '/async/folif?q=x', '/async/bgasy?q=x']) {
      try { const res = await fetch(p); r[p] = res.status; } catch (e) { r[p] = 'BLOCKED (' + e.message + ')'; }
    }
    return r;
  }));
  // Disable rewrite via SW and confirm toggle works
  
  console.log('rulesets off: plain search ->', await go('https://www.google.com/search?q=toggle'));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });

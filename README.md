# Search AI Guard

A Chrome extension for managed K-12 student Chromebooks. It keeps **Google
Search** on web-only results (`udm=14`): no AI Mode, no AI Overviews, and
(optionally) no Shopping. Students still get normal web results they can open
and read for themselves.

Google announced on Nov 3, 2026 that K-12 schools can't turn off AI Overviews
or AI Mode inside Google Search, because it considers them part of Search.
Search AI Guard handles that gap at the browser level.

Built and deployed by a K-12 sysadmin. Free and open source (MIT).

- **Tested:** test accounts, then a pilot with 5th and 6th grade, then all students.
- **Result:** after the rollout to all students (Dec 3, 2026), the AI Activity
  report in our web filter showed Google AI Mode interactions drop to **0**,
  down 100% from the week before.
- **No unintended side effects** seen in testing or the pilot.

---

## What it does

| | |
|---|---|
| **Does** | Sends Google Search to web-only results (`udm=14`), so AI Overviews and AI Mode don't appear. |
| **Does** | Catches AI Mode links and tabs, "Dive deeper in AI Mode", typed URLs like `google.com/ai`, and back/forward navigation into AI Mode. |
| **Does** | Sends Google Shopping (`udm=28`, `tbm=shop`, `shopping.google.com`) to web results. Can be turned off. |
| **Doesn't** | Touch Gemini, Google Classroom, Gemini Notebook, or any other AI tool. v1 is Google Search only. |
| **Doesn't** | Cover AI Mode in Chrome's own address bar, new tab page, or side panel. Those are separate Google Admin policies (for example `AIModeSettings`). |
| **Doesn't** | Block AI chatbots on other websites (Britannica, Merriam-Webster, and others). See [Companion: your web filter](#companion-your-web-filter). |
| **Doesn't** | Affect kiosk testing apps. See [Testing kiosks](#testing-kiosks). |

It only runs on `google.com`, `www.google.com`, and `shopping.google.com`.
Permissions: `declarativeNetRequest` and `storage` (for the admin policy).
No popup, no options page, no remote code, no data collection.

### How it works (layers)

Each layer can be switched off from the admin policy without a new build.

| Layer | Setting | Default | What it does |
|---|---|---|---|
| 1 Prevent | `preventLayer` | on | Runs before Google's page code. Catches clicks on AI Mode links (`udm=50`, `/ai`) and in-page address changes, and sends the tab to the same search with `udm=14`. |
| 2 Rewrite | `rewriteLayer` | on | Redirects full page loads: `udm=50` → `udm=14`; `/ai` → web-only homepage; a plain `/search` gets `udm=14`. Images, Videos, News and other tabs are left alone. |
| 3 Backstop | `backstopLayer` | **off** | Blocks `/async/folwr` and `/async/folif`, the AI Mode answer streams. Turn on only after testing. |
| 4 Cleanup | `cleanupLayer` | on | Hides leftover links to AI Mode (and Shopping links when blocked). Matches link URLs, not Google's page code. |
| Shopping | `blockShopping` | on | `udm=28` / `tbm=shop` → `udm=14`; `shopping.google.com` and `google.com/shopping` → web-only homepage. |

---

## Choose a deployment path

| | **A. Quick: use the hosted build** | **B. Recommended: build and host your own** |
|---|---|---|
| What you do | Enter the author's extension ID and update URL in Google Admin. | Fork this repo, create your own signing key, build, and host your own `.crx` and `update.xml` on GitHub Pages. |
| Setup time | Minutes | About 30 minutes |
| Updates | Come from the author's GitHub Pages site. You trust the author's updates. | Come only from you. |
| Extension ID | `hobdjeakdphkbaalgjbflkocpefmfmlh` | Your own, created by your key |
| Good for | Piloting or trying it quickly | Production, if you want full control |

> **Why B is recommended:** Chrome installs updates from whatever site the
> extension points to. With path A, a change the author publishes reaches your
> students within a few hours. Path B means only you can change what your
> students run.

### Path A: quick (use the hosted build)

1. Extension ID: `hobdjeakdphkbaalgjbflkocpefmfmlh`
2. Update URL: `https://zeitlerp.github.io/search-ai-guard/update.xml`
3. Go to [Google Admin setup](#google-admin-setup).

### Path B: recommended (your own build and hosting)

Needs Node 22+ and a GitHub account.

1. **Fork** this repo to your GitHub account (or copy it into a new repo).
   GitHub Pages on a free account needs a **public** repo.
2. **Install and test:**
   ```
   npm install
   npm test
   ```
3. **Build with your own Pages URL:**
   ```
   npm run build -- https://YOUR-GITHUB-USERNAME.github.io/search-ai-guard/
   ```
   The first build creates `keys/key.pem`. That key decides **your** extension
   ID and signs every future update. The build prints your extension ID and
   writes it to `dist/EXTENSION_ID.txt`.
4. **Protect the key.** Store `keys/key.pem` somewhere restricted, like a
   password manager. **Never commit or upload it.** If you lose it, you can't
   update the extension; you'd deploy a new one with a new ID.
5. **Host on GitHub Pages:**
   1. Upload `dist/search-ai-guard.crx` and `dist/update.xml` to the **repo root**
      (not inside `dist/`). Don't upload `keys/`.
   2. Repo **Settings → Pages** → Source: *Deploy from a branch* → Branch `main`,
      folder `/ (root)` → Save.
   3. After a minute, check that these open:
      - `https://YOUR-GITHUB-USERNAME.github.io/search-ai-guard/update.xml`
      - `https://YOUR-GITHUB-USERNAME.github.io/search-ai-guard/search-ai-guard.crx` (downloads)
6. Use **your** extension ID and **your** update URL in
   [Google Admin setup](#google-admin-setup).

### Updating (path B)

1. Change the code, then bump `"version"` in `extension/manifest.json` (for example 1.0.1).
2. `npm test`, then `npm run build -- <your Pages URL>`. It reuses `keys/key.pem`, so the ID stays the same.
3. Replace `search-ai-guard.crx` and `update.xml` at the repo root.
4. Chromebooks update within a few hours. To force it on a test device:
   `chrome://extensions` → Developer mode → **Update**.

---

## Google Admin setup

1. Go to **Devices → Chrome → Apps & extensions → Users & browsers**.
2. Select the **parent student OU**, so every grade under it inherits the extension.
   Use a test OU first.
3. Click the yellow **+** → **Add Chrome app or extension by ID**.
4. Enter the extension ID. Choose **From a custom URL** and paste the update URL.
5. Set **Installation policy** to **Force install**. Leave "pin to toolbar" off.
6. Leave **Allow access to file URLs** off. The extension only runs on Google
   Search pages, so it doesn't need it.
7. In **Policy for extensions**, paste:

```json
{
  "preventLayer":  { "Value": true },
  "rewriteLayer":  { "Value": true },
  "backstopLayer": { "Value": false },
  "cleanupLayer":  { "Value": true },
  "blockShopping": { "Value": true },
  "allowlist":     { "Value": [] }
}
```

8. **Save.**

**Check sub-OUs.** A sub-OU with its own app setting overrides the parent. Open
each student sub-OU and make sure the extension shows **Force install** and
**Inherited**, not a local setting like "Allow install." A pilot grade OU that
was set directly should be reset to inherit from the parent.

**Policy delay.** Students get the extension at their next sign-in or policy
refresh. Refreshes happen several times a day.

### Policy settings

| Setting | Recommended | What it does |
|---|---|---|
| `preventLayer` | `true` | Layer 1: catches AI Mode clicks and in-page address changes. |
| `rewriteLayer` | `true` | Layer 2: redirects AI Mode and `/ai` URLs to web-only results. |
| `backstopLayer` | `false` | Layer 3: blocks the AI Mode answer streams. Off until you test it. |
| `cleanupLayer` | `true` | Layer 4: hides leftover AI Mode and Shopping links. |
| `blockShopping` | `true` | Redirects Google Shopping to web results. Set `false` to keep Shopping. |
| `allowlist` | `[]` | Placeholder for a future vendor allowlist. Ignored in v1. |

The `{ "Value": ... }` wrapper is the format Google Admin expects. These values
match the built-in defaults, so the extension behaves the same with no JSON.
Keeping the JSON is still useful, because it shows exactly what's set.

To turn off a layer without a new build, set it to `false` and save.

---

## Test checklist (test OU first, then a pilot grade, then all students)

On a student test account:

1. [ ] `chrome://extensions` lists **Search AI Guard**, installed by policy.
2. [ ] `chrome://policy` lists it under Chrome extensions, with your managed settings.
3. [ ] A normal search from the address bar or homepage shows web results, and the URL has `udm=14`.
4. [ ] The **AI Mode** tab, **Dive deeper in AI Mode**, and AI Overview follow-ups land on web results, not an AI conversation.
5. [ ] Direct URLs `https://www.google.com/search?q=test&udm=50` and `https://www.google.com/ai` redirect to web-only results.
6. [ ] Images, Videos, News and SafeSearch work as before.
7. [ ] Shopping (tab, `udm=28`, `shopping.google.com`) redirects to web results, if `blockShopping` is on.
8. [ ] Your web filter's simulator shows no block on `google.com/search?q=test&udm=14`, and there are no redirect loops.
9. [ ] Over a 1–2 week pilot, your web filter's AI activity report shows AI Mode use dropping.

Then, optionally, set `backstopLayer` to `true` on the test OU and repeat checks 3, 4 and 6.

---

## Testing kiosks

Kiosk testing apps (for example Bluebook, DRC INSIGHT, TestNav, NWEA, Riverside
and Kite) are launched from the Chromebook sign-in screen, with no user signed
in. Extensions deployed under **Users & browsers** don't apply there. Only
extensions added to a kiosk app's own settings (**Devices → Chrome →
Apps & extensions → Kiosks**) run inside it. Deploy Search AI Guard under
**Users & browsers** only, and don't add it to any kiosk. Still, run each
testing app's device check after you deploy, so you have your own proof.

---

## Troubleshooting

| Symptom | Check |
|---|---|
| Extension isn't on a Chromebook | `chrome://extensions`: is Search AI Guard listed? If not, check the OU in Google Admin: Installation policy must be **Force install**, and no sub-OU should override it. Have the student sign out and back in, or open `chrome://policy` → **Reload policies**. |
| Installed, but AI answers still show | `chrome://policy`: are the managed settings present? Check `preventLayer`, `rewriteLayer` and `cleanupLayer` are `true`. Check the URL: web-only results show `udm=14`. Check it's `google.com`; other Google country domains aren't covered in v1. |
| Policy shows as not set | The JSON may be invalid, or it was pasted into the wrong box. Use the JSON above exactly, including the `{ "Value": ... }` wrappers. |
| Extension ID doesn't match | Path B: the ID comes from your key. Use the ID printed by `npm run build` (in `dist/EXTENSION_ID.txt`), and check your `update.xml` has the same `appid`. |
| Update not arriving | Check the `update.xml` URL opens and shows the new version. GitHub Pages caches for about 10 minutes. Force an update from `chrome://extensions` → Developer mode → **Update**. |
| "Disabled by school" on Google Search | That's Google's own Search setting for the student account, not this extension. |

---

## Companion: your web filter

Search AI Guard covers Google Search only. Students may look for AI answers on
other sites, including ones you wouldn't expect. For example, a teacher found
students using Britannica's AI answers from its search pages.

One approach is to block just the AI endpoints in your web filter, so the rest
of the site keeps working:

| Block entry | Covers |
|---|---|
| `britannica.com/chat-api` | Britannica AI answers on search pages, the chatbot, and article "Ask" features |
| `britannica.com/api/ai` | Britannica article Summarize and Simplify |
| `britannica.com/chatbot` | The chatbot page |
| `merriam-webster.com/chatbot` | Merriam-Webster chatbot page |
| `merriam-webster.com/api/chat-api` | Merriam-Webster chatbot answers |

In GoGuardian, rules already match anything after the path, so no wildcards are
needed, and `https://` and `www.` are ignored
([wildcards](https://docs.goguardian.com/products/admin/filtering-with-wildcards),
[block and allow](https://docs.goguardian.com/products/admin/block-and-allow-websites)).
An allow rule for the same site overrides a block, so check for one. Other web
filters may handle partial paths differently, so test on a student device.

---

## Files

- `extension/`: source (manifest, service worker, content scripts, rules)
- `tools/build.js`: builds `dist/search-ai-guard.crx` and `dist/update.xml`
- `managed-policy.sample.json`: the policy JSON above
- `test/rules.test.js`: rule tests (`npm test`)
- `test/e2e-chrome.js`: optional live test in real Chrome
- `docs/deploy-guide.md`: one-page deploy guide
- `keys/key.pem`: private signing key, created on first build. **Never upload it.**

## Known limits

- Google doesn't document `udm` values or the `/async/folwr` and `/async/folif`
  names, and they can change. That's why each layer has an off switch.
- v1 covers `google.com` only, not other Google country domains.
- GitHub Pages is public, so off-campus Chromebooks get updates too.

## License

[MIT](LICENSE) © 2026 Peter Zeitler

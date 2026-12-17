# Search AI Guard: one-page deploy guide

Keeps Google Search on web-only results for managed student Chromebooks:
no AI Mode, no AI Overviews, optional Shopping block. Full details: [README](../README.md).

## 1. Pick a path

- **A. Quick:** use the author's hosted build. Updates come from the author.
  - ID `hobdjeakdphkbaalgjbflkocpefmfmlh`
  - Update URL `https://zeitlerp.github.io/search-ai-guard/update.xml`
- **B. Recommended:** build and host your own, so only you control updates.
  1. Fork the repo (public, for free GitHub Pages). `npm install` then `npm test`.
  2. `npm run build -- https://YOUR-GITHUB-USERNAME.github.io/search-ai-guard/`
  3. Save `keys/key.pem` in a password manager. Never upload it. Your ID is in `dist/EXTENSION_ID.txt`.
  4. Upload `dist/search-ai-guard.crx` and `dist/update.xml` to the repo root.
  5. **Settings → Pages** → Deploy from branch `main`, `/ (root)`.

## 2. Google Admin

1. **Devices → Chrome → Apps & extensions → Users & browsers** → test OU (later, the parent student OU).
2. Yellow **+** → **Add Chrome app or extension by ID** → enter ID → **From a custom URL** → paste update URL.
3. **Installation policy: Force install.** File URL access: off.
4. **Policy for extensions:**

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

5. Save. Check sub-OUs show **Force install** and **Inherited**.

## 3. Test on a student account

- `chrome://extensions`: Search AI Guard listed, installed by policy.
- Normal search → web results, URL has `udm=14`.
- AI Mode tab, "Dive deeper in AI Mode", `google.com/ai` → web results.
- Images, Videos, News, SafeSearch unchanged.
- Not there yet? Sign out and back in, or `chrome://policy` → **Reload policies**.

## 4. Testing kiosks

Kiosks run from the sign-in screen with no user signed in, so **Users &
browsers** extensions don't apply. Deploy only under **Users & browsers**, and
don't add it to any kiosk. Run each testing app's device check to confirm.

## 5. Other AI sites

Cover AI chatbots on other sites (for example Britannica, Merriam-Webster) in
your web filter. See [Companion: your web filter](../README.md#companion-your-web-filter).

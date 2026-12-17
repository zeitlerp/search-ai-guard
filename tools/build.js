// Search AI Guard - build script.
// Usage:  npm run build -- https://YOUR_USER.github.io/search-ai-guard/
//         (base URL where update.xml and the .crx are hosted)
// 1) Creates keys/key.pem once (KEEP IT SAFE - it decides the extension ID).
// 2) Copies extension/ to build/extension/ with your base URL in update_url.
// 3) Packs dist/search-ai-guard.crx and writes dist/update.xml.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const crx3 = require('crx3');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'extension');
const STAGE = path.join(ROOT, 'build', 'extension');
const DIST = path.join(ROOT, 'dist');
const KEY = path.join(ROOT, 'keys', 'key.pem');

// Base URL (no trailing slash). Default = the author's hosted build (path A).
// Building your own (path B)? Pass YOUR Pages URL so updates come from you.
const DEFAULT_BASE = 'https://zeitlerp.github.io/search-ai-guard';
const base = (process.argv[2] || DEFAULT_BASE).replace(/\/+$/, '');
if (!/^https:\/\//.test(base)) { console.error('Base URL must start with https://'); process.exit(1); }

// 1) Private key (created only if missing).
if (!fs.existsSync(KEY)) {
  fs.mkdirSync(path.dirname(KEY), { recursive: true });
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  fs.writeFileSync(KEY, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  console.log('Created new private key:', KEY);
}

// Extension ID = first 16 bytes of SHA-256(public key DER), hex 0-f mapped to a-p.
const pubDer = crypto.createPublicKey(fs.readFileSync(KEY)).export({ type: 'spki', format: 'der' });
const id = crypto.createHash('sha256').update(pubDer).digest('hex').slice(0, 32)
  .split('').map(function (c) { return String.fromCharCode(97 + parseInt(c, 16)); }).join('');

// 2) Stage a copy with the real update_url.
fs.rmSync(path.join(ROOT, 'build'), { recursive: true, force: true });
// Skip _metadata (Chrome creates it when the folder is loaded unpacked).
fs.cpSync(SRC, STAGE, { recursive: true, filter: function (p) { return path.basename(p) !== '_metadata'; } });
const manifestPath = path.join(STAGE, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
manifest.update_url = base + '/update.xml';
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

// 3) Pack + update manifest.
fs.mkdirSync(DIST, { recursive: true });
const crxPath = path.join(DIST, 'search-ai-guard.crx');
crx3([STAGE], { keyPath: KEY, crxPath: crxPath }).then(function () {
  const xml =
    "<?xml version='1.0' encoding='UTF-8'?>\n" +
    "<gupdate xmlns='http://www.google.com/update2/response' protocol='2.0'>\n" +
    "  <app appid='" + id + "'>\n" +
    "    <updatecheck codebase='" + base + "/search-ai-guard.crx' version='" + manifest.version + "' />\n" +
    '  </app>\n' +
    '</gupdate>\n';
  fs.writeFileSync(path.join(DIST, 'update.xml'), xml);
  fs.writeFileSync(path.join(DIST, 'EXTENSION_ID.txt'), id + '\n');
  console.log('Version:      ' + manifest.version);
  console.log('Extension ID: ' + id);
  console.log('Update URL:   ' + base + '/update.xml');
  console.log('Upload these: dist/search-ai-guard.crx, dist/update.xml');
}).catch(function (e) { console.error(e); process.exit(1); });

// Makes upload-to-netlify/: the website and nothing else (no tools, no node_modules, no videos), checked for anything
// private and for Netlify's drag-and-drop limits, then opened in a headless Chrome to make sure every world loads.
//
//   node tools/deploy.mjs                                   build and check
//   node tools/deploy.mjs --url https://name.netlify.app    the same, with the site's own address in its share card
//   node tools/deploy.mjs --no-check                        build only
//
// Then drag the upload-to-netlify folder onto https://app.netlify.com/drop (a new site) or onto the drop zone at the
// bottom of the site's Deploys page (a new version of it).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'upload-to-netlify');
const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : null; };
const URL_ = (arg('url') || '').replace(/\/+$/, '');
const SITE = ['index.html', 'og.jpg', 'css', 'src', 'assets', 'vendor'];   // (review.html, the teacher sheet, stays on this computer)

// ---- copy the site
fs.rmSync(OUT, { recursive: true, force: true });
for (const p of SITE) fs.cpSync(path.join(ROOT, p), path.join(OUT, p), { recursive: true });

// ---- the share card: a full address for its picture, once the site's address is known
if (URL_) {
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(URL_)) throw new Error('--url should look like https://name.netlify.app');
  const f = path.join(OUT, 'index.html');
  let html = fs.readFileSync(f, 'utf8');
  html = html.replace('<meta property="og:image" content="og.jpg">', `<meta property="og:image" content="${URL_}/og.jpg">\n<meta property="og:url" content="${URL_}/">`)
    .replace('<meta name="twitter:image" content="og.jpg">', `<meta name="twitter:image" content="${URL_}/og.jpg">`);
  fs.writeFileSync(f, html);
}

// ---- nothing private goes out: no email address, no paths of this computer
const files = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else files.push(p); } })(OUT);
const PRIVATE = [/[\w.+-]+@gmail\.com/i, /MyOldWindows/i, /\\Users\\|\/Users\/Administrator|Administrator\\/i, /[A-Z]:[\\/](Users|MyOldWindows|Program Files)/i, /localhost:\d{4}/];
const allowed = (file, m) => /meshopt_decoder\.mjs$/.test(file) && /kapoulkine/i.test(m);   // (the library's own author line)
const problems = [];
for (const f of files) {
  if (!/\.(html|js|mjs|css|json|txt|md)$/i.test(f)) continue;
  const text = fs.readFileSync(f, 'utf8');
  for (const re of PRIVATE) { const m = text.match(re); if (m && !allowed(f, m[0] + text.slice(m.index - 40, m.index + 40))) problems.push(path.relative(OUT, f) + ': ' + m[0]); }
}

// ---- Netlify's drag and drop works best under 50 MB in all, no file over 10 MB
const sizes = files.map((f) => ({ f: path.relative(OUT, f), b: fs.statSync(f).size })).sort((a, b) => b.b - a.b);
const total = sizes.reduce((s, x) => s + x.b, 0), MB = (b) => (b / 1048576).toFixed(1) + ' MB';
if (total > 50 * 1048576) problems.push('the whole site is ' + MB(total) + ' (over 50 MB)');
for (const s of sizes) if (s.b > 10 * 1048576) problems.push(s.f + ' is ' + MB(s.b) + ' (over 10 MB)');
console.log(`upload-to-netlify: ${files.length} files, ${MB(total)}; largest ${sizes[0].f} (${MB(sizes[0].b)})` + (URL_ ? `; share card for ${URL_}` : '; share card picture: relative (give --url once the address is known)'));
if (problems.length) { console.error('NOT ready:\n  ' + problems.join('\n  ')); process.exit(1); }

// ---- open it as a website: every world must load, nothing missing, no errors
if (!process.argv.includes('--no-check')) {
  const { launch, newPage } = await import('./record/chrome.mjs');
  const { serve } = await import('./record/server.mjs');
  const { server, port } = await serve(OUT);
  const { cdp, close } = await launch({ width: 1280, height: 800, extra: ['--force_high_performance_gpu'] });
  const bad = [];
  try {
    const page = await newPage(cdp);
    await page.send('Network.enable');
    page.on('Network.responseReceived', (p) => { if (p.response.status >= 400) bad.push(p.response.status + ' ' + p.response.url.replace(/^http:\/\/127\.0\.0\.1:\d+/, '')); });
    page.on('Network.loadingFailed', (p) => { if (!p.canceled) bad.push('failed ' + p.errorText); });
    page.on('Runtime.exceptionThrown', (p) => bad.push('error ' + ((p.exceptionDetails.exception && p.exceptionDetails.exception.description) || p.exceptionDetails.text).split('\n')[0]));
    await page.send('Page.bringToFront');
    await page.goto(`http://127.0.0.1:${port}/?go`);
    const ready = `new Promise((ok, no) => { const t0 = Date.now(); const t = setInterval(() => { const e = window.__iv && window.__iv.engine; if (e && e.cur && !e.hold && e.cur.def.id === ID) { clearInterval(t); ok(); } else if (Date.now() - t0 > 60000) { clearInterval(t); no(new Error(ID + ' did not load')); } }, 200); })`;
    await page.eval(ready.replaceAll('ID', "'body'"));
    const worlds = await page.eval('window.__iv.api.WORLDS.map((w) => w.id)');
    for (let i = 1; i < worlds.length; i++) { await page.eval(`window.__iv.api.goSection(${i}, 0.3)`); await page.eval(ready.replaceAll('ID', `'${worlds[i]}'`)); }
    await page.eval(`window.__iv.api.goSection(0, 0); window.__iv.settings.sex = 'female'`);
    await page.goto(`http://127.0.0.1:${port}/?go&sex=female&mode=rotate`);
    await page.eval(ready.replaceAll('ID', "'body'"));
    const female = await page.eval(`window.__iv.engine.cur.world.sex`);
    console.log(`opened as a website: ${worlds.length} worlds loaded (${worlds.join(', ')}), female body: ${female}`);
  } finally { await close(); server.close(); }
  if (bad.length) { console.error('NOT ready:\n  ' + [...new Set(bad)].join('\n  ')); process.exit(1); }
}
console.log('ready: drag the upload-to-netlify folder onto Netlify');

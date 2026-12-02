// Pictures of a world at chosen moments, to pick shots: node tools/record/peek.mjs folder world:u,u,u [world:u,...]
import fs from 'node:fs';
import path from 'node:path';
import { launch, newPage } from './chrome.mjs';
import { serve } from './server.mjs';
const [dir, ...specs] = process.argv.slice(2);
fs.mkdirSync(dir, { recursive: true });
const { server, port } = await serve();
const { cdp, close } = await launch({ width: 1280, height: 720, extra: ['--force_high_performance_gpu'] });
try {
  const page = await newPage(cdp);
  await page.send('Page.bringToFront');
  for (const spec of specs) {
    const [world, us] = spec.split(':');
    await page.goto(`http://127.0.0.1:${port}/?go&showreel&world=${world}`);
    await page.eval(`new Promise((ok) => { const t = setInterval(() => { const e = window.__iv && window.__iv.engine; if (e && e.cur && e.cur.def.id === '${world}') { clearInterval(t); ok(); } }, 200); })`);
    await page.eval(`(() => { const e = window.__iv.engine; e.manual = true; e.pr = e.maxPR = 1; e.resize(); document.body.classList.add('idle'); })()`);
    for (const u of us.split(',').map(Number)) {
      await page.eval(`(async () => { const e = window.__iv.engine, W = e.cur; e.seek(W.route.length * ${u}, false); for (let i = 0; i < 45; i++) { window.__iv.step(1 / 30); await new Promise((r) => setTimeout(r, 0)); } })()`);
      const s = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
      fs.writeFileSync(path.join(dir, `${world}-${u}.jpg`), Buffer.from(s.data, 'base64'));
    }
    console.log('done', world);
  }
} finally { await close(); server.close(); }

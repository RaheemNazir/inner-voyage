// Records the showreel as an MP4: node tools/record/record.mjs [--size 1920x1080] [--fps 30] [--name file.mp4]
// [--stills folder] (every 1.5 s of film also saved as a JPEG there, to look over).
// The site plays the film on its own clock (tools/record/showreel.js), one frame at a time; after each frame Chrome
// takes the picture and the encoder page (tools/record/encoder.html) turns the pictures into H.264. The video lands in
// showreel/. Chrome runs headless with a fresh profile of its own; nothing leaves this computer.
import fs from 'node:fs';
import path from 'node:path';
import { launch, newPage } from './chrome.mjs';
import { serve, OUT } from './server.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const FPS = Number(arg('fps', 30));
const [W, H] = arg('size', '1920x1080').split('x').map(Number);
const NAME = arg('name', `inner-voyage-showreel-${W}x${H}.mp4`);
const STILLS = arg('stills', '');
const CHECK = arg('check', '');
if (STILLS) fs.mkdirSync(STILLS, { recursive: true });

const { server, port } = await serve();
const base = `http://127.0.0.1:${port}`;
const { cdp, close } = await launch({ width: W, height: H, extra: ['--force_high_performance_gpu'] });
const t0 = Date.now(), secs = () => ((Date.now() - t0) / 1000).toFixed(0) + 's';
try {
  if (CHECK) {   // only play back a video already made: --check showreel/name.mp4
    const enc = await newPage(cdp, base + '/tools/record/encoder.html'); await enc.send('Page.bringToFront');
    const url = '/' + CHECK.split(path.sep).join('/').replace(/^\/+/, '');
    const v = await enc.eval(`__enc.verify(${JSON.stringify(url)})`, { timeout: 120000 }); if (v.picture && STILLS) fs.writeFileSync(path.join(STILLS, 'decoded.jpg'), Buffer.from(v.picture.split(',')[1], 'base64')); delete v.picture; console.log('played back:', JSON.stringify(v));
  } else await record();
} finally { await close(); server.close(); }

async function record() {
  const enc = await newPage(cdp, base + '/tools/record/encoder.html');
  const codec = await enc.eval(`__enc.start(${JSON.stringify({ width: W, height: H, fps: FPS, bitrate: Math.round(W * H * FPS * 0.24) })})`);
  const site = await newPage(cdp);
  await site.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await site.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await site.send('Page.bringToFront');
  await site.goto(base + '/?go&showreel');
  // the body built and the next world ready behind its portal
  await site.eval(`new Promise((ok, no) => { const t0 = Date.now(); const t = setInterval(() => { const e = window.__iv && window.__iv.engine; if (e && e.cur && e.next && e.next.scene) { clearInterval(t); ok(); } else if (Date.now() - t0 > 90000) { clearInterval(t); no(new Error('the site did not load')); } }, 200); })`);
  const gpu = await site.eval(`(() => { const gl = window.__iv.engine.renderer.getContext(); const x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : '?'; })()`);
  const info = await site.eval(`import('/tools/record/showreel.js').then((m) => m.setup(${FPS}))`);
  console.log(`[${secs()}] recording ${info.w}x${info.h} at ${FPS} fps with ${codec} (drawn on ${gpu})`);
  let n = 0, pending = null;
  for (;;) {
    const st = await site.eval('__reel.advance()');
    const shot = await site.send('Page.captureScreenshot', { format: 'jpeg', quality: 94, optimizeForSpeed: true });
    if (pending) await pending;
    pending = enc.eval(`__enc.add(${JSON.stringify(shot.data)})`);
    if (STILLS && n % Math.round(FPS * 1.5) === 0) fs.writeFileSync(path.join(STILLS, `f${String(n).padStart(5, '0')}-t${st.t.toFixed(1)}.jpg`), Buffer.from(shot.data, 'base64'));
    n++;
    if (n % (FPS * 5) === 0) console.log(`[${secs()}] ${(n / FPS).toFixed(0)} s of film`);
    if (st.error) throw new Error('the film stopped: ' + st.error);
    if (st.done) break;
    if (n > FPS * 240) throw new Error('the film did not end');
  }
  await pending;
  const out = await enc.eval(`__enc.finish(${JSON.stringify(NAME)})`, { timeout: 600000 });
  console.log(`[${secs()}] encoded:`, JSON.stringify(out));
  await enc.send('Page.bringToFront');   // (a page in the background does not load video)
  const check = await enc.eval(`__enc.verify('/showreel/${encodeURIComponent(NAME)}')`);
  delete check.picture; console.log(`[${secs()}] played back:`, JSON.stringify(check));
  console.log('saved', path.join(OUT, NAME));
}

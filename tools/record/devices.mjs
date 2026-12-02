// The site on phone and tablet screens: node tools/record/devices.mjs [--shots folder]
// Chrome (headless, its own fresh profile) is made to look like each device to the site (its screen size and pixel
// density, a touch screen, a phone's browser name) and driven with real touch events: a tap to bring the bar back,
// pause, the tools, a one-finger turn, a two-finger pinch, a tap on a part, the settings, the sections, the atlas.
// Each step is checked (it fits the screen, it does what it should) and photographed. This is emulation on this
// computer: real phones differ in speed, memory and their browsers' own quirks.
import fs from 'node:fs';
import path from 'node:path';
import { launch, newPage } from './chrome.mjs';
import { serve } from './server.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SHOTS = arg('shots', ''), ONLY = arg('only', '');   // --only small-phone: one device
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36';
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const DEVICES = [
  { name: 'small-phone', w: 360, h: 740, dpr: 3, ua: ANDROID },
  { name: 'iphone', w: 390, h: 844, dpr: 3, ua: IOS },
  { name: 'android-phone', w: 412, h: 915, dpr: 2.625, ua: ANDROID },
  { name: 'phone-landscape', w: 844, h: 390, dpr: 3, ua: IOS },
  { name: 'ipad-portrait', w: 820, h: 1180, dpr: 2, ua: IPAD },
  { name: 'ipad-landscape', w: 1180, h: 820, dpr: 2, ua: IPAD },
  { name: 'android-tablet', w: 800, h: 1280, dpr: 2, ua: ANDROID },
];

const { server, port } = await serve();
const base = `http://127.0.0.1:${port}`;
const { cdp, close } = await launch({ width: 1280, height: 900 });
const results = [];
try {
  for (const d of DEVICES.filter((x) => !ONLY || x.name === ONLY)) {
    const page = await newPage(cdp);
    const r = { device: `${d.name} ${d.w}x${d.h}`, checks: [], problems: [] };
    const ok = (what, pass, note = '') => { r.checks.push((pass ? 'ok   ' : 'FAIL ') + what + (note ? ' (' + note + ')' : '')); if (!pass) r.problems.push(what + (note ? ': ' + note : '')); };
    const shot = async (label) => { if (!SHOTS) return; const s = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); fs.writeFileSync(path.join(SHOTS, `${d.name}-${label}.jpg`), Buffer.from(s.data, 'base64')); };
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    // a finger: down, (moves), up
    const touch = async (type, points) => page.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], i) => ({ x, y, id: i + 1, radiusX: 6, radiusY: 6, force: 1 })) });
    const tap = async (x, y) => { await touch('touchStart', [[x, y]]); await wait(40); await touch('touchEnd', []); await wait(250); };
    const tapEl = async (sel) => { const c = await page.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? [r.left + r.width / 2, r.top + r.height / 2] : null; })()`); if (!c) return false; await tap(c[0], c[1]); return true; };
    const swipe = async (x0, y0, x1, y1, steps = 12) => { await touch('touchStart', [[x0, y0]]); for (let i = 1; i <= steps; i++) { await touch('touchMove', [[x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps]]); await wait(16); } await touch('touchEnd', []); await wait(300); };
    const pinch = async (cx, cy, d0, d1, steps = 12) => { await touch('touchStart', [[cx - d0, cy], [cx + d0, cy]]); for (let i = 1; i <= steps; i++) { const dd = d0 + ((d1 - d0) * i) / steps; await touch('touchMove', [[cx - dd, cy], [cx + dd, cy]]); await wait(16); } await touch('touchEnd', []); await wait(300); };
    // does an element sit wholly on the screen?
    const fits = (sel) => page.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e || e.hidden) return 'missing'; const r = e.getBoundingClientRect(); const bad = []; if (r.left < -1) bad.push('left ' + Math.round(r.left)); if (r.top < -1) bad.push('top ' + Math.round(r.top)); if (r.right > innerWidth + 1) bad.push('right ' + Math.round(r.right - innerWidth) + 'px over'); if (r.bottom > innerHeight + 1) bad.push('bottom ' + Math.round(r.bottom - innerHeight) + 'px over'); return bad.join(', '); })()`);
    const overlapsHud = (sel) => page.eval(`(() => { const a = document.querySelector(${JSON.stringify(sel)}), b = document.getElementById('hud'); if (!a || a.hidden || document.body.classList.contains('idle')) return false; const r = a.getBoundingClientRect(), s = b.getBoundingClientRect(); return r.bottom > s.top + 1 && r.top < s.bottom && r.right > s.left && r.left < s.right; })()`);
    try {
      await page.send('Emulation.setDeviceMetricsOverride', { width: d.w, height: d.h, deviceScaleFactor: d.dpr, mobile: true, screenWidth: d.w, screenHeight: d.h });
      await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await page.send('Emulation.setUserAgentOverride', { userAgent: d.ua });
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__ivErrors = []; addEventListener('error', (e) => window.__ivErrors.push(String(e.message))); addEventListener('unhandledrejection', (e) => window.__ivErrors.push(String(e.reason && e.reason.message || e.reason)));` });
      await page.send('Page.bringToFront');
      // the start screen
      const t0 = Date.now();
      await page.goto(base + '/');
      await page.eval(`new Promise((ok, no) => { const t0 = Date.now(); const t = setInterval(() => { const e = window.__iv && window.__iv.engine; if (e && e.cur && !document.getElementById('start').hidden) { clearInterval(t); ok(); } else if (Date.now() - t0 > 90000) { clearInterval(t); no(new Error('no start screen')); } }, 150); })`);
      r.loadSecs = +((Date.now() - t0) / 1000).toFixed(1);
      const env = await page.eval(`({ coarse: matchMedia('(pointer: coarse)').matches, mobile: window.__iv.engine.mobile, pr: window.__iv.engine.pr, w: innerWidth, h: innerHeight, scrollW: document.documentElement.scrollWidth })`);
      ok('the page is as wide as the screen (no sideways scrolling)', env.scrollW <= env.w + 1, env.scrollW + ' vs ' + env.w);
      ok('the site sees a touch screen and draws lighter', env.coarse && env.mobile, `pointer coarse ${env.coarse}, pixel ratio ${env.pr}`);
      const start = await page.eval(`(() => { const s = document.getElementById('start'), b = document.getElementById('start-go').getBoundingClientRect(); return { fits: s.scrollHeight <= s.clientHeight + 1, scrolls: getComputedStyle(s).overflowY === 'auto', button: b.top >= 0 && b.bottom <= innerHeight }; })()`);
      ok('the start screen fits (or scrolls), with its button on the screen', (start.fits || start.scrolls) && start.button, JSON.stringify(start));
      await shot('1-start');
      await tapEl('#start-go'); await wait(2500);
      ok('the control bar fits', (await fits('#hud')) === '', await fits('#hud'));
      const sizes = await page.eval(`[...document.querySelectorAll('#hud .hud-row > button')].filter((b) => b.offsetParent).map((b) => { const r = b.getBoundingClientRect(); return [b.id || b.textContent.trim(), Math.round(r.width), Math.round(r.height)]; })`);
      const small = sizes.filter(([, w, h]) => Math.min(w, h) < 32);
      ok('every button is big enough to touch (32 px or more)', !small.length, small.map((s) => s.join(' ')).join('; '));
      await shot('2-voyage');
      // the bar goes after 10 s; a tap brings it back without doing anything else
      await wait(10800);
      const hidden = await page.eval(`document.body.classList.contains('idle')`);
      ok('the bar hides after 10 s untouched', hidden);
      await tap(d.w / 2, d.h * 0.35);
      const back = await page.eval(`({ idle: document.body.classList.contains('idle'), card: !document.getElementById('card').hidden })`);
      ok('a tap brings the bar back (and opens nothing)', !back.idle && !back.card);
      // pause at the body: held, the tools behind the Tools button
      await tapEl('#b-pause'); await wait(1500);
      const held = await page.eval(`({ rotate: window.__iv.engine.rotate, tools: !document.getElementById('b-tools').hidden, closed: document.getElementById('explorer').classList.contains('closed') })`);
      ok('pause holds the body, with a Tools button', held.rotate && held.tools);
      ok('on a phone the tools start folded away', d.w > 640 || held.closed);
      await shot('3-paused');
      await tapEl('#b-tools'); await wait(400);
      ok('the tools fit', (await fits('#explorer')) === '', await fits('#explorer'));
      ok('the tools keep clear of the bar', !(await overlapsHud('#explorer')));
      await shot('4-tools');
      if (d.w <= 640) { await tapEl('#b-tools'); await wait(300); }
      // one finger turns it, two fingers pinch closer
      const th0 = await page.eval('window.__iv.engine.orbit.theta');
      await swipe(d.w * 0.3, d.h * 0.4, d.w * 0.75, d.h * 0.42);
      const th1 = await page.eval('window.__iv.engine.orbit.theta');
      ok('a one-finger drag turns the body', Math.abs(th1 - th0) > 0.5, 'turned ' + (th1 - th0).toFixed(2) + ' rad');
      const r0 = await page.eval('window.__iv.engine.orbit.r');
      await pinch(d.w / 2, d.h * 0.45, 30, Math.min(d.w, d.h) * 0.3);
      const r1 = await page.eval('window.__iv.engine.orbit.r');
      ok('a pinch comes closer', r1 < r0 * 0.8, `${Math.round(r0)} to ${Math.round(r1)}`);
      // the body stays in the middle while it turns
      const drift = await page.eval(`(async () => { const e = window.__iv.engine, p = e.orbit.s.pivot.clone(); const xs = []; for (let i = 0; i < 20; i++) { e.drag(8, 0); await new Promise((r) => requestAnimationFrame(r)); const v = p.clone().project(e.camera); xs.push((v.x * 0.5 + 0.5) * innerWidth); } return Math.max(...xs) - Math.min(...xs); })()`);
      ok('turning keeps it in place', drift < 6, drift.toFixed(1) + ' px of drift');
      // a tap on the body names the part
      await page.eval(`(() => { const e = window.__iv.engine; e.focus(window.__iv.engine.cur.world.centre, 290); e.turnTo(0.2, 0.06); })()`); await wait(1800);
      // (where the chest is on the screen now: the picture may sit off-centre beside the tools)
      const chest = await page.eval(`(async () => { const T = await import('three'); const v = new T.Vector3(0, 122, 12).project(window.__iv.engine.camera); return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight]; })()`);
      await tap(chest[0], chest[1]); await wait(500);
      const card = await page.eval(`({ open: !document.getElementById('card').hidden, name: document.getElementById('card-name').textContent })`);
      ok('a tap on the body opens its card', card.open, card.name);
      if (card.open) { ok('the card fits', (await fits('#card')) === '', await fits('#card')); ok('the card keeps clear of the bar', !(await overlapsHud('#card'))); await shot('5-card'); await tapEl('#card-x'); }
      // the panels
      await page.eval(`window.__iv.api.wake()`);
      await tapEl('#b-settings'); await wait(300);
      ok('settings fit', (await fits('#settings')) === '', await fits('#settings'));
      ok('settings show the maker and LinkedIn', await page.eval(`/Abdul Raheem Nazir/.test(document.getElementById('settings').textContent) && /linkedin\\.com\\/in\\/abdul-raheem-nazir/.test(document.getElementById('made-link').href)`));
      await shot('6-settings'); await tapEl('#settings-x');
      await tapEl('#tl-now'); await wait(300);
      ok('the sections list fits', (await fits('#sections')) === '', await fits('#sections'));
      await shot('7-sections'); await tapEl('#sections-x');
      await tapEl('#b-atlas'); await wait(500);
      ok('the atlas fits', (await fits('#atlas header')) === '' && (await page.eval(`document.getElementById('atlas-body').scrollWidth <= innerWidth + 1`)), await fits('#atlas header'));
      await shot('8-atlas');
      await tapEl('#atlas-x');
      // play again: travel
      await tapEl('#b-pause'); await wait(800);
      ok('play flies on', await page.eval(`!window.__iv.engine.rotate && window.__iv.engine.mode === 'journey'`));
      const errs = await page.eval(`window.__ivErrors || []`);
      ok('no errors on the page', !errs.length, errs.join(' | '));
    } catch (e) { r.problems.push('stopped: ' + e.message); }
    results.push(r);
    console.log('\n' + r.device + (r.loadSecs ? ` (ready in ${r.loadSecs} s on this computer)` : '')); for (const c of r.checks) console.log('  ' + c);
    if (r.problems.length) console.log('  problems: ' + r.problems.length);
    await cdp.send('Target.closeTarget', { targetId: page.targetId });
  }
} finally { await close(); server.close(); }
const bad = results.filter((r) => r.problems.length);
console.log(`\n${results.length - bad.length}/${results.length} devices with nothing wrong`);
if (bad.length) process.exitCode = 1;

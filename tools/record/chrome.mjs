// Chrome, driven from here: started headless with a fresh profile of its own (none of the user's data, nothing signed
// in), talked to over the DevTools protocol with Node's own WebSocket. Used to record the showreel and to test the
// site at phone and tablet sizes.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const CANDIDATES = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
].filter(Boolean);

export async function launch({ width = 1920, height = 1080, headless = true, extra = [] } = {}) {
  const exe = CANDIDATES.find((p) => fs.existsSync(p));
  if (!exe) throw new Error('No Chrome or Edge found (set CHROME to its path)');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'iv-chrome-'));
  const args = [
    headless ? '--headless=new' : '', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    `--window-size=${width},${height}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio',
    '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--force-device-scale-factor=1',
    // the recording: getDisplayMedia({ preferCurrentTab }) accepted without a picker
    '--auto-accept-this-tab-capture', '--auto-select-tab-capture-source-by-title=Inner Voyage',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    ...extra, 'about:blank',
  ].filter(Boolean);
  const proc = spawn(exe, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((res, rej) => {
    let buf = ''; const t = setTimeout(() => rej(new Error('Chrome did not start: ' + buf.slice(-400))), 30000);
    proc.stderr.on('data', (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); res(m[1]); } });
    proc.on('exit', (c) => rej(new Error('Chrome exited ' + c + ': ' + buf.slice(-400))));
  });
  const cdp = await connect(wsUrl);
  const close = async () => { try { await cdp.send('Browser.close'); } catch (e) { /* gone */ } setTimeout(() => { try { proc.kill(); } catch (e) { /* gone */ } try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* in use */ } }, 1500); };
  return { cdp, proc, close, exe };
}

// a page of its own: { send(method, params), on(event, fn), eval(expression) }
export async function newPage(cdp, url = 'about:blank') {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (m, p = {}) => cdp.send(m, p, sessionId);
  const on = (ev, f) => cdp.on(ev, (p, sid) => { if (sid === sessionId) f(p); });
  await send('Page.enable'); await send('Runtime.enable');
  const page = {
    send, on, targetId, sessionId,
    async eval(expression, { gesture = false, timeout = 120000 } = {}) {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: gesture, timeout });
      if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
      return r.result.value;
    },
    async goto(u) { const loaded = new Promise((res) => on('Page.loadEventFired', res)); await send('Page.navigate', { url: u }); await loaded; },
  };
  if (url !== 'about:blank') await page.goto(url);
  return page;
}

export async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('DevTools connection failed')); });
  let id = 0; const pending = new Map(), listeners = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.rej(new Error(m.error.message)); else p.res(m.result); }
    else if (m.method) for (const f of listeners.get(m.method) || []) f(m.params, m.sessionId);
  };
  return {
    send: (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); }),
    on: (method, f) => { if (!listeners.has(method)) listeners.set(method, []); listeners.get(method).push(f); },
    close: () => ws.close(),
  };
}

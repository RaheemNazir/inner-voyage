// Can headless Chrome record its own tab here, and on which graphics card does it draw?
import { launch, newPage } from './chrome.mjs';
import { serve } from './server.mjs';
const { server, port } = await serve();
for (const extra of [[], ['--force_high_performance_gpu']]) {
  const { cdp, close } = await launch({ width: 1280, height: 720, extra });
  try {
    const page = await newPage(cdp, `http://127.0.0.1:${port}/README.md`);
    const gpu = await page.eval(`(() => { const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' }); const x = gl.getExtension('WEBGL_debug_renderer_info'); return gl.getParameter(x.UNMASKED_RENDERER_WEBGL); })()`);
    let cap;
    try {
      cap = await page.eval(`(async () => { const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 60 }, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include' }); const t = s.getVideoTracks()[0]; const st = t.getSettings(); const r = new MediaRecorder(s, { mimeType: 'video/mp4;codecs=avc1.640028' }); const parts = []; r.ondataavailable = (e) => parts.push(e.data.size); r.start(200); await new Promise((ok) => setTimeout(ok, 1500)); r.stop(); await new Promise((ok) => r.onstop = ok); t.stop(); return { w: st.width, h: st.height, fps: st.frameRate, surface: st.displaySurface, bytes: parts.reduce((a, b) => a + b, 0) }; })()`, { gesture: true, timeout: 20000 });
    } catch (e) { cap = 'failed: ' + e.message; }
    console.log(JSON.stringify({ extra, gpu, cap }));
  } finally { await close(); }
}
server.close();

// What this computer's Chrome can do headless: its graphics card for WebGL, and the video formats it can record.
import { launch, newPage } from './chrome.mjs';
const { cdp, close, exe } = await launch({ width: 1280, height: 720 });
try {
  const page = await newPage(cdp);
  const info = await page.eval(`(() => { const c = document.createElement('canvas'); const gl = c.getContext('webgl2', { powerPreference: 'high-performance' }); const x = gl && gl.getExtension('WEBGL_debug_renderer_info');
    const types = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=h264', 'video/webm'];
    return { renderer: gl ? (x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : 'no webgl2', ua: navigator.userAgent, record: types.filter((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)), displayMedia: !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) }; })()`);
  console.log(exe); console.log(JSON.stringify(info, null, 1));
} finally { await close(); }

// A file server for the site (this folder) on a free port of this computer only, which can also take the finished
// video back from the page (POST /__upload?name=...) and save it in showreel/.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const OUT = path.join(ROOT, 'showreel');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.bin': 'application/octet-stream', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.md': 'text/plain; charset=utf-8' };
export function serve(root = ROOT) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x');
      if (req.method === 'POST' && u.pathname === '/__upload') {
        const name = path.basename(u.searchParams.get('name') || 'video.bin').replace(/[^\w.-]/g, '_');
        fs.mkdirSync(OUT, { recursive: true });
        const file = path.join(OUT, name), w = fs.createWriteStream(file);
        req.pipe(w); w.on('finish', () => { res.writeHead(200); res.end('saved ' + name); server.emit('upload', file); });
        return;
      }
      if (req.method === 'POST' && u.pathname === '/__log') { let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => { console.log('page:', b); res.writeHead(204); res.end(); }); return; }
      let rel; try { rel = decodeURIComponent(u.pathname); } catch (e) { res.writeHead(400); return res.end(); }
      if (rel.includes('..') || rel.includes('\0')) { res.writeHead(400); return res.end(); }
      const file = path.join(root, rel.endsWith('/') ? rel + 'index.html' : rel);
      if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
      fs.readFile(file, (err, body) => {
        if (err) { res.writeHead(404); return res.end('not found'); }
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        res.end(body);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

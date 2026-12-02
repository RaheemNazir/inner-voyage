// Packing a body for the browser: smooth normals, the shade of creases (ambient occlusion), each muscle's fibre
// direction, and per layer one compressed file (meshoptimizer's vertex and index codecs) plus a table of parts.
//
// Each layer file holds three streams: A, 8 bytes a corner (position as three 16-bit numbers across the body's box,
// then the part's number); B, 4 bytes a corner (the normal folded into two bytes, the crease shade, a spare byte);
// and the triangles. The browser undoes the codecs with meshoptimizer's decoder.
import fs from 'node:fs';
import path from 'node:path';
import { MeshoptEncoder } from 'meshoptimizer';

export const LAYERS = ['skin', 'muscles', 'skeleton', 'organs', 'arteries', 'veins', 'nerves', 'lymph'];
// which layers' surfaces shade each layer's creases (the skin hides everything, so it shades only itself)
const OCCLUDERS = { skin: ['skin'], muscles: ['muscles', 'skeleton'], skeleton: ['skeleton'], organs: ['organs', 'skeleton'], arteries: ['arteries', 'veins', 'organs', 'skeleton'], veins: ['arteries', 'veins', 'organs', 'skeleton'], nerves: ['nerves', 'arteries', 'veins', 'skeleton'], lymph: ['lymph', 'arteries', 'veins', 'organs'] };

function normals(pos, idx) {
  const n = new Float32Array(pos.length);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;   // length = twice the area: area weighting
    for (const k of [a, b, c]) { n[k] += fx; n[k + 1] += fy; n[k + 2] += fz; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}
// the long axis of a part (its points' main direction of spread): a muscle's fibres mostly run along it
function mainAxis(pos) {
  let mx = 0, my = 0, mz = 0; const k = pos.length / 3;
  for (let i = 0; i < pos.length; i += 3) { mx += pos[i]; my += pos[i + 1]; mz += pos[i + 2]; }
  mx /= k; my /= k; mz /= k;
  let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
  for (let i = 0; i < pos.length; i += 3) { const x = pos[i] - mx, y = pos[i + 1] - my, z = pos[i + 2] - mz; xx += x * x; xy += x * y; xz += x * z; yy += y * y; yz += y * z; zz += z * z; }
  let v = [0.3, 0.9, 0.2];
  for (let it = 0; it < 40; it++) { const w = [xx * v[0] + xy * v[1] + xz * v[2], xy * v[0] + yy * v[1] + yz * v[2], xz * v[0] + yz * v[1] + zz * v[2]]; const l = Math.hypot(...w) || 1; v = w.map((q) => q / l); }
  return v;
}
// octahedral folding of a unit normal into two bytes
function oct(x, y, z) {
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z); let u = x / s, v = y / s;
  if (z < 0) { const ou = u; u = (1 - Math.abs(v)) * Math.sign(ou || 1); v = (1 - Math.abs(ou)) * Math.sign(v || 1); }
  return [Math.round((u * 0.5 + 0.5) * 255), Math.round((v * 0.5 + 0.5) * 255)];
}

// a grid of which places hold some surface, for the crease shade
class Grid {
  constructor(min, max, h) { this.h = h; this.min = min; this.n = [0, 1, 2].map((k) => Math.ceil((max[k] - min[k]) / h) + 2); this.cells = new Uint8Array(this.n[0] * this.n[1] * this.n[2]); }
  idx(x, y, z) { const i = Math.floor((x - this.min[0]) / this.h), j = Math.floor((y - this.min[1]) / this.h), k = Math.floor((z - this.min[2]) / this.h); if (i < 0 || j < 0 || k < 0 || i >= this.n[0] || j >= this.n[1] || k >= this.n[2]) return -1; return (k * this.n[1] + j) * this.n[0] + i; }
  addTriangles(pos, idx) {
    const h = this.h * 0.7;
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const e = Math.max(Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]), Math.hypot(pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]), Math.hypot(pos[c] - pos[b], pos[c + 1] - pos[b + 1], pos[c + 2] - pos[b + 2]));
      const s = Math.max(1, Math.ceil(e / h));
      for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) {
        const u = i / s, v = j / s, w = 1 - u - v;
        const k = this.idx(pos[a] * w + pos[b] * u + pos[c] * v, pos[a + 1] * w + pos[b + 1] * u + pos[c + 1] * v, pos[a + 2] * w + pos[b + 2] * u + pos[c + 2] * v);
        if (k >= 0) this.cells[k] = 1;
      }
    }
  }
  has(x, y, z) { const k = this.idx(x, y, z); return k >= 0 && this.cells[k] === 1; }
}
// twelve directions over a hemisphere, more of them toward its pole (as light falls)
const DIRS = Array.from({ length: 12 }, (_, i) => { const r = Math.sqrt((i + 0.5) / 12), a = i * 2.399963; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]; });
function creaseShade(grid, pos, nor, reach) {
  const ao = new Uint8Array(pos.length / 3), step = grid.h * 0.9, start = grid.h * 1.3;
  for (let v = 0; v < ao.length; v++) {
    const px = pos[v * 3], py = pos[v * 3 + 1], pz = pos[v * 3 + 2], nx = nor[v * 3], ny = nor[v * 3 + 1], nz = nor[v * 3 + 2];
    // a frame round the normal, turned a little differently at each corner so no pattern shows
    let tx = Math.abs(nx) < 0.9 ? 1 : 0, ty = tx ? 0 : 1, tz = 0;
    let bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx; let l = Math.hypot(bx, by, bz); bx /= l; by /= l; bz /= l;
    tx = by * nz - bz * ny; ty = bz * nx - bx * nz; tz = bx * ny - by * nx;
    const rot = (v * 0.618034) % 1 * 6.2832, cr = Math.cos(rot), sr = Math.sin(rot);
    let occ = 0;
    for (const [dx0, dy0, dz] of DIRS) {
      const dx = dx0 * cr - dy0 * sr, dy = dx0 * sr + dy0 * cr;
      const rx = tx * dx + bx * dy + nx * dz, ry = ty * dx + by * dy + ny * dz, rz = tz * dx + bz * dy + nz * dz;
      for (let t = start; t < reach; t += step) if (grid.has(px + rx * t, py + ry * t, pz + rz * t)) { occ += 1 - t / reach; break; }
    }
    ao[v] = Math.round(Math.max(0, Math.min(1, 1 - (occ / DIRS.length) * 1.5)) * 255);
  }
  return ao;
}

export async function packBody(parts, OUT, meta) {
  await MeshoptEncoder.ready;
  // the box every position is measured across (one scale for all three axes, so normals need no correction)
  const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (const p of parts) for (let i = 0; i < p.pos.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p.pos[i + k]); max[k] = Math.max(max[k], p.pos[i + k]); }
  for (let k = 0; k < 3; k++) { min[k] -= 0.5; max[k] += 0.5; }
  const scale = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  for (const p of parts) {
    // every part's triangles turned to face outward (a closed surface's volume comes out positive that way)
    let vol = 0;
    for (let i = 0; i < p.idx.length; i += 3) {
      const a = p.idx[i] * 3, b = p.idx[i + 1] * 3, c = p.idx[i + 2] * 3, P = p.pos;
      vol += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
    }
    if (vol < 0 && !p.keepWinding) for (let i = 0; i < p.idx.length; i += 3) { const t = p.idx[i + 1]; p.idx[i + 1] = p.idx[i + 2]; p.idx[i + 2] = t; }
    p.nor = normals(p.pos, p.idx);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], c = [0, 0, 0];
    for (let i = 0; i < p.pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p.pos[i + k]); hi[k] = Math.max(hi[k], p.pos[i + k]); c[k] += p.pos[i + k]; }
    p.min = lo; p.max = hi; p.c = c.map((x) => x / (p.pos.length / 3));
    if (p.tissue === 'muscle') p.axis = mainAxis(p.pos);
  }
  // crease shade, layer by layer, from grids of the surfaces that can shade it
  const grids = {};
  const gridOf = (layers) => { const key = layers.join('+'); if (grids[key]) return grids[key]; const g = new Grid(min, max, 0.45); for (const p of parts) if (layers.includes(p.layer)) g.addTriangles(p.pos, p.idx); return (grids[key] = g); };
  for (const L of LAYERS) {
    const ps = parts.filter((p) => p.layer === L); if (!ps.length) continue;
    const g = gridOf(OCCLUDERS[L]), reach = L === 'skin' ? 4 : 6;
    for (const p of ps) p.ao = creaseShade(g, p.pos, p.nor, reach);
    console.log('shade', L, ps.length, 'parts');
  }
  // the table of parts (its order is the number each corner carries)
  parts.forEach((p, i) => { p.i = i; });
  const manifest = { version: 1, sex: meta.sex, units: 'cm', credit: meta.credit, box: { min, scale }, layers: {}, parts: [] };
  for (const p of parts) manifest.parts.push({ i: p.i, id: p.id, fma: p.fma, name: p.name, layer: p.layer, system: p.system, tissue: p.tissue, side: p.side, c: p.c.map((x) => +x.toFixed(2)), min: p.min.map((x) => +x.toFixed(2)), max: p.max.map((x) => +x.toFixed(2)), ...(p.axis ? { axis: p.axis.map((x) => +x.toFixed(3)) } : {}), ...(p.extra || {}) });
  let total = 0;
  for (const L of LAYERS) {
    const ps = parts.filter((p) => p.layer === L); if (!ps.length) continue;
    const nv = ps.reduce((s, p) => s + p.pos.length / 3, 0), ni = ps.reduce((s, p) => s + p.idx.length, 0);
    const A = new Uint16Array(nv * 4), B = new Uint8Array(nv * 4), I = new Uint32Array(ni);
    let vo = 0, io = 0;
    for (const p of ps) {
      const n = p.pos.length / 3;
      for (let v = 0; v < n; v++) {
        for (let k = 0; k < 3; k++) A[(vo + v) * 4 + k] = Math.max(0, Math.min(65535, Math.round(((p.pos[v * 3 + k] - min[k]) / scale) * 65535)));
        A[(vo + v) * 4 + 3] = p.i;
        const [ou, ov] = oct(p.nor[v * 3], p.nor[v * 3 + 1], p.nor[v * 3 + 2]);
        B[(vo + v) * 4] = ou; B[(vo + v) * 4 + 1] = ov; B[(vo + v) * 4 + 2] = p.ao[v]; B[(vo + v) * 4 + 3] = 255;
      }
      for (let i = 0; i < p.idx.length; i++) I[io + i] = p.idx[i] + vo;
      vo += n; io += p.idx.length;
    }
    // order the triangles for the graphics card's cache, the corners in the order they are first used
    const [remap] = MeshoptEncoder.reorderMesh(I, true, true);
    const A2 = new Uint16Array(nv * 4), B2 = new Uint8Array(nv * 4);
    for (let v = 0; v < nv; v++) { const r = remap[v]; if (r === 0xffffffff) continue; A2.set(A.subarray(v * 4, v * 4 + 4), r * 4); B2.set(B.subarray(v * 4, v * 4 + 4), r * 4); }
    const ea = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(A2.buffer), nv, 8);
    const eb = MeshoptEncoder.encodeVertexBuffer(B2, nv, 4);
    const ei = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(I.buffer), ni, 4);
    const pad = (n) => (4 - (n % 4)) % 4;
    const file = Buffer.concat([Buffer.from(ea), Buffer.alloc(pad(ea.length)), Buffer.from(eb), Buffer.alloc(pad(eb.length)), Buffer.from(ei)]);
    const oa = 0, ob = ea.length + pad(ea.length), oi = ob + eb.length + pad(eb.length);
    fs.writeFileSync(path.join(OUT, L + '.bin'), file);
    manifest.layers[L] = { file: L + '.bin', vertices: nv, indices: ni, a: [oa, ea.length], b: [ob, eb.length], i: [oi, ei.length], parts: ps.length };
    total += file.length;
    console.log(L.padEnd(9), String(ps.length).padStart(5), 'parts', String(ni / 3).padStart(8), 'triangles', (file.length / 1e6).toFixed(2), 'MB');
  }
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest));
  console.log('total', (total / 1e6).toFixed(2), 'MB + manifest', (fs.statSync(path.join(OUT, 'manifest.json')).size / 1e6).toFixed(2), 'MB');
}

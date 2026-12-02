// Grids of numbers in space, and the smooth surface where they cross a level ("surface nets", the same method the site
// uses for its carved worlds). Used to build the parts BodyParts3D lacks from the space the other parts leave.

export class Field {
  constructor(min, max, h, Type = Float32Array) {
    this.h = h; this.min = min.slice();
    this.n = [0, 1, 2].map((k) => Math.max(2, Math.ceil((max[k] - min[k]) / h) + 1));
    this.v = new Type(this.n[0] * this.n[1] * this.n[2]);
  }
  i(a, b, c) { return (c * this.n[1] + b) * this.n[0] + a; }
  at(x, y, z) { return [Math.round((x - this.min[0]) / this.h), Math.round((y - this.min[1]) / this.h), Math.round((z - this.min[2]) / this.h)]; }
  inside(a, b, c) { return a >= 0 && b >= 0 && c >= 0 && a < this.n[0] && b < this.n[1] && c < this.n[2]; }
  pos(a, b, c) { return [this.min[0] + a * this.h, this.min[1] + b * this.h, this.min[2] + c * this.h]; }
  // mark every cell a triangle passes through
  rasterise(pos, idx, value = 1) {
    const h = this.h * 0.6;
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const e = Math.max(Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]), Math.hypot(pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]), Math.hypot(pos[c] - pos[b], pos[c + 1] - pos[b + 1], pos[c + 2] - pos[b + 2]));
      const s = Math.max(1, Math.ceil(e / h));
      for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) {
        const u = i / s, v = j / s, w = 1 - u - v;
        const [p, q, r] = this.at(pos[a] * w + pos[b] * u + pos[c] * v, pos[a + 1] * w + pos[b + 1] * u + pos[c + 1] * v, pos[a + 2] * w + pos[b + 2] * u + pos[c + 2] * v);
        if (this.inside(p, q, r)) this.v[this.i(p, q, r)] = value;
      }
    }
  }
  // grow the marked cells by r cells (a cube's worth), into a new field
  dilate(r) {
    const out = new this.v.constructor(this.v.length), [nx, ny, nz] = this.n;
    // separable: along x, then y, then z
    const pass = (src, dst, axis) => {
      const st = axis === 0 ? 1 : axis === 1 ? nx : nx * ny, len = this.n[axis];
      for (let c = 0; c < nz; c++) for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
        const coord = axis === 0 ? a : axis === 1 ? b : c, k = this.i(a, b, c);
        let m = 0; for (let d = -r; d <= r && !m; d++) { const cc = coord + d; if (cc >= 0 && cc < len && src[k + d * st]) m = 1; }
        dst[k] = m;
      }
    };
    const t1 = new this.v.constructor(this.v.length), t2 = new this.v.constructor(this.v.length);
    pass(this.v, t1, 0); pass(t1, t2, 1); pass(t2, out, 2);
    const f = Object.create(Field.prototype); Object.assign(f, { h: this.h, min: this.min, n: this.n, v: out }); return f;
  }
  // soften (a few box blurs), as floats
  blur(times = 2) {
    const [nx, ny, nz] = this.n; let src = Float32Array.from(this.v), dst = new Float32Array(src.length);
    for (let t = 0; t < times; t++) for (const st of [1, nx, nx * ny]) {
      const axis = st === 1 ? 0 : st === nx ? 1 : 2, len = this.n[axis];
      for (let c = 0; c < nz; c++) for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
        const coord = axis === 0 ? a : axis === 1 ? b : c, k = this.i(a, b, c);
        let s = src[k] * 2, w = 2; if (coord > 0) { s += src[k - st]; w++; } if (coord < len - 1) { s += src[k + st]; w++; }
        dst[k] = s / w;
      }
      [src, dst] = [dst, src];
    }
    const f = Object.create(Field.prototype); Object.assign(f, { h: this.h, min: this.min, n: this.n, v: src }); return f;
  }
}

// the surface where a field crosses `level` (inside: above it), with triangles facing out of the inside
export function nets(F, level = 0.5) {
  const [nx, ny, nz] = F.n, val = (a, b, c) => F.v[F.i(a, b, c)] - level;
  const cx = nx - 1, cy = ny - 1, cz = nz - 1;
  const cell = new Int32Array(cx * cy * cz).fill(-1), pos = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const ox = [0, 1, 0, 1, 0, 1, 0, 1], oy = [0, 0, 1, 1, 0, 0, 1, 1], oz = [0, 0, 0, 0, 1, 1, 1, 1], cv = new Float32Array(8);
  for (let c = 0; c < cz; c++) for (let b = 0; b < cy; b++) for (let a = 0; a < cx; a++) {
    let inn = 0; for (let q = 0; q < 8; q++) { cv[q] = val(a + ox[q], b + oy[q], c + oz[q]); if (cv[q] > 0) inn++; }
    if (inn === 0 || inn === 8) continue;
    let px = 0, py = 0, pz = 0, n = 0;
    for (const [p, q] of E) { if ((cv[p] > 0) === (cv[q] > 0)) continue; const t = cv[p] / (cv[p] - cv[q]); px += ox[p] + (ox[q] - ox[p]) * t; py += oy[p] + (oy[q] - oy[p]) * t; pz += oz[p] + (oz[q] - oz[p]) * t; n++; }
    cell[(c * cy + b) * cx + a] = pos.length / 3;
    pos.push(F.min[0] + (a + px / n) * F.h, F.min[1] + (b + py / n) * F.h, F.min[2] + (c + pz / n) * F.h);
  }
  const idx = [], C = (a, b, c) => (a < 0 || b < 0 || c < 0 || a >= cx || b >= cy || c >= cz ? -1 : cell[(c * cy + b) * cx + a]);
  const quad = (p, q, r, s, flip) => { if (p < 0 || q < 0 || r < 0 || s < 0) return; if (flip) idx.push(p, q, r, p, r, s); else idx.push(p, r, q, p, s, r); };
  for (let c = 0; c < nz; c++) for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
    const v0 = val(a, b, c) > 0;
    if (a < nx - 1 && (val(a + 1, b, c) > 0) !== v0) quad(C(a, b - 1, c - 1), C(a, b, c - 1), C(a, b, c), C(a, b - 1, c), v0);
    if (b < ny - 1 && (val(a, b + 1, c) > 0) !== v0) quad(C(a - 1, b, c - 1), C(a - 1, b, c), C(a, b, c), C(a, b, c - 1), v0);
    if (c < nz - 1 && (val(a, b, c + 1) > 0) !== v0) quad(C(a - 1, b - 1, c), C(a, b - 1, c), C(a, b, c), C(a - 1, b, c), v0);
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

// sample a distance function (negative inside) on a grid and take its surface
export function meshSDF(f, min, max, h) {
  const F = new Field(min, max, h);
  for (let c = 0; c < F.n[2]; c++) for (let b = 0; b < F.n[1]; b++) for (let a = 0; a < F.n[0]; a++) { const [x, y, z] = F.pos(a, b, c); F.v[F.i(a, b, c)] = -f(x, y, z); }
  return nets(F, 0);
}

// distance-function pieces (centimetres)
export const len = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
export const sEllipsoid = (cx, cy, cz, rx, ry, rz) => (x, y, z) => { const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz, k0 = len(px, py, pz), k1 = len(px / rx, py / ry, pz / rz); return k1 > 1e-6 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz); };
export const sCapsule = (a, b, ra, rb = ra) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], bb = bx * bx + by * by + bz * bz; return (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], h = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / bb)); return len(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h); }; };
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
// a tube along points [x, y, z, r], as one distance function (smoothly joined)
export const sTube = (pts, k = 0.2) => { const segs = []; for (let i = 0; i < pts.length - 1; i++) segs.push(sCapsule(pts[i], pts[i + 1], pts[i][3], pts[i + 1][3])); return (x, y, z) => { let d = 1e9; for (const s of segs) d = smin(d, s(x, y, z), k); return d; }; };

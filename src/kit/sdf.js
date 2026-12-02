// Organs as shapes made of soft blends: a distance function says, for any point, how far it is outside (positive) or
// inside (negative) the shape; spheres, egg shapes, capsules and tubes are blended smoothly into one another, hollowed
// out, roughened with noise. mesh() turns such a function into a smooth surface (the "surface nets" method), with
// normals from the function itself and a colour per corner if asked.
import * as THREE from 'three';

const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
export const sphere = (cx, cy, cz, r) => (x, y, z) => len3(x - cx, y - cy, z - cz) - r;
// an egg/ellipsoid (approximate distance, good near the surface)
export const ellipsoid = (cx, cy, cz, rx, ry, rz) => (x, y, z) => {
  const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz, k0 = len3(px, py, pz);
  const k1 = len3(px / rx, py / ry, pz / rz);
  return k1 > 1e-6 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
};
// a capsule from a to b, its radius going from ra to rb
export const capsule = (a, b, ra, rb = ra) => {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2], bb = bax * bax + bay * bay + baz * baz;
  return (x, y, z) => {
    const pax = x - a[0], pay = y - a[1], paz = z - a[2];
    const h = Math.max(0, Math.min(1, (pax * bax + pay * bay + paz * baz) / bb));
    return len3(pax - bax * h, pay - bay * h, paz - baz * h) - (ra + (rb - ra) * h);
  };
};
export const torus = (cx, cy, cz, R, r) => (x, y, z) => { const q = Math.hypot(x - cx, z - cz) - R; return Math.hypot(q, y - cy) - r; };
export const box = (cx, cy, cz, hx, hy, hz, round = 0) => (x, y, z) => {
  const qx = Math.abs(x - cx) - hx + round, qy = Math.abs(y - cy) - hy + round, qz = Math.abs(z - cz) - hz + round;
  return len3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, Math.max(qy, qz)), 0) - round;
};
// a tube along a list of points (each [x, y, z, radius])
export const tubeAlong = (pts) => {
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) segs.push(capsule(pts[i], pts[i + 1], pts[i][3], pts[i + 1][3]));
  return (x, y, z) => { let d = Infinity; for (const s of segs) { const v = s(x, y, z); if (v < d) d = v; } return d; };
};

// blends
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const union = (k, ...fs) => (x, y, z) => { let d = fs[0](x, y, z); for (let i = 1; i < fs.length; i++) d = k > 0 ? smin(d, fs[i](x, y, z), k) : Math.min(d, fs[i](x, y, z)); return d; };
export const subtract = (k, a, ...bs) => (x, y, z) => { let d = a(x, y, z); for (const b of bs) { const e = -b(x, y, z); d = k > 0 ? -smin(-d, -e, k) : Math.max(d, e); } return d; };
export const intersect = (a, b) => (x, y, z) => Math.max(a(x, y, z), b(x, y, z));
// a hollow shell of the given thickness (walls you can fly inside)
export const shell = (f, t) => (x, y, z) => Math.abs(f(x, y, z)) - t;
export const displace = (f, g) => (x, y, z) => f(x, y, z) + g(x, y, z);

// The surface of f inside the box [min, max], as a smooth mesh. res: cells along the longest side.
// color(x, y, z, out) may set out.r/g/b per corner. Steps are handed back with yieldFn so a page stays smooth.
export async function mesh(f, min, max, res, { color = null, yieldFn = null } = {}) {
  const sx = max[0] - min[0], sy = max[1] - min[1], sz = max[2] - min[2], longest = Math.max(sx, sy, sz), h = longest / res;
  const nx = Math.max(2, Math.ceil(sx / h)), ny = Math.max(2, Math.ceil(sy / h)), nz = Math.max(2, Math.ceil(sz / h));
  const vx = nx + 1, vy = ny + 1, vz = nz + 1;
  const val = new Float32Array(vx * vy * vz);
  let t0 = performance.now();
  for (let k = 0; k < vz; k++) {
    const z = min[2] + k * h;
    for (let j = 0; j < vy; j++) { const y = min[1] + j * h, o = (k * vy + j) * vx; for (let i = 0; i < vx; i++) val[o + i] = f(min[0] + i * h, y, z); }
    if (yieldFn && performance.now() - t0 > 12) { await yieldFn(); t0 = performance.now(); }
  }
  const at = (i, j, k) => val[(k * vy + j) * vx + i];
  // one vertex per cell that the surface passes through: the mean of where it crosses the cell's edges
  const cellVert = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [], nor = [], col = [];
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const corner = new Float32Array(8), cx = [0, 1, 0, 1, 0, 1, 0, 1], cy = [0, 0, 1, 1, 0, 0, 1, 1], cz = [0, 0, 0, 0, 1, 1, 1, 1];
  const c = new THREE.Color();
  const e = h * 0.5;
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        let mask = 0;
        for (let q = 0; q < 8; q++) { corner[q] = at(i + cx[q], j + cy[q], k + cz[q]); if (corner[q] < 0) mask |= 1 << q; }
        if (mask === 0 || mask === 255) continue;
        let px = 0, py = 0, pz = 0, n = 0;
        for (const [a, b] of EDGES) {
          const da = corner[a], db = corner[b];
          if ((da < 0) === (db < 0)) continue;
          const t = da / (da - db);
          px += cx[a] + (cx[b] - cx[a]) * t; py += cy[a] + (cy[b] - cy[a]) * t; pz += cz[a] + (cz[b] - cz[a]) * t; n++;
        }
        const X = min[0] + (i + px / n) * h, Y = min[1] + (j + py / n) * h, Z = min[2] + (k + pz / n) * h;
        cellVert[(k * ny + j) * nx + i] = pos.length / 3;
        pos.push(X, Y, Z);
        // the normal: which way the function grows here
        const gx = f(X + e, Y, Z) - f(X - e, Y, Z), gy = f(X, Y + e, Z) - f(X, Y - e, Z), gz = f(X, Y, Z + e) - f(X, Y, Z - e), gl = len3(gx, gy, gz) || 1;
        nor.push(gx / gl, gy / gl, gz / gl);
        if (color) { c.setRGB(1, 1, 1); color(X, Y, Z, c); col.push(c.r, c.g, c.b); }
      }
    }
    if (yieldFn && performance.now() - t0 > 12) { await yieldFn(); t0 = performance.now(); }
  }
  // a quad across every grid edge where the surface crosses, joining the four cells around that edge
  const idx = [];
  const cv = (i, j, k) => (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : cellVert[(k * ny + j) * nx + i]);
  const quad = (a, b, c2, d, flip) => { if (a < 0 || b < 0 || c2 < 0 || d < 0) return; if (flip) idx.push(a, b, c2, a, c2, d); else idx.push(a, c2, b, a, d, c2); };
  for (let k = 0; k < vz; k++) for (let j = 0; j < vy; j++) for (let i = 0; i < vx; i++) {
    const v0 = at(i, j, k) < 0;
    if (i < nx) { const v1 = at(i + 1, j, k) < 0; if (v0 !== v1) quad(cv(i, j - 1, k - 1), cv(i, j, k - 1), cv(i, j, k), cv(i, j - 1, k), v0); }
    if (j < ny) { const v1 = at(i, j + 1, k) < 0; if (v0 !== v1) quad(cv(i - 1, j, k - 1), cv(i - 1, j, k), cv(i, j, k), cv(i, j, k - 1), v0); }
    if (k < nz) { const v1 = at(i, j, k + 1) < 0; if (v0 !== v1) quad(cv(i - 1, j - 1, k), cv(i, j - 1, k), cv(i, j, k), cv(i - 1, j, k), v0); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

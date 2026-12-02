// The parts BodyParts3D does not have, built to fit its body: the lungs (from the space inside the chest that the other
// parts leave, split into their bronchopulmonary segments by which segmental airway is nearest), the thyroid and
// parathyroid glands, and the spinal cord with its dural sac, cauda equina and spinal nerves. Each comes out as a part
// like any other (positions in the body's centimetres, triangles), named as in Terminologia Anatomica.
import { MeshoptSimplifier } from 'meshoptimizer';
import { Field, nets, meshSDF, sEllipsoid, sCapsule, sTube, smin, smax, len } from './nets.mjs';
import { majorNerves } from './nerves.mjs';
import { missingMuscles } from './muscles.mjs';
import { lymphAndEar } from './lymph-ear.mjs';

const find = (parts, re) => parts.filter((p) => re.test(p.name));
const one = (parts, re) => { const f = find(parts, re); if (!f.length) throw new Error('no part ' + re); return f[0]; };
const bbox = (list) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of list) for (let i = 0; i < p.pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p.pos[i + k]); hi[k] = Math.max(hi[k], p.pos[i + k]); } return [lo, hi]; };
const centroid = (p) => { const c = [0, 0, 0]; for (let i = 0; i < p.pos.length; i += 3) { c[0] += p.pos[i]; c[1] += p.pos[i + 1]; c[2] += p.pos[i + 2]; } return c.map((x) => x / (p.pos.length / 3)); };
function simplify(m, err, lockBorder = false) {
  const [idx] = MeshoptSimplifier.simplify(m.idx, m.pos, 3, Math.max(36, Math.floor(m.idx.length * 0.02 / 3) * 3), err, lockBorder ? ['ErrorAbsolute', 'LockBorder'] : ['ErrorAbsolute']);
  const [remap, unique] = MeshoptSimplifier.compactMesh(idx);
  const pos = new Float32Array(unique * 3);
  for (let i = 0; i < remap.length; i++) { const r = remap[i]; if (r !== 0xffffffff && r < unique) pos.set(m.pos.subarray(i * 3, i * 3 + 3), r * 3); }
  return { pos, idx };
}
const part = (id, name, layer, system, tissue, side, m, extra) => ({ id: 'IV-' + id, fma: '', name, layer, system, tissue, side, pos: m.pos, idx: m.idx, extra: { made: 1, ...(extra || {}) } });

// ---------- the lungs ----------
const SEGMENTS = [
  // [the BodyParts3D airway, the segment's name, its lobe]
  [/^right apical segmental bronchial tree$/i, 'Apical segment of right lung (S1)', 'Superior lobe of right lung'],
  [/^right posterior segmental bronchial tree$/i, 'Posterior segment of right lung (S2)', 'Superior lobe of right lung'],
  [/^right anterior segmental bronchial tree$/i, 'Anterior segment of right lung (S3)', 'Superior lobe of right lung'],
  [/^lateral segmental bronchial tree$/i, 'Lateral segment of right lung (S4)', 'Middle lobe of right lung'],
  [/^medial segmental bronchial tree$/i, 'Medial segment of right lung (S5)', 'Middle lobe of right lung'],
  [/^right superior segmental bronchial tree$/i, 'Superior segment of right lung (S6)', 'Inferior lobe of right lung'],
  [/^right medial basal segmental bronchial tree$/i, 'Medial basal segment of right lung (S7)', 'Inferior lobe of right lung'],
  [/^right anterior basal segmental bronchial tree$/i, 'Anterior basal segment of right lung (S8)', 'Inferior lobe of right lung'],
  [/^right lateral basal segmental bronchial tree$/i, 'Lateral basal segment of right lung (S9)', 'Inferior lobe of right lung'],
  [/^right posterior basal segmental bronchial tree$/i, 'Posterior basal segment of right lung (S10)', 'Inferior lobe of right lung'],
  [/^left apical segmental bronchial tree$/i, 'Apical segment of left lung (S1)', 'Superior lobe of left lung'],
  [/^left posterior segmental bronchial tree$/i, 'Posterior segment of left lung (S2)', 'Superior lobe of left lung'],
  [/^left anterior segmental bronchial tree$/i, 'Anterior segment of left lung (S3)', 'Superior lobe of left lung'],
  [/^superior lingular bronchial tree$/i, 'Superior lingular segment of left lung (S4)', 'Superior lobe of left lung'],
  [/^inferior lingular bronchial tree$/i, 'Inferior lingular segment of left lung (S5)', 'Superior lobe of left lung'],
  [/^left superior segmental bronchial tree$/i, 'Superior segment of left lung (S6)', 'Inferior lobe of left lung'],
  [/^left medial basal segmental bronchial tree$/i, 'Medial basal segment of left lung (S7)', 'Inferior lobe of left lung'],
  [/^left anterior basal segmental bronchial tree$/i, 'Anterior basal segment of left lung (S8)', 'Inferior lobe of left lung'],
  [/^left lateral basal segmental bronchial tree$/i, 'Lateral basal segment of left lung (S9)', 'Inferior lobe of left lung'],
  [/^left posterior basal segmental bronchial tree$/i, 'Posterior basal segment of left lung (S10)', 'Inferior lobe of left lung'],
];

function lungs(parts, log) {
  const ribs = find(parts, /\brib$/i), sternum = find(parts, /sternum|xiphoid|manubrium/i);
  const [rlo, rhi] = bbox(ribs), [, shi] = bbox(sternum), firstRibs = find(parts, /first rib$/i), [, f1hi] = bbox(firstRibs);
  const diaph = one(parts, /^diaphragm$/i), [dlo] = bbox([diaph]);
  const APEX = 2.6;   // the dome of the pleura rises this far above the first rib
  const min = [rlo[0] - 1, dlo[1] - 1, rlo[2] - 1], max = [rhi[0] + 1, f1hi[1] + APEX + 0.8, Math.max(shi[2], rhi[2]) + 1];
  const h = 0.4;
  const F0 = new Field(min, max, h, Uint8Array), [nx, ny, nz] = F0.n, N = nx * ny * nz;
  // 1. the chest's cavity, slice by slice: in each level, the ring of ribs, cartilages, sternum and spine (taken from a
  // band of heights, so the sloping ribs close into a ring), thickened to shut the gaps, and what that ring encloses
  // the cage's outline in each slice: the convex hull of the ribs, cartilages and sternum within a band of heights (a
  // hull has no gaps to leak through; what is inside it but not lung is walled off below)
  const ringParts = parts.filter((p) => /\brib$|costal cartilage|sternum|xiphoid|manubrium/i.test(p.name));
  const pts = []; for (const p of ringParts) for (let i = 0; i < p.pos.length; i += 3) pts.push(p.pos[i], p.pos[i + 1], p.pos[i + 2]);
  const cav = new Uint8Array(N), BAND = 1.4;
  let topCav = null, topB = -1;
  const hull = (P) => { P.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); const lo = [], up = []; for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); } for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); } return lo.slice(0, -1).concat(up.slice(0, -1)); };
  const inPoly = (poly, x, z) => { let ins = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins; } return ins; };
  for (let b = 0; b < ny; b++) {
    const y = min[1] + b * h;
    if (y > f1hi[1] - 0.4) break;
    const P2 = []; for (let i = 0; i < pts.length; i += 3) if (Math.abs(pts[i + 1] - y) < BAND) P2.push([pts[i], pts[i + 2]]);
    if (P2.length < 20) continue;
    const poly = hull(P2), enc = new Uint8Array(nx * nz);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const [x, , z] = F0.pos(i, b, k); if (inPoly(poly, x, z)) enc[k * nx + i] = 1; }
    for (let j = 0; j < nx * nz; j++) if (enc[j]) cav[F0.i(j % nx, b, Math.floor(j / nx))] = 1;
    topCav = enc; topB = b;
  }
  // the domes above the first ribs: the top slice, drawn in more as it rises
  if (topCav) for (let b = topB + 1; b < ny; b++) {
    const rise = (b - topB) * h; if (rise > APEX) break;
    const shrink = Math.ceil((rise / APEX) ** 1.6 * 9);
    let cur = Uint8Array.from(topCav);
    for (let s = 0; s < shrink; s++) { const nxt = Uint8Array.from(cur); for (let k = 1; k < nz - 1; k++) for (let i = 1; i < nx - 1; i++) { const j = k * nx + i; if (cur[j] && (!cur[j - 1] || !cur[j + 1] || !cur[j - nx] || !cur[j + nx])) nxt[j] = 0; } cur = nxt; }
    for (let j = 0; j < nx * nz; j++) if (cur[j]) cav[F0.i(j % nx, b, Math.floor(j / nx))] = 1;
  }
  // 2. less what lies in the middle (heart, great vessels, windpipe, gullet) and below the dome of the diaphragm
  const mid = new Field(min, max, h, Uint8Array);
  for (const p of parts) {
    // the great vessels lie wholly in the middle; the lungs' own vessels branch out into them and are left alone
    const [blo, bhi] = bbox([p]);
    const mediastinal = (p.layer === 'arteries' || p.layer === 'veins') && Math.max(Math.abs(blo[0]), Math.abs(bhi[0])) < 6.5 && !/pulmonary|segment|lobar|lingular|intercostal|bronchial|internal thoracic/i.test(p.name) || /pulmonary trunk/i.test(p.name);
    // (and the diaphragm and the organs under it: the lungs grow down onto the dome and into the recesses beside it,
    // but no further)
    const below = p.layer === 'organs' && /digestive|urinary|immune|endocrine/.test(p.system) && !/thyroid|parathyroid|esophag/i.test(p.name);
    // (and the cage itself, the spine and every muscle, so nothing grows out between the ribs)
    if (p.tissue === 'heart' || p.tissue === 'blood' || mediastinal || below || p.layer === 'muscles' || p.layer === 'skeleton' || /^trachea$|main bronchus|esophag|thymus/i.test(p.name)) mid.rasterise(p.pos, p.idx);
  }
  const midT = mid.dilate(1);
  // the diaphragm's upper surface, column by column: the lungs sit on it
  const floor = new Float32Array(nx * nz).fill(-1e9);
  for (let t = 0; t < diaph.idx.length; t += 3) for (let j = 0; j < 3; j++) { const v = diaph.idx[t + j] * 3, gi = Math.round((diaph.pos[v] - min[0]) / h), gk = Math.round((diaph.pos[v + 2] - min[2]) / h); if (gi >= 0 && gk >= 0 && gi < nx && gk < nz) floor[gk * nx + gi] = Math.max(floor[gk * nx + gi], diaph.pos[v + 1]); }
  // (the dome as a smooth roof over the columns it does not reach)
  for (let pass = 0; pass < 4; pass++) for (let k = 1; k < nz - 1; k++) for (let i = 1; i < nx - 1; i++) { const j = k * nx + i; if (floor[j] < -1e8) { const nbv = [floor[j - 1], floor[j + 1], floor[j - nx], floor[j + nx]].filter((x) => x > -1e8); if (nbv.length >= 2) floor[j] = Math.max(...nbv) - 0.4; } }
  const inLung = new Uint8Array(N);
  // (the floor stops the lungs only under the dome's middle, where it is nearly level; at its sloping edges the
  // diaphragm itself, as a wall, decides)
  for (let c = 0; c < nz; c++) for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) { const k = F0.i(a, b, c); if (cav[k] && !midT.v[k]) inLung[k] = 1; }
  const nb = [1, -1, nx, -nx, nx * ny, -nx * ny];
  const step = (k, d) => { const a = k % nx, b = Math.floor(k / nx) % ny, c = Math.floor(k / (nx * ny)); if ((d === 0 && a === nx - 1) || (d === 1 && a === 0) || (d === 2 && b === ny - 1) || (d === 3 && b === 0) || (d === 4 && c === nz - 1) || (d === 5 && c === 0)) return -1; return k + nb[d]; };
  // 3. the segments: grown out from the segmental airways at once, each cell taking the segment that reached it first
  const label = new Int16Array(N).fill(-1), q = new Int32Array(N); let qh = 0, qt = 0;
  SEGMENTS.forEach(([re], si) => { for (const p of find(parts, re)) for (let i = 0; i < p.pos.length; i += 3) { const [a, b, c] = F0.at(p.pos[i], p.pos[i + 1], p.pos[i + 2]); if (!F0.inside(a, b, c)) continue; const k = F0.i(a, b, c); if (inLung[k] && label[k] < 0) { label[k] = si; q[qt++] = k; } } });
  while (qh < qt) { const k = q[qh++]; for (let d = 0; d < 6; d++) { const j = step(k, d); if (j >= 0 && inLung[j] && label[j] < 0) { label[j] = label[k]; q[qt++] = j; } } }
  // then out across the margin the thickened walls took, up to the walls themselves (inside the cage only)
  for (let r = 0; r < 2; r++) { const add = []; for (let k = 0; k < N; k++) if (label[k] < 0 && cav[k] && !mid.v[k]) for (let d = 0; d < 6; d++) { const j = step(k, d); if (j >= 0 && label[j] >= 0) { add.push(k, label[j]); break; } } for (let i = 0; i < add.length; i += 2) label[add[i]] = add[i + 1]; }
  const vol = (arr, f = (x) => x > 0) => { let n = 0; for (let k = 0; k < N; k++) if (f(arr[k])) n++; return (n * h * h * h / 1000).toFixed(2) + ' L'; };
  { let byMid = 0, byFloor = 0; for (let c = 0; c < nz; c++) for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) { const k = F0.i(a, b, c); if (!cav[k]) continue; if (midT.v[k]) byMid++; else if (!(min[1] + b * h > floor[c * nx + a] + 0.3)) byFloor++; }
    const fl = []; for (let i = 0; i < nx; i += 8) fl.push(floor[Math.floor(nz / 2) * nx + i].toFixed(0)); log('cut by the middle', (byMid * h * h * h / 1000).toFixed(2), 'L; by the diaphragm', (byFloor * h * h * h / 1000).toFixed(2), 'L; floor across the middle:', fl.join(' ')); }
  log('chest cavity', vol(cav), 'after the middle and the diaphragm', vol(inLung), 'reached from the airways', vol(label, (x) => x >= 0), 'box', min.map((x) => x.toFixed(1)).join(','), max.map((x) => x.toFixed(1)).join(','));
  if (process.env.LUNG_DEBUG) for (const yy of [112, 118, 124, 130, 136, 142]) {
    const b = Math.round((yy - min[1]) / h); if (b < 0 || b >= ny) continue;
    const rows = [];
    for (let c = nz - 1; c >= 0; c -= 2) { let s = ''; for (let a = 0; a < nx; a += 1) { const k = F0.i(a, b, c); s += label[k] >= 0 ? 'L' : inLung[k] ? 'o' : midT.v[k] ? 'm' : cav[k] ? '.' : ' '; } rows.push(s); }
    log('--- y =', yy, '(front at top; L lung, o free but unreached, m middle, . cavity)\n' + rows.join('\n'));
  }
  const wall = F0;
  const out = [];
  for (const side of ['right', 'left']) {
    const F = new Field(min, max, h);
    let count = 0;
    for (let k = 0; k < N; k++) if (label[k] >= 0 && SEGMENTS[label[k]][1].includes(side + ' lung')) { F.v[k] = 1; count++; }
    log('lung', side, (count * h * h * h / 1000).toFixed(2), 'litres');
    const S = nets(F.blur(2), 0.5);
    // the whole lung's surface faces out (checked on the closed surface, before it is cut into segments)
    let vol = 0; for (let i = 0; i < S.idx.length; i += 3) { const a = S.idx[i] * 3, b = S.idx[i + 1] * 3, c = S.idx[i + 2] * 3, P = S.pos; vol += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]); }
    if (vol < 0) for (let i = 0; i < S.idx.length; i += 3) { const t = S.idx[i + 1]; S.idx[i + 1] = S.idx[i + 2]; S.idx[i + 2] = t; }
    // each triangle to the segment its middle lies in
    const groups = new Map();
    for (let t = 0; t < S.idx.length; t += 3) {
      let cx = 0, cy = 0, cz = 0; for (let j = 0; j < 3; j++) { const v = S.idx[t + j] * 3; cx += S.pos[v] / 3; cy += S.pos[v + 1] / 3; cz += S.pos[v + 2] / 3; }
      let [a, b, c] = wall.at(cx, cy, cz), lab = -1;
      for (let r = 0; r <= 3 && lab < 0; r++) for (let dz = -r; dz <= r && lab < 0; dz++) for (let dy = -r; dy <= r && lab < 0; dy++) for (let dx = -r; dx <= r && lab < 0; dx++) { if (!wall.inside(a + dx, b + dy, c + dz)) continue; const L = label[wall.i(a + dx, b + dy, c + dz)]; if (L >= 0 && SEGMENTS[L][1].includes(side + ' lung')) lab = L; }
      if (lab < 0) lab = SEGMENTS.findIndex((s) => s[1].includes(side + ' lung'));
      if (!groups.has(lab)) groups.set(lab, []); groups.get(lab).push(S.idx[t], S.idx[t + 1], S.idx[t + 2]);
    }
    for (const [lab, tri] of groups) {
      // (the edges a segment shares with its neighbours are kept exactly, so no gap opens between them)
      const sub = simplify({ pos: S.pos, idx: new Uint32Array(tri) }, 0.05, true);
      const [, name, lobe] = SEGMENTS[lab];
      const pp = part('lung-' + side + '-' + lab, name, 'organs', 'respiratory', 'lung', side, sub, { lobe, group: side === 'right' ? 'Right lung' : 'Left lung' });
      pp.keepWinding = true; out.push(pp);
    }
  }
  return out;
}

// ---------- the thyroid and parathyroid glands ----------
function thyroid(parts) {
  const cric = centroid(one(parts, /^cricoid cartilage$/i)), thy = one(parts, /^thyroid cartilage$/i), tr = one(parts, /^trachea$/i);
  const [tlo, thi] = bbox([tr]), [klo, khi] = bbox([thy]);
  const ax = (tlo[0] + thi[0]) / 2, az = (tlo[2] + thi[2]) / 2, rt = (thi[0] - tlo[0]) / 2;   // the windpipe's axis and radius
  const top = (klo[1] + khi[1]) / 2, bottom = cric[1] - 4.6;                               // from the thyroid cartilage's middle to the 5th-6th rings
  const lobe = (s) => sEllipsoid(ax + s * (rt + 0.75), (top + bottom) / 2, az + 0.2, 1.05, (top - bottom) / 2, 1.0);
  const isth = sCapsule([ax - rt - 0.2, cric[1] - 2.3, az + rt + 0.35], [ax + rt + 0.2, cric[1] - 2.3, az + rt + 0.35], 0.45);
  const tube = (x, y, z) => Math.hypot(x - ax, (z - az) * 0.92) - (rt + 0.12);
  const f = (x, y, z) => smax(smin(smin(lobe(-1)(x, y, z), lobe(1)(x, y, z), 0.3), isth(x, y, z), 0.6), -tube(x, y, z), 0.25);
  const m = simplify(meshSDF(f, [ax - rt - 3, bottom - 1, az - 3], [ax + rt + 3, top + 1, az + rt + 2.5], 0.1), 0.02);
  const out = [part('thyroid', 'Thyroid gland', 'organs', 'endocrine', 'gland', 'mid', m)];
  // four parathyroids on the back of the lobes: the upper pair level with the cricoid, the lower pair near the lower poles
  for (const [s, side] of [[-1, 'right'], [1, 'left']]) for (const [yy, which] of [[cric[1] - 0.4, 'Superior'], [bottom + 1.1, 'Inferior']]) {
    const c = [ax + s * (rt + 0.75), yy, az - 0.85];
    out.push(part('parathyroid-' + side + '-' + which.toLowerCase(), which + ' parathyroid gland', 'organs', 'endocrine', 'gland', side, meshSDF(sEllipsoid(c[0], c[1], c[2], 0.22, 0.3, 0.12), [c[0] - 0.5, c[1] - 0.5, c[2] - 0.5], [c[0] + 0.5, c[1] + 0.5, c[2] + 0.5], 0.03)));
  }
  return out;
}

// ---------- the spinal cord, its sac, the cauda equina and the spinal nerves ----------
const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
// where the canal runs through a bone: in a thin slice across it, the empty space the bone surrounds
function canalCentre(p, y, guess) {
  const h = 0.08, R = 4, n = Math.ceil((2 * R) / h);
  const g = new Uint8Array(n * n), x0 = guess[0] - R, z0 = guess[2] - R;
  for (let t = 0; t < p.idx.length; t += 3) {
    const a = p.idx[t] * 3, b = p.idx[t + 1] * 3, c = p.idx[t + 2] * 3, P = p.pos;
    const ylo = Math.min(P[a + 1], P[b + 1], P[c + 1]), yhi = Math.max(P[a + 1], P[b + 1], P[c + 1]);
    if (yhi < y - 0.35 || ylo > y + 0.35) continue;
    const s = 6; for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) { const u = i / s, v = j / s, w = 1 - u - v; const X = P[a] * w + P[b] * u + P[c] * v, Z = P[a + 2] * w + P[b + 2] * u + P[c + 2] * v; const gi = Math.floor((X - x0) / h), gk = Math.floor((Z - z0) / h); if (gi >= 0 && gk >= 0 && gi < n && gk < n) g[gk * n + gi] = 1; }
  }
  // fatten the bone a little (closes small gaps in the ring), flood from the border, and what stays unreached is the canal
  const fat = new Uint8Array(n * n); for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) if (g[k * n + i]) for (let dk = -2; dk <= 2; dk++) for (let di = -2; di <= 2; di++) { const kk = k + dk, ii = i + di; if (kk >= 0 && ii >= 0 && kk < n && ii < n) fat[kk * n + ii] = 1; }
  const seen = new Uint8Array(n * n), st = []; for (let i = 0; i < n; i++) for (const k of [0, n - 1]) { for (const idx of [k * n + i, i * n + k]) if (!fat[idx] && !seen[idx]) { seen[idx] = 1; st.push(idx); } }
  while (st.length) { const k = st.pop(), i = k % n, j = Math.floor(k / n); for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= n || b >= n) continue; const kk = b * n + a; if (!fat[kk] && !seen[kk]) { seen[kk] = 1; st.push(kk); } } }
  let sx = 0, sz = 0, cnt = 0; for (let k = 0; k < n * n; k++) if (!fat[k] && !seen[k]) { sx += k % n; sz += Math.floor(k / n); cnt++; }
  if (cnt < 10) return null;
  return { x: x0 + (sx / cnt + 0.5) * h, z: z0 + (sz / cnt + 0.5) * h, area: cnt * h * h };
}
function spine(parts, log) {
  const names = [['Atlas', 'C1'], ['Axis', 'C2'], ...ORD.slice(2, 7).map((o, i) => [o[0].toUpperCase() + o.slice(1) + ' cervical vertebra', 'C' + (i + 3)]), ...ORD.map((o, i) => [o[0].toUpperCase() + o.slice(1) + ' thoracic vertebra', 'T' + (i + 1)]), ...ORD.slice(0, 5).map((o, i) => [o[0].toUpperCase() + o.slice(1) + ' lumbar vertebra', 'L' + (i + 1)])];
  const path = [];
  for (const [nm, lv] of names) {
    const p = parts.find((x) => x.name.toLowerCase() === nm.toLowerCase()); if (!p) { log('no', nm); continue; }
    const c = centroid(p), [lo, hi] = bbox([p]);
    let best = null; for (const dy of [0, -0.3, 0.3, -0.6, 0.6]) { const r = canalCentre(p, c[1] + dy, c); if (r && (!best || r.area > best.area)) best = { ...r, y: c[1] + dy }; }
    if (best) path.push({ lv, x: best.x, y: best.y, z: best.z, area: best.area, top: hi[1], bottom: lo[1] });
  }
  // the sacral canal, curving back
  const sac = parts.find((x) => /^sacrum$/i.test(x.name));
  if (sac) { const [lo, hi] = bbox([sac]), c = centroid(sac); for (const f of [0.85, 0.6, 0.35]) { const y = lo[1] + (hi[1] - lo[1]) * f, r = canalCentre(sac, y, [c[0], y, c[2]]); if (r) path.push({ lv: 'S', x: r.x, y, z: r.z, area: r.area }); } }
  path.sort((a, b) => b.y - a.y);
  log('canal points', path.map((p) => p.lv + ':' + p.z.toFixed(1)).join(' '));
  const at = (lv) => path.find((p) => p.lv === lv);
  const L2 = at('L1') && at('L2') ? { y: (at('L1').bottom + at('L2').top) / 2 } : { y: path[path.length - 1].y };
  // the cord: from the foramen magnum to the L1-L2 disc, thicker at the neck and low-back enlargements, tapering to a point
  const top = at('C1'), cordPts = [];
  cordPts.push([top.x, top.y + 1.6, top.z, 0.62]);
  for (const p of path) {
    if (p.y < L2.y) break;
    const n = p.lv; const r = /C[4-7]|T1$/.test(n) ? 0.62 : /C[1-3]/.test(n) ? 0.55 : /T(1[0-2]|9)/.test(n) ? 0.5 : 0.43;
    cordPts.push([p.x, p.y, p.z, r]);
  }
  const lastC = cordPts[cordPts.length - 1];
  cordPts.push([lastC[0], L2.y + 1.2, lastC[2], 0.3], [lastC[0], L2.y, lastC[2], 0.08]);
  const pad = 1.2, lo = [-3, L2.y - 1, 0], hi = [3, top.y + 3, 12];
  for (const p of cordPts) { lo[0] = Math.min(lo[0], p[0] - pad); hi[0] = Math.max(hi[0], p[0] + pad); lo[2] = Math.min(lo[2], p[2] - pad); hi[2] = Math.max(hi[2], p[2] + pad); }
  const cord = simplify(meshSDF(sTube(cordPts, 0.4), lo, hi, 0.1), 0.012);
  const out = [part('spinal-cord', 'Spinal cord', 'nerves', 'nervous', 'cord', 'mid', cord)];
  // the dural sac (with the arachnoid inside it): from the foramen magnum to the second sacral segment
  const sacPts = path.map((p) => [p.x, p.y, p.z, 0.82]); sacPts.unshift([top.x, top.y + 1.8, top.z, 0.85]);
  const s2 = sacPts[sacPts.length - 2] || sacPts[sacPts.length - 1]; sacPts.splice(sacPts.length - 1, 1); sacPts.push([s2[0], s2[1] - 2, s2[2] - 0.3, 0.3]);
  const sLo = [-3, s2[1] - 4, -2], sHi = [3, top.y + 3.5, 13];
  out.push(part('dura-spinal', 'Spinal dura mater', 'nerves', 'nervous', 'dura', 'mid', simplify(meshSDF(sTube(sacPts, 0.6), sLo, sHi, 0.12), 0.02), { ghost: 1 }));
  // the cauda equina: the lower nerve roots, hanging down inside the sac from the end of the cord
  const below = path.filter((p) => p.y < L2.y);
  const strands = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, rr = 0.32;
    const pts = [[lastC[0] + Math.cos(a) * 0.1, L2.y + 1.5, lastC[2] + Math.sin(a) * 0.1, 0.06]];
    for (const p of below) pts.push([p.x + Math.cos(a) * rr, p.y, p.z + Math.sin(a) * rr * 0.8, 0.055]);
    if (pts.length > 1) strands.push(pts);
  }
  const ce = strands.map((pts) => meshSDF(sTube(pts, 0.05), [Math.min(...pts.map((p) => p[0])) - 0.3, Math.min(...pts.map((p) => p[1])) - 0.3, Math.min(...pts.map((p) => p[2])) - 0.3], [Math.max(...pts.map((p) => p[0])) + 0.3, Math.max(...pts.map((p) => p[1])) + 0.3, Math.max(...pts.map((p) => p[2])) + 0.3], 0.04));
  out.push(part('cauda-equina', 'Cauda equina', 'nerves', 'nervous', 'nerve', 'mid', simplify(merge(ce), 0.01)));
  // the spinal nerves, a pair at every level: from the cord through the gap between the bones (with the bulge of the
  // dorsal root ganglion in that gap) and a little way beyond, where they divide into their rami
  const levels = path.filter((p) => p.lv !== 'S');
  for (let i = 0; i < levels.length - 1; i++) {
    const p = levels[i], q2 = levels[i + 1], gapY = (p.bottom + q2.top) / 2, lv = p.lv;
    for (const [s, side] of [[-1, 'right'], [1, 'left']]) {
      const startY = Math.max(L2.y + 0.5, Math.min(p.y, gapY + (i > 18 ? (i - 18) * 1.6 : 0)));
      const root = [p.x + s * 0.4, startY, p.z, 0.12], fx = p.x + s * 1.7, gang = [fx, gapY, p.z + 0.3, 0.26], out1 = [fx + s * 1.6, gapY - 0.6, p.z + 1.1, 0.2];
      const pts = [root, [p.x + s * 0.9, (startY + gapY) / 2, p.z + 0.1, 0.13], gang, out1];
      const lo3 = [Math.min(root[0], out1[0]) - 0.5, Math.min(gapY, startY) - 1.2, p.z - 1], hi3 = [Math.max(root[0], out1[0]) + 0.5, Math.max(gapY, startY) + 0.6, p.z + 2];
      out.push(part('spinal-nerve-' + lv + '-' + side, 'Spinal nerve ' + lv + (side === 'left' ? ' (left)' : ' (right)'), 'nerves', 'nervous', 'nerve', side, simplify(meshSDF(sTube(pts, 0.15), lo3, hi3, 0.06), 0.008), { level: lv }));
    }
  }
  return out;
}
function merge(list) {
  let nv = 0, ni = 0; for (const m of list) { nv += m.pos.length; ni += m.idx.length; }
  const pos = new Float32Array(nv), idx = new Uint32Array(ni); let vo = 0, io = 0;
  for (const m of list) { pos.set(m.pos, vo); for (let i = 0; i < m.idx.length; i++) idx[io + i] = m.idx[i] + vo / 3; vo += m.pos.length; io += m.idx.length; }
  return { pos, idx };
}

export async function addMissing(parts, log = console.log) {
  await MeshoptSimplifier.ready;
  const out = [];
  for (const [name, fn] of [['lungs', lungs], ['thyroid', thyroid], ['spine', spine]]) {
    try { const made = fn(parts, log); out.push(...made); log('made', name, made.length, 'parts'); } catch (e) { log('could not make', name, e.message); }
  }
  // the major nerves, which need the spinal nerves just made
  try { const made = majorNerves([...parts, ...out], log); out.push(...made); } catch (e) { log('could not make nerves', e.message); }
  // the muscles under the skin that the data set lacks
  try { const made = missingMuscles(parts, log); out.push(...made); } catch (e) { log('could not make muscles', e.message); }
  // lymph nodes, the thoracic duct, the middle and inner ear
  try { const made = lymphAndEar(parts, log); out.push(...made); } catch (e) { log('could not make lymph and ear', e.message); }
  return out;
}

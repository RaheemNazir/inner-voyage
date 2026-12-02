// The lymph nodes (in their main groups, placed along the vessels they lie beside), the thoracic duct and cisterna
// chyli, and the middle and inner ear (eardrum, ossicles, cochlea, semicircular canals, auditory tube), which
// BodyParts3D lacks. Drawn to fit this body from anatomy texts: sizes and places are typical, not measured.
import { MeshoptSimplifier } from 'meshoptimizer';
import { meshSDF, sEllipsoid, sCapsule, smin } from './nets.mjs';
import { sweep } from './nerves.mjs';
import { makeRng } from '../../src/kit/core.js';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const simp = (m, e) => { const [idx] = MeshoptSimplifier.simplify(m.idx, m.pos, 3, 36, e, ['ErrorAbsolute']); const [remap, u] = MeshoptSimplifier.compactMesh(idx); const pos = new Float32Array(u * 3); for (let i = 0; i < remap.length; i++) { const r = remap[i]; if (r !== 0xffffffff && r < u) pos.set(m.pos.subarray(i * 3, i * 3 + 3), r * 3); } return { pos, idx }; };
const merge = (list) => { let nv = 0, ni = 0; for (const m of list) { nv += m.pos.length; ni += m.idx.length; } const pos = new Float32Array(nv), idx = new Uint32Array(ni); let vo = 0, io = 0; for (const m of list) { pos.set(m.pos, vo); for (let i = 0; i < m.idx.length; i++) idx[io + i] = m.idx[i] + vo / 3; vo += m.pos.length; io += m.idx.length; } return { pos, idx }; };

export function lymphAndEar(parts, log = console.log) {
  const rng = makeRng('iv-lymph');
  const all = (re) => { const o = []; for (const p of parts.filter((q) => re.test(q.name))) for (let i = 0; i < p.pos.length; i += 3) o.push([p.pos[i], p.pos[i + 1], p.pos[i + 2]]); return o; };
  const mid = (re) => { const q = all(re); if (!q.length) throw new Error('no ' + re); return q.reduce((s, p) => add(s, p), [0, 0, 0]).map((x) => x / q.length); };
  const line = (re, n = 8) => { const q = all(re); if (q.length < 6) throw new Error('no ' + re); let lo = 1e9, hi = -1e9; for (const p of q) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); } const b = Array.from({ length: n }, () => [0, 0, 0, 0]); for (const p of q) { const k = Math.min(n - 1, Math.floor(((hi - p[1]) / (hi - lo + 1e-6)) * n)); b[k][0] += p[0]; b[k][1] += p[1]; b[k][2] += p[2]; b[k][3]++; } return b.filter((x) => x[3]).map((x) => [x[0] / x[3], x[1] / x[3], x[2] / x[3]]); };
  const out = [];
  const node = (c, r) => meshSDF(sEllipsoid(c[0], c[1], c[2], r * 1.25, r, r * 0.85), [c[0] - r * 2, c[1] - r * 2, c[2] - r * 2], [c[0] + r * 2, c[1] + r * 2, c[2] + r * 2], r / 4);
  const group = (id, name, side, centres, r0 = 0.35, extra) => { if (!centres.length) return; const m = simp(merge(centres.map((c) => node(c, r0 * (0.75 + rng() * 0.6)))), 0.01); out.push({ id: 'IV-ly-' + id + '-' + side, fma: '', name, layer: 'lymph', system: 'immune', tissue: 'lymph', side, pos: m.pos, idx: m.idx, extra: { made: 1, ...(extra || {}) } }); };
  const T = (label, fn) => { try { fn(); } catch (e) { log('lymph/ear', label, 'not made:', e.message); } };
  const jit = (p, s) => [p[0] + (rng() - 0.5) * s, p[1] + (rng() - 0.5) * s, p[2] + (rng() - 0.5) * s];

  for (const [S, sx] of [['right', -1], ['left', 1]]) {
    const side = S, Side = S[0].toUpperCase() + S.slice(1);
    T('cervical ' + side, () => { const ijv = line(new RegExp('^' + S + ' internal jugular vein', 'i'), 8); group('cervical', Side + ' deep cervical lymph nodes', side, ijv.slice(1).map((p) => jit(add(p, [sx * 0.8, 0, 0.3]), 0.8)), 0.4); });
    T('submandibular ' + side, () => { const g = mid(new RegExp('^' + S + ' submandibular gland', 'i')); group('submandibular', Side + ' submandibular lymph nodes', side, [0, 1, 2].map((k) => jit(add(g, [sx * 0.2, 0.6, 0.8 + k * 0.6]), 0.6)), 0.3); });
    T('axillary ' + side, () => { const ax = line(new RegExp('^' + S + ' axillary (artery|vein)', 'i'), 6); const cs = []; for (const p of ax) for (let k = 0; k < 2; k++) cs.push(jit(add(p, [-sx * 1.0, -1.2, 0]), 2.4)); group('axillary', Side + ' axillary lymph nodes', side, cs, 0.42); });
    T('cubital ' + side, () => { const b = line(new RegExp('^' + S + ' basilic vein', 'i'), 10); group('cubital', Side + ' cubital lymph node', side, [add(b[Math.floor(b.length * 0.45)], [0, 0, 0.3])], 0.3); });
    T('inguinal ' + side, () => { const fv = line(new RegExp('^' + S + ' femoral vein', 'i'), 10), top = fv[0]; const cs = []; for (let k = 0; k < 4; k++) cs.push(jit(add(top, [sx * (k - 1) * 1.6, -0.6, 1.4]), 0.6)); for (let k = 1; k < 3; k++) cs.push(jit(add(fv[k], [-sx * 0.8, 0, 1.4]), 0.6)); group('inguinal', Side + ' inguinal lymph nodes', side, cs, 0.45); });
    T('popliteal ' + side, () => { const pv = line(new RegExp('^' + S + ' popliteal vein', 'i'), 4); group('popliteal', Side + ' popliteal lymph nodes', side, pv.slice(1, 3).map((p) => jit(add(p, [0, 0, -0.5]), 0.5)), 0.3); });
  }
  T('para-aortic', () => { const ao = line(/abdominal aorta|^aorta$|descending aorta/i, 12).filter((p) => p[1] < 110 && p[1] > 92); const cs = []; for (const p of ao) for (const s of [-1, 1]) cs.push(jit(add(p, [s * 1.6, 0, -0.2]), 0.6)); group('para-aortic', 'Para-aortic (lumbar) lymph nodes', 'mid', cs, 0.4); });
  T('mesenteric', () => { const sma = mid(/superior mesenteric artery/i); const cs = []; for (let k = 0; k < 12; k++) { const a = rng() * Math.PI * 2, r = 1.5 + rng() * 5; cs.push([sma[0] + Math.cos(a) * r * 0.8 - 1, sma[1] - 2 - rng() * 8, sma[2] + 2 + Math.sin(a) * r * 0.5]); } group('mesenteric', 'Mesenteric lymph nodes', 'mid', cs, 0.35); });
  T('hilar', () => { const tr = line(/^trachea$/i, 5), bif = tr[tr.length - 1]; const cs = [add(bif, [0, -1.0, -0.5]), add(bif, [-1.6, -0.4, 0]), add(bif, [1.6, -0.6, 0]), add(bif, [-2.6, -1.8, 0.2]), add(bif, [2.8, -2.2, 0.2]), add(tr[2], [-1.4, 0, 0.3]), add(tr[2], [1.4, 0, 0.3])]; group('mediastinal', 'Tracheobronchial and hilar lymph nodes', 'mid', cs.map((c) => jit(c, 0.4)), 0.45); });
  // the thoracic duct: from the cisterna chyli (L1–2) up behind the oesophagus, crossing to the left at T5, to the left venous angle
  T('thoracic duct', () => {
    const ao = line(/thoracic aorta|descending aorta|abdominal aorta|^aorta$/i, 14), eso = line(/esophag/i, 8), ijv = line(/^left internal jugular vein/i, 6), sub = line(/^left subclavian vein/i, 4);
    const at = (y, pts) => pts.reduce((b, p) => (Math.abs(p[1] - y) < Math.abs(b[1] - y) ? p : b));
    const L1 = at(110, ao), T8 = at(125, ao), T5 = at(133, eso), T1 = at(141, eso), angle = mix(ijv[ijv.length - 1], sub[0], 0.5);
    const path = [add(L1, [-0.9, 0, -1.4]), add(mix(L1, T8, 0.5), [-0.9, 0, -1.4]), add(T8, [-0.9, 0, -1.2]), add(T5, [0.2, 0, -1.4]), add(T1, [1.2, 0, -1.0]), add(angle, [-0.6, 2.2, -0.6]), add(angle, [-0.2, 0.6, 0])];
    const m = sweep(path, 0.16, 0.2, 8); out.push({ id: 'IV-ly-thoracic-duct', fma: '', name: 'Thoracic duct', layer: 'lymph', system: 'immune', tissue: 'lymph', side: 'mid', pos: m.pos, idx: m.idx, extra: { made: 1 } });
    const cc = path[0], ch = meshSDF(sEllipsoid(cc[0], cc[1] - 1.2, cc[2], 0.5, 1.6, 0.4), [cc[0] - 1, cc[1] - 3.2, cc[2] - 1], [cc[0] + 1, cc[1] + 1, cc[2] + 1], 0.08);
    out.push({ id: 'IV-ly-cisterna', fma: '', name: 'Cisterna chyli', layer: 'lymph', system: 'immune', tissue: 'lymph', side: 'mid', pos: ch.pos, idx: ch.idx, extra: { made: 1 } });
  });

  // ---- the middle and inner ear, each side
  for (const [S, sx] of [['right', -1], ['left', 1]]) {
    T('ear ' + S, () => {
      const ear = all(/external ear/i).filter((p) => sx * p[0] > 0); if (!ear.length) throw new Error('no external ear');
      const c = ear.reduce((s, p) => add(s, p), [0, 0, 0]).map((x) => x / ear.length);
      const med = [-sx, 0, 0];
      const drum = add(c, [-sx * 2.6, -0.35, 0.25]), mid0 = add(drum, [-sx * 0.35, 0, 0]);
      const Side = S[0].toUpperCase() + S.slice(1), pre = Side + ' ';
      const put = (id, name, tissue, m) => out.push({ id: 'IV-ear-' + id + '-' + S, fma: '', name: pre + name, layer: 'organs', system: 'senses', tissue, side: S, pos: m.pos, idx: m.idx, extra: { made: 1, ear: 1 } });
      const box = (p, r) => [[p[0] - r, p[1] - r, p[2] - r], [p[0] + r, p[1] + r, p[2] + r]];
      // the ear canal (external acoustic meatus) and the eardrum (tympanic membrane), tilted
      put('canal', 'external acoustic meatus', 'mucosa', sweep([add(c, [-sx * 0.6, 0, 0.1]), add(c, [-sx * 1.4, 0.05, 0.25]), add(drum, [sx * 0.15, 0, 0])], 0.36, 0.3, 14));
      { const f = (x, y, z) => { const dx = x - drum[0], dy = y - drum[1], dz = z - drum[2]; const n = [sx * 0.75, 0.35, -0.25], l = Math.hypot(...n), nn = n.map((v) => v / l); const along = dx * nn[0] + dy * nn[1] + dz * nn[2]; const r = Math.hypot(dx - along * nn[0], dy - along * nn[1], dz - along * nn[2]); return Math.max(Math.abs(along) - 0.035, r - 0.45); }; const [lo, hi] = box(drum, 0.6); put('drum', 'tympanic membrane (eardrum)', 'mucosa', simp(meshSDF(f, lo, hi, 0.02), 0.004)); }
      // the ossicles: malleus (its handle on the drum), incus, stapes (its footplate in the oval window)
      const mHead = add(mid0, [0, 0.45, 0]), mHandle = add(mid0, [sx * 0.15, -0.25, 0.05]);
      { const f = (x, y, z) => smin(sEllipsoid(mHead[0], mHead[1], mHead[2], 0.13, 0.17, 0.13)(x, y, z), sCapsule(mHead, mHandle, 0.06, 0.035)(x, y, z), 0.05); const [lo, hi] = box(mid0, 0.8); put('malleus', 'malleus', 'bone', simp(meshSDF(f, lo, hi, 0.015), 0.003)); }
      const iBody = add(mHead, [-sx * 0.12, 0, -0.14]), iLong = add(iBody, [-sx * 0.05, -0.42, 0]);
      { const f = (x, y, z) => smin(sEllipsoid(iBody[0], iBody[1], iBody[2], 0.11, 0.14, 0.12)(x, y, z), Math.min(sCapsule(iBody, iLong, 0.045, 0.03)(x, y, z), sCapsule(iBody, add(iBody, [0, 0.05, -0.3]), 0.05, 0.03)(x, y, z)), 0.05); const [lo, hi] = box(iBody, 0.7); put('incus', 'incus', 'bone', simp(meshSDF(f, lo, hi, 0.015), 0.003)); }
      const sHead = add(iLong, [-sx * 0.05, -0.02, 0]), foot = add(sHead, [-sx * 0.28, 0, 0]);
      { const f = (x, y, z) => { const fp = sEllipsoid(foot[0], foot[1], foot[2], 0.03, 0.08, 0.14)(x, y, z); const cr1 = sCapsule(sHead, add(foot, [0, 0.05, 0.1]), 0.022)(x, y, z), cr2 = sCapsule(sHead, add(foot, [0, -0.05, -0.1]), 0.022)(x, y, z); return Math.min(fp, cr1, cr2, sEllipsoid(sHead[0], sHead[1], sHead[2], 0.04, 0.04, 0.04)(x, y, z)); }; const [lo, hi] = box(mix(sHead, foot, 0.5), 0.4); put('stapes', 'stapes', 'bone', simp(meshSDF(f, lo, hi, 0.01), 0.002)); }
      // the inner ear: the cochlea (two and a half turns, pointing forward, down and out), the vestibule, three semicircular canals
      const vest = add(foot, [-sx * 0.22, 0, 0]), coch = add(vest, [-sx * 0.15, -0.12, 0.55]);
      { const pts = []; for (let t = 0; t <= 1; t += 0.01) { const a = t * Math.PI * 5, r = 0.42 * (1 - t * 0.7); pts.push([coch[0] + sx * t * 0.45, coch[1] + Math.cos(a) * r, coch[2] + Math.sin(a) * r]); } const m = sweep(pts, 0.11, 0.05, 10); put('cochlea', 'cochlea', 'bone', m); }
      { const [lo, hi] = box(vest, 0.4); put('vestibule', 'vestibule', 'bone', simp(meshSDF(sEllipsoid(vest[0], vest[1], vest[2], 0.16, 0.22, 0.2), lo, hi, 0.02), 0.003)); }
      const ring = (ctr, ax1, ax2, r) => { const pts = []; for (let k = 0; k <= 40; k++) { const a = (k / 40) * Math.PI * 1.7 - 0.3; pts.push(add(ctr, [ax1[0] * Math.cos(a) * r + ax2[0] * Math.sin(a) * r, ax1[1] * Math.cos(a) * r + ax2[1] * Math.sin(a) * r, ax1[2] * Math.cos(a) * r + ax2[2] * Math.sin(a) * r])); } return sweep(pts, 0.05, 0.05, 8); };
      put('anterior-canal', 'anterior semicircular canal', 'bone', ring(add(vest, [0, 0.35, 0.1]), [0, 1, 0], [0, 0, 1], 0.3));
      put('posterior-canal', 'posterior semicircular canal', 'bone', ring(add(vest, [-sx * 0.1, 0.25, -0.35]), [0, 1, 0], [sx, 0, 0], 0.3));
      put('lateral-canal', 'lateral semicircular canal', 'bone', ring(add(vest, [sx * 0.05, 0.12, -0.25]), [sx, 0, 0], [0, 0, -1], 0.27));
      // the pharyngotympanic (auditory) tube: from the middle ear forward, down and in to the nasopharynx
      put('auditory-tube', 'pharyngotympanic (auditory) tube', 'mucosa', sweep([add(mid0, [0, -0.1, 0.25]), add(mid0, [-sx * 0.7, -0.7, 1.6]), add(mid0, [-sx * 1.6, -1.4, 3.0]), add(mid0, [-sx * (Math.abs(mid0[0]) - 1.6) * 1, -1.8, 3.6])], 0.1, 0.18, 10));
    });
  }
  log('lymph and ear parts:', out.length);
  return out;
}

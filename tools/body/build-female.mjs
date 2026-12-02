// Builds the explorer's female body: BodyParts3D's body with the male organs taken out, and in their place the Human
// Reference Atlas's female pelvis, uterus, uterine tubes, ovaries, bladder and breast (Human Reference Atlas 3D
// Reference Objects, HuBMAP, from the Visible Human female; CC BY 4.0), fitted to it; with the vagina, the female
// urethra and the external genitals modelled to match (in the plain style of a textbook diagram).
//
// The fit: the atlas's pelvis is moved, turned and scaled onto this body's pelvis (each of its points to the nearest
// of the body's, again and again: "iterative closest points"); the pelvic organs, measured in the same frame as their
// pelvis, go with it. The breast is set on the chest by the rules anatomy gives (its base over ribs 2 to 6, the
// nipple near the 4th intercostal space at the midclavicular line), and the skin is raised over it.
//
//   node tools/body/build-female.mjs      (reads ../Inner_Voyage_data/bp3d and /hra, writes assets/body/female/)
import fs from 'node:fs';
import path from 'node:path';
import { MeshoptSimplifier } from 'meshoptimizer';
import { DATA } from './bp3d-source.mjs';
import { loadBodyParts } from './bp3d-parts.mjs';
import { packBody } from './pack.mjs';
import { readGLB, similarity } from './glb.mjs';
import { meshSDF, sEllipsoid, sCapsule, smin, len } from './nets.mjs';

await MeshoptSimplifier.ready;
const HRA = path.join(DATA, 'hra'), OUT = path.resolve(DATA, '../Inner_Voyage/assets/body/female');
fs.mkdirSync(OUT, { recursive: true });
const log = console.log;
const all = await loadBodyParts(log);

// ---------- 0. a woman's proportions: the whole body reshaped smoothly (every part with it, so they still fit) ----------
// narrower shoulders (the arms coming in with them), a narrower waist, wider hips with the thighs angled in toward the
// knees, and a little smaller overall. The arms are told from the trunk by the gap between them in each slice of the skin.
{
  const skin = all.find((p) => /^skin$/i.test(p.name)), P = skin.pos;
  const gap = new Map();   // height (cm) -> the x where the arm begins
  for (let y = 60; y <= 142; y++) {
    const xs = []; for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i + 1] - y) < 0.6) xs.push(Math.abs(P[i]));
    xs.sort((a, b) => a - b); let best = 0, at = 16;
    for (let k = 1; k < xs.length; k++) if (xs[k - 1] > 9 && xs[k] < 30 && xs[k] - xs[k - 1] > best) { best = xs[k] - xs[k - 1]; at = (xs[k] + xs[k - 1]) / 2; }
    gap.set(y, best > 0.8 ? at : 99);
  }
  const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const SHOULDER = 0.075, WAIST = 0.05, HIP = 0.06, SCALE = 0.955;
  const warp = (x, y, z) => {
    const g = gap.get(Math.round(y)) ?? 99, arm = y > 58 && y < 142 && Math.abs(x) > g;
    let nx;
    if (arm) nx = x - Math.sign(x) * SHOULDER * 17.5;   // the arm moves in with its shoulder
    else {
      const s = 1 - SHOULDER * ss(112, 140, y) - WAIST * ss(98, 106, y) * (1 - ss(108, 117, y)) + HIP * ss(70, 86, y) * (1 - ss(92, 104, y));
      nx = x * s;
      if (y < 72) nx += Math.sign(x) * HIP * 12 * ss(40, 72, y);   // the thighs angle in toward the knees
    }
    return [nx * SCALE, y * SCALE, 8 + (z - 8) * SCALE];
  };
  for (const p of all) for (let i = 0; i < p.pos.length; i += 3) { const [a, b, c] = warp(p.pos[i], p.pos[i + 1], p.pos[i + 2]); p.pos[i] = a; p.pos[i + 1] = b; p.pos[i + 2] = c; }
  log('reshaped to female proportions; arms found below the shoulders at', [...gap].filter(([, v]) => v < 99).length, 'heights');
}

// corners at the same place made one (some of the atlas's meshes are loose triangles, which cannot be simplified)
const weld = (m) => {
  const map = new Map(), pos = [], remap = new Uint32Array(m.pos.length / 3);
  for (let v = 0; v < remap.length; v++) { const k = Math.round(m.pos[v * 3] * 2000) + ',' + Math.round(m.pos[v * 3 + 1] * 2000) + ',' + Math.round(m.pos[v * 3 + 2] * 2000); let j = map.get(k); if (j === undefined) { j = pos.length / 3; map.set(k, j); pos.push(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]); } remap[v] = j; }
  const idx = []; for (let t = 0; t < m.idx.length; t += 3) { const a = remap[m.idx[t]], b = remap[m.idx[t + 1]], c = remap[m.idx[t + 2]]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
  return { ...m, pos: new Float32Array(pos), idx: new Uint32Array(idx) };
};
const simplify = (m0, err) => {
  const m = weld(m0);
  const [idx] = MeshoptSimplifier.simplify(m.idx, m.pos, 3, Math.max(36, Math.floor(m.idx.length * 0.02 / 3) * 3), err, ['ErrorAbsolute']);
  const [remap, unique] = MeshoptSimplifier.compactMesh(idx);
  const pos = new Float32Array(unique * 3);
  for (let i = 0; i < remap.length; i++) { const r = remap[i]; if (r !== 0xffffffff && r < unique) pos.set(m.pos.subarray(i * 3, i * 3 + 3), r * 3); }
  return { pos, idx };
};
const cm = (m) => ({ name: m.name, pos: m.pos.map((v) => v * 100), idx: m.idx });
const part = (id, name, layer, system, tissue, side, m, extra) => ({ id: 'IV-F-' + id, fma: '', name, layer, system, tissue, side, pos: m.pos, idx: m.idx, extra: { made: 1, female: 1, ...(extra || {}) } });
const pts = (list) => { const a = []; for (const m of list) for (let i = 0; i < m.pos.length; i += 3) a.push(m.pos[i], m.pos[i + 1], m.pos[i + 2]); return new Float32Array(a); };
const centroid = (m) => { const c = [0, 0, 0]; for (let i = 0; i < m.pos.length; i += 3) for (let k = 0; k < 3; k++) c[k] += m.pos[i + k]; return c.map((x) => x / (m.pos.length / 3)); };
const mirror = (m) => { const pos = Float32Array.from(m.pos); for (let i = 0; i < pos.length; i += 3) pos[i] = -pos[i]; const idx = Uint32Array.from(m.idx); for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } return { ...m, pos, idx }; };

// ---------- 1. the atlas's female pelvis, fitted onto this body's pelvis ----------
const fPelvis = readGLB(path.join(HRA, '3d-vh-f-pelvis.glb')).filter((m) => !/spongy/i.test(m.name)).map(cm);
const target = all.filter((p) => /^(left|right) hip bone$|^sacrum$|^coccyx$/i.test(p.name));
const tp = pts(target), tc = [0, 0, 0]; for (let i = 0; i < tp.length; i += 3) for (let k = 0; k < 3; k++) tc[k] += tp[i + k] / (tp.length / 3);
const grid = new Map(), CELL = 1;
for (let i = 0; i < tp.length; i += 3) { const k = Math.floor(tp[i] / CELL) + ',' + Math.floor(tp[i + 1] / CELL) + ',' + Math.floor(tp[i + 2] / CELL); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
const nearest = (x, y, z) => { let best = -1, bd = 1e9; const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), cz = Math.floor(z / CELL); for (let r = 0; r <= 6 && best < 0; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) { if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) !== r) continue; const g = grid.get((cx + a) + ',' + (cy + b) + ',' + (cz + c)); if (!g) continue; for (const i of g) { const d = (tp[i] - x) ** 2 + (tp[i + 1] - y) ** 2 + (tp[i + 2] - z) ** 2; if (d < bd) { bd = d; best = i; } } } return best; };
let src0 = pts(fPelvis);
// (a sample, for speed)
{ const s = []; for (let i = 0; i < src0.length; i += 3 * 7) s.push(src0[i], src0[i + 1], src0[i + 2]); src0 = new Float32Array(s); }
const sc = [0, 0, 0]; for (let i = 0; i < src0.length; i += 3) for (let k = 0; k < 3; k++) sc[k] += src0[i + k] / (src0.length / 3);
let cur = Float32Array.from(src0); for (let i = 0; i < cur.length; i += 3) for (let k = 0; k < 3; k++) cur[i + k] += tc[k] - sc[k];
for (let it = 0; it < 40; it++) {
  const B = new Float32Array(cur.length);
  for (let i = 0; i < cur.length; i += 3) { const j = nearest(cur[i], cur[i + 1], cur[i + 2]); B[i] = tp[j]; B[i + 1] = tp[j + 1]; B[i + 2] = tp[j + 2]; }
  cur = similarity(cur, B).apply(cur);
}
const fit = similarity(src0, cur);
{ let e = 0; for (let i = 0; i < cur.length; i += 3) { const j = nearest(cur[i], cur[i + 1], cur[i + 2]); e += Math.hypot(cur[i] - tp[j], cur[i + 1] - tp[j + 1], cur[i + 2] - tp[j + 2]); } log('pelvis fitted: scale', fit.s.toFixed(3), 'mean gap', (e / (cur.length / 3)).toFixed(2), 'cm'); }
const place = (m) => ({ ...m, pos: fit.apply(m.pos) });

// ---------- 2. out with the male organs and pelvis; in with the female ones ----------
const MALE = /prostate|testis|epididym|seminal vesicle|deferent duct|ductus deferens|penis|glans|corpus spongiosum|corpus cavernosum|bulbourethral|ejaculatory|spermatic|cremaster|^urethra$|^urinary bladder$|^(left|right) hip bone$|^sacrum$|^coccyx$/i;
const parts = all.filter((p) => !MALE.test(p.name));
log('male parts taken out:', all.length - parts.length);
const PELVIS_NAMES = { sacrum: ['Sacrum', 'mid'], coccyx: ['Coccyx', 'mid'], ilium_compact_bone_l: ['Left ilium', 'left'], ilium_compact_bone_r: ['Right ilium', 'right'], ischium_compact_bone_l: ['Left ischium', 'left'], ischium_compact_bone_r: ['Right ischium', 'right'], pubis_compact_bone_l: ['Left pubis', 'left'], pubis_compact_bone_r: ['Right pubis', 'right'] };
for (const m of fPelvis) { const key = m.name.replace(/^VH_F_/, '').toLowerCase(), nm = PELVIS_NAMES[key]; if (!nm) continue; parts.push(part('pelvis-' + key, nm[0], 'skeleton', 'skeletal', 'bone', nm[1], simplify(place(m), 0.02), { pelvis: 'female' })); }
const read = (f) => readGLB(path.join(HRA, f)).map(cm).map(place);
const ORG = [
  ['3d-vh-f-uterus.glb', { anterior_wall_of_uterus: ['Anterior wall of uterus', 'repro'], posterior_wall_of_uterus: ['Posterior wall of uterus', 'repro'], cervix: ['Cervix of uterus', 'repro'], cervicovaginal_junction: ['Cervicovaginal junction', 'repro'] }],
  ['3d-vh-f-ovary-l.glb', { left_ovary: ['Left ovary', 'gland'] }], ['3d-vh-f-ovary-r.glb', { right_ovary: ['Right ovary', 'gland'] }],
  ['3d-vh-f-fallopian-tube-l.glb', { uterine_tube_infundibulum_l: ['Infundibulum of left uterine tube', 'repro'], fibria_of_uterine_tube_l: ['Fimbriae of left uterine tube', 'repro'], isthmus_of_fallopian_tube_l: ['Isthmus of left uterine tube', 'repro'], ampulla_of_uterine_tube_l: ['Ampulla of left uterine tube', 'repro'] }],
  ['3d-vh-f-fallopian-tube-r.glb', { uterine_tube_infundibulum_r: ['Infundibulum of right uterine tube', 'repro'], fibria_of_uterine_tube_r: ['Fimbriae of right uterine tube', 'repro'], isthmus_of_fallopian_tube_r: ['Isthmus of right uterine tube', 'repro'], ampulla_of_uterine_tube_r: ['Ampulla of right uterine tube', 'repro'] }],
  ['3d-vh-f-urinary-bladder.glb', { fundus_of_urinary_bladder_dome: ['Urinary bladder (dome)', 'urinary'], fundus_of_urinary_bladder_base: ['Urinary bladder (base)', 'urinary'], trigone_of_urinary_bladder: ['Trigone of urinary bladder', 'urinary'], urinary_bladder_neck_smooth_muscle: ['Neck of urinary bladder', 'urinary'] }],
];
const placed = {};
for (const [file, map] of ORG) for (const m of read(file)) {
  const key = m.name.replace(/^VH_F_/, '').toLowerCase(); placed[key] = m;
  const nm = map[key]; if (!nm) continue;
  const side = /left|_l$/.test(key) ? 'left' : /right|_r$/.test(key) ? 'right' : 'mid';
  parts.push(part('org-' + key, nm[0], 'organs', nm[1] === 'urinary' ? 'urinary' : 'reproductive', nm[1], side, simplify(m, 0.015)));
}
// (the small landmarks the modelling needs)
for (const [file] of ORG) for (const m of read(file)) placed[m.name.replace(/^VH_F_/, '').toLowerCase()] = m;

// ---------- 3. the vagina, the female urethra and the external genitals, modelled to fit ----------
const os = centroid(placed.external_cervical_os || placed.cervix), neck = centroid(placed.urinary_bladder_neck_smooth_muscle || placed.fundus_of_urinary_bladder_base);
const pubis = parts.filter((p) => /^(left|right) pubis$/i.test(p.name));
let sym = null; for (const p of pubis) for (let i = 0; i < p.pos.length; i += 3) if (Math.abs(p.pos[i]) < 1.2 && (!sym || p.pos[i + 1] < sym[1])) sym = [p.pos[i], p.pos[i + 1], p.pos[i + 2]];   // the lower edge of the pubic symphysis
log('cervix at', os.map((x) => x.toFixed(1)).join(','), 'pubic symphysis below at', sym.map((x) => x.toFixed(1)).join(','));
// a flattened tube (its width side to side, collapsed front to back, as the vagina is at rest)
const flatTube = (a, b, rw, rd) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], bb = bx * bx + by * by + bz * bz; const L = Math.sqrt(bb), ux = bx / L, uy = by / L, uz = bz / L; let dx = 0, dy = -uz, dz = uy; const dl = Math.hypot(dy, dz) || 1; dy /= dl; dz /= dl; return (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], h = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / bb)); const qx = px - bx * h, qy = py - by * h, qz = pz - bz * h; const w = qx, d = qx * dx + qy * dy + qz * dz; const k = Math.hypot(w / rw, d / rd); return (k - 1) * Math.min(rw, rd); }; };
const intro = [0, sym[1] - 3.2, sym[2] - 2.4], uo = [0, sym[1] - 2.3, sym[2] - 1.2];
const vag = flatTube([os[0], os[1] + 0.4, os[2] - 0.5], intro, 1.35, 0.42);
const box = (a, b, pad) => [[Math.min(a[0], b[0]) - pad, Math.min(a[1], b[1]) - pad, Math.min(a[2], b[2]) - pad], [Math.max(a[0], b[0]) + pad, Math.max(a[1], b[1]) + pad, Math.max(a[2], b[2]) + pad]];
{ const [lo, hi] = box(os, intro, 2); parts.push(part('vagina', 'Vagina', 'organs', 'reproductive', 'repro', 'mid', simplify(meshSDF(vag, lo, hi, 0.08), 0.015))); }
{ const f = (x, y, z) => smin(sCapsule(neck, [neck[0], (neck[1] + uo[1]) / 2, (neck[2] + uo[2]) / 2 + 0.2], 0.3)(x, y, z), sCapsule([neck[0], (neck[1] + uo[1]) / 2, (neck[2] + uo[2]) / 2 + 0.2], uo, 0.3, 0.22)(x, y, z), 0.2); const [lo, hi] = box(neck, uo, 1); parts.push(part('urethra', 'Female urethra', 'organs', 'urinary', 'urinary', 'mid', simplify(meshSDF(f, lo, hi, 0.05), 0.008))); }
// the vulva, drawn plainly: mons pubis, labia majora and minora, clitoris (glans, body and crura) and the vestibular bulbs
const sx = sym[0], sy = sym[1], sz = sym[2];
const vulva = [
  ['labia-majora', 'Labia majora', (x, y, z) => Math.min(sEllipsoid(sx - 1.25, sy - 3.0, sz - 0.6, 0.85, 3.4, 1.2)(x, y, z), sEllipsoid(sx + 1.25, sy - 3.0, sz - 0.6, 0.85, 3.4, 1.2)(x, y, z))],
  ['labia-minora', 'Labia minora', (x, y, z) => Math.min(sEllipsoid(sx - 0.55, sy - 3.0, sz - 1.4, 0.22, 2.2, 0.7)(x, y, z), sEllipsoid(sx + 0.55, sy - 3.0, sz - 1.4, 0.22, 2.2, 0.7)(x, y, z))],
  ['clitoris', 'Clitoris', (x, y, z) => smin(smin(sEllipsoid(sx, sy - 1.4, sz - 0.4, 0.3, 0.35, 0.3)(x, y, z), sCapsule([sx, sy - 1.4, sz - 0.4], [sx, sy - 0.4, sz - 1.6], 0.32)(x, y, z), 0.2), Math.min(sCapsule([sx, sy - 0.4, sz - 1.6], [sx - 2.4, sy - 2.0, sz - 5.0], 0.32, 0.18)(x, y, z), sCapsule([sx, sy - 0.4, sz - 1.6], [sx + 2.4, sy - 2.0, sz - 5.0], 0.32, 0.18)(x, y, z)), 0.2)],
  ['vestibular-bulbs', 'Bulbs of vestibule', (x, y, z) => Math.min(sEllipsoid(sx - 1.0, sy - 2.6, sz - 2.6, 0.55, 1.6, 0.8)(x, y, z), sEllipsoid(sx + 1.0, sy - 2.6, sz - 2.6, 0.55, 1.6, 0.8)(x, y, z))],
];
for (const [id, name, f] of vulva) parts.push(part(id, name, 'organs', 'reproductive', 'genital', 'mid', simplify(meshSDF(f, [sx - 4, sy - 8, sz - 7], [sx + 4, sy + 2, sz + 2.5], 0.08), 0.012)));

// ---------- 4. the breasts: set on the chest, and the skin raised over them ----------
const mam = readGLB(path.join(HRA, '3d-vh-f-mammary-gland-l.glb')).map(cm);
const fat = mam.find((m) => /fat_l/i.test(m.name)), nip = mam.find((m) => /nipple_l/i.test(m.name));
// its base (the deepest part, against the chest) and its nipple, in the atlas's frame
const fc = centroid(fat), nc = centroid(nip);
let base = [0, 0, 0], nb = 0; for (let i = 0; i < fat.pos.length; i += 3) if (fat.pos[i + 2] < fc[2] - 1) { base[0] += fat.pos[i]; base[1] += fat.pos[i + 1]; base[2] += fat.pos[i + 2]; nb++; } base = base.map((x) => x / Math.max(1, nb));
// where it goes: on the left pectoralis major, level with the 4th costal cartilage, at the midclavicular line
const pec = all.filter((p) => /left pectoralis major/i.test(p.name)), c4 = all.find((p) => /^left fourth costal cartilage$/i.test(p.name)), clav = all.find((p) => /^left clavicle$/i.test(p.name));
const yc4 = c4 ? centroid(c4)[1] : 128;
let mclX = 8; if (clav) { let mx = -1e9; for (let i = 0; i < clav.pos.length; i += 3) mx = Math.max(mx, clav.pos[i]); mclX = mx / 2 + 1.5; }
let onPec = null, bd = 1e9; for (const p of pec) for (let i = 0; i < p.pos.length; i += 3) { const d = (p.pos[i] - mclX) ** 2 + (p.pos[i + 1] - yc4) ** 2 * 1.5 - p.pos[i + 2] * 0.5; if (d < bd) { bd = d; onPec = [p.pos[i], p.pos[i + 1], p.pos[i + 2]]; } }
// turn it so it points forward and a little outward, scale it to a young adult's size, and set its base on the muscle
const S = 0.82, dir0 = [nc[0] - base[0], nc[1] - base[1], nc[2] - base[2]], want = [0.28, -0.12, 1];
const nrm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const a = nrm(dir0), b = nrm(want), axis = nrm([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]), ang = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
const rot = (v) => { const [kx, ky, kz] = axis, c = Math.cos(ang), s = Math.sin(ang), d = kx * v[0] + ky * v[1] + kz * v[2]; const cr = [ky * v[2] - kz * v[1], kz * v[0] - kx * v[2], kx * v[1] - ky * v[0]]; return [v[0] * c + cr[0] * s + kx * d * (1 - c), v[1] * c + cr[1] * s + ky * d * (1 - c), v[2] * c + cr[2] * s + kz * d * (1 - c)]; };
const breastPlace = (m) => { const pos = new Float32Array(m.pos.length); for (let i = 0; i < pos.length; i += 3) { const r = rot([m.pos[i] - base[0], m.pos[i + 1] - base[1], m.pos[i + 2] - base[2]]); pos[i] = onPec[0] + r[0] * S; pos[i + 1] = onPec[1] + r[1] * S; pos[i + 2] = onPec[2] + 0.4 + r[2] * S; } return { ...m, pos }; };
const BREAST = { fat_l: ['Fat of breast', 'fat', 0.08], mammary_lobes_l: ['Lobes of mammary gland', 'gland', 0.07], main_lactiferous_ducts_l: ['Lactiferous ducts', 'repro', 0.05], main_lactiferous_sinuses_l: ['Lactiferous sinuses', 'repro', 0.04], suspensory_ligaments_l: ['Suspensory ligaments of breast', 'ligament', 0.09], nipple_l: ['Nipple', 'genital', 0.03], areola_l: ['Areola', 'genital', 0.03] };
const fats = [];
for (const m of mam) {
  const key = m.name.replace(/^VH_F_/, '').toLowerCase(), nm = BREAST[key]; if (!nm) continue;
  const L = simplify(breastPlace(m), nm[2]), R = mirror(L);
  parts.push(part('breast-l-' + key, nm[0] + ' (left)', 'organs', 'reproductive', nm[1], 'left', L), part('breast-r-' + key, nm[0] + ' (right)', 'organs', 'reproductive', nm[1], 'right', R));
  if (key === 'fat_l') fats.push(L, R);
}
// the skin: each corner over a breast moved out along its own normal to just past the breast's surface
const skin = parts.find((p) => /^skin$/i.test(p.name));
if (skin) {
  const P = skin.pos, n = P.length / 3, N = new Float32Array(P.length);
  for (let t = 0; t < skin.idx.length; t += 3) { const a = skin.idx[t] * 3, b = skin.idx[t + 1] * 3, c = skin.idx[t + 2] * 3; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx; for (const k of [a, b, c]) { N[k] += fx; N[k + 1] += fy; N[k + 2] += fz; } }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  let moved = 0; const disp = new Float32Array(n);
  for (const F of fats) {
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < F.pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], F.pos[i + k]); hi[k] = Math.max(hi[k], F.pos[i + k]); }
    for (let v = 0; v < n; v++) {
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
      if (x < lo[0] - 3 || x > hi[0] + 3 || y < lo[1] - 3 || y > hi[1] + 3 || z < lo[2] - 3) continue;
      const nx = N[v * 3], ny = N[v * 3 + 1], nz = N[v * 3 + 2], ox = x - nx * 2, oy = y - ny * 2, oz = z - nz * 2;
      let far = -1;
      for (let t = 0; t < F.idx.length; t += 3) {   // (the furthest crossing of the breast's surface along the normal)
        const A = F.idx[t] * 3, B = F.idx[t + 1] * 3, C = F.idx[t + 2] * 3, Q = F.pos;
        const e1x = Q[B] - Q[A], e1y = Q[B + 1] - Q[A + 1], e1z = Q[B + 2] - Q[A + 2], e2x = Q[C] - Q[A], e2y = Q[C + 1] - Q[A + 1], e2z = Q[C + 2] - Q[A + 2];
        const px = ny * e2z - nz * e2y, py = nz * e2x - nx * e2z, pz = nx * e2y - ny * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-9) continue;
        const inv = 1 / det, tx = ox - Q[A], ty = oy - Q[A + 1], tz = oz - Q[A + 2], u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, w = (nx * qx + ny * qy + nz * qz) * inv; if (w < 0 || u + w > 1) continue;
        const d = (e2x * qx + e2y * qy + e2z * qz) * inv; if (d > far && d < 14) far = d;
      }
      if (far > 2) { const need = far - 2 + 0.35; if (need > disp[v]) disp[v] = need; }
    }
  }
  // soften the edge of what moved, then move it
  const nbr = Array.from({ length: n }, () => []); for (let t = 0; t < skin.idx.length; t += 3) { const a = skin.idx[t], b = skin.idx[t + 1], c = skin.idx[t + 2]; nbr[a].push(b, c); nbr[b].push(a, c); nbr[c].push(a, b); }
  for (let it = 0; it < 6; it++) { const d2 = Float32Array.from(disp); for (let v = 0; v < n; v++) if (nbr[v].length) { let s = 0; for (const w of nbr[v]) s += disp[w]; d2[v] = Math.max(disp[v] * 0.6, (s / nbr[v].length + disp[v]) / 2); } disp.set(d2); }
  for (let v = 0; v < n; v++) if (disp[v] > 0.01) { P[v * 3] += N[v * 3] * disp[v]; P[v * 3 + 1] += N[v * 3 + 1] * disp[v]; P[v * 3 + 2] += N[v * 3 + 2] * disp[v]; moved++; }
  log('skin raised over the breasts at', moved, 'corners');
}

await packBody(parts, OUT, { sex: 'female', credit: 'BodyParts3D, (c) The Database Center for Life Science, licensed under CC Attribution 4.0 International; Human Reference Atlas 3D Reference Objects (HuBMAP, from the Visible Human female), CC BY 4.0; female external genitals, vagina and urethra modelled for Inner Voyage' });

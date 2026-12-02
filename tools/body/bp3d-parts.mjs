// BodyParts3D's parts, ready to pack: read, sorted into layers and systems, simplified to each tissue's accuracy, and
// (with addMissing) completed by the parts it lacks. Used by both bodies' builds.
// BodyParts3D, (c) The Database Center for Life Science, licensed under CC Attribution 4.0 International.
import fs from 'node:fs';
import path from 'node:path';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import { tables, meshes, DATA } from './bp3d-source.mjs';
import { classify } from './classify.mjs';
import { addMissing } from './additions.mjs';


// the most specific concept each mesh belongs to (for the few files whose header has no name)
let T = null;
const elemConcept = new Map();
function readConcepts() {
  const rows = fs.readFileSync(path.join(DATA, 'bp3d/isa_element_parts.txt'), 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split('\t'));
  const size = new Map(); for (const [c] of rows) size.set(c, (size.get(c) || 0) + 1);
  for (const [c, , fj] of rows) { const b = elemConcept.get(fj); if (!b || size.get(c) < size.get(b)) elemConcept.set(fj, c); }
}
// parts the rules leave out on purpose (hair is drawn badly as a mesh), and a few the rules cannot place
const LEAVE_OUT = /^(hair of head|eyebrow|pubic hair|lip)$/i;
const EXTRA = [
  [/common tendinous ring|linea alba|pterygomandibular raphe|iliotibial tract/i, { layer: 'muscles', system: 'muscular', tissue: 'tendon' }],
  [/lacrimal (canaliculus|lake|sac)|nasolacrimal duct/i, { layer: 'organs', system: 'senses', tissue: 'mucosa' }],
  [/interpeduncular fossa|posterior commissure/i, { layer: 'organs', system: 'nervous', tissue: 'brain' }],
  [/ileocecal junction/i, { layer: 'organs', system: 'digestive', tissue: 'gut' }],
  [/external ear/i, { layer: 'skin', system: 'senses', tissue: 'skin' }],
  [/deferent duct/i, { layer: 'organs', system: 'reproductive', tissue: 'repro' }],
  [/perineal muscle|intercostal muscle|rotator|spinalis|intertransversari|interspinales/i, { layer: 'muscles', system: 'muscular', tissue: 'muscle' }],
];
// how closely each tissue keeps its shape when simplified (cm): bones keep their landmarks, vessels and nerves stay round
const ERR = { skin: 0.025, muscle: 0.04, tendon: 0.03, bone: 0.022, tooth: 0.015, cartilage: 0.02, ligament: 0.03, artery: 0.016, vein: 0.018, portal: 0.016, nerve: 0.01, brain: 0.035, heart: 0.03, eye: 0.012, default: 0.025 };

// BodyParts3D: millimetres, z up, -y to the front, +x to the body's left. Ours: centimetres, y up from the soles, +z to
// the front, +x to the body's left (a proper rotation, nothing mirrored)
const FLOOR = -78;
const toOurs = (pos) => { const o = new Float32Array(pos.length); for (let i = 0; i < pos.length; i += 3) { o[i] = pos[i] / 10; o[i + 1] = (pos[i + 2] - FLOOR) / 10; o[i + 2] = -pos[i + 1] / 10; } return o; };

// The skin is drawn as on a teaching model: the external genitals smoothed away, the groin left a plain, even surface
// (the organs themselves are kept, with the reproductive system, and shown when that is what is being studied). The
// skin near those organs is relaxed many times toward the average of its neighbours, with the skin around it held
// still, so it settles into the smooth surface that spans the gap.
function neutraliseGroin(skin, organs) {
  const P = skin.pos, n = P.length / 3, cell = 1.0, grid = new Map();
  const key = (x, y, z) => Math.floor(x / cell) + ',' + Math.floor(y / cell) + ',' + Math.floor(z / cell);
  for (const o of organs) for (let i = 0; i < o.pos.length; i += 3) { const k = key(o.pos[i], o.pos[i + 1], o.pos[i + 2]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o.pos[i], o.pos[i + 1], o.pos[i + 2]); }
  const near = (x, y, z, r) => { const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell), R = Math.ceil(r / cell); for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (let c = -R; c <= R; c++) { const g = grid.get((cx + a) + ',' + (cy + b) + ',' + (cz + c)); if (!g) continue; for (let i = 0; i < g.length; i += 3) if ((g[i] - x) ** 2 + (g[i + 1] - y) ** 2 + (g[i + 2] - z) ** 2 < r * r) return true; } return false; };
  const nb = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < skin.idx.length; t += 3) { const a = skin.idx[t], b = skin.idx[t + 1], c = skin.idx[t + 2]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
  let region = new Uint8Array(n), count = 0;
  for (let v = 0; v < n; v++) if (near(P[v * 3], P[v * 3 + 1], P[v * 3 + 2], 2.4)) { region[v] = 1; count++; }
  for (let ring = 0; ring < 3; ring++) { const add = []; for (let v = 0; v < n; v++) if (!region[v]) for (const w of nb[v]) if (region[w]) { add.push(v); break; } for (const v of add) region[v] = 1; count += add.length; }
  const list = []; for (let v = 0; v < n; v++) if (region[v]) list.push(v);
  const tmp = new Float32Array(P.length);
  for (let it = 0; it < 700; it++) {
    for (const v of list) { let x = 0, y = 0, z = 0; for (const w of nb[v]) { x += P[w * 3]; y += P[w * 3 + 1]; z += P[w * 3 + 2]; } const k = nb[v].size || 1; tmp[v * 3] = x / k; tmp[v * 3 + 1] = y / k; tmp[v * 3 + 2] = z / k; }
    for (const v of list) { P[v * 3] = tmp[v * 3]; P[v * 3 + 1] = tmp[v * 3 + 1]; P[v * 3 + 2] = tmp[v * 3 + 2]; }
  }
  // drop the triangles left folded over (facing into the body) or with no area
  const keep = [];
  for (let t = 0; t < skin.idx.length; t += 3) {
    const a = skin.idx[t] * 3, b = skin.idx[t + 1] * 3, c = skin.idx[t + 2] * 3;
    if (region[a / 3] && region[b / 3] && region[c / 3]) {
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      if (area < 1e-5) continue;
    }
    keep.push(skin.idx[t], skin.idx[t + 1], skin.idx[t + 2]);
  }
  skin.idx = new Uint32Array(keep);
  console.log('groin smoothed:', count, 'skin corners relaxed');
}

export async function loadBodyParts(log = console.log) {
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
if (!T) { T = tables(); readConcepts(); }
const parts = [];
let raw = 0, kept = 0;
const pending = [];
for (const m of meshes()) pending.push(m);
// the skin first needs the genital organs' positions (in our frame)
{
  const organs = pending.filter((m) => /penis|glans|testis|epididym/i.test(m.name)).map((m) => ({ pos: toOurs(m.pos) }));
  const skinM = pending.find((m) => /^skin$/i.test(m.name));
  if (skinM && organs.length) { const s = { pos: toOurs(skinM.pos), idx: skinM.idx }; neutraliseGroin(s, organs); skinM.ours = s; }
}
for (const m of pending) {
  const concept = m.concept || elemConcept.get(m.file);
  const name = (m.name || T.names.get(concept) || '').trim();
  if (!name || LEAVE_OUT.test(name)) continue;
  let c = classify(name, concept ? T.ancestorNames(concept) : []);
  for (const [r, v] of EXTRA) if (r.test(name)) { c = { ...v, side: c ? c.side : 'mid' }; break; }
  if (!c) { console.log('left out (no class):', name); continue; }
  const pos = m.ours ? m.ours.pos : toOurs(m.pos);
  let idx = m.ours ? m.ours.idx : m.idx;
  raw += idx.length / 3;
  // simplify to the tissue's accuracy (never below a few dozen triangles)
  const err = ERR[c.tissue] ?? ERR.default;
  const [simp] = MeshoptSimplifier.simplify(idx, pos, 3, Math.max(60, Math.floor(idx.length * 0.01 / 3) * 3), err, ['ErrorAbsolute']);
  idx = simp.length >= 36 ? simp : idx;
  const [remap, unique] = MeshoptSimplifier.compactMesh(idx);
  const p2 = new Float32Array(unique * 3);
  for (let i = 0; i < remap.length; i++) { const r = remap[i]; if (r !== 0xffffffff && r < unique) { p2[r * 3] = pos[i * 3]; p2[r * 3 + 1] = pos[i * 3 + 1]; p2[r * 3 + 2] = pos[i * 3 + 2]; } }
  kept += idx.length / 3;
  // which side, for the parts whose name does not say
  let cx = 0; for (let i = 0; i < p2.length; i += 3) cx += p2[i]; cx /= unique;
  const side = c.side !== 'mid' ? c.side : cx > 1.2 ? 'left' : cx < -1.2 ? 'right' : 'mid';
  parts.push({ id: m.file, fma: concept || '', name: name[0].toUpperCase() + name.slice(1), layer: c.layer, system: c.system, tissue: c.tissue, side, pos: p2, idx });
}
log('parts', parts.length, 'triangles', raw, '->', kept);
// what the data set lacks, built to fit it
parts.push(...await addMissing(parts, log));
return parts;
}
export { toOurs, FLOOR };

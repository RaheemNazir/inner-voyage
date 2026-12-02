// Reading BodyParts3D: the tables (names, IS-A ancestors) and the OBJ meshes, one per elemental part.
import fs from 'node:fs';
import path from 'node:path';

export const DATA = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../../../Inner_Voyage_data');
const BP = path.join(DATA, 'bp3d');
const rows = (f) => fs.readFileSync(path.join(BP, f), 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split('\t'));

// concept id -> name; concept id -> parents; and every ancestor name of a concept
export function tables() {
  const names = new Map();
  for (const r of rows('isa_parts_list_e.txt')) names.set(r[0], r[2]);
  const parents = new Map();
  for (const [p, pn, c, cn] of rows('isa_inclusion_relation_list.txt')) { names.set(p, pn); names.set(c, cn); if (!parents.has(c)) parents.set(c, []); parents.get(c).push(p); }
  const ancCache = new Map();
  const ancestors = (c) => {
    if (ancCache.has(c)) return ancCache.get(c);
    const out = new Set();
    for (const p of parents.get(c) || []) { out.add(p); for (const q of ancestors(p)) out.add(q); }
    ancCache.set(c, out); return out;
  };
  return { names, parents, ancestors, ancestorNames: (c) => [...ancestors(c)].map((x) => names.get(x)).filter(Boolean) };
}

// every OBJ file: its id, concept, name, positions (mm, BodyParts3D's frame) and triangles
export function* meshes() {
  const dir = path.join(BP, 'obj', 'isa_BP3D_4.0_obj_99');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.obj')).sort()) {
    const txt = fs.readFileSync(path.join(dir, f), 'utf8');
    const concept = (txt.match(/# Concept ID : (\S+)/) || [])[1], name = ((txt.match(/# English name : (.+)/) || [])[1] || '').trim();
    const pos = [], idx = [];
    for (const line of txt.split('\n')) {
      if (line.charCodeAt(0) === 118 && line.charCodeAt(1) === 32) { const p = line.split(/\s+/); pos.push(+p[1], +p[2], +p[3]); }
      else if (line.charCodeAt(0) === 102 && line.charCodeAt(1) === 32) {
        const p = line.trim().split(/\s+/).slice(1).map((t) => parseInt(t, 10) - 1);
        for (let i = 1; i < p.length - 1; i++) idx.push(p[0], p[i], p[i + 1]);
      }
    }
    yield { file: f.replace('.obj', ''), concept, name, pos: new Float32Array(pos), idx: new Uint32Array(idx) };
  }
}

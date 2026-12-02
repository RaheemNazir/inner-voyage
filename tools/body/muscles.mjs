// Muscles BodyParts3D lacks, made as sheets just under the skin: the skin over each muscle's known outline is taken,
// moved inward by the depth the muscle lies at, and closed into a slab of its thickness. So each follows this body's own
// surface. Outlines are set from this body's landmarks (the eyes, the mouth, the jaw, the ribs, the hip bones) by the
// descriptions in anatomy texts; they are drawn, not segmented, and accurate to a centimetre or so.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a) => Math.hypot(a[0], a[1], a[2]);

function skinNormals(skin) {
  const P = skin.pos, N = new Float32Array(P.length);
  for (let t = 0; t < skin.idx.length; t += 3) { const a = skin.idx[t] * 3, b = skin.idx[t + 1] * 3, c = skin.idx[t + 2] * 3; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx; for (const k of [a, b, c]) { N[k] += fx; N[k + 1] += fy; N[k + 2] += fz; } }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return N;
}
// the slab under the skin where inside(point, normal) holds, from depth d0 to d1 (cm) below the surface
function shell(skin, N, inside, d0, d1) {
  const P = skin.pos, keep = [];
  for (let t = 0; t < skin.idx.length; t += 3) {
    const a = skin.idx[t], b = skin.idx[t + 1], c = skin.idx[t + 2];
    const m = [0, 1, 2].map((k) => (P[a * 3 + k] + P[b * 3 + k] + P[c * 3 + k]) / 3), n = [0, 1, 2].map((k) => (N[a * 3 + k] + N[b * 3 + k] + N[c * 3 + k]) / 3);
    if (inside(m, n)) keep.push(a, b, c);
  }
  if (keep.length < 30) return null;
  const map = new Map(), outer = [], inner = []; const vid = (v) => { if (!map.has(v)) { map.set(v, outer.length / 3); outer.push(P[v * 3] - N[v * 3] * d0, P[v * 3 + 1] - N[v * 3 + 1] * d0, P[v * 3 + 2] - N[v * 3 + 2] * d0); inner.push(P[v * 3] - N[v * 3] * d1, P[v * 3 + 1] - N[v * 3 + 1] * d1, P[v * 3 + 2] - N[v * 3 + 2] * d1); } return map.get(v); };
  const tri = []; for (let i = 0; i < keep.length; i++) tri.push(vid(keep[i]));
  const n = outer.length / 3, pos = new Float32Array(n * 6); pos.set(outer, 0); pos.set(inner, n * 3);
  const idx = [];
  for (let i = 0; i < tri.length; i += 3) { idx.push(tri[i], tri[i + 1], tri[i + 2]); idx.push(n + tri[i], n + tri[i + 2], n + tri[i + 1]); }
  // the edges: walls joining outer to inner along the patch's border
  const edges = new Map(); for (let i = 0; i < tri.length; i += 3) for (const [u, v] of [[tri[i], tri[i + 1]], [tri[i + 1], tri[i + 2]], [tri[i + 2], tri[i]]]) { const k = u < v ? u + ',' + v : v + ',' + u; edges.set(k, edges.has(k) ? null : [u, v]); }
  for (const e of edges.values()) if (e) { const [u, v] = e; idx.push(u, n + u, v, v, n + u, n + v); }
  // smooth the outline (it follows the skin's triangles, so it starts out stepped), and taper the slab to its edge
  const nb = new Map(); for (const e of edges.values()) if (e) { const [u, v] = e; if (!nb.has(u)) nb.set(u, []); if (!nb.has(v)) nb.set(v, []); nb.get(u).push(v); nb.get(v).push(u); }
  for (let it = 0; it < 8; it++) { const next = new Map(); for (const [v, ws] of nb) { const o = [0, 0, 0]; for (const w of ws) for (let k = 0; k < 3; k++) o[k] += pos[w * 3 + k] / ws.length; next.set(v, o); } for (const [v, o] of next) for (let k = 0; k < 3; k++) { pos[v * 3 + k] = pos[v * 3 + k] * 0.4 + o[k] * 0.6; } }
  for (const v of nb.keys()) for (let k = 0; k < 3; k++) pos[(n + v) * 3 + k] = pos[v * 3 + k] * 0.7 + pos[(n + v) * 3 + k] * 0.3;
  return { pos, idx: new Uint32Array(idx) };
}

export function missingMuscles(parts, log = console.log) {
  const skin = parts.find((p) => /^skin$/i.test(p.name)); if (!skin) return [];
  const N = skinNormals(skin), out = [];
  const pts = (re) => { const o = []; for (const p of parts.filter((q) => re.test(q.name))) for (let i = 0; i < p.pos.length; i += 3) o.push([p.pos[i], p.pos[i + 1], p.pos[i + 2]]); return o; };
  const mid = (re) => { const q = pts(re); if (!q.length) throw new Error('no ' + re); return q.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map((x) => x / q.length); };
  const best = (re, f) => { let b = null, s = -1e9; for (const p of pts(re)) { const v = f(p); if (v > s) { s = v; b = p; } } if (!b) throw new Error('no ' + re); return b; };
  const make = (id, name, side, inside, d0, d1, tissue = 'muscle', axis) => { const m = shell(skin, N, inside, d0, d1); if (!m) { log('muscle', name, 'found no skin'); return; } out.push({ id: 'IV-m-' + id + '-' + side, fma: '', name: (side === 'mid' ? '' : side[0].toUpperCase() + side.slice(1) + ' ') + name, layer: 'muscles', system: 'muscular', tissue, side, pos: m.pos, idx: m.idx, extra: { made: 1 } }); };
  const T = (label, fn) => { try { fn(); } catch (e) { log('muscle', label, 'not made:', e.message); } };
  for (const [S, sx] of [['right', -1], ['left', 1]]) {
    const side = S, own = (p) => sx * p[0] > 0.3;
    // ---- the trunk
    T('rectus abdominis', () => {
      const pub = best(/hip bone|pubis/i, (p) => -Math.abs(p[0] - sx * 2.6) * 2 + p[2] - p[1] * 0.2), c5 = best(new RegExp('^' + S + ' (fifth|sixth) costal cartilage$', 'i'), (p) => p[2] - Math.abs(p[0] - sx * 5) * 0.5);
      const y0 = pub[1] + 1.0, y1 = c5[1] + 1;
      make('rectus-abdominis', 'rectus abdominis', side, (m, n) => own(m) && n[2] > 0.45 && m[1] > y0 && m[1] < y1 && Math.abs(m[0]) > 0.55 && Math.abs(m[0]) < 2.8 + 4.2 * ((m[1] - y0) / (y1 - y0)), 1.0, 2.1);
    });
    T('latissimus dorsi', () => {
      const crest = best(new RegExp('^' + S + ' hip bone$', 'i'), (p) => p[1]), angle = best(new RegExp('^' + S + ' scapula$', 'i'), (p) => -p[1]);
      const lo = crest[1] - 1, hi = angle[1] + 3;
      make('latissimus-dorsi', 'latissimus dorsi', side, (m, n) => own(m) && n[2] < -0.15 && m[1] > lo && m[1] < hi + (Math.abs(m[0]) - 6) * 0.9 && Math.abs(m[0]) > 1.2 && Math.abs(m[0]) < 17 && !(m[1] > angle[1] && Math.abs(m[0]) < Math.abs(angle[0]) - 1), 0.9, 1.7);
    });
    // ---- the face and the jaw
    T('face ' + side, () => {
      const eye = mid(new RegExp(S + ' (vitreous body|lens|choroid)', 'i')), tip = best(/^tongue$/i, (p) => p[2]);
      const mouth = [0, tip[1] + 0.3, tip[2] + 1.6], corner = [sx * 2.4, mouth[1], mouth[2] - 0.6];
      const angleJ = best(/mandible/i, (p) => sx * p[0] * 0.6 - p[1] * 0.6 - p[2] * 0.4), ear = mid(/external ear/i);
      const zyg = [eye[0] + sx * 1.6, eye[1] - 2.0, eye[2] - 0.8];
      const ringEye = (m) => { const d = Math.hypot(m[0] - eye[0], (m[1] - eye[1]) * 0.9); return d; };
      make('orbicularis-oculi', 'orbicularis oculi', side, (m, n) => own(m) && n[2] > 0.1 && ringEye(m) > 1.25 && ringEye(m) < 2.9 && m[2] > eye[2] - 0.5, 0.15, 0.55);
      make('frontalis', 'occipitofrontalis (frontal belly)', side, (m, n) => own(m) && n[2] > 0.25 && m[1] > eye[1] + 2.4 && m[1] < eye[1] + 8.2 && Math.abs(m[0]) < Math.abs(eye[0]) + 3.2, 0.2, 0.6);
      make('zygomaticus-major', 'zygomaticus major', side, (m, n) => { if (!own(m) || n[2] < 0) return false; const ab = sub(corner, zyg), t = Math.max(0, Math.min(1, ((m[0] - zyg[0]) * ab[0] + (m[1] - zyg[1]) * ab[1] + (m[2] - zyg[2]) * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2))); return len(sub(m, [zyg[0] + ab[0] * t, zyg[1] + ab[1] * t, zyg[2] + ab[2] * t])) < 0.65; }, 0.35, 0.8);
      make('masseter', 'masseter', side, (m, n) => own(m) && Math.abs(n[0]) > 0.45 && m[1] < zyg[1] - 0.2 && m[1] > angleJ[1] + 0.6 && m[2] > ear[2] + 0.4 && m[2] < zyg[2] - 0.3, 0.45, 1.75);
      make('temporalis', 'temporalis', side, (m, n) => own(m) && Math.abs(n[0]) > 0.5 && m[1] > zyg[1] + 0.8 && m[1] < eye[1] + 6.5 && m[2] < eye[2] - 0.8 && m[2] > ear[2] - 2.5, 0.35, 1.2);
      if (S === 'right') make('orbicularis-oris', 'orbicularis oris', 'mid', (m, n) => n[2] > 0.3 && Math.hypot(m[0] / 1.15, (m[1] - mouth[1]) * 1.1) < 2.3 && Math.hypot(m[0], m[1] - mouth[1]) > 0.35, 0.2, 0.75);
    });
  }
  log('muscles made:', out.length);
  return out;
}

// Tubes and branching trees: airways, blood vessels, nerve fibres, the strands of a cell. A tube follows points with
// a radius at each; a tree grows from a trunk into branches that split again and again, thinner each time.
import * as THREE from 'three';

// joins geometries with the same attributes into one (position, normal, and colour or uv if all have them)
export function merge(list) {
  const out = new THREE.BufferGeometry();
  const has = (n) => list.every((g) => g.attributes[n]);
  const names = ['position', 'normal', 'color', 'uv'].filter(has);
  let total = 0; for (const g of list) total += g.attributes.position.count;
  for (const n of names) {
    const size = list[0].attributes[n].itemSize, arr = new Float32Array(total * size);
    let o = 0; for (const g of list) { arr.set(g.attributes[n].array, o * size); o += g.attributes.position.count; }
    out.setAttribute(n, new THREE.BufferAttribute(arr, size));
  }
  const idx = []; let base = 0;
  for (const g of list) {
    if (g.index) for (const i of g.index.array) idx.push(i + base);
    else for (let i = 0; i < g.attributes.position.count; i++) idx.push(i + base);
    base += g.attributes.position.count;
  }
  out.setIndex(total > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

// The middle line of a tube: a smooth curve through the points, its length, and its radius at a fraction u of the
// way along (by distance, as the points may be unevenly spaced). tube() uses it; so can anything that needs to know
// exactly where a tube's wall is.
export function centreLine(points) {
  const P = points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const curve = new THREE.CatmullRomCurve3(P, false, 'centripetal', 0.5);
  curve.arcLengthDivisions = Math.max(200, points.length * 60);
  const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + P[i].distanceTo(P[i - 1]));
  const radiusAt = (u) => { const d = u * cum[cum.length - 1]; let i = 0; while (i < cum.length - 2 && cum[i + 1] < d) i++; const f = Math.min(1, Math.max(0, (d - cum[i]) / Math.max(1e-9, cum[i + 1] - cum[i]))); return points[i][3] * (1 - f) + points[i + 1][3] * f; };
  return { curve, L: curve.getLength(), radiusAt };
}

// a tube along points [[x, y, z, radius], ...]; radial: sides; per: rings between two points; caps: close the ends;
// wobble(t, angle) may return a radius factor (ridges, bulges); inside: faces point inward (a tube to fly inside);
// capEnd (with inside): close the far end, seen from within (a dead end that hides the dark beyond it);
// scale(info): a detail scale per corner, kept as the attribute 'ivscale' (see tissue's scaled option);
// cut(x, y, z, info): a value per corner, kept as 'ivcut': the wall is not drawn where it is above zero (see tissue's
// cut option). Give it a signed distance (how far inside another tube a corner is) and two tubes that cross show
// only the outside of their union, exactly, with no seam.
// along (true, or a number added to it): the distance along the tube per corner, kept as 'ivs' (see tissue's pulses)
export function tube(points, { radial = 16, per = 6, caps = true, wobble = null, inside = false, color = null, capEnd = false, scale = null, cut = null, along = null } = {}) {
  const { curve, L, radiusAt } = centreLine(points);
  const n = (points.length - 1) * per + 1;
  const pos = [], nor = [], col = [], idx = [], sc = [], ct = [], al = [];
  const T = [], N = [], B = [];
  const cpts = curve.getSpacedPoints(n - 1);
  for (let i = 0; i < n; i++) T.push(curve.getTangentAt(i / (n - 1)).normalize());
  // frames carried along the tube without twisting
  let nrm = new THREE.Vector3(0, 1, 0); if (Math.abs(T[0].y) > 0.9) nrm.set(1, 0, 0);
  nrm = new THREE.Vector3().crossVectors(T[0], nrm).cross(T[0]).normalize().negate();
  for (let i = 0; i < n; i++) {
    if (i > 0) { const ax = new THREE.Vector3().crossVectors(T[i - 1], T[i]); const s = ax.length(); if (s > 1e-6) { ax.divideScalar(s); nrm.applyAxisAngle(ax, Math.asin(Math.min(1, s))); } }
    N.push(nrm.clone()); B.push(new THREE.Vector3().crossVectors(T[i], nrm).normalize());
  }
  // wobble(t, angle, info) and color(t, angle, colour, info) are told where they are: info.s the distance along,
  // info.r the radius there, info.dir the way out from the middle (in the world), info.p the middle
  const info = { s: 0, r: 0, dir: new THREE.Vector3(), p: new THREE.Vector3() };
  const c = new THREE.Color();
  const corner = (x, y, z) => { if (color) { col.push(c.r, c.g, c.b); } if (scale) sc.push(scale(info)); if (cut) ct.push(cut(x, y, z, info)); if (along !== null) al.push(info.s + (typeof along === 'number' ? along : 0)); };
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), r0 = radiusAt(t);
    info.s = t * L; info.r = r0; info.p.copy(cpts[i]);
    for (let k = 0; k <= radial; k++) {
      const a = (k / radial) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const dx = N[i].x * ca + B[i].x * sa, dy = N[i].y * ca + B[i].y * sa, dz = N[i].z * ca + B[i].z * sa;
      info.dir.set(dx, dy, dz);
      const r = r0 * (wobble ? wobble(t, a, info) : 1);
      const x = cpts[i].x + dx * r, y = cpts[i].y + dy * r, z = cpts[i].z + dz * r;
      pos.push(x, y, z);
      nor.push(inside ? -dx : dx, inside ? -dy : dy, inside ? -dz : dz);
      if (color) color(t, a, c, info);
      corner(x, y, z);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < radial; k++) {
    const a = i * (radial + 1) + k, b = a + radial + 1;
    if (inside) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  if (caps && !inside) for (const end of [0, n - 1]) {
    const centre = pos.length / 3, tn = end === 0 ? T[0].clone().negate() : T[n - 1], p = cpts[end];
    pos.push(p.x, p.y, p.z); nor.push(tn.x, tn.y, tn.z); if (color) color(end / (n - 1), 0, c, info); corner(p.x, p.y, p.z);
    for (let k = 0; k < radial; k++) { const a = end * (radial + 1) + k; if (end === 0) idx.push(centre, a + 1, a); else idx.push(centre, a, a + 1); }
  }
  if (capEnd && inside) {
    const end = n - 1, centre = pos.length / 3, tn = T[n - 1].clone().negate(), p = cpts[end];
    pos.push(p.x, p.y, p.z); nor.push(tn.x, tn.y, tn.z); if (color) color(1, 0, c, info); corner(p.x, p.y, p.z);
    for (let k = 0; k < radial; k++) { const a = end * (radial + 1) + k; idx.push(centre, a + 1, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (scale) g.setAttribute('ivscale', new THREE.Float32BufferAttribute(sc, 1));
  if (cut) g.setAttribute('ivcut', new THREE.Float32BufferAttribute(ct, 1));
  if (along !== null) g.setAttribute('ivs', new THREE.Float32BufferAttribute(al, 1));
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  return g;
}

// A branching tree. From origin, heading dir, a branch of the given length and radius bends a little as it grows,
// then splits into `split` children turned apart by `spread` radians, each `shrink` as long and `taper` as thick,
// to `depth` levels. Returns [{ pts: [[x, y, z, r]...], depth }...] (and calls leaf(end, dir, radius) at each tip).
export function branches(o) {
  const rng = o.rng, out = [];
  const grow = (origin, dir, length, radius, depth) => {
    const pts = [[origin.x, origin.y, origin.z, radius]];
    const p = origin.clone(), d = dir.clone().normalize();
    const steps = o.steps ?? 4, rEnd = radius * (o.taper ?? 0.72);
    for (let s = 1; s <= steps; s++) {
      d.x += (rng() - 0.5) * (o.wander ?? 0.25); d.y += (rng() - 0.5) * (o.wander ?? 0.25) + (o.gravity ?? 0); d.z += (rng() - 0.5) * (o.wander ?? 0.25); d.normalize();
      p.addScaledVector(d, length / steps);
      pts.push([p.x, p.y, p.z, radius + (rEnd - radius) * (s / steps)]);
    }
    out.push({ pts, depth });
    if (depth >= (o.depth ?? 4)) { if (o.leaf) o.leaf(p.clone(), d.clone(), rEnd); return; }
    const k = typeof o.split === 'function' ? o.split(depth) : (o.split ?? 2);
    // children turn apart about an axis across the branch, spun around it
    const side = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).cross(d).normalize();
    const spin = rng() * Math.PI * 2;
    for (let c = 0; c < k; c++) {
      const cd = d.clone().applyAxisAngle(side, (o.spread ?? 0.6) * (k === 1 ? 0 : (c / (k - 1) - 0.5) * 2) + (rng() - 0.5) * 0.15);
      cd.applyAxisAngle(d, spin + (c * Math.PI * 2) / Math.max(2, k) * 0.15);
      grow(p.clone(), cd, length * (o.shrink ?? 0.72) * (0.85 + 0.3 * rng()), rEnd * (o.childRadius ?? 0.95), depth + 1);
    }
  };
  grow(o.origin.clone(), o.dir.clone(), o.length, o.radius, 0);
  return out;
}

// a tree's branches as one geometry (with a ball at each joint so they meet smoothly)
export function treeGeometry(tree, { radial = 10, per = 4, color = null, minRadial = 5 } = {}) {
  const parts = [];
  for (const b of tree) {
    const rs = Math.max(minRadial, Math.round(radial * Math.min(1, b.pts[0][3] / tree[0].pts[0][3] + 0.35)));
    parts.push(tube(b.pts, { radial: rs, per, caps: false, color: color ? (t, a, c) => color(b, t, c) : null }));
    const e = b.pts[b.pts.length - 1], s = new THREE.SphereGeometry(e[3], rs, Math.max(4, rs >> 1)); s.translate(e[0], e[1], e[2]);
    s.deleteAttribute('uv');
    if (color) { const cc = new THREE.Color(); color(b, 1, cc); const n = s.attributes.position.count, arr = new Float32Array(n * 3); for (let i = 0; i < n; i++) arr.set([cc.r, cc.g, cc.b], i * 3); s.setAttribute('color', new THREE.BufferAttribute(arr, 3)); }
    parts.push(s);
  }
  return merge(parts);
}

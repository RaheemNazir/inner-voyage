// THE AIRWAY: a breath's way in. Down the windpipe past its rings of cartilage, to the fork at the carina, into the
// right lung down the bronchus intermedius and the lower lobe, the airways halving and halving, to a bronchiole
// barely a millimetre wide, where the portal opens onto the air sacs.
//
// Units are centimetres; +y is up (toward the head), +z the front of the body, +x the patient's left. Lit as a
// bronchoscopy is: by a light carried with the camera, so near walls shine wet and the depths fall away to dark.
//
// How it is made: the windpipe and each airway beyond the fork are tubes seen from inside. The fork itself (the end of
// the windpipe, the carina and the first stretch of both main bronchi) is carved as one shape from a distance
// function, so the walls meet in a true ridge. Where a side branch leaves an airway, the airway's wall is left out
// inside the branch's opening and the branch's wall is left out inside the airway, so every junction is a clean hole.
import * as THREE from 'three';
import { tube, branches, centreLine } from '../kit/tubes.js';
import { tissue } from '../kit/tissue.js';
import { motes } from '../kit/cells.js';
import { mesh as carve, smin } from '../kit/sdf.js';
import { smoothstep } from '../kit/core.js';
import { Route } from '../engine/route.js';

// ---- the airways: centre lines [x, y, z, radius]
const F = [0, 2.0, -0.06];   // the fork: where the windpipe's middle line ends
const A = {
  // the windpipe, down to a little above the fork (the fork is carved, below)
  trachea: [[0, 13, 0.35, 0.95], [0, 9, 0.25, 0.92], [0, 5, 0.05, 0.9], [0, 3.7, -0.02, 0.88]],
  // the way on into the right lung: one unbroken airway from the edge of the fork to a bronchiole (and a little past
  // the portal, closed, so nothing shows round its rim)
  right: [[-0.55, 0.85, -0.12, 0.7], [-1.05, -0.3, -0.25, 0.66], [-1.6, -1.5, -0.35, 0.6], [-1.95, -3.1, -0.3, 0.53], [-2.2, -4.6, -0.2, 0.49],
    [-2.5, -6.15, -0.6, 0.42], [-2.8, -7.55, -1.0, 0.38], [-3.4, -8.8, -1.4, 0.3], [-4.0, -10.0, -1.9, 0.26], [-4.6, -10.9, -2.3, 0.19],
    [-5.1, -11.7, -2.8, 0.155], [-5.5, -12.3, -3.2, 0.105], [-5.8, -12.8, -3.6, 0.085], [-6.0, -13.25, -3.95, 0.07], [-6.1, -13.5, -4.15, 0.066]],
  left: [[0.85, 1.15, -0.1, 0.6], [1.9, 0.35, -0.15, 0.56], [3.3, -0.45, -0.25, 0.52], [4.8, -1.4, -0.3, 0.47]],
  // the big side branches off the right (each starts on the middle line of the airway it leaves)
  rightUpper: [[-1.233, -0.7, -0.283, 0.44], [-2.3, 0.0, -0.3, 0.39], [-3.3, 0.9, -0.2, 0.34]],
  middle: [[-2.158, -4.35, -0.217, 0.34], [-2.55, -5.2, 1.35, 0.3], [-2.9, -5.9, 2.6, 0.26]],
  superiorSeg: [[-2.384, -5.55, -0.445, 0.29], [-2.6, -5.9, -2.2, 0.25], [-2.7, -6.1, -3.6, 0.22]],
};
const ROUTE_END = 13;   // the route ends at A.right[13]; the last point is only the closed end beyond the portal
const FORK_R0 = { right: 0.74, left: 0.64 };   // each main bronchus's radius where it leaves the fork
// which stretch of the right airway is which (indices into A.right)
const RIGHT_PARTS = [
  { part: 'right-main-bronchus', from: 0, to: 2 }, { part: 'bronchus-intermedius', from: 2, to: 4 }, { part: 'lower-lobe-bronchus', from: 4, to: 6 },
  { part: 'segmental-bronchus', from: 6, to: 10 }, { part: 'bronchiole', from: 10, to: 14 },
];
const NAMED = { rightUpper: 'right-upper-lobe-bronchus', middle: 'middle-lobe-bronchus', superiorSeg: 'segmental-bronchus' };

// ---- the wall: C-shaped rings of cartilage in front and at the sides, a flatter wall of muscle behind (the trachealis),
// both fading as the airways narrow; small airways have soft lengthwise folds instead
const LAM_T = 0.52, LAM_B = 0.42;                                   // ring spacing in the windpipe, in the bronchi
const ringOf = (phase) => Math.pow(0.5 + 0.5 * Math.cos(phase * Math.PI * 2), 3);
const amp = (r) => smoothstep(0.16, 0.5, r), backAmt = (r) => smoothstep(0.5, 0.66, r);
const backOf = (dz) => smoothstep(0.45, 0.85, -dz);                  // dz: the wall's way out from the middle, its z
const wallAt = (ring, back, r) => { const ba = backAmt(r) * back; return 1 - 0.1 * amp(r) * ring * (1 - ba) - 0.13 * ba; };
const C = { mucosa: new THREE.Color('#c96f6a'), ring: new THREE.Color('#f7dccf'), muscle: new THREE.Color('#a8404b'), small: new THREE.Color('#cf6e6c') };
function paint(c, ring, back, r, a = 0, s = 0) {
  const am = amp(r), ba = backAmt(r) * back;
  return c.copy(C.small).lerp(C.mucosa, am).lerp(C.ring, ring * (1 - ba) * am * 0.85 + (1 - am) * 0.12 * Math.abs(Math.sin(a * 3 + s * 2))).lerp(C.muscle, ba * 0.55);
}

// distance from a point to a chain of tapered capsules: the gap to the middle line (q), the radius there (r), the
// distance along the chain (s) and which way the point lies from the middle (its z part, dz)
function chain(pts) {
  const S = []; let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], L = Math.hypot(bx, by, bz);
    S.push([a[0], a[1], a[2], bx, by, bz, L * L, L, acc, a[3], b[3]]); acc += L;
  }
  const o = { q: 0, r: 0, s: 0, dz: 0, d: 0 };
  return (x, y, z) => {
    let best = Infinity;
    for (const g of S) {
      const px = x - g[0], py = y - g[1], pz = z - g[2];
      let h = (px * g[3] + py * g[4] + pz * g[5]) / g[6]; if (h < 0) h = 0; else if (h > 1) h = 1;
      const qx = px - g[3] * h, qy = py - g[4] * h, qz = pz - g[5] * h, q = Math.sqrt(qx * qx + qy * qy + qz * qz), r = g[9] + (g[10] - g[9]) * h;
      if (q - r < best) { best = q - r; o.q = q; o.r = r; o.s = g[8] + h * g[7]; o.dz = q > 1e-6 ? qz / q : 0; }
    }
    o.d = best; return o;
  };
}
const V = (p) => new THREE.Vector3(p[0], p[1], p[2]);
const curveOf = (pts) => new THREE.CatmullRomCurve3(pts.map(V), false, 'centripetal', 0.5);
const segDist = (p, a, b) => { const A0 = V(a), ab = V(b).sub(A0), t = Math.max(0, Math.min(1, p.clone().sub(A0).dot(ab) / ab.lengthSq())); return A0.addScaledVector(ab, t).distanceTo(p); };
export default {
  id: 'airway', title: 'The Airway', system: 'respiratory',
  async build(ctx) {
    const { rng } = ctx;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050102');
    scene.fog = new THREE.FogExp2('#0d0203', 0.085);
    const meshes = [];
    const wet = { color: '#ffffff', vertexColors: true, holes: true, side: THREE.FrontSide, roughness: 0.35, wet: 0.95, wetRoughness: 0.08, mottle: 0.2, mottleColor: '#a23c44', rim: 0.12, rimColor: '#ff6f61', sheen: 0.3, fibreDir: [0, 1, 0], vesselColor: '#7d0d1c' };
    const add = (geo, mat, part, extra = {}) => { const m = new THREE.Mesh(geo, mat); m.userData.part = part; Object.assign(m.userData, extra); scene.add(m); meshes.push(m); return m; };

    // ---- the fork, carved: the windpipe's last stretch and both main bronchi, blended into one hollow
    const FORK = { trachea: [[0, 5, 0.05, 0.9], [0, 3.7, -0.02, 0.88], [0, 2.7, -0.05, 0.86], [...F, 0.84]], right: [[...F, FORK_R0.right], A.right[0], A.right[1]], left: [[...F, FORK_R0.left], A.left[0], A.left[1]] };
    const tr = chain(FORK.trachea), rr = chain(FORK.right), lr = chain(FORK.left);
    const sR0 = V(F).distanceTo(V(A.right[0])), sL0 = V(F).distanceTo(V(A.left[0]));
    const lumen = (x, y, z) => {
      const t = tr(x, y, z), dt = t.q - t.r * wallAt(ringOf((13 - y) / LAM_T), backOf(t.dz), t.r);
      const r = rr(x, y, z), dr = r.q - r.r * wallAt(ringOf((r.s - sR0) / LAM_B), backOf(r.dz), r.r);
      const l = lr(x, y, z), dl = l.q - l.r * wallAt(ringOf((l.s - sL0) / LAM_B), backOf(l.dz), l.r);
      return smin(dt, smin(dr, dl, 0.06), 0.3);   // a wide funnel from the windpipe, a sharp keel between the bronchi
    };
    const cT = new THREE.Color(), cR = new THREE.Color(), cL = new THREE.Color();
    const forkColor = (x, y, z, c) => {
      const t = tr(x, y, z), dt = t.d; paint(cT, ringOf((13 - y) / LAM_T), backOf(t.dz), t.r);
      const r = rr(x, y, z), dr = r.d; paint(cR, ringOf((r.s - sR0) / LAM_B), backOf(r.dz), r.r);
      const l = lr(x, y, z), dl = l.d; paint(cL, ringOf((l.s - sL0) / LAM_B), backOf(l.dz), l.r);
      const m = Math.min(dt, dr, dl), wt = Math.exp(-(dt - m) * 14), wr = Math.exp(-(dr - m) * 14), wl = Math.exp(-(dl - m) * 14), W = wt + wr + wl;
      c.setRGB((cT.r * wt + cR.r * wr + cL.r * wl) / W, (cT.g * wt + cR.g * wr + cL.g * wl) / W, (cT.b * wt + cR.b * wr + cL.b * wl) / W);
      // the keel of the carina is cartilage too: paler, where the two bronchi meet
      c.lerp(C.ring, 0.4 * Math.exp(-Math.abs(dr - dl) * 22) * smoothstep(F[1] - 0.3, F[1] - 0.8, y));
    };
    const h = ctx.mobile ? 0.034 : 0.025, lo = [-1.32, 0.32, -1.08], hi = [1.45, 4.0, 0.98];
    const forkGeo = await carve((x, y, z) => -lumen(x, y, z), lo, hi, Math.ceil((hi[1] - lo[1]) / h), { color: forkColor, yieldFn: ctx.yield });
    // the carved shape stops square where the tubes take over (the tubes' own ends are square to their way)
    const cTr = curveOf(A.trachea), cRi = curveOf(A.right), cLe = curveOf(A.left);
    const upT = cTr.getTangentAt(1).negate(), dirR = cRi.getTangentAt(0), dirL = cLe.getTangentAt(0);
    const forkMat = tissue({ ...wet, bump: 0.45, bumpScale: 16, fibres: 0.08, vessels: 0.6 });
    forkMat.userData.setHoles([
      { a: A.trachea[3], b: V(A.trachea[3]).addScaledVector(upT, 3).toArray(), ra: 1.3, flatA: true },
      { a: A.right[0], b: V(A.right[0]).addScaledVector(dirR, 3).toArray(), ra: 1.1, flatA: true },
      { a: A.left[0], b: V(A.left[0]).addScaledVector(dirL, 3).toArray(), ra: 1.0, flatA: true },
    ]);
    // the top of the keel: down the line between the two bronchi until it meets the wall
    const bis = V(A.right[0]).sub(V(F)).normalize().add(V(A.left[0]).sub(V(F)).normalize()).normalize();
    let apexT = 0.3; while (apexT < 3 && lumen(F[0] + bis.x * apexT, F[1] + bis.y * apexT, F[2] + bis.z * apexT) < 0) apexT += 0.01;
    const apex = V(F).addScaledVector(bis, apexT);
    add(forkGeo, forkMat, 'carina', {
      partAt: (p) => {
        const dt = tr(p.x, p.y, p.z).d, dr = rr(p.x, p.y, p.z).d, dl = lr(p.x, p.y, p.z).d;
        if (p.y < F[1] - 0.25 && Math.abs(dr - dl) < 0.12) return 'carina';
        if (dt <= Math.min(dr, dl) + 0.05 && p.y > F[1] - 0.2) return p.z < -0.6 ? 'trachealis' : 'trachea';
        return dr < dl ? 'right-main-bronchus' : 'left-main-bronchus';
      },
      regions: {
        carina: { a: apex.toArray(), b: apex.clone().addScaledVector(bis, 0.5).toArray(), r: 0.32 },
        trachea: { a: [0, 4.2, -0.03], b: [0, 2.2, -0.06], r: 1.0 },
        'right-main-bronchus': { a: V(F).addScaledVector(dirR, 0.45).toArray(), b: A.right[0], r: 0.85 },
        'left-main-bronchus': { a: V(F).addScaledVector(dirL, 0.45).toArray(), b: A.left[0], r: 0.75 },
      },
    });
    await ctx.yield();

    // ---- the tubes' middle lines. The windpipe and both main bronchi run a few millimetres on into the carved fork:
    // the two overlap, so no crack can open where they meet (short, so the overlap stays clear of the carina's keel)
    const EXT = 0.12;
    const into = (pts, r0) => { const S = V(pts[0]), u = S.clone().sub(V(F)), len = u.length(); u.normalize(); const p = S.clone().addScaledVector(u, -EXT); return [[p.x, p.y, p.z, pts[0][3] + (r0 - pts[0][3]) * EXT / len], ...pts]; };
    const TP = { trachea: [...A.trachea, [0, 3.45, -0.03, 0.875]], right: into(A.right, FORK_R0.right), left: into(A.left, FORK_R0.left) };
    const lines = {};
    const lineOf = (name, pts) => { const cl = centreLine(pts); cl.N = Math.max(60, Math.ceil(cl.L / 0.02)); cl.samples = cl.curve.getSpacedPoints(cl.N); lines[name] = cl; return cl; };
    lineOf('right', TP.right); lineOf('left', TP.left);
    // the nearest place on a middle line (within a window of its samples): the distance, and the fraction along
    const nearestOn = (cl, x, y, z, i0 = 0, i1 = cl.N) => {
      let best = Infinity, bu = 0; const S = cl.samples;
      for (let i = Math.max(0, i0); i < Math.min(cl.N, i1); i++) {
        const a = S[i], b = S[i + 1], bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, px = x - a.x, py = y - a.y, pz = z - a.z;
        let h = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz); h = h < 0 ? 0 : h > 1 ? 1 : h;
        const qx = px - bx * h, qy = py - by * h, qz = pz - bz * h, d = qx * qx + qy * qy + qz * qz;
        if (d < best) { best = d; bu = (i + h) / cl.N; }
      }
      return { d: Math.sqrt(best), u: bu };
    };

    // ---- the side branches. Each leaves its parent from the parent's middle line and runs straight, as a plain
    // cylinder, until it is clear of the parent's wall; the parent's wall is calm round the opening (no rings or folds).
    // So where the two meet both are simple shapes, and each wall is left out exactly where it is inside the other.
    const kids = { right: [], left: [], rightUpper: [], middle: [], superiorSeg: [] };
    const sides = [];
    const leave = (parentName, P0, d, rb) => {
      const cl = lines[parentName], near = nearestOn(cl, P0.x, P0.y, P0.z);
      const P = cl.curve.getPointAt(near.u), T = cl.curve.getTangentAt(near.u), rp = cl.radiusAt(near.u);
      const cos = Math.abs(d.dot(T)), sin = Math.sqrt(Math.max(0, 1 - cos * cos));
      const len = (rp + rb * cos) / Math.max(0.35, sin) + 0.12, Q = P.clone().addScaledVector(d, len);
      const w = Math.ceil(((len + 2 * rb + 0.3) / cl.L) * cl.N) + 4, ic = Math.round(near.u * cl.N);
      const kid = { P, Q, d, len, r: rb, rp, u: near.u, parent: parentName, i0: ic - w, i1: ic + w };
      kids[parentName].push(kid);
      return kid;
    };
    for (const nm of ['rightUpper', 'middle', 'superiorSeg']) {
      const P0 = V(A[nm][0]), d = V(A[nm][1]).sub(P0).normalize(), rb = A[nm][0][3];
      const k = leave('right', P0, d, rb), Q2 = k.Q.clone().addScaledVector(d, 0.1);
      const pts = [[k.P.x, k.P.y, k.P.z, rb], [k.Q.x, k.Q.y, k.Q.z, rb], [Q2.x, Q2.y, Q2.z, rb * 0.995], A[nm][1], A[nm][2]];
      lineOf(nm, pts);
      sides.push({ name: nm, pts, kid: k, part: NAMED[nm], radial: 32, per: 14 });
    }
    // smaller branches budding off all along, each a short airway that turns away into the dark
    const bud = (parentName, u) => {
      const cl = lines[parentName], P0 = cl.curve.getPointAt(u), T = cl.curve.getTangentAt(u), rp = cl.radiusAt(u);
      const out = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).cross(T).normalize();
      const d = T.clone().multiplyScalar(0.55).add(out).normalize(), rb = rp * rng.range(0.55, 0.7);
      if (kids[parentName].some((k) => Math.abs(k.u - u) * cl.L < (k.r + rb) * 1.7)) return;
      const k = leave(parentName, P0, d, rb), Q2 = k.Q.clone().addScaledVector(d, 0.1);
      const tree = branches({ rng, origin: Q2, dir: d, length: rb * rng.range(4.5, 6.5), radius: rb * 0.995, depth: 0, steps: 3, wander: 0.12, taper: 0.75 });
      sides.push({ pts: [[k.P.x, k.P.y, k.P.z, rb], [k.Q.x, k.Q.y, k.Q.z, rb], ...tree[0].pts], kid: k, part: rp > 0.3 ? 'segmental-bronchus' : 'bronchiole', radial: 18, per: 6 });
    };
    { const cl = lines.right; for (let s = 3.0; s < cl.L - 1.4; s += rng.range(0.9, 1.4)) bud('right', s / cl.L); }
    { const cl = lines.left; for (let s = 1.0; s < cl.L - 0.8; s += rng.range(1.1, 1.6)) bud('left', s / cl.L); }
    for (const nm of ['rightUpper', 'middle', 'superiorSeg']) {
      const cl = lines[nm], own = sides.find((x) => x.name === nm).kid;
      for (let s = own.len + 0.45; s < cl.L - 0.4; s += rng.range(0.7, 1.0)) if (rng.chance(0.8)) bud(nm, s / cl.L);
    }

    // near an opening a wall is calm (how near, 0..1); how far inside a branch leaving it a corner is (above 0: inside);
    // how far inside its parent a corner of a branch is
    const calmNear = (list, x, y, z) => {
      let calm = 0;
      for (const k of list) {
        const px = x - k.P.x, py = y - k.P.y, pz = z - k.P.z, h = px * k.d.x + py * k.d.y + pz * k.d.z;
        if (h < -0.15 || h > k.len + 0.15) continue;
        const qx = px - k.d.x * h, qy = py - k.d.y * h, qz = pz - k.d.z * h;
        calm = Math.max(calm, smoothstep(k.r * 1.35 + 0.08, k.r + 0.03, Math.sqrt(qx * qx + qy * qy + qz * qz)));
      }
      return calm;
    };
    const inKids = (list, x, y, z) => {
      let v = -1;
      for (const k of list) {
        const px = x - k.P.x, py = y - k.P.y, pz = z - k.P.z, h = px * k.d.x + py * k.d.y + pz * k.d.z;
        if (h < 0 || h > k.len) continue;
        const qx = px - k.d.x * h, qy = py - k.d.y * h, qz = pz - k.d.z * h;
        v = Math.max(v, (k.r - 0.002) - Math.sqrt(qx * qx + qy * qy + qz * qz));
      }
      return v;
    };
    const inParent = (k, x, y, z) => { const cl = lines[k.parent], n = nearestOn(cl, x, y, z, k.i0, k.i1); return (cl.radiusAt(n.u) - 0.002) - n.d; };
    // the rim of each opening is paler (the spur of cartilage at an orifice)
    const rimOf = (list, x, y, z) => {
      let best = 0;
      for (const k of list) {
        const px = x - k.P.x, py = y - k.P.y, pz = z - k.P.z, h = px * k.d.x + py * k.d.y + pz * k.d.z;
        if (h < 0 || h > k.len) continue;
        const qx = px - k.d.x * h, qy = py - k.d.y * h, qz = pz - k.d.z * h, e = Math.sqrt(qx * qx + qy * qy + qz * qz) - k.r;
        best = Math.max(best, Math.exp(-Math.pow(e / (0.16 * k.r + 0.015), 2)));
      }
      return best;
    };

    // ---- the tubes
    const smallWall = (a, I) => (1 - amp(I.r)) * 0.06 * Math.pow(Math.abs(Math.sin(a * 6 + I.s * 2.2)), 3);
    const fine = (I) => Math.min(3.2, Math.max(1, 0.5 / I.r));
    // the windpipe: its rings go by height, so they line up with the carved fork below
    const trachea = tube(TP.trachea, {
      radial: Math.round(64 * ctx.detail), per: 40, inside: true, caps: false,
      wobble: (t, a, I) => wallAt(ringOf((13 - I.p.y) / LAM_T), backOf(I.dir.z), I.r),
      color: (t, a, c, I) => paint(c, ringOf((13 - I.p.y) / LAM_T), backOf(I.dir.z), I.r),
    });
    add(trachea, tissue({ ...wet, bump: 0.45, bumpScale: 16, fibres: 0.08, vessels: 0.6, holes: false }), 'trachea', {
      partAt: (p) => (p.z < 0.35 - (13 - p.y) * 0.04 - 0.55 ? 'trachealis' : ringOf((13 - p.y) / LAM_T) > 0.5 ? 'tracheal-cartilage' : 'trachea'),
    });
    await ctx.yield();
    // the bronchi: rings by distance from the fork's edge, so they too line up with it
    const bronchus = (pts, o) => {
      const list = o.kids || [], self = o.self || null;
      const wallPos = (I) => [I.p.x + I.dir.x * I.r, I.p.y + I.dir.y * I.r, I.p.z + I.dir.z * I.r];
      return tube(pts, {
        radial: Math.round(o.radial * ctx.detail), per: o.per, inside: true, caps: false, capEnd: true,
        wobble: (t, a, I) => {
          let f = wallAt(ringOf((I.s - (o.s0 || 0)) / LAM_B), backOf(I.dir.z), I.r) - smallWall(a, I);
          if (self) f = 1 + (f - 1) * smoothstep(self.len + 0.03, self.len + 0.33, I.s);   // a plain cylinder where it leaves its parent
          if (list.length) { const [x, y, z] = wallPos(I); f = 1 + (f - 1) * (1 - calmNear(list, x, y, z)); }
          return f;
        },
        color: (t, a, c, I) => {
          paint(c, ringOf((I.s - (o.s0 || 0)) / LAM_B), backOf(I.dir.z), I.r, a, I.s);
          if (list.length) { const [x, y, z] = wallPos(I); c.lerp(C.ring, 0.45 * rimOf(list, x, y, z)); }
          // a branch darkens as it goes in, as a real orifice does: the light does not reach far round into it
          if (self) c.multiplyScalar(1 - 0.72 * smoothstep(self.rp * 0.9, self.rp + self.r * 1.6, I.s));
        },
        scale: fine,
        cut: list.length || self ? (x, y, z) => Math.max(list.length ? inKids(list, x, y, z) : -1, self ? inParent(self, x, y, z) : -1) : null,
      });
    };
    const airMat = (cut) => tissue({ ...wet, holes: false, bump: 0.42, bumpScale: 16, fibres: 0.15, vessels: 0.6, scaled: true, cut });
    const regions = {}; for (const R of RIGHT_PARTS) regions[R.part] = { a: A.right[R.from], b: A.right[R.to], r: A.right[R.from][3] * 1.4 };
    add(bronchus(TP.right, { radial: 48, per: 18, s0: EXT, kids: kids.right }), airMat(kids.right.length > 0), 'right-main-bronchus', {
      regions,
      partAt: (p) => { let best = Infinity, part = 'right-main-bronchus'; for (const R of RIGHT_PARTS) for (let i = R.from; i < R.to; i++) { const d = segDist(p, A.right[i], A.right[i + 1]); if (d < best) { best = d; part = R.part; } } return part; },
    });
    add(bronchus(TP.left, { radial: 48, per: 20, s0: EXT, kids: kids.left }), airMat(kids.left.length > 0), 'left-main-bronchus');
    await ctx.yield();
    for (const s of sides) add(bronchus(s.pts, { radial: s.radial, per: s.per, kids: s.name ? kids[s.name] : null, self: s.kid }), airMat(true), s.part);
    await ctx.yield();

    // ---- the route: down the middle of the windpipe, round into the right main bronchus, and on down
    const rpts = [[0, 12.2, 0.3, 0.95], [0, 9, 0.25, 0.92], [0, 5, 0.05, 0.9], [0, 3.7, -0.02, 0.88], [0, 2.55, -0.05, 0.86], [-0.215, 1.55, -0.085, 0.75], ...A.right.slice(0, ROUTE_END + 1)];
    const route = rpts.map((p) => [p[0], p[1], p[2]]);
    // how wide the airway is along the way, so the flight slows as it narrows
    const cum = [0]; for (let i = 1; i < rpts.length; i++) cum.push(cum[i - 1] + V(rpts[i]).distanceTo(V(rpts[i - 1])));
    const radiusAlong = (u) => { const d = u * cum[cum.length - 1]; let i = 0; while (i < cum.length - 2 && cum[i + 1] < d) i++; const f = Math.min(1, Math.max(0, (d - cum[i]) / (cum[i + 1] - cum[i]))); return rpts[i][3] + (rpts[i + 1][3] - rpts[i][3]) * f; };

    // ---- light: the bronchoscope's own lamp, a faint fill, and the glow of the air sacs ahead
    const lamp = new THREE.PointLight('#fff1e6', 2.6, 9, 1.6); scene.add(lamp);
    const fill = new THREE.HemisphereLight('#ffb3a6', '#2a0506', 0.08); scene.add(fill);
    const end = route[route.length - 1];
    // (the portal's own glow lights the way at the end)
    const air = motes({ count: 220, box: 4, color: '#ffe4d8', size: 0.0045, rng: rng.fork('motes'), drift: [0, -0.12, 0], intensity: 1.4 });
    scene.add(air.object);

    // ---- what is named on the way: each label shows a little before the flight reaches it
    const R0 = new Route(route);
    const stop = (part, anchor, lead, look, r) => ({ part, anchor: V(anchor), at: Math.max(0.02, (R0.nearest(V(anchor)).dist - lead) / R0.length), look, r });
    const stops = [
      stop('trachea', [0.35, 10.6, 1.0], 1.6, 0.25, 0.6),
      stop('tracheal-cartilage', [0.55, 7.8, 0.8], 1.4, 0.35, 0.55),
      stop('trachealis', [0, 5.4, -0.72], 1.4, 0.3, 0.55),
      stop('carina', apex.toArray(), 2.2, 0.55, 0.55),
      stop('left-main-bronchus', [1.45, 0.75, -0.13], 0.9, 0.3, 0.45),
      stop('right-main-bronchus', [-1.0, -0.1, 0.34], 1.0, 0.15, 0.45),
      stop('right-upper-lobe-bronchus', [-1.9, -0.27, -0.29], 0.9, 0.4, 0.3),
      stop('bronchus-intermedius', [-1.75, -2.6, 0.15], 0.9, 0.15, 0.35),
      stop('middle-lobe-bronchus', [-2.36, -4.79, 0.6], 0.9, 0.4, 0.25),
      stop('lower-lobe-bronchus', [-2.45, -6.1, -0.2], 0.8, 0.15, 0.3),
      stop('segmental-bronchus', [-3.5, -8.95, -1.1], 0.7, 0.2, 0.2),
      stop('bronchiole', [-5.5, -12.25, -3.05], 0.45, 0.2, 0.08),
    ];
    return {
      scene, route, duration: 78, stops,
      camera: { fov: 72, near: 0.008, far: 40, ahead: 0.9, sway: 0.5, bank: 0.25 },
      portal: { radius: 0.055, color: '#ffd9d0', glow: 0.45 },
      look: { exposure: 1.15, bloom: 0.55, threshold: 0.8, saturation: 1.08, contrast: 1.08, tint: '#ffece6', shadows: '#2a0408', vignette: 0.55, grain: 0.035, fringe: 0.003 },
      // slower where the airway is narrow (the flight keeps the same feel at every size)
      pace: (u) => Math.max(0.35, Math.min(1.8, radiusAlong(u) / 0.45)),
      update(dt, t, camera, u) {
        // the lamp and the haze go with the width of the airway, so a bronchiole looks as deep as the windpipe
        const r = radiusAlong(u ?? 0);
        lamp.intensity = 2.6 * Math.pow(r / 0.9, 1.6); lamp.distance = 9 * (r / 0.9) + 0.4;
        lamp.position.copy(camera.position);
        air.update(dt, t, camera);
        // the dust in the air keeps its size relative to the airway (or it would look like snow in a bronchiole)
        { const k = Math.max(0.1, r / 0.9), U = air.object.material.uniforms; U.uSize.value = 0.0045 * k; U.uBox.value = 4 * k; }
        // the airway breathes: the haze thins and thickens slowly
        scene.fog.density = (0.11 + 0.02 * Math.sin(t * 0.9)) * Math.pow(0.9 / r, 0.85);
        for (const m of meshes) m.material.userData.uniforms.uTime.value = t;
      },
      dispose() { air.object.material.uniforms.uTex.value.dispose(); },
    };
  },
};

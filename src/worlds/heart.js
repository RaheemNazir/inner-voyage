// THE HEART: the left heart, beating. In from the lungs along a pulmonary vein into the left atrium, down through the
// mitral valve (its two leaflets and their chordae, held by the papillary muscles), round the deep of the left
// ventricle, up through the outflow to the aortic valve, past the openings of the coronary arteries in the aortic
// sinuses, along the aorta to its arch, and up the left common carotid artery, toward the brain.
//
// Units are centimetres; +y up (toward the head), +z the front of the body, +x the patient's left. The blood is shown
// clear, as if you could see through it, with a faint drift of specks that pulse with each beat.
// How it is made: the whole hollow (veins, atrium, ventricle, outflow, aortic root with its three sinuses, the aorta
// and its branches) is one distance function carved into one surface; each corner of it carries how it moves when the
// ventricle squeezes and when the atrium squeezes, and the shader moves it. The valve leaflets are sheets drawn
// between their open and closed shapes each frame; the chordae are thin cords stretched from muscle to leaflet.
import * as THREE from 'three';
import { mesh as carve, smin, tubeAlong, ellipsoid } from '../kit/sdf.js';
import { tissue, softDot } from '../kit/tissue.js';
import { smoothstep, clamp } from '../kit/core.js';
import { Route } from '../engine/route.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const arr = (v, r) => [v.x, v.y, v.z, r];
const smax = (a, b, k) => -smin(-a, -b, k);

// ---- the left heart's layout
const M = v3(0.6, -0.6, -1.4);        // the middle of the mitral valve
const APEX = v3(2.6, -4.8, 2.2);      // the tip of the left ventricle
const AV = v3(-0.3, 0.3, 0.3);        // the middle of the aortic valve
const LA_C = v3(0.3, 0.7, -2.8), LA_R = [2.1, 1.5, 1.6];
const ax = APEX.clone().sub(M).normalize(), H = APEX.distanceTo(M);
const e1 = AV.clone().sub(M); e1.addScaledVector(ax, -e1.dot(ax)).normalize();   // toward the outflow and septum
const e2 = new THREE.Vector3().crossVectors(ax, e1).normalize();                  // across (-e2: the lateral side)
const PV = {   // the four pulmonary veins, from the lungs into the back of the atrium
  rs: [[-4.4, 1.8, -3.1, 0.62], [-2.9, 1.45, -2.95, 0.6], [-1.4, 1.1, -2.8, 0.6]],
  ri: [[-4.4, -0.3, -3.3, 0.6], [-2.9, -0.05, -3.1, 0.58], [-1.4, 0.25, -2.85, 0.58]],
  ls: [[4.6, 1.8, -3.1, 0.6], [3.3, 1.5, -2.95, 0.58], [1.9, 1.1, -2.8, 0.58]],
  li: [[4.6, -0.2, -3.3, 0.58], [3.3, 0.05, -3.1, 0.56], [1.9, 0.3, -2.85, 0.56]],
};
const LAA = [[1.5, 1.6, -1.9, 0.55], [2.5, 2.05, -1.0, 0.48], [2.9, 1.5, -0.2, 0.34]];
const AORTA = [[-0.3, 0.3, 0.3, 1.18], [-0.5, 1.6, 0.6, 1.3], [-0.5, 3.5, 0.9, 1.3], [-0.15, 5.2, 0.45, 1.25], [0.8, 6.0, -1.0, 1.2], [1.9, 5.6, -2.9, 1.15], [2.5, 4.0, -4.6, 1.1], [2.6, 1.5, -5.2, 1.05], [2.6, -2.5, -5.2, 1.0]];
const BRANCH = {
  brachiocephalic: [[-0.1, 5.6, 0.2, 0.62], [-0.7, 7.0, 0.6, 0.56], [-1.2, 8.8, 0.8, 0.5]],
  carotid: [[0.65, 6.1, -0.75, 0.42], [0.72, 7.2, -0.7, 0.42], [0.85, 8.6, -0.6, 0.39], [0.92, 10.2, -0.5, 0.37]],
  subclavian: [[1.6, 5.9, -2.1, 0.52], [2.4, 7.4, -2.4, 0.46], [3.2, 8.8, -2.4, 0.43]],
};
// the left ventricle's radius at depth h below the valve (wide at its base, narrowing to the apex)
const lvR = (h) => (h < 2.2 ? 1.42 + 0.68 * smoothstep(0, 2.2, h) : 2.1 * Math.sqrt(Math.max(0, 1 - ((h - 2.2) / (H - 2.2 + 0.15)) ** 2)));
const lvFrame = (x, y, z) => { const px = x - M.x, py = y - M.y, pz = z - M.z, h = px * ax.x + py * ax.y + pz * ax.z; const qx = px - ax.x * h, qy = py - ax.y * h, qz = pz - ax.z * h; return { h, q: Math.sqrt(qx * qx + qy * qy + qz * qz), qx, qy, qz }; };
// the aortic root: its axis, and the three sinuses (right, left, non-coronary) behind the three cusps
const rootB = v3(-0.5, 1.6, 0.6).sub(AV).normalize();
const rootU = e1.clone().addScaledVector(rootB, -e1.dot(rootB)).normalize(), rootW = new THREE.Vector3().crossVectors(rootB, rootU).normalize();
const cuspDir = (i) => { const th = (i / 3) * Math.PI * 2 + 0.35; return rootU.clone().multiplyScalar(Math.cos(th)).addScaledVector(rootW, Math.sin(th)); };
const SINUS = [0, 1, 2].map((i) => AV.clone().addScaledVector(rootB, 0.5).addScaledVector(cuspDir(i), 0.62));
// the coronary arteries leave the right and left sinuses
const ostium = (i, out) => { const d = cuspDir(i), a = SINUS[i].clone().addScaledVector(d, 0.45), b = a.clone().addScaledVector(d, 0.9).addScaledVector(out, 0.6); return [arr(a, 0.2), arr(b, 0.17), arr(b.clone().addScaledVector(out, 0.8).addScaledVector(d, 0.3), 0.15)]; };
// papillary muscles: from the ventricle's wall toward the valve
const pmDir = (s) => e1.clone().multiplyScalar(-0.45).addScaledVector(e2, 0.89 * s).normalize();
const PM = [-1, 1].map((s) => { const d = pmDir(s); return { base: M.clone().addScaledVector(ax, 3.5).addScaledVector(d, 1.95), tip: M.clone().addScaledVector(ax, 1.75).addScaledVector(d, 1.0), side: s }; });

export default {
  id: 'heart', title: 'The Heart', system: 'cardiovascular',
  async build(ctx) {
    const { rng, noise } = ctx;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c0103');
    scene.fog = new THREE.FogExp2('#1c0306', 0.14);

    // ---- the hollow, as a distance (negative in the blood)
    const pv = Object.values(PV).map(tubeAlong), laa = tubeAlong(LAA), aorta = tubeAlong(AORTA), br = Object.values(BRANCH).map(tubeAlong);
    const cor = [ostium(0, rootB), ostium(1, rootB.clone().negate().add(e2))].map(tubeAlong);
    const la = ellipsoid(LA_C.x, LA_C.y, LA_C.z, ...LA_R);
    const orifice = tubeAlong([arr(M.clone().addScaledVector(ax, -0.7), 1.3), arr(M.clone().addScaledVector(ax, 0.35), 1.3)]);
    const O1 = M.clone().addScaledVector(ax, 1.6).addScaledVector(e1, 0.85);
    const lvot = tubeAlong([arr(O1, 0.98), arr(AV.clone().addScaledVector(rootB, -0.2), 1.0)]);
    const sinusR = 0.72;
    const pmCaps = PM.map((p) => tubeAlong([arr(p.base, 0.45), arr(p.tip, 0.27)]));
    const lvD = (x, y, z) => {
      const f = lvFrame(x, y, z);
      if (f.h < 0) return Math.hypot(Math.max(0, f.q - 1.42), f.h);
      if (f.h > H) return Math.hypot(f.q, f.h - H) + 0.0;
      return f.q - lvR(f.h);
    };
    // ridges and columns of muscle on the ventricle's lower walls
    const trab = (x, y, z, d) => {
      if (d < -0.35 || d > 0.6) return 0;
      const f = lvFrame(x, y, z), w = smoothstep(1.4, 3.2, f.h);
      if (w <= 0) return 0;
      const r = noise.ridged(x * 1.6, y * 1.6 + f.h * 0.6, z * 1.6, 3);
      return w * (0.2 * r * r - 0.06);
    };
    const groups = (x, y, z) => {
      let laG = la(x, y, z); for (const p of pv) laG = smin(laG, p(x, y, z), 0.5); laG = smin(laG, laa(x, y, z), 0.45);
      let lv = lvD(x, y, z); lv += trab(x, y, z, lv);
      for (const p of pmCaps) lv = smax(lv, -p(x, y, z), 0.3);
      let ao = aorta(x, y, z); for (const s of SINUS) ao = smin(ao, Math.hypot(x - s.x, y - s.y, z - s.z) - sinusR, 0.3);
      for (const b of br) ao = smin(ao, b(x, y, z), 0.3);
      for (const c of cor) ao = smin(ao, c(x, y, z), 0.12);
      return { laG, lv, ao };
    };
    const blood = (x, y, z) => {
      const g = groups(x, y, z);
      let d = smin(g.laG, orifice(x, y, z), 0.35);
      d = smin(d, g.lv, 0.35);
      d = smin(d, smin(lvot(x, y, z), g.ao, 0.4), 0.55);
      return d;
    };
    // colour: deep red muscle, the atrium a little paler; the aorta's lining cream-pink; the ventricle's ridges darker
    const cLV = new THREE.Color('#7c1c27'), cLA = new THREE.Color('#a3404a'), cAo = new THREE.Color('#dcb0a4'), cPM = new THREE.Color('#6a1420');
    const color = (x, y, z, c) => {
      const g = groups(x, y, z), m = Math.min(g.laG, g.lv, g.ao);
      const wa = Math.exp(-(g.laG - m) * 6), wv = Math.exp(-(g.lv - m) * 6), wo = Math.exp(-(g.ao - m) * 6), W = wa + wv + wo;
      c.setRGB((cLA.r * wa + cLV.r * wv + cAo.r * wo) / W, (cLA.g * wa + cLV.g * wv + cAo.g * wo) / W, (cLA.b * wa + cLV.b * wv + cAo.b * wo) / W);
      for (const p of pmCaps) { const d = p(x, y, z); if (d < 0.25) c.lerp(cPM, smoothstep(0.25, 0.0, d) * 0.6); }
    };
    const h = ctx.mobile ? 0.14 : 0.1, lo = [-4.8, -6.0, -6.8], hi = [5.0, 10.8, 3.8];
    const geo = await carve((x, y, z) => -blood(x, y, z), lo, hi, Math.ceil((hi[1] - lo[1]) / h), { color, yieldFn: ctx.yield });

    // ---- how each corner moves: the ventricle squeezes in and its base drops toward the apex; the atrium fills
    // (and later squeezes); the aorta swells as blood is thrown into it
    const P = geo.attributes.position, n = P.count, bv = new Float32Array(n * 3), ba = new Float32Array(n * 3);
    const aoAxis = (() => { const pts = AORTA.map((p) => v3(p[0], p[1], p[2])); return (p) => { let best = Infinity, bp = null; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], ab = pts[i + 1].clone().sub(a), t = clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1), q = a.clone().addScaledVector(ab, t), d = q.distanceTo(p); if (d < best) { best = d; bp = q; } } return bp; }; })();
    const p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(P, i);
      const g = groups(p.x, p.y, p.z), m = Math.min(g.laG, g.lv, g.ao);
      const wa = Math.exp(-(g.laG - m) * 5), wv = Math.exp(-(g.lv - m) * 5), wo = Math.exp(-(g.ao - m) * 5), W = wa + wv + wo;
      const f = lvFrame(p.x, p.y, p.z);
      // ventricle: in toward its axis, and the base toward the apex
      const sv = 0.17, base = 0.45 * clamp(1 - f.h / H, 0, 1);
      let vx = (-f.qx * sv + ax.x * base) * wv, vy = (-f.qy * sv + ax.y * base) * wv, vz = (-f.qz * sv + ax.z * base) * wv;
      // atrium: fills a little while the ventricle squeezes; aorta: swells
      vx += (p.x - LA_C.x) * 0.04 * wa; vy += (p.y - LA_C.y) * 0.04 * wa; vz += (p.z - LA_C.z) * 0.04 * wa;
      const q = aoAxis(p); vx += (p.x - q.x) * 0.06 * wo; vy += (p.y - q.y) * 0.06 * wo; vz += (p.z - q.z) * 0.06 * wo;
      bv[i * 3] = vx / W; bv[i * 3 + 1] = vy / W; bv[i * 3 + 2] = vz / W;
      // when the atrium squeezes: it draws in, the ventricle takes the blood and swells a little
      ba[i * 3] = (-(p.x - LA_C.x) * 0.1 * wa + f.qx * 0.04 * wv) / W; ba[i * 3 + 1] = (-(p.y - LA_C.y) * 0.1 * wa + f.qy * 0.04 * wv) / W; ba[i * 3 + 2] = (-(p.z - LA_C.z) * 0.1 * wa + f.qz * 0.04 * wv) / W;
      if (i % 20000 === 0) await ctx.yield();
    }
    geo.setAttribute('ivbv', new THREE.BufferAttribute(bv, 3)); geo.setAttribute('ivba', new THREE.BufferAttribute(ba, 3));
    const wallMat = tissue({ color: '#ffffff', vertexColors: true, beat: true, roughness: 0.42, wet: 0.85, wetRoughness: 0.14, bump: 0.22, bumpScale: 5, mottle: 0.25, mottleColor: '#5a0c16', rim: 0.25, rimColor: '#ff6a5a', sheen: 0.35, sheenColor: '#ffc0b0', fibres: 0.22, fibreDir: [ax.x, ax.y, ax.z], vessels: 0.25, vesselColor: '#4a0610' });
    const walls = new THREE.Mesh(geo, wallMat);
    walls.userData.part = 'heart';
    walls.userData.partAt = (pt) => {
      const g = groups(pt.x, pt.y, pt.z), m = Math.min(g.laG, g.lv, g.ao);
      for (const c of PM) if (pt.distanceTo(c.tip) < 0.6 || segD(pt, c.base, c.tip) < 0.55) return 'papillary-muscle';
      for (const [i, id] of [[0, 'right-coronary-artery'], [1, 'left-coronary-artery']]) if (pt.distanceTo(SINUS[i]) < 1.35 && cor[i](pt.x, pt.y, pt.z) < 0.25) return id;
      if (m === g.ao) { if (SINUS.some((s) => pt.distanceTo(s) < 0.95)) return 'aortic-sinus'; for (const [k, b] of Object.entries(BRANCH)) if (tubeAlong(b)(pt.x, pt.y, pt.z) < 0.2) return k === 'carotid' ? 'common-carotid-artery' : 'aorta'; return 'aorta'; }
      if (m === g.laG) { if (laa(pt.x, pt.y, pt.z) < 0.15) return 'left-atrial-appendage'; if (pv.some((f) => f(pt.x, pt.y, pt.z) < 0.15)) return 'pulmonary-veins'; return 'left-atrium'; }
      const f = lvFrame(pt.x, pt.y, pt.z), side = (f.qx * e1.x + f.qy * e1.y + f.qz * e1.z) / Math.max(1e-6, f.q);
      if (f.h > 1.4 && side > 0.55) return 'interventricular-septum';
      if (f.h > 1.4 && trab(pt.x, pt.y, pt.z, 0) > 0.02) return 'trabeculae-carneae';
      return 'left-ventricle';
    };
    const segD = (q, a, b) => { const ab = b.clone().sub(a), t = clamp(q.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1); return a.clone().addScaledVector(ab, t).distanceTo(q); };
    scene.add(walls);
    await ctx.yield();

    // ---- the mitral valve: two leaflets on a ring, open (hanging into the ventricle) or closed (meeting along a
    // curved line, bulging back toward the atrium)
    const RING = 1.32, NS = 26, NV = 10;
    const leafMat = tissue({ color: '#f1d5bd', roughness: 0.45, wet: 0.8, wetRoughness: 0.15, side: THREE.DoubleSide, bump: 0.3, bumpScale: 14, mottle: 0.15, mottleColor: '#d89a88', rim: 0.45, rimColor: '#fff0e0', sheen: 0.5, fibres: 0.3, fibreDir: [ax.x, ax.y, ax.z] });
    const radial = (phi) => e1.clone().multiplyScalar(Math.cos(phi)).addScaledVector(e2, Math.sin(phi));
    const leaflet = (phi0, phi1, len, front) => {
      const g = new THREE.PlaneGeometry(1, 1, NS - 1, NV - 1), pos = g.attributes.position;
      const open = [], shut = [];
      for (let j = 0; j < NV; j++) for (let i = 0; i < NS; i++) {
        const w = i / (NS - 1), v = j / (NV - 1), phi = phi0 + (phi1 - phi0) * w, rd = radial(phi);
        const ring = M.clone().addScaledVector(rd, RING);
        // open: hanging down along the ventricle's wall, the free edge scalloped
        const o = ring.clone().addScaledVector(rd, -0.2 * v).addScaledVector(ax, len * v * (1 - 0.12 * Math.sin(w * Math.PI * 5) ** 2));
        // closed: from the ring in to the line where the two meet (a little toward the back), domed toward the atrium
        const along = front ? -Math.cos(Math.PI * w) : Math.cos(Math.PI * w);
        const line = M.clone().addScaledVector(e1, -0.32).addScaledVector(e2, along * RING * 0.84).addScaledVector(ax, 0.32);
        const c = ring.clone().lerp(line, v).addScaledVector(ax, -Math.sin(Math.PI * v) * 0.28);
        open.push(o); shut.push(c);
      }
      const mesh = new THREE.Mesh(g, leafMat); mesh.frustumCulled = false; mesh.userData.part = 'mitral-valve';
      return { mesh, open, shut, pos, edge: (k) => k };
    };
    const ant = leaflet(-Math.PI / 3, Math.PI / 3, 2.0, true), post = leaflet(Math.PI / 3, Math.PI * 5 / 3, 1.3, false);
    for (const L of [ant, post]) scene.add(L.mesh);
    // the aortic valve: three cusps, each a pocket; open they lie back against their sinus, closed they meet in the middle
    const RR = 1.12;
    const cusps = [0, 1, 2].map((ci) => {
      const g = new THREE.PlaneGeometry(1, 1, 15, 7), open = [], shut = [];
      const th0 = (ci / 3) * Math.PI * 2 + 0.35;
      for (let j = 0; j < 8; j++) for (let i = 0; i < 16; i++) {
        const w = i / 15, v = j / 7, th = th0 + (w - 0.5) * (Math.PI * 2 / 3) * 0.98;
        const rd = rootU.clone().multiplyScalar(Math.cos(th)).addScaledVector(rootW, Math.sin(th));
        const att = AV.clone().addScaledVector(rootB, -0.5 * Math.cos((w - 0.5) * Math.PI) + 0.1).addScaledVector(rd, RR);
        const o = att.clone().addScaledVector(rootB, v * 0.95 * Math.cos((w - 0.5) * Math.PI * 0.9)).addScaledVector(rd, -0.08 * v);
        const mid = AV.clone().addScaledVector(rootB, 0.2);
        const c = att.clone().lerp(mid.clone().addScaledVector(rd, 0.02), v * Math.cos((w - 0.5) * Math.PI) ** 0.3).addScaledVector(rootB, -Math.sin(Math.PI * v) * 0.18 * Math.cos((w - 0.5) * Math.PI));
        open.push(o); shut.push(c);
      }
      const mesh = new THREE.Mesh(g, leafMat); mesh.frustumCulled = false; mesh.userData.part = 'aortic-valve';
      scene.add(mesh);
      return { mesh, open, shut, pos: g.attributes.position };
    });
    const tmpV = new THREE.Vector3();
    const shape = (L, s, shift) => { for (let k = 0; k < L.open.length; k++) { tmpV.copy(L.open[k]).lerp(L.shut[k], s).add(shift); L.pos.setXYZ(k, tmpV.x, tmpV.y, tmpV.z); } L.pos.needsUpdate = true; L.mesh.geometry.computeVertexNormals(); L.mesh.geometry.computeBoundingSphere(); };
    // chordae: from each papillary muscle's tip to points along the leaflets' free edges nearer its side
    const chords = [];
    for (const L of [ant, post]) for (let i = 1; i < NS - 1; i += 2) {
      const k = (NV - 1) * NS + i, edgeOpen = L.open[k], side = edgeOpen.clone().sub(M).dot(e2) < 0 ? -1 : 1;
      chords.push({ L, k, pm: PM.find((m) => m.side === side) });
    }
    const chordGeo = new THREE.CylinderGeometry(0.014, 0.022, 1, 6, 1, true); chordGeo.translate(0, 0.5, 0);
    const chordMat = tissue({ color: '#dcb4ac', roughness: 0.45, wet: 0.6, rim: 0.25, rimColor: '#ffe6e0', bump: 0.1, bumpScale: 20, mottle: 0, sheen: 0.2 });
    const chordMesh = new THREE.InstancedMesh(chordGeo, chordMat, chords.length); chordMesh.frustumCulled = false; chordMesh.userData.part = 'chordae-tendineae';
    scene.add(chordMesh);
    const cm = new THREE.Matrix4(), cq = new THREE.Quaternion(), cs = new THREE.Vector3(), up = v3(0, 1, 0), dv = new THREE.Vector3(), tipP = new THREE.Vector3();
    const moveOf = (pt, sys) => { const f = lvFrame(pt.x, pt.y, pt.z); return tmpV.set(-f.qx * 0.17 * sys + ax.x * 0.45 * clamp(1 - f.h / H, 0, 1) * sys, -f.qy * 0.17 * sys + ax.y * 0.45 * clamp(1 - f.h / H, 0, 1) * sys, -f.qz * 0.17 * sys + ax.z * 0.45 * clamp(1 - f.h / H, 0, 1) * sys); };
    const placeChords = (sys) => {
      chords.forEach((c, i) => {
        tipP.copy(c.pm.tip).add(moveOf(c.pm.tip, sys));
        const e = new THREE.Vector3().fromBufferAttribute(c.L.pos, c.k);
        dv.subVectors(e, tipP); const len = dv.length();
        cq.setFromUnitVectors(up, dv.normalize()); cs.set(1, len, 1); cm.compose(tipP, cq, cs); chordMesh.setMatrixAt(i, cm);
      });
      chordMesh.instanceMatrix.needsUpdate = true;
    };

    // ---- the blood, shown as a faint drift of specks along the ways it flows, surging with each beat
    const ways = [];
    const via = (pts) => new THREE.CatmullRomCurve3(pts.map((q) => (q.isVector3 ? q.clone() : v3(...q))), false, 'centripetal', 0.5);
    for (const k of Object.keys(PV)) for (let w = 0; w < 2; w++) {
      const j = () => v3(rng.normal() * 0.35, rng.normal() * 0.35, rng.normal() * 0.35);
      const pts = [v3(...PV[k][0]), v3(...PV[k][2]), LA_C.clone().add(j()), M.clone().addScaledVector(ax, -0.4).add(j()), M.clone().addScaledVector(ax, 1.4).add(j()),
        M.clone().addScaledVector(ax, 3.1).addScaledVector(e2, rng.range(-0.6, 0.6)), M.clone().addScaledVector(ax, 2.4).addScaledVector(e1, 1.0), O1.clone().add(j()), AV.clone(), v3(-0.5, 2.5, 0.75).add(j()), v3(-0.2, 5.0, 0.45).add(j()),
        ...(w ? [v3(1.9, 5.6, -2.9), v3(2.6, 0.5, -5.2)] : [v3(0.7, 7.2, -0.7), v3(0.9, 10, -0.5)])];
      ways.push(via(pts));
    }
    const NB = ctx.mobile ? 500 : 900, bg = new THREE.BufferGeometry(), bp = new Float32Array(NB * 3), bA = new Float32Array(NB);
    bg.setAttribute('position', new THREE.BufferAttribute(bp, 3)); bg.setAttribute('aAlpha', new THREE.BufferAttribute(bA, 1));
    const bMat = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: softDot(64) }, uScale: { value: 400 }, uSize: { value: 0.014 }, uColor: { value: new THREE.Color('#ff6a55').multiplyScalar(1.2) } },
      vertexShader: `attribute float aAlpha; uniform float uScale, uSize; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = aAlpha * smoothstep(0.35, 1.4, -mv.z); gl_PointSize = min(uSize * uScale / max(-mv.z, 0.05), 6.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uTex; uniform vec3 uColor; varying float vA; void main(){ float a = texture2D(uTex, gl_PointCoord).r * vA; if (a < 0.01) discard; gl_FragColor = vec4(uColor * a, 1.0); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const specks = new THREE.Points(bg, bMat); specks.frustumCulled = false; scene.add(specks);
    const B = Array.from({ length: NB }, () => ({ w: ways[rng.int(0, ways.length - 1)], t: rng(), off: v3(rng.normal(), rng.normal(), rng.normal()).multiplyScalar(0.22), a: rng.range(0.3, 1) }));

    // ---- light: a lamp with the traveller, a deep red fill
    const lamp = new THREE.PointLight('#fff0e6', 9, 16, 1.4); scene.add(lamp);
    scene.add(new THREE.HemisphereLight('#ff9a8a', '#300306', 0.25));

    // ---- the route
    const route = [[-3.9, 1.72, -3.08], [-2.6, 1.4, -2.92], [-1.2, 1.0, -2.75], [0.1, 0.5, -2.45], [0.45, -0.1, -1.9], M.toArray(),
      M.clone().addScaledVector(ax, 1.0).toArray(), M.clone().addScaledVector(ax, 2.3).addScaledVector(e2, 0.2).toArray(), M.clone().addScaledVector(ax, 2.7).addScaledVector(e1, 0.7).toArray(),
      M.clone().addScaledVector(ax, 2.0).addScaledVector(e1, 1.1).toArray(), O1.clone().addScaledVector(ax, -0.2).toArray(), AV.clone().addScaledVector(rootB, -0.65).toArray(), AV.toArray(), AV.clone().addScaledVector(rootB, 1.0).toArray(),
      [-0.5, 2.6, 0.75], [-0.45, 4.1, 0.85], [-0.15, 5.15, 0.4], [0.5, 5.85, -0.6], [0.72, 7.2, -0.7], [0.85, 8.6, -0.6]];
    const R0 = new Route(route);
    const stop = (part, anchor, lead, look, r) => ({ part, anchor: anchor.clone(), at: clamp((R0.nearest(anchor).dist - lead) / R0.length, 0.02, 0.97), look, r });
    const stops = [
      stop('pulmonary-veins', v3(-2.9, 1.45, -2.4), 1.2, 0.2, 1.0),
      stop('left-atrium', LA_C.clone().add(v3(0.6, 0.9, -0.9)), 1.6, 0.25, 1.8),
      stop('left-atrial-appendage', v3(2.1, 1.85, -1.3), 1.6, 0.45, 1.2),
      stop('mitral-valve', M.clone().addScaledVector(e2, 0.7).addScaledVector(ax, 0.3), 1.6, 0.4, 1.4),
      stop('chordae-tendineae', PM[0].tip.clone().lerp(M.clone().addScaledVector(ax, 1.2).addScaledVector(pmDir(-1), 1.1), 0.5), 1.3, 0.35, 1.0),
      stop('papillary-muscle', PM[1].tip.clone(), 1.1, 0.35, 1.2),
      stop('trabeculae-carneae', M.clone().addScaledVector(ax, 3.6).addScaledVector(e2, -1.3), 1.0, 0.3, 1.0),
      stop('left-ventricle', M.clone().addScaledVector(ax, 4.2), 1.6, 0.2, 2.2),
      stop('interventricular-septum', M.clone().addScaledVector(ax, 2.5).addScaledVector(e1, 1.85), 0.9, 0.3, 1.2),
      stop('aortic-valve', AV.clone().addScaledVector(rootB, 0.1).addScaledVector(rootU, 0.5), 1.3, 0.3, 1.0),
      stop('aortic-sinus', SINUS[2].clone(), 0.6, 0.35, 0.9),
      stop('right-coronary-artery', SINUS[0].clone().addScaledVector(cuspDir(0), 0.5), 0.5, 0.45, 0.6),
      stop('left-coronary-artery', SINUS[1].clone().addScaledVector(cuspDir(1), 0.5), 0.3, 0.45, 0.6),
      stop('aorta', v3(-0.5, 3.8, 1.6), 1.2, 0.2, 1.6),
      stop('common-carotid-artery', v3(0.72, 7.0, -0.3), 1.2, 0.25, 0.8),
    ];
    // the beat: a cycle (atria, then ventricles, then rest), its rate slowing a little while you are inside the ventricle
    let phase = 0;
    const cycle = (x) => ({ atr: Math.sin(Math.PI * clamp(x / 0.12, 0, 1)) ** 2, sys: smoothstep(0.1, 0.22, x) * (1 - smoothstep(0.4, 0.56, x)),
      mitralShut: smoothstep(0.1, 0.14, x) * (1 - smoothstep(0.5, 0.56, x)), aorticShut: 1 - smoothstep(0.15, 0.19, x) * (1 - smoothstep(0.42, 0.46, x)) });
    const dM = new THREE.Vector3(), lift = new THREE.Vector3();
    return {
      scene, route, duration: 64, stops,
      camera: { fov: 72, near: 0.01, far: 60, ahead: 1.2, sway: 0.45, bank: 0.3 },
      portal: { radius: 0.3, color: '#ffd2c0', glow: 0.7 },
      look: { exposure: 1.0, bloom: 0.5, threshold: 0.82, saturation: 0.98, contrast: 1.12, tint: '#ffe8e2', shadows: '#2a0206', vignette: 0.5, grain: 0.035, fringe: 0.0025 },
      pace: (u) => 1.0 - 0.45 * (smoothstep(0.12, 0.22, u) * (1 - smoothstep(0.62, 0.72, u))),
      update(dt, t, camera, u) {
        lamp.position.copy(camera.position);
        // about 60 beats a minute; a little slower while you pass the valves
        const nearM = 1 - smoothstep(0.9, 2.6, camera.position.distanceTo(M)), nearA = 1 - smoothstep(0.7, 2.2, camera.position.distanceTo(AV));
        phase = (phase + dt * (1.0 - 0.35 * Math.max(nearM, nearA))) % 1;
        const c = cycle(phase);
        wallMat.userData.uniforms.uSys.value = c.sys; wallMat.userData.uniforms.uAtr.value = c.atr; wallMat.userData.uniforms.uTime.value = t;
        // the valves let you through: each stays open while you are passing it
        // the mitral valve opens for you on the way in; on the way out (as in life, when the ventricle squeezes blood
        // out) it is shut, so its front leaflet is out of the outflow's way
        const nearOut = 1 - smoothstep(1.0, 2.6, camera.position.distanceTo(O1)), out = smoothstep(0.38, 0.44, u ?? 0);
        const sM = out > 0 ? Math.max(c.mitralShut, nearOut * out) : c.mitralShut * (1 - nearM), sA = c.aorticShut * (1 - nearA);
        lift.copy(ax).multiplyScalar(0.45 * c.sys);
        shape(ant, sM, lift); shape(post, sM, lift);
        for (const cu of cusps) shape(cu, sA, dM.set(0, 0, 0));
        placeChords(c.sys);
        // the blood: specks move with the flow at each place: through the atrium and valve while the ventricle fills,
        // out through the aorta while it squeezes
        const fill = 1 - c.sys, eject = c.sys;
        for (let i = 0; i < NB; i++) {
          const b = B[i], sp = b.t < 0.5 ? 0.02 + 0.09 * fill : 0.02 + 0.22 * eject;
          b.t += dt * sp * b.a; if (b.t > 1) b.t -= 1;
          b.w.getPointAt(b.t, tmpV).add(b.off);
          bp[i * 3] = tmpV.x; bp[i * 3 + 1] = tmpV.y; bp[i * 3 + 2] = tmpV.z; bA[i] = b.a * 0.55;
        }
        bg.attributes.position.needsUpdate = true; bg.attributes.aAlpha.needsUpdate = true;
        bMat.uniforms.uScale.value = (ctx.mobile ? 600 : 900) / Math.tan((camera.fov * Math.PI) / 360) * 0.5;
      },
      dispose() { bMat.uniforms.uTex.value.dispose(); },
    };
  },
};

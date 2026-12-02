// THE BRAIN: up the internal carotid artery to the base of the brain, out along the middle cerebral artery through the
// lateral sulcus onto the side of the cerebrum, over its folds to the central sulcus; then back and up, until the
// whole brain hangs in view (both hemispheres, the cerebellum, the brainstem); then down to one fold, the precentral
// gyrus (the strip of cortex that moves your body), where the portal leads to a single neuron.
//
// Units are centimetres; +y up, +z forward (the face), +x the left. The flight keeps to the right hemisphere's side.
// How it is made: the brain is one distance function: two hemispheres kept apart by the longitudinal fissure, the
// temporal lobes below them, the lateral and central sulci carved in as trenches, and over all of it folded noise
// (sharp ridges pressed in become sulci, the broad hollows between them gyri). The cerebellum has finer, level folds
// (folia). The arteries are tubes laid along the surface, lifted just clear of it.
import * as THREE from 'three';
import { mesh as carve, smin, ellipsoid } from '../kit/sdf.js';
import { tissue, softDot } from '../kit/tissue.js';
import { tube } from '../kit/tubes.js';
import { motes } from '../kit/cells.js';
import { smoothstep, clamp } from '../kit/core.js';
import { Route } from '../engine/route.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const smax = (a, b, k) => -smin(-a, -b, k);
const capD = (x, y, z, a, b, r) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2]; const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1); return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - r; };
// a trench along a polyline (for the sulci)
const trench = (pts, r) => (x, y, z) => { let d = Infinity; for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, capD(x, y, z, pts[i], pts[i + 1], r)); return d; };

export default {
  id: 'brain', title: 'The Brain', system: 'nervous',
  async build(ctx) {
    const { rng, noise } = ctx;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#04060c');
    scene.fog = new THREE.FogExp2('#0a1020', 0.028);

    // ---- the shape
    const hemi = [1, -1].map((s) => ellipsoid(3.4 * s, 0.9, 0.2, 3.35, 4.5, 8.0));
    const temporal = [1, -1].map((s) => ellipsoid(4.55 * s, -2.1, 1.5, 1.75, 1.75, 3.5));
    const lateralS = [1, -1].map((s) => trench([[6.3 * s, -1.05, 4.2], [6.7 * s, -0.55, 1.6], [6.6 * s, 0.35, -1.4], [6.0 * s, 1.1, -3.0]], 0.24));
    const centralS = [1, -1].map((s) => trench([[0.35 * s, 5.35, -0.9], [2.4 * s, 4.9, -0.4], [4.4 * s, 3.6, 0.3], [5.9 * s, 1.9, 0.9], [6.6 * s, 0.6, 1.2]], 0.17));
    const cerebellum = ellipsoid(0, -3.7, -5.9, 4.5, 1.95, 2.55);
    const pons = ellipsoid(0, -3.9, -1.9, 1.35, 1.25, 1.2);
    const stem = (x, y, z) => capD(x, y, z, [0, -2.4, -1.7], [0, -8.2, -3.2], 0.95);
    // the cerebrum: each hemisphere, its medial face flattened against the fissure, its underside flatter
    const cerebrumBase = (x, y, z) => {
      let d = Infinity;
      for (let i = 0; i < 2; i++) {
        const s = i ? -1 : 1;
        let h = smin(hemi[i](x, y, z), temporal[i](x, y, z), 0.9);
        h = smax(h, 0.13 - x * s, 0.25);                     // the longitudinal fissure
        h = smax(h, -3.55 - y, 0.6);                        // a flatter base
        h = smax(h, -lateralS[i](x, y, z), 0.18);
        h = smax(h, -centralS[i](x, y, z), 0.14);
        d = Math.min(d, h);
      }
      return d;
    };
    // the folds: where a warped noise crosses zero it draws long, wandering lines; pressed in, they become sulci
    const folds = (x, y, z) => {
      const k = 0.3, wx = x + 1.1 * noise.n3(x * k, y * k, z * k), wy = y + 1.1 * noise.n3(x * k + 5.2, y * k, z * k), wz = z + 1.1 * noise.n3(x * k, y * k + 9.1, z * k);
      const r = noise.ridged(wx * 1.05 + 11, wy * 1.05, wz * 1.05, 2);
      return 0.5 * Math.pow(r, 4) - 0.1;
    };
    const brain = (x, y, z) => {
      let c = cerebrumBase(x, y, z);
      if (c > -0.9 && c < 0.9) c += folds(x, y, z);
      let cb = cerebellum(x, y, z);
      if (cb > -0.5 && cb < 0.5) cb += 0.09 * Math.abs(Math.sin(y * 14 + 0.6 * Math.sin(x * 1.3) + z * 1.2)) - 0.03;   // folia
      const bs = smin(pons(x, y, z), stem(x, y, z), 0.6);
      return Math.min(c, smin(cb, bs, 0.4));
    };
    // colour: the cortex's grey-pink, the cerebellum a shade darker, the brainstem's white matter paler
    const cCx = new THREE.Color('#d6aca8'), cCb = new THREE.Color('#c08d8c'), cBs = new THREE.Color('#e9d6cc');
    const color = (x, y, z, c) => {
      const a = cerebrumBase(x, y, z), b = cerebellum(x, y, z), s = smin(pons(x, y, z), stem(x, y, z), 0.6), m = Math.min(a, b, s);
      const wa = Math.exp(-(a - m) * 4), wb = Math.exp(-(b - m) * 4), ws = Math.exp(-(s - m) * 4), W = wa + wb + ws;
      c.setRGB((cCx.r * wa + cCb.r * wb + cBs.r * ws) / W, (cCx.g * wa + cCb.g * wb + cBs.g * ws) / W, (cCx.b * wa + cCb.b * wb + cBs.b * ws) / W);
      // the deep of each sulcus a little darker (shadowed, and the pia's vessels gather there)
      if (a < 0.6) { const f = folds(x, y, z); c.multiplyScalar(1 - 0.4 * smoothstep(0.0, 0.3, f)); }
    };
    const h = ctx.mobile ? 0.15 : 0.11, lo = [-7.4, -8.6, -8.8], hi = [7.4, 6.0, 8.8];
    const geo = await carve((x, y, z) => brain(x, y, z), lo, hi, Math.ceil((hi[2] - lo[2]) / h), { color, yieldFn: ctx.yield });
    const cortex = tissue({ color: '#ffffff', vertexColors: true, roughness: 0.62, wet: 0.4, wetRoughness: 0.32, bump: 0.25, bumpScale: 5, mottle: 0.15, mottleColor: '#b98a8a', rim: 0.35, rimColor: '#ffd8e0', sheen: 0.5, sheenColor: '#ffe0e6', vessels: 0.55, vesselColor: '#a81c2c' });
    const brainMesh = new THREE.Mesh(geo, cortex);
    // which part a place is
    const LOBES = { frontal: (p) => p.z > 0.9 + 0.3 * p.y, occipital: (p) => p.z < -5.2, temporal: (p) => p.y < -0.9 && Math.abs(p.x) > 3.2 };
    brainMesh.userData.part = 'cerebrum';
    brainMesh.userData.partAt = (p) => {
      const a = cerebrumBase(p.x, p.y, p.z), b = cerebellum(p.x, p.y, p.z), s = smin(pons(p.x, p.y, p.z), stem(p.x, p.y, p.z), 0.6);
      if (b < a && b < s) return 'cerebellum';
      if (s < a) return 'brainstem';
      const i = p.x >= 0 ? 0 : 1;
      if (centralS[i](p.x, p.y, p.z) < 0.35) return 'central-sulcus';
      if (lateralS[i](p.x, p.y, p.z) < 0.4) return 'lateral-sulcus';
      if (Math.abs(p.x) < 0.45 && p.y > 1) return 'longitudinal-fissure';
      // either side of the central sulcus: the motor strip in front, the touch strip behind
      const cs = centralS[i](p.x, p.y, p.z), front = p.z > 0.4 - 0.25 * (p.y - 3);
      if (cs < 1.4 && p.y > 0.5) return front ? 'precentral-gyrus' : 'postcentral-gyrus';
      if (LOBES.temporal(p)) return 'temporal-lobe';
      if (LOBES.occipital(p)) return 'occipital-lobe';
      if (LOBES.frontal(p)) return 'frontal-lobe';
      return 'parietal-lobe';
    };
    scene.add(brainMesh);
    await ctx.yield();

    // ---- the surface: a point lifted a little off it (for arteries and the route)
    const grad = (p, e = 0.03) => v3(brain(p.x + e, p.y, p.z) - brain(p.x - e, p.y, p.z), brain(p.x, p.y + e, p.z) - brain(p.x, p.y - e, p.z), brain(p.x, p.y, p.z + e) - brain(p.x, p.y, p.z - e)).normalize();
    const onSurface = (p0, lift) => { const p = p0.clone(); for (let k = 0; k < 8; k++) { const d = brain(p.x, p.y, p.z); p.addScaledVector(grad(p), -(d - lift)); } return p; };

    // ---- the arteries: the internal carotid rising to the base, the middle cerebral running out through the
    // lateral sulcus and branching up over the side of the brain
    const artMat = tissue({ color: '#a8202c', roughness: 0.32, wet: 0.9, wetRoughness: 0.1, bump: 0.08, bumpScale: 20, mottle: 0.1, rim: 0.5, rimColor: '#ff8080', sheen: 0.3 });
    const arteries = new THREE.Group(); scene.add(arteries);
    const vessel = (pts, r0, r1, part) => {
      const P = pts.map((p, i) => [p.x, p.y, p.z, r0 + (r1 - r0) * (i / (pts.length - 1))]);
      const m = new THREE.Mesh(tube(P, { radial: 14, per: 6, caps: true }), artMat); m.userData.part = part; arteries.add(m); return m;
    };
    const ica = [v3(1.3, -9.0, 2.6), v3(1.35, -6.5, 2.5), v3(1.4, -4.4, 2.35), v3(1.45, -3.35, 2.2)];
    vessel(ica, 0.24, 0.22, 'internal-carotid-artery');
    // the circle of Willis, under the base: a ring joining the carotids and the basilar artery
    const willis = Array.from({ length: 19 }, (_, i) => { const a = (i / 18) * Math.PI * 2; return v3(1.45 * Math.cos(a), -3.4 - 0.05 * Math.sin(a * 2), 1.0 + 1.25 * Math.sin(a)); });
    vessel(willis, 0.1, 0.1, 'circle-of-willis');
    vessel([v3(0, -8.0, -2.4), v3(0, -5.6, -1.7), v3(0, -4.3, -0.6), v3(0, -3.45, -0.25)], 0.17, 0.15, 'basilar-artery');
    const mcaPath = [v3(1.45, -3.35, 2.2), v3(3.0, -2.6, 2.6), v3(4.6, -1.7, 2.6), v3(6.1, -0.95, 2.4), v3(6.8, -0.4, 1.4)].map((p, i) => (i < 2 ? p : onSurface(p, 0.18)));
    vessel(mcaPath, 0.17, 0.13, 'middle-cerebral-artery');
    const climbs = [];
    for (let b = 0; b < 5; b++) {
      const start = mcaPath[2 + (b % 3)].clone().lerp(mcaPath[Math.min(4, 3 + (b % 3))], rng.range(0.1, 0.9));
      const pts = [start]; let p = start.clone(), dir = v3(rng.range(-0.3, 0.1), 1, rng.range(-0.8, 0.8)).normalize();
      for (let k = 0; k < 9; k++) { dir.add(v3(rng.normal() * 0.25, 0, rng.normal() * 0.3)).normalize(); p = onSurface(p.clone().addScaledVector(dir, 0.75), 0.06); pts.push(p); }
      vessel(pts, 0.065, 0.03, 'middle-cerebral-artery'); climbs.push(pts);
    }
    await ctx.yield();

    // ---- the flight
    const prec = onSurface(v3(4.6, 3.55, 1.05), 0);   // a place on the precentral gyrus
    const nPrec = grad(prec);
    const route = [
      v3(1.15, -8.2, 2.9), v3(1.25, -5.5, 2.95), onSurface(v3(1.7, -3.9, 3.0), 0.55), onSurface(v3(3.0, -3.4, 3.4), 0.6),
      onSurface(v3(4.5, -2.2, 3.4), 0.75), onSurface(v3(6.4, -1.0, 2.8), 0.85), onSurface(v3(7.1, 0.6, 1.6), 0.85), onSurface(v3(6.6, 2.3, 0.5), 0.9),
      onSurface(v3(5.2, 4.2, -0.3), 1.1), v3(6.0, 7.4, -3.4), v3(9.5, 8.6, -6.8), v3(14.5, 6.2, -1.0), v3(12.0, 5.5, 5.0),
      prec.clone().addScaledVector(nPrec, 3.0), prec.clone().addScaledVector(nPrec, 0.9), prec.clone().addScaledVector(nPrec, 0.25),
    ].map((p) => p.toArray());
    const R0 = new Route(route);
    const at = (p, lead) => clamp((R0.nearest(p).dist - lead) / R0.length, 0.02, 0.97);
    const stop = (part, anchor, lead, look, r, when) => ({ part, anchor: anchor.clone(), at: when ?? at(anchor, lead), look, r });
    const stops = [
      stop('internal-carotid-artery', v3(1.4, -5.0, 2.45), 1.5, 0.2, 1.0),
      stop('circle-of-willis', v3(0.3, -3.45, 2.25), 1.6, 0.35, 1.5),
      stop('brainstem', v3(0, -4.2, -0.9), 2.0, 0.3, 3.0),
      stop('temporal-lobe', onSurface(v3(5.6, -2.6, 2.2), 0), 1.8, 0.35, 2.0),
      stop('middle-cerebral-artery', mcaPath[3].clone(), 1.4, 0.35, 1.0),
      stop('lateral-sulcus', onSurface(v3(6.7, -0.2, 0.6), 0), 1.6, 0.3, 1.0),
      stop('frontal-lobe', onSurface(v3(5.8, 1.6, 4.0), 0), 2.0, 0.3, 3.0),
      stop('cerebral-cortex', onSurface(v3(7.0, 1.4, 1.4), 0), 1.2, 0.25, 1.0),
      stop('central-sulcus', onSurface(v3(5.2, 2.9, 0.65), 0), 1.6, 0.35, 1.2),
      stop('parietal-lobe', onSurface(v3(4.4, 3.8, -2.6), 0), 1.8, 0.25, 2.5),
      // pulling back, the whole brain: the gaze holds on it while the names of its great parts appear
      { part: 'cerebrum', anchor: v3(0.5, 0.5, -0.8), at: 0.64, from: 0.56, to: 0.88, look: 0.9, r: 9 },
      stop('longitudinal-fissure', v3(0, 5.5, -1.2), 0, 0.05, 2.0, 0.61),
      stop('occipital-lobe', onSurface(v3(2.5, 1.5, -8.0), 0), 0, 0.05, 3.0, 0.68),
      stop('cerebellum', v3(2.5, -3.4, -7.8), 0, 0.05, 3.0, 0.72),
      stop('precentral-gyrus', prec, 2.6, 0.45, 1.2),
    ];

    // ---- light: a soft key from above and in front, a cool fill, a blue rim from behind for the outline
    const key = new THREE.DirectionalLight('#fff3ea', 2.4); key.position.set(6, 10, 8); scene.add(key);
    const rim = new THREE.DirectionalLight('#7fa8ff', 2.0); rim.position.set(-4, 3, -10); scene.add(rim);
    scene.add(new THREE.HemisphereLight('#bcd0ff', '#3a1820', 0.45));
    const lamp = new THREE.PointLight('#fff0ea', 3, 6, 1.5); scene.add(lamp);
    const dust = motes({ count: 260, box: 9, color: '#cfe0ff', size: 0.018, rng: rng.fork('csf'), drift: [0, 0.03, 0], intensity: 0.9 });
    scene.add(dust.object);
    // ---- sparks: the motor cortex at work, cells firing under the surface; they show as you come down to it
    const NSP = ctx.mobile ? 500 : 1100, sg = new THREE.BufferGeometry(), sp = new Float32Array(NSP * 3), sph = new Float32Array(NSP), sA = new Float32Array(NSP);
    for (let i = 0; i < NSP; i++) {
      const q = onSurface(prec.clone().add(v3(rng.normal(), rng.normal(), rng.normal()).multiplyScalar(1.3)), 0.03);
      sp[i * 3] = q.x; sp[i * 3 + 1] = q.y; sp[i * 3 + 2] = q.z; sph[i] = rng() * 40;
      if (i % 200 === 0) await ctx.yield();
    }
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('aAlpha', new THREE.BufferAttribute(sA, 1));
    const sMat = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: softDot(64) }, uScale: { value: 400 }, uSize: { value: 0.035 }, uColor: { value: new THREE.Color('#9cc4ff').multiplyScalar(2.4) } },
      vertexShader: 'attribute float aAlpha; uniform float uScale, uSize; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = aAlpha; gl_PointSize = min(uSize * uScale / max(-mv.z, 0.05), 14.0); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D uTex; uniform vec3 uColor; varying float vA; void main(){ float a = texture2D(uTex, gl_PointCoord).r * vA; if (a < 0.01) discard; gl_FragColor = vec4(uColor * a, 1.0); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const sparks = new THREE.Points(sg, sMat); sparks.frustumCulled = false; scene.add(sparks);
    // up, near the brain, is away from it (from the middle of the nearer hemisphere); out in the open, the sky
    const upAt = (p, out) => {
      const s = p.x >= 0 ? 1 : -1, nx = (p.x - 3.4 * s) / (3.35 * 3.35), ny = (p.y - 0.9) / (4.5 * 4.5), nz = (p.z - 0.2) / 64;
      const w = 1 - smoothstep(1.2, 4.5, brain(p.x, p.y, p.z));
      return out.set(nx, ny, nz).normalize().multiplyScalar(w).add(new THREE.Vector3(0, 1 - w, 0)).normalize();
    };
    return {
      scene, route, duration: 80, stops, upAt,
      camera: { fov: 62, near: 0.02, far: 200, ahead: 2.0, sway: 0.5, bank: 0.35, dip: 0.42 },
      // (the dip is for the low flight over the surface; none while pulling back to see the whole brain)
      dipAt: (u) => 1 - smoothstep(0.5, 0.56, u) * (1 - smoothstep(0.86, 0.9, u)),
      portal: { radius: 0.12, color: '#b8d4ff', glow: 1.0 },
      look: { exposure: 1.05, bloom: 0.6, threshold: 0.78, saturation: 1.02, contrast: 1.06, tint: '#f6f4ff', shadows: '#0a0f24', vignette: 0.5, grain: 0.03, fringe: 0.002 },
      pace: (u) => 1.0 + 0.6 * smoothstep(0.55, 0.62, u) * (1 - smoothstep(0.75, 0.82, u)) - 0.55 * smoothstep(0.88, 0.97, u),
      update(dt, t, camera, u) {
        lamp.position.copy(camera.position);
        // the lamp matters close to the surface, not out in the open
        lamp.intensity = 3 * (1 - smoothstep(0.55, 0.62, u ?? 0) * (1 - smoothstep(0.8, 0.88, u ?? 0))) * (1 - 0.8 * smoothstep(0.88, 0.97, u ?? 0));
        // the sparks: brief flashes, more and brighter as you come down to the cortex
        const show = smoothstep(0.82, 0.94, u ?? 0);
        if (show > 0) { for (let i = 0; i < NSP; i++) { const f = Math.sin(t * 2.3 + sph[i]) * 0.5 + 0.5; sA[i] = show * Math.pow(f, 18) * (0.6 + 0.4 * Math.sin(sph[i] * 7)); } sg.attributes.aAlpha.needsUpdate = true; }
        sMat.uniforms.uScale.value = (ctx.mobile ? 600 : 900) / Math.tan((camera.fov * Math.PI) / 360) * 0.5;
        dust.update(dt, t, camera);
        cortex.userData.uniforms.uTime.value = t;
      },
      dispose() { dust.object.material.uniforms.uTex.value.dispose(); sMat.uniforms.uTex.value.dispose(); },
    };
  },
};

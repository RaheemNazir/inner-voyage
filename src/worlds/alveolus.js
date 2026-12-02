// THE AIR SACS: where the breath ends and the blood begins. Out of the last bronchiole into an alveolar duct, a
// corridor whose walls are nothing but the open mouths of air sacs (alveoli), to a cluster of them at its end. In one,
// the flight follows a molecule of oxygen across the wall, thinner than a soap bubble, into a capillary, and rides
// with the red cells as they turn bright red. The portal there carries the blood on toward the heart.
//
// Units are 10 micrometres: an alveolus is about 20 across (0.2 mm), a capillary about 0.8, a red cell 0.78.
// How it is made: the whole hollow (duct, sacs, the small pores between neighbours, the bulges of type II cells) is
// one distance function carved into a single surface; the alveoli keep thin walls between them (their septa)
// because they are kept a little apart, and blend softly into the duct, so each mouth has a rounded rim.
import * as THREE from 'three';
import { mesh as carve, smin, tubeAlong } from '../kit/sdf.js';
import { tissue, membrane, softDot } from '../kit/tissue.js';
import { redCellGeometry, flow } from '../kit/cells.js';
import { tube } from '../kit/tubes.js';
import { smoothstep, clamp } from '../kit/core.js';
import { Route } from '../engine/route.js';

const R = 10, GAP = 1.3, RHO = 21.5, PER_RING = 6, DZ = 19;
// the duct's middle line [x, y, z, radius]: the respiratory bronchiole (narrow, a few sacs in its wall), then the duct
const DUCT = [[0, 0, 34, 9], [0, 0, 9, 9.2], [0, 0, 2, 14], [1.2, -0.8, -30, 15], [-0.8, 1.2, -60, 15], [0.4, 0, -92, 15]];
const V = (p) => new THREE.Vector3(p[0], p[1], p[2]);
const axisAt = (z) => { for (let i = 0; i < DUCT.length - 1; i++) { const a = DUCT[i], b = DUCT[i + 1]; if (z <= a[2] && z >= b[2]) { const f = (a[2] - z) / (a[2] - b[2]); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, z]; } } return [DUCT[DUCT.length - 1][0], DUCT[DUCT.length - 1][1], z]; };

export default {
  id: 'alveolus', title: 'The Air Sacs', system: 'respiratory',
  async build(ctx) {
    const { rng } = ctx;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#1a0a0e');
    scene.fog = new THREE.FogExp2('#3a1c24', 0.011);

    // ---- the alveoli: rings round the duct (each ring turned half a step from the last), a cluster at its end, and a
    // few budding from the respiratory bronchiole's wall
    const sacs = [];
    for (let k = 0; k < 5; k++) {
      const z = -4 - k * DZ, A = axisAt(z);
      for (let j = 0; j < PER_RING; j++) {
        const th = (j / PER_RING) * Math.PI * 2 + (k % 2 ? Math.PI / PER_RING : 0) + rng.range(-0.08, 0.08), rr = RHO + rng.range(-0.6, 0.6);
        sacs.push({ c: new THREE.Vector3(A[0] + Math.cos(th) * rr, A[1] + Math.sin(th) * rr, z + rng.range(-1, 1)), r: R * rng.range(0.97, 1.03) });
      }
    }
    const E = V(DUCT[DUCT.length - 1]);
    const ends = [new THREE.Vector3(0, 0, -1)];
    for (let j = 0; j < 5; j++) { const ph = (j / 5) * Math.PI * 2 + 0.3, po = 1.08; ends.push(new THREE.Vector3(Math.sin(po) * Math.cos(ph), Math.sin(po) * Math.sin(ph), -Math.cos(po))); }
    const endSacs = ends.map((d) => { const s = { c: E.clone().addScaledVector(d, RHO), r: R, end: true, dir: d }; sacs.push(s); return s; });
    for (const z of [24, 15]) { const th = rng.range(0, Math.PI * 2); sacs.push({ c: new THREE.Vector3(Math.cos(th) * 15.5, Math.sin(th) * 15.5, z), r: 7.5, rb: true }); }
    // keep every pair a wall's thickness apart (so each keeps its own septum)
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < sacs.length; i++) for (let j = i + 1; j < sacs.length; j++) {
      const a = sacs[i], b = sacs[j], d = a.c.distanceTo(b.c), need = a.r + b.r + GAP;
      if (d < need) { const k = (d - GAP) / (a.r + b.r); a.r *= k; b.r *= k; }
    }
    // pores of Kohn: small holes through some septa, joining neighbours
    const pores = [];
    for (let i = 0; i < sacs.length; i++) for (let j = i + 1; j < sacs.length; j++) {
      const a = sacs[i], b = sacs[j], d = a.c.distanceTo(b.c);
      if (d - a.r - b.r < 2.5 && rng.chance(0.4)) { const u = b.c.clone().sub(a.c).normalize(); pores.push({ a: a.c.clone().addScaledVector(u, a.r - 1.0), b: b.c.clone().addScaledVector(u, -(b.r - 1.0)), r: rng.range(0.55, 0.85) }); }
    }
    const duct = tubeAlong(DUCT);
    const ductOnly = (p) => duct(p.x, p.y, p.z);
    const inOther = (p, self) => ductOnly(p) < 0.5 || sacs.some((s) => s !== self && p.distanceTo(s.c) < s.r + 0.5);
    // type II cells: little domes on the walls, here and there where there is wall
    const bumps = [];
    for (const s of sacs) {
      const want = s.rb ? 0 : rng.int(1, 3);
      for (let t = 0, got = 0; t < 30 && got < want; t++) {
        const d = new THREE.Vector3(rng.normal(), rng.normal(), rng.normal()).normalize(), p = s.c.clone().addScaledVector(d, s.r);
        if (inOther(p, s)) continue;
        bumps.push({ c: s.c.clone().addScaledVector(d, s.r + 0.2), r: rng.range(0.6, 0.8), sac: s, dir: d }); got++;
      }
    }

    // ---- the one hollow, as a distance (negative in the air)
    const bin = new Map(), BIN = 8;
    const key = (z) => Math.floor(z / BIN);
    for (const s of sacs) for (let k = key(s.c.z - s.r - 3); k <= key(s.c.z + s.r + 3); k++) { if (!bin.has(k)) bin.set(k, { s: [], b: [], p: [] }); bin.get(k).s.push(s); }
    for (const b of bumps) for (let k = key(b.c.z - 2); k <= key(b.c.z + 2); k++) { if (!bin.has(k)) bin.set(k, { s: [], b: [], p: [] }); bin.get(k).b.push(b); }
    for (const p of pores) for (let k = key(Math.min(p.a.z, p.b.z) - 2); k <= key(Math.max(p.a.z, p.b.z) + 2); k++) { if (!bin.has(k)) bin.set(k, { s: [], b: [], p: [] }); bin.get(k).p.push(p); }
    const EMPTY = { s: [], b: [], p: [] };
    const capsuleD = (x, y, z, A, B, r) => { const bx = B.x - A.x, by = B.y - A.y, bz = B.z - A.z, px = x - A.x, py = y - A.y, pz = z - A.z; const h = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz))); return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - r; };
    const air = (x, y, z) => {
      const B = bin.get(key(z)) || EMPTY;
      let a = Infinity; for (const s of B.s) { const v = Math.hypot(x - s.c.x, y - s.c.y, z - s.c.z) - s.r; if (v < a) a = v; }
      let d = smin(duct(x, y, z), a, 2.4);
      for (const p of B.p) d = Math.min(d, capsuleD(x, y, z, p.a, p.b, p.r));
      for (const b of B.b) { const v = -(Math.hypot(x - b.c.x, y - b.c.y, z - b.c.z) - b.r); d = -smin(-d, -v, 0.5); }   // the cells bulge into the air
      return d;
    };
    // colour: pale pink walls, deeper in the bronchiole, the type II cells a warmer cream
    const cWall = new THREE.Color('#f2c6c0'), cBron = new THREE.Color('#e6a49c'), cBump = new THREE.Color('#f7dcbc');
    const color = (x, y, z, c) => {
      c.copy(cWall).lerp(cBron, smoothstep(2, 12, z));
      const B = bin.get(key(z)) || EMPTY;
      for (const b of B.b) { const d = Math.hypot(x - b.c.x, y - b.c.y, z - b.c.z); if (d < b.r + 0.35) c.lerp(cBump, smoothstep(b.r + 0.35, b.r - 0.1, d)); }
    };
    const h = ctx.mobile ? 0.85 : 0.6, lo = [-34, -34, -127], hi = [34, 34, 34];
    const geo = await carve((x, y, z) => -air(x, y, z), lo, hi, Math.ceil((hi[2] - lo[2]) / h), { color, yieldFn: ctx.yield });
    const wall = tissue({ color: '#ffffff', vertexColors: true, side: THREE.FrontSide, roughness: 0.55, wet: 0.7, wetRoughness: 0.22, bump: 0.25, bumpScale: 0.9,
      mottle: 0.12, mottleColor: '#e49a9a', rim: 0.3, rimColor: '#ffd2c8', sheen: 0.5, sheenColor: '#ffe6de', net: 0.5, netScale: 0.62, netWidth: 0.2, netColor: '#c83448', netBump: 9, film: 0.05 });
    const walls = new THREE.Mesh(geo, wall);
    // which part a place on the wall is
    walls.userData.part = 'alveolus';
    walls.userData.partAt = (p) => {
      for (const b of bumps) if (p.distanceTo(b.c) < b.r + 0.4) return 'type-2-pneumocyte';
      for (const q of pores) if (capsuleD(p.x, p.y, p.z, q.a, q.b, q.r + 0.4) < 0) return 'alveolar-pore';
      if (p.z > 3) return 'respiratory-bronchiole';
      return ductOnly(p) < 1.5 ? 'alveolar-duct' : 'alveolus';
    };
    scene.add(walls);
    await ctx.yield();

    // ---- the close-up: in one sac at the end, a net of capillaries bulging from the wall, one wider than the rest
    // (the one the flight joins), red cells in them all
    const S = endSacs[2], Cf = S.c, rc = S.r;
    const dirF = Cf.clone().sub(E).normalize();
    const side = new THREE.Vector3().crossVectors(dirF, new THREE.Vector3(0, 1, 0)).normalize();
    const wDir = dirF.clone().addScaledVector(side, 0.75).normalize();
    const mouth = E.clone().addScaledVector(dirF, RHO - S.r * 0.9);
    // along the wall the way the flight is already going (so its turn into the capillary is gentle)
    const t1 = Cf.clone().addScaledVector(wDir, rc).sub(mouth); t1.addScaledVector(wDir, -t1.dot(wDir));
    if (t1.lengthSq() < 1e-4) t1.copy(side); t1.normalize();
    const t2 = new THREE.Vector3().crossVectors(wDir, t1).normalize();
    // a point depth in from the sac's wall: s along t1, o across along t2 (both measured along the wall)
    const onSac = (s, o = 0, depth = 0) => { const a = s / rc, b = o / rc; return Cf.clone().add(wDir.clone().multiplyScalar(Math.cos(a) * Math.cos(b)).addScaledVector(t1, Math.sin(a) * Math.cos(b)).addScaledVector(t2, Math.sin(b)).multiplyScalar(rc - depth)); };
    const arc = (s0, s1, o, depth, n = 14) => Array.from({ length: n }, (_, i) => onSac(s0 + ((s1 - s0) * i) / (n - 1), o, depth).toArray());
    const capMat = membrane({ color: '#ff6a78', power: 2.2, strength: 0.55, base: 0.035 });
    const plasma = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3044').multiplyScalar(0.09), transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide });
    const capGroup = new THREE.Group(); scene.add(capGroup);
    const capPaths = [];
    const addCap = (pts, r, cells, speed) => {
      const g = tube(pts.map((p) => [...p, r]), { radial: 16, per: 4, caps: false });
      const m = new THREE.Mesh(g, capMat); m.userData.part = 'pulmonary-capillary'; capGroup.add(m);
      capGroup.add(new THREE.Mesh(g, plasma));
      const curve = new THREE.CatmullRomCurve3(pts.map(V), false, 'centripetal', 0.5);
      capPaths.push({ curve, cells, speed, r });
    };
    // each capillary floats just off the wall (it bulges into the air); the flight's own one is a little wider
    const MAIN = 0.62, D0 = MAIN + 0.06;
    addCap(arc(-8, 10, 0, D0), MAIN, 10, 0.045);
    // rows either side that wander a little, and links between them that are never quite regular
    const wav = (o, ph) => (s) => o + 0.45 * Math.sin(s * 0.8 + ph) + 0.2 * Math.sin(s * 2.1 + ph * 3);
    const rows = [-4.6, -2.3, 2.3, 4.6].map((o, i) => ({ o, f: wav(o, i * 1.7 + 0.4) }));
    for (const r of rows) addCap(Array.from({ length: 18 }, (_, i) => { const s = -8 + (18 * i) / 17; return onSac(s, r.f(s), 0.46).toArray(); }), 0.4, 7, 0.05);
    for (const [a, b] of [[0, 1], [1, null], [null, 2], [2, 3]]) for (let s = -7 + rng.range(0, 1.5); s < 9.5; s += rng.range(2.2, 3.4)) {
      const oa = a === null ? 0 : rows[a].f(s), ob = b === null ? 0 : rows[b].f(s + 0.6), da = a === null ? D0 : 0.46, db = b === null ? D0 : 0.46;
      addCap(Array.from({ length: 6 }, (_, i) => { const k = i / 5; return onSac(s + 0.6 * k + 0.25 * Math.sin(k * Math.PI), oa + (ob - oa) * k, da + (db - da) * k).toArray(); }), 0.36, 2, 0.08);
    }

    // red cells: dark (little oxygen) as they come, bright red as they leave
    const rbc = redCellGeometry(0.78, 24);
    const rbcMat = tissue({ color: '#ffffff', roughness: 0.42, wet: 0.5, bump: 0.1, bumpScale: 3, mottle: 0.05, rim: 0.35, rimColor: '#ff5a5a', sheen: 0.3 });
    const dark = new THREE.Color('#5a0c22'), bright = new THREE.Color('#e0222e');
    const flows = capPaths.map((cp, i) => flow({ curve: cp.curve, geometry: rbc, material: rbcMat, count: cp.cells, radius: cp.r * 0.45, speed: cp.speed, rng: rng.fork('cells' + i), tumble: 0.8,
      tint: (t, c) => c.copy(dark).lerp(bright, smoothstep(0.15, 0.75, t)) }));
    for (const f of flows) { f.object.userData.part = 'red-blood-cell'; scene.add(f.object); }

    // ---- oxygen in, carbon dioxide out: specks crossing the wall of whichever sac is nearest
    const NX = 520, xg = new THREE.BufferGeometry(), xp = new Float32Array(NX * 3), xc = new Float32Array(NX * 3), xa = new Float32Array(NX);
    xg.setAttribute('position', new THREE.BufferAttribute(xp, 3)); xg.setAttribute('color', new THREE.BufferAttribute(xc, 3)); xg.setAttribute('aAlpha', new THREE.BufferAttribute(xa, 1));
    const xMat = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: softDot(64) }, uScale: { value: 400 }, uSize: { value: 0.16 } },
      vertexShader: `attribute float aAlpha; attribute vec3 color; uniform float uScale, uSize; varying vec3 vC; varying float vA;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vC = color; vA = aAlpha; gl_PointSize = uSize * uScale / max(-mv.z, 0.05); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uTex; varying vec3 vC; varying float vA; void main(){ float a = texture2D(uTex, gl_PointCoord).r * vA; if (a < 0.01) discard; gl_FragColor = vec4(vC * a, 1.0); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const specks = new THREE.Points(xg, xMat); specks.frustumCulled = false; scene.add(specks);
    const O2 = new THREE.Color('#bfe8ff').multiplyScalar(2.2), CO2 = new THREE.Color('#ffb066').multiplyScalar(1.6);
    const X = Array.from({ length: NX }, (_, i) => ({ t: rng(), life: rng.range(2.5, 5), out: i % 4 === 0, a: new THREE.Vector3(), b: new THREE.Vector3(), live: false }));
    const nearestSac = (p) => { let best = null, bd = Infinity; for (const s of sacs) { const d = p.distanceTo(s.c) - s.r; if (d < bd) { bd = d; best = s; } } return best; };
    const spawn = (x, cam) => {
      const p = cam.position.clone().add(new THREE.Vector3(rng.normal(), rng.normal(), rng.normal()).multiplyScalar(9));
      const s = nearestSac(p); if (!s) return;
      const d = p.clone().sub(s.c); if (d.lengthSq() < 1e-6) d.set(0, 1, 0); d.normalize();
      const wallP = s.c.clone().addScaledVector(d, s.r - 0.1), inner = s.c.clone().addScaledVector(d, rng.range(0.25, 0.75) * s.r);
      if (inOther(wallP, s)) { x.live = false; return; }
      if (x.out) { x.a.copy(wallP); x.b.copy(inner); } else { x.a.copy(inner); x.b.copy(wallP); }
      x.live = true; x.t = 0;
    };
    // the capillary the flight joins: oxygen heads for it in particular
    const pull = (x) => { const cp = capPaths[0].curve.getPointAt(rng()); x.a.copy(cp).addScaledVector(wDir, -rng.range(2, 6)).add(new THREE.Vector3(rng.normal(), rng.normal(), rng.normal()).multiplyScalar(1.2)); x.b.copy(cp); x.live = true; x.t = 0; };

    // ---- alveolar macrophages: wandering cleaners, each a soft body with feelers along the wall
    const macros = [];
    const makeMacro = async (s, d) => {
      const n = ctx.noise;
      const legs = Array.from({ length: 4 }, () => { const v = new THREE.Vector3(rng.normal(), rng.normal() * 0.3, rng.normal()).normalize(); v.y *= 0.3; return v.normalize().multiplyScalar(rng.range(1.6, 2.6)); });
      const f = (x, y, z) => {
        let v = Math.hypot(x, y * 1.6, z) - 1.25;
        for (const L of legs) { const bx = L.x, by = L.y, bz = L.z, hh = Math.max(0, Math.min(1, (x * bx + y * by + z * bz) / L.lengthSq())); v = smin(v, Math.hypot(x - bx * hh, y - by * hh, z - bz * hh) - (0.32 - 0.2 * hh), 0.5); }
        return v + n.fbm(x * 1.3, y * 1.3, z * 1.3, 3) * 0.18;
      };
      const g = await carve(f, [-3.2, -1.6, -3.2], [3.2, 1.6, 3.2], 44, { yieldFn: ctx.yield });
      const m = new THREE.Mesh(g, tissue({ color: '#e7d4e0', roughness: 0.5, wet: 0.6, bump: 0.3, bumpScale: 2.2, mottle: 0.45, mottleColor: '#6a4a5a', rim: 0.6, rimColor: '#fff0fa', sheen: 0.6 }));
      // sit on the wall, flat side down
      const up = d.clone().negate(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
      m.quaternion.copy(q); m.position.copy(s.c).addScaledVector(d, s.r - 0.9);
      m.userData.part = 'alveolar-macrophage';
      scene.add(m); macros.push({ m, s, d: d.clone(), base: m.position.clone(), q, phase: rng() * 6 });
    };
    // one in a ring sac the flight passes, one in the final sac
    // (on the far wall of a sac, where it shows through the sac's mouth from the duct)
    const outOf = (s) => s.c.clone().sub(V(axisAt(s.c.z))).normalize();
    const ringSac = sacs.filter((s) => !s.end && !s.rb).sort((a, b) => Math.abs(a.c.z + 45) - Math.abs(b.c.z + 45))[0];
    const md1 = outOf(ringSac);
    await makeMacro(ringSac, md1.clone());
    await makeMacro(S, wDir.clone().addScaledVector(t2, 0.9).addScaledVector(t1, -0.5).normalize());

    // ---- light: airy and bright, a lamp with the traveller, a pale sky-and-blood fill
    const lamp = new THREE.PointLight('#fff6f0', 60, 80, 1.3); scene.add(lamp);
    scene.add(new THREE.HemisphereLight('#e8f2ff', '#ff9c94', 0.55));
    const capLight = new THREE.PointLight('#ff6a6a', 6, 14, 1.5); capLight.position.copy(onSac(1, 0, 3)); scene.add(capLight);

    // ---- the route: down the duct, into the end sac, across to the wall, into the wide capillary, along it
    const pts = [[0, 0, 27], [0, 0, 10], [0.8, -0.5, -14], [0.3, 0.4, -38], [-0.4, 0.7, -60], [0.2, 0.2, -80],
      E.clone().addScaledVector(dirF, 6).toArray(), mouth.toArray(), Cf.clone().addScaledVector(wDir, rc * 0.15).addScaledVector(t1, -rc * 0.35).toArray(),
      onSac(-5.5, 0, 3.6).toArray(), onSac(-2.6, 0, 1.6).toArray(), onSac(-0.6, 0, D0).toArray(), onSac(1.4, 0, D0).toArray(), onSac(4, 0, D0).toArray(), onSac(6.5, 0, D0).toArray()];
    const route = pts;
    const R0 = new Route(route);
    const stop = (part, anchor, lead, look, r) => ({ part, anchor: anchor.clone ? anchor.clone() : V(anchor), at: clamp((R0.nearest(anchor.clone ? anchor : V(anchor)).dist - lead) / R0.length, 0.02, 0.97), look, r });
    const rbSac = sacs.find((s) => s.rb);
    const firstRing = sacs.filter((s) => !s.end && !s.rb).sort((a, b) => b.c.z - a.c.z)[0];
    const bumpNear = bumps.filter((b) => b.sac === S)[0] || bumps.sort((a, b) => a.c.distanceTo(Cf) - b.c.distanceTo(Cf))[0];
    const poreNear = pores.slice().sort((a, b) => a.a.distanceTo(V([0, 0, -40])) - b.a.distanceTo(V([0, 0, -40])))[0];
    const stops = [
      stop('respiratory-bronchiole', rbSac.c.clone().multiplyScalar(0.7), 6, 0.3, 6),
      stop('alveolar-duct', V([0.6, -0.2, -20]), 10, 0.1, 14),
      stop('alveolus', firstRing.c, 14, 0.45, 9),
      stop('type-1-pneumocyte', firstRing.c.clone().addScaledVector(outOf(firstRing), firstRing.r * 0.95), 9, 0.25, 6),
      stop('alveolar-macrophage', macros[0].m.position, 10, 0.5, 4),
      ...(poreNear ? [stop('alveolar-pore', poreNear.a.clone().lerp(poreNear.b, 0.5), 9, 0.35, 3)] : []),
      stop('surfactant', Cf.clone().addScaledVector(t2, -rc * 0.8), 7, 0.2, 5),
      ...(bumpNear ? [stop('type-2-pneumocyte', bumpNear.c, 6, 0.35, 2.5)] : []),
      stop('pulmonary-capillary', onSac(-1, 0, D0), 6, 0.3, 2),
      stop('blood-air-barrier', onSac(-1.2, 0, D0 - MAIN), 3.2, 0.15, 1.2),
      stop('red-blood-cell', onSac(3, 0, D0), 2.4, 0.1, 1),
    ];
    const tmp = new THREE.Vector3();
    return {
      scene, route, duration: 74, stops,
      camera: { fov: 70, near: 0.02, far: 400, ahead: 4, sway: 0.6, bank: 0.25 },
      portal: { radius: 0.48, color: '#ff8a8a', glow: 1.0 },
      look: { exposure: 1.0, bloom: 0.6, threshold: 0.78, saturation: 1.02, contrast: 1.04, tint: '#fff2f0', shadows: '#2c1018', vignette: 0.45, grain: 0.03, fringe: 0.002 },
      // unhurried in the duct, slower as the wall and the capillary come close
      pace: (u) => 1.15 - 0.75 * smoothstep(0.7, 0.9, u),
      update(dt, t, camera, u) {
        lamp.position.copy(camera.position);
        // nearer the capillary, the lamp is gentler (everything is so close)
        lamp.intensity = 60 * (1 - 0.85 * smoothstep(0.78, 0.92, u ?? 0));
        for (const f of flows) f.update(dt);
        // specks: each lives a few seconds, crossing from air to wall (oxygen, pale blue) or wall to air (carbon dioxide, amber)
        for (let i = 0; i < NX; i++) {
          const x = X[i];
          x.t += dt / x.life;
          if (x.t >= 1 || !x.live) { if (!x.out && (u ?? 0) > 0.72 && rng.chance(0.5)) pull(x); else spawn(x, camera); }
          const e = x.t * x.t * (3 - 2 * x.t);
          tmp.copy(x.a).lerp(x.b, e);
          xp[i * 3] = tmp.x; xp[i * 3 + 1] = tmp.y; xp[i * 3 + 2] = tmp.z;
          const col = x.out ? CO2 : O2; xc[i * 3] = col.r; xc[i * 3 + 1] = col.g; xc[i * 3 + 2] = col.b;
          xa[i] = x.live ? Math.sin(Math.PI * x.t) : 0;
        }
        xg.attributes.position.needsUpdate = true; xg.attributes.color.needsUpdate = true; xg.attributes.aAlpha.needsUpdate = true;
        xMat.uniforms.uScale.value = (ctx.mobile ? 600 : 900) / Math.tan((camera.fov * Math.PI) / 360) * 0.5;
        // macrophages breathe and creep
        for (const M of macros) { const s = 1 + 0.06 * Math.sin(t * 0.7 + M.phase); M.m.scale.set(s, 1 / s, s); M.m.position.copy(M.base).addScaledVector(M.d, 0.05 * Math.sin(t * 0.4 + M.phase)); M.m.rotation.setFromQuaternion(M.q); M.m.rotateY(0.15 * Math.sin(t * 0.13 + M.phase)); }
        wall.userData.uniforms.uTime.value = t;
        scene.fog.density = 0.011 * (1 + 2.5 * smoothstep(0.8, 0.92, u ?? 0));
      },
      dispose() { xMat.uniforms.uTex.value.dispose(); },
    };
  },
};

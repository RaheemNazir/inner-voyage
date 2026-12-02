// THE NEURON: one cell of the motor cortex, a pyramidal neuron, in the dark between its neighbours. Down its apical
// dendrite (signals arriving at its spines and running toward the cell body), past the cell body as it gathers them
// and fires, along the axon as the impulse leaps from node to node of its myelin, to a synapse, where the message
// crosses to the next cell as a puff of chemical. The portal there brings you back to the first breath.
//
// Units are micrometres. Time is slowed: a real impulse would cross this whole view in a hundredth of a second.
import * as THREE from 'three';
import { mesh as carve, smin, ellipsoid } from '../kit/sdf.js';
import { tissue, membrane, softDot } from '../kit/tissue.js';
import { tube, branches, centreLine } from '../kit/tubes.js';
import { redCellGeometry, flow, motes } from '../kit/cells.js';
import { smoothstep, clamp } from '../kit/core.js';
import { Route } from '../engine/route.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

export default {
  id: 'neuron', title: 'The Neuron', system: 'nervous',
  async build(ctx) {
    const { rng } = ctx;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#03040b');
    scene.fog = new THREE.FogExp2('#070a1c', 0.0042);
    const D = ctx.detail;

    // ---- our neuron: warm gold, its surface able to carry travelling pulses of light
    const gold = (o = {}) => tissue({ color: '#e2ac74', roughness: 0.42, wet: 0.35, wetRoughness: 0.3, bump: 0.18, bumpScale: 0.7, mottle: 0.12, mottleColor: '#b07040', rim: 0.85, rimColor: '#ffcf96', sheen: 0.4, sheenColor: '#ffe0b8', emissive: '#1c0a02', pulse: true, pulseColor: '#bfe6ff', pulseWidth: 9, ...o });
    const cellMat = gold();
    const dendMats = [];
    // the cell body: a pyramid-like body rising into the apical dendrite, a little uneven
    const somaF = (x, y, z) => smin(ellipsoid(0, 0, 0, 10.5, 11, 10)(x, y, z), Math.hypot(x, z) - (7.5 - 0.22 * Math.max(0, y)) + Math.max(0, -y - 4) * 0, 3) + ctx.noise.n3(x * 0.15, y * 0.15, z * 0.15) * 0.9;
    const somaGeo = await carve((x, y, z) => (y > 26 ? Math.max(somaF(x, y, z), y - 26) : somaF(x, y, z)), [-15, -14, -15], [15, 27, 15], 56, { yieldFn: ctx.yield });
    const soma = new THREE.Mesh(somaGeo, gold({ pulse: false })); soma.userData.part = 'soma'; scene.add(soma);
    // apical dendrite: up toward the surface of the cortex, branching into a tuft at the top
    const apicalPts = [[0, 14, 0, 3.4], [2, 80, -3, 2.8], [-4, 170, 4, 2.3], [1, 270, -2, 1.9], [3, 370, 2, 1.5], [2, 410, 0, 1.3]];
    const addDend = (pts, rad, part, along = true) => {
      const m = gold(); dendMats.push(m);
      const mesh = new THREE.Mesh(tube(pts, { radial: Math.max(6, Math.round(rad * D)), per: 6, caps: true, along }), m);
      mesh.userData.part = part; scene.add(mesh); return { mesh, mat: m, line: centreLine(pts), pts };
    };
    const apical = addDend(apicalPts, 14, 'dendrite');
    const dends = [apical];
    const tuft = branches({ rng, origin: v3(2, 410, 0), dir: v3(0, 1, 0), length: 55, radius: 1.2, depth: 2, split: 2, spread: 0.85, shrink: 0.8, taper: 0.7, steps: 4, wander: 0.3 });
    for (const b of tuft) dends.push(addDend(b.pts, 8, 'dendrite'));
    // oblique branches off the apical dendrite
    for (let i = 0; i < 6; i++) {
      const u = 0.12 + i * 0.13, p = apical.line.curve.getPointAt(u), r = apical.line.radiusAt(u);
      const out = v3(rng.normal(), 0, rng.normal()).normalize(), dir = out.clone().multiplyScalar(1).add(v3(0, rng.range(-0.3, 0.6), 0)).normalize();
      for (const b of branches({ rng, origin: p, dir, length: rng.range(45, 80), radius: r * 0.5, depth: 1, split: 2, spread: 0.6, shrink: 0.7, taper: 0.7, steps: 4, wander: 0.25 })) dends.push(addDend(b.pts, 7, 'dendrite'));
    }
    // basal dendrites: spreading out and down from the base of the cell body
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rng.range(-0.2, 0.2), dir = v3(Math.cos(a), rng.range(-0.55, -0.1), Math.sin(a)).normalize();
      for (const b of branches({ rng, origin: dir.clone().multiplyScalar(7).add(v3(0, -4, 0)), dir, length: rng.range(55, 80), radius: 1.9, depth: 2, split: 2, spread: 0.6, shrink: 0.75, taper: 0.68, steps: 4, wander: 0.28 })) dends.push(addDend(b.pts, 8, 'dendrite'));
    }
    await ctx.yield();
    // spines: little mushrooms all along the dendrites (each the receiving end of one synapse)
    const spineGeo = (() => { const neck = new THREE.CylinderGeometry(0.16, 0.2, 1.1, 5, 1, true); neck.translate(0, 0.55, 0); const head = new THREE.SphereGeometry(0.42, 8, 6); head.scale(1, 0.8, 1); head.translate(0, 1.35, 0); neck.deleteAttribute('uv'); head.deleteAttribute('uv'); const g = new THREE.BufferGeometry(); const pa = [...neck.attributes.position.array, ...head.attributes.position.array], na = [...neck.attributes.normal.array, ...head.attributes.normal.array]; const ia = [...neck.index.array, ...head.index.array.map((i) => i + neck.attributes.position.count)]; g.setAttribute('position', new THREE.Float32BufferAttribute(pa, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(na, 3)); g.setIndex(ia); return g; })();
    const NSPINE = Math.round((ctx.mobile ? 900 : 2200));
    const spines = new THREE.InstancedMesh(spineGeo, gold({ pulse: false, rim: 1.0 }), NSPINE); spines.userData.part = 'dendritic-spine';
    const spineAt = []; const sm = new THREE.Matrix4(), sq = new THREE.Quaternion(), sUp = v3(0, 1, 0), one = v3(1, 1, 1);
    for (let i = 0; i < NSPINE; i++) {
      const d = dends[1 + Math.floor(rng() * (dends.length - 1))] && rng() < 0.75 ? dends[1 + Math.floor(rng() * (dends.length - 1))] : apical;
      const u = rng.range(0.05, 0.98), p = d.line.curve.getPointAt(u), T = d.line.curve.getTangentAt(u), r = d.line.radiusAt(u);
      const n = v3(rng.normal(), rng.normal(), rng.normal()).cross(T).normalize();
      const base = p.clone().addScaledVector(n, r * 0.85); sq.setFromUnitVectors(sUp, n); const s = rng.range(0.8, 1.35); sm.compose(base, sq, v3(s, s, s)); spines.setMatrixAt(i, sm);
      spineAt.push(base.clone().addScaledVector(n, 1.35 * s));
    }
    scene.add(spines);

    // ---- the axon: a cone (the hillock), a bare initial segment, then myelin in long sheaths with gaps (the nodes)
    const axonPts = [[0, -10, 0, 2.6], [0, -22, 0.3, 0.95], [0.5, -60, 1, 0.9], [2, -150, -3, 0.9], [-3, -260, 4, 0.9], [3, -390, -2, 0.88], [0, -520, 3, 0.86], [2, -640, 0, 0.85], [1.2, -658, 0.2, 0.8]];
    const axonLine = centreLine(axonPts);
    const axon = new THREE.Mesh(tube(axonPts, { radial: Math.round(10 * D) + 2, per: 10, caps: true, along: true }), gold({ pulseWidth: 7, pulseColor: '#d8f0ff' }));
    axon.userData.part = 'axon'; scene.add(axon);
    const hillockS = 6, segStart = 48, INTER = 92, GAP = 2.2;
    const myelinMat = tissue({ color: '#efe9ee', roughness: 0.28, wet: 0.8, wetRoughness: 0.12, bump: 0.1, bumpScale: 1.5, mottle: 0.05, rim: 0.9, rimColor: '#ffffff', sheen: 0.7, sheenColor: '#dfe8ff', emissive: '#0a0a14', pulse: true, pulseColor: '#7fb6ff', pulseWidth: 26, fibres: 0.35, fibreDir: [0, 1, 0] });
    const nodes = [];   // distances along the axon of each node
    const myelin = new THREE.Group(); scene.add(myelin);
    for (let s = segStart; s + INTER < axonLine.L - 22; s += INTER + GAP) {
      const pts = [];
      for (let k = 0; k <= 12; k++) {
        const f = k / 12, q = axonLine.curve.getPointAt((s + f * INTER) / axonLine.L);
        const r = 0.92 + 1.55 * smoothstep(0, 0.06, f) * smoothstep(1, 0.94, f);   // tapering into each node (paranode)
        pts.push([q.x, q.y, q.z, r]);
      }
      const m = new THREE.Mesh(tube(pts, { radial: Math.round(14 * D) + 2, per: 4, caps: true, along: s }), myelinMat); m.userData.part = 'myelin-sheath'; myelin.add(m);
      nodes.push(s + INTER + GAP / 2);
    }
    // a collateral: a thin branch turning off the axon before the myelin
    const colStart = axonLine.curve.getPointAt(32 / axonLine.L);
    for (const b of branches({ rng, origin: colStart, dir: v3(1, -0.5, 0.4).normalize(), length: 90, radius: 0.5, depth: 1, split: 2, spread: 0.6, shrink: 0.8, taper: 0.8, steps: 5, wander: 0.25 })) addDend(b.pts, 6, 'axon', false);
    await ctx.yield();

    // ---- the synapse at the end: the axon's terminal swelling (bouton), packed with vesicles, over a dendrite of the
    // next cell, the cleft between them
    const termP = axonLine.curve.getPointAt(1), bouton = v3(termP.x, termP.y - 4.2, termP.z);
    const bMesh = new THREE.Mesh(new THREE.SphereGeometry(2.6, 28, 20), tissue({ color: '#f0bd88', roughness: 0.35, wet: 0.5, rim: 1.0, rimColor: '#ffd8a8', transparent: true, opacity: 0.55, side: THREE.FrontSide, bump: 0.1, bumpScale: 2 }));
    bMesh.scale.set(1, 0.85, 1); bMesh.position.copy(bouton); bMesh.userData.part = 'synapse'; bMesh.renderOrder = 2; scene.add(bMesh);
    const NV = 46, vesicles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.26, 10, 8), tissue({ color: '#c8e6ff', roughness: 0.2, wet: 0.6, rim: 1.0, rimColor: '#e8f6ff', emissive: '#1a3a5a' }), NV);
    vesicles.userData.part = 'synaptic-vesicle';
    const vPos = []; for (let i = 0; i < NV; i++) { const d = v3(rng.normal(), rng.normal() * 0.8 - 0.35, rng.normal()).normalize().multiplyScalar(rng.range(0.4, 1.9)); vPos.push(bouton.clone().add(d)); }
    scene.add(vesicles);
    const postY = bouton.y - 2.6 * 0.85 - 0.7 - 1.7;   // the dendrite below: its top 0.7 below the bouton (the cleft, much widened here)
    const postPts = [[-70, postY - 4, -25, 1.9], [-25, postY, -8, 1.8], [bouton.x, postY, bouton.z, 1.7], [30, postY + 2, 12, 1.7], [75, postY + 6, 28, 1.6]];
    const postMat = tissue({ color: '#9b86e0', roughness: 0.42, wet: 0.35, rim: 0.9, rimColor: '#c2b4ff', emissive: '#100828', bump: 0.15, bumpScale: 0.8, mottle: 0.1 });
    const post = new THREE.Mesh(tube(postPts, { radial: Math.round(18 * D), per: 8, caps: true }), postMat); post.userData.part = 'dendrite'; scene.add(post);
    // receptors on the far side of the cleft, that light when the transmitter reaches them
    const NR = 60, receptors = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.09, 0.32, 6), tissue({ color: '#bfa8ff', rim: 1, rimColor: '#e6dcff', emissive: '#22104a' }), NR);
    const rPos = []; for (let i = 0; i < NR; i++) { const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * 1.6; const p = v3(bouton.x + Math.cos(a) * rr, postY + 1.7 + 0.1, bouton.z + Math.sin(a) * rr); rPos.push(p); sm.compose(p, sq.identity(), one); receptors.setMatrixAt(i, sm); }
    receptors.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NR * 3).fill(1), 3);
    receptors.userData.part = 'synapse'; scene.add(receptors);
    // the transmitter: a puff of specks across the cleft
    const NT = 400, tg = new THREE.BufferGeometry(), tp = new Float32Array(NT * 3), tA = new Float32Array(NT);
    tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setAttribute('aAlpha', new THREE.BufferAttribute(tA, 1));
    const pointsMat = (color, size) => new THREE.ShaderMaterial({
      uniforms: { uTex: { value: softDot(64) }, uScale: { value: 400 }, uSize: { value: size }, uColor: { value: new THREE.Color(color) } },
      vertexShader: 'attribute float aAlpha; uniform float uScale, uSize; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = aAlpha; gl_PointSize = min(uSize * uScale / max(-mv.z, 0.05), 18.0); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D uTex; uniform vec3 uColor; varying float vA; void main(){ float a = texture2D(uTex, gl_PointCoord).r * vA; if (a < 0.01) discard; gl_FragColor = vec4(uColor * a, 1.0); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const tMat = pointsMat(new THREE.Color('#9ff0ff').multiplyScalar(2.2), 0.12);
    const transmitter = new THREE.Points(tg, tMat); transmitter.frustumCulled = false; transmitter.userData.part = 'neurotransmitter'; scene.add(transmitter);
    const TT = Array.from({ length: NT }, () => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), t: 2 }));
    const release = () => { for (const x of TT) { const v = vPos[Math.floor(rng() * NV)]; x.a.set(v.x + rng.normal() * 0.4, bouton.y - 2.0, v.z + rng.normal() * 0.4); const r = rPos[Math.floor(rng() * NR)]; x.b.copy(r).add(v3(rng.normal() * 0.15, 0.1, rng.normal() * 0.15)); x.t = -rng() * 0.5; } };

    // ---- the neighbours: other neurons in the dark, dimmer and cooler, each now and then firing
    const neighbours = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + rng.range(-0.3, 0.3), dist = rng.range(70, 190), c = v3(Math.cos(a) * dist, rng.range(-260, 220), Math.sin(a) * dist);
      const m = tissue({ color: rng.pick(['#7f6ed0', '#6f8ee0', '#9a74c8']), roughness: 0.45, wet: 0.3, rim: 1.0, rimColor: '#b7a8ff', emissive: '#0c0820', bump: 0.15, bumpScale: 0.6, pulse: false });
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.IcosahedronGeometry(rng.range(7, 10), 3), m); body.scale.set(1, 1.25, 1); g.add(body);
      for (const b of branches({ rng, origin: v3(0, 8, 0), dir: v3(rng.normal() * 0.2, 1, rng.normal() * 0.2).normalize(), length: rng.range(140, 260), radius: 2, depth: 1, split: 2, spread: 0.5, shrink: 0.6, taper: 0.6, steps: 5, wander: 0.15 })) g.add(new THREE.Mesh(tube(b.pts, { radial: 6, per: 4 }), m));
      for (let k = 0; k < 4; k++) { const d = v3(rng.normal(), rng.range(-0.8, 0), rng.normal()).normalize(); for (const b of branches({ rng, origin: d.clone().multiplyScalar(6), dir: d, length: rng.range(40, 70), radius: 1.3, depth: 1, split: 2, spread: 0.6, shrink: 0.7, taper: 0.7, steps: 4, wander: 0.3 })) g.add(new THREE.Mesh(tube(b.pts, { radial: 5, per: 3 }), m)); }
      g.add(new THREE.Mesh(tube([[0, -9, 0, 0.8], [rng.normal() * 6, -120, rng.normal() * 6, 0.7], [rng.normal() * 12, -280, rng.normal() * 12, 0.7]], { radial: 5, per: 4 }), m));
      g.position.copy(c); g.rotation.y = rng() * 6; g.traverse((o) => { if (o.isMesh) o.userData.part = 'neuron'; }); scene.add(g);
      neighbours.push({ m, phase: rng() * 10, rate: rng.range(0.15, 0.4) });
      if (i % 3 === 2) await ctx.yield();
    }

    // ---- glia and blood: an astrocyte with its end-feet on a capillary, an oligodendrocyte wrapping the myelin
    const astroMat = tissue({ color: '#6fd0c0', roughness: 0.45, wet: 0.3, rim: 0.9, rimColor: '#a8fff0', emissive: '#04201c', bump: 0.15, bumpScale: 0.8, pulse: false });
    const capPts = [[-140, 60, -60, 3.6], [-60, 30, -30, 3.6], [-28, 12, 24, 3.6], [10, -20, 70, 3.6], [60, -40, 130, 3.6]];
    const capMat = tissue({ color: '#c8323e', roughness: 0.3, wet: 0.6, rim: 0.6, rimColor: '#ff9090', transparent: true, opacity: 0.45, side: THREE.DoubleSide, bump: 0.1, bumpScale: 1 });
    const capillary = new THREE.Mesh(tube(capPts, { radial: 22, per: 8, caps: false }), capMat); capillary.userData.part = 'capillary'; capillary.renderOrder = 1; scene.add(capillary);
    const capCurve = centreLine(capPts).curve;
    const cells = flow({ curve: capCurve, geometry: redCellGeometry(7.8, 24), material: tissue({ color: '#d42a34', roughness: 0.4, wet: 0.5, rim: 0.4, rimColor: '#ff7070' }), count: 22, radius: 1.2, speed: 0.012, rng: rng.fork('rbc'), tumble: 0.6 });
    cells.object.userData.part = 'red-blood-cell'; scene.add(cells.object);
    const astro = v3(-26, 30, 14);
    const astroG = new THREE.Group(); astroG.add(new THREE.Mesh(new THREE.IcosahedronGeometry(5, 3), astroMat));
    for (let k = 0; k < 22; k++) {
      const d = v3(rng.normal(), rng.normal(), rng.normal()).normalize();
      for (const b of branches({ rng, origin: astro.clone().addScaledVector(d, 4), dir: d, length: rng.range(18, 40), radius: 0.8, depth: 1, split: 2, spread: 0.7, shrink: 0.7, taper: 0.6, steps: 4, wander: 0.4 })) astroG.add(new THREE.Mesh(tube(b.pts, { radial: 5, per: 3 }), astroMat));
    }
    // end-feet: three processes reaching out to wrap the capillary
    for (const u of [0.38, 0.42, 0.47]) { const q = capCurve.getPointAt(u); astroG.add(new THREE.Mesh(tube([[astro.x, astro.y, astro.z, 0.9], [(astro.x + q.x) / 2, (astro.y + q.y) / 2 + 3, (astro.z + q.z) / 2, 0.8], [q.x, q.y + 3.2, q.z, 1.4]], { radial: 7, per: 5 }), astroMat)); }
    astroG.children[0].position.copy(astro); astroG.traverse((o) => { if (o.isMesh) o.userData.part = 'astrocyte'; }); scene.add(astroG);
    // the oligodendrocyte: a small body beside the axon, its arms reaching to three sheaths
    const oligo = v3(24, -205, 18), oligoMat = tissue({ color: '#c9d4ff', roughness: 0.4, wet: 0.4, rim: 0.9, rimColor: '#e6ecff', emissive: '#0a1030', pulse: false });
    const oligoG = new THREE.Group(); const ob = new THREE.Mesh(new THREE.IcosahedronGeometry(4.2, 3), oligoMat); ob.position.copy(oligo); oligoG.add(ob);
    for (const k of [1, 2, 3]) { const s = segStart + (INTER + GAP) * k + INTER / 2; if (s > axonLine.L - 30) continue; const q = axonLine.curve.getPointAt(s / axonLine.L); oligoG.add(new THREE.Mesh(tube([[oligo.x, oligo.y, oligo.z, 0.8], [(oligo.x + q.x) / 2 + 4, (oligo.y + q.y) / 2, (oligo.z + q.z) / 2 + 3, 0.55], [q.x + 1.6, q.y, q.z + 1.2, 0.5]], { radial: 6, per: 5 }), oligoMat)); }
    oligoG.traverse((o) => { if (o.isMesh) o.userData.part = 'oligodendrocyte'; }); scene.add(oligoG);

    // ---- inputs: sparks arriving at the spines, faster before the cell fires
    const NI = 260, ig = new THREE.BufferGeometry(), ip = new Float32Array(NI * 3), iA = new Float32Array(NI), iPh = new Float32Array(NI);
    for (let i = 0; i < NI; i++) { const p = spineAt[Math.floor(rng() * spineAt.length)]; ip[i * 3] = p.x; ip[i * 3 + 1] = p.y; ip[i * 3 + 2] = p.z; iPh[i] = rng() * 50; }
    ig.setAttribute('position', new THREE.BufferAttribute(ip, 3)); ig.setAttribute('aAlpha', new THREE.BufferAttribute(iA, 1));
    const iMat = pointsMat(new THREE.Color('#ffe3a0').multiplyScalar(2.6), 0.9);
    const inputs = new THREE.Points(ig, iMat); inputs.frustumCulled = false; scene.add(inputs);

    // ---- light: dim and cool, a warm lamp with the traveller
    scene.add(new THREE.HemisphereLight('#8090ff', '#1a0c18', 0.35));
    const lamp = new THREE.PointLight('#ffe8d0', 80, 240, 1.3); scene.add(lamp);
    const somaLight = new THREE.PointLight('#bfe6ff', 0, 90, 1.6); somaLight.position.set(0, 2, 0); scene.add(somaLight);
    const dust = motes({ count: 300, box: 120, color: '#9fb4ff', size: 0.5, rng: rng.fork('ecs'), drift: [0, 0.4, 0], intensity: 0.6 });
    scene.add(dust.object);

    // ---- the flight
    const route = [[34, 520, 46], [16, 430, 20], [14, 330, 16], [12, 220, 14], [13, 110, 15], [18, 40, 22], [26, 2, 12], [16, -24, 15], [9, -70, 11],
      [8, -170, 8], [9, -290, 9], [7, -410, 8], [8, -530, 8], [6, -620, 6], [5.5, -650, 4.5], [bouton.x + 4.2, bouton.y - 2.4, bouton.z + 3.0]];
    const R0 = new Route(route);
    const at = (p, lead) => clamp((R0.nearest(p).dist - lead) / R0.length, 0.02, 0.97);
    const stop = (part, anchor, lead, look, r) => ({ part, anchor: anchor.clone(), at: at(anchor, lead), look, r });
    const stops = [
      stop('dendrite', apical.line.curve.getPointAt(0.82), 40, 0.25, 30),
      stop('dendritic-spine', spineAt.slice().sort((a, b) => Math.abs(a.y - 240) + Math.abs(a.x - 10) - Math.abs(b.y - 240) - Math.abs(b.x - 10))[0], 25, 0.35, 6),
      stop('pyramidal-neuron', v3(0, 30, 0), 90, 0.3, 60),
      stop('astrocyte', astro, 30, 0.35, 20),
      stop('capillary', capCurve.getPointAt(0.45), 30, 0.2, 20),
      stop('soma', v3(0, 2, 0), 25, 0.45, 25),
      stop('axon-hillock', v3(0, -14, 0), 14, 0.4, 10),
      stop('axon', axonLine.curve.getPointAt(80 / axonLine.L), 25, 0.2, 15),
      stop('myelin-sheath', axonLine.curve.getPointAt((segStart + INTER * 1.5) / axonLine.L), 30, 0.25, 12),
      stop('oligodendrocyte', oligo, 30, 0.35, 15),
      stop('node-of-ranvier', axonLine.curve.getPointAt(nodes[3] / axonLine.L), 15, 0.35, 6),
      stop('action-potential', axonLine.curve.getPointAt(nodes[5] / axonLine.L), 30, 0.15, 10),
      stop('synaptic-vesicle', bouton, 14, 0.35, 5),
      stop('synapse', v3(bouton.x, bouton.y - 2.6, bouton.z), 6, 0.45, 4),
      stop('neurotransmitter', v3(bouton.x, bouton.y - 3.0, bouton.z), 2.5, 0.2, 3),
    ];

    // ---- the firing cycle: inputs gather, the cell body glows, the impulse fires and leaps down the axon, the synapse
    // releases. One cycle every few seconds, slowed so you can follow it.
    const CYC = 5.5, hop = 0.32;   // seconds per cycle; seconds per leap from node to node
    let cyc = 0, lastRelease = -1;
    const dendPulse = [0, 0.25, 0.5, 0.75];
    return {
      scene, route, duration: 92, stops,
      camera: { fov: 66, near: 0.05, far: 2500, ahead: 26, sway: 0.5, bank: 0.25 },
      portal: { radius: 1.1, color: '#cfe6ff', glow: 1.1 },
      look: { exposure: 1.1, bloom: 0.85, threshold: 0.72, saturation: 1.05, contrast: 1.08, tint: '#f2f0ff', shadows: '#05061a', vignette: 0.5, grain: 0.03, fringe: 0.003 },
      pace: (u) => 1.0 - 0.35 * smoothstep(0.28, 0.36, u) * (1 - smoothstep(0.42, 0.48, u)) - 0.55 * smoothstep(0.88, 0.97, u),
      update(dt, t, camera, u) {
        lamp.position.copy(camera.position);
        // nearer the synapse everything is small: the lamp gentler
        lamp.intensity = 80 * (1 - 0.9 * smoothstep(0.86, 0.97, u ?? 0));
        cyc += dt; const c = (cyc % CYC) / CYC, sinceFire = (cyc % CYC) - CYC * 0.4;
        // inputs: random flickers at the spines, quickening toward the moment of firing
        const urge = 0.25 + 0.75 * smoothstep(0.0, 0.38, c) * (1 - smoothstep(0.4, 0.45, c));
        for (let i = 0; i < NI; i++) { const f = Math.sin(t * (3 + urge * 9) + iPh[i]) * 0.5 + 0.5; iA[i] = Math.pow(f, 30) * urge; }
        ig.attributes.aAlpha.needsUpdate = true;
        // the signals running down the dendrites toward the cell body
        for (const d of dends) { const U = d.mat.userData.uniforms; const L = d.line.L; for (let k = 0; k < 4; k++) U.uPulse.value.setComponent(k, (1 - ((t * 0.22 + dendPulse[k] + d.line.L * 0.001) % 1)) * L * 1.1 - 0.05 * L); U.uTime.value = t; }
        // the cell body gathers, glows, fires
        const glow = smoothstep(0.2, 0.4, c) * (1 - smoothstep(0.4, 0.5, c));
        soma.material.userData.uniforms.uGlow.value = glow * 1.6; somaLight.intensity = 400 * glow;
        // the impulse: born at the hillock, then leaping from node to node (saltatory conduction)
        const AU = axon.material.userData.uniforms, MU = myelinMat.userData.uniforms;
        if (sinceFire >= 0) {
          const k = Math.floor(sinceFire / hop), f = (sinceFire % hop) / hop;
          const s = k === 0 ? hillockS + (segStart - hillockS) * f : nodes[Math.min(nodes.length - 1, k - 1)] ?? 1e4;
          AU.uPulse.value.set(k <= nodes.length ? s : -1e4, -1e4, -1e4, -1e4);
          MU.uPulse.value.set(k >= 1 && k <= nodes.length ? s + INTER * 0.5 * f : -1e4, -1e4, -1e4, -1e4);
          // the impulse reaches the terminal: vesicles release their transmitter
          if (k === nodes.length + 1 && lastRelease !== Math.floor(cyc / CYC)) { lastRelease = Math.floor(cyc / CYC); release(); }
        } else { AU.uPulse.value.set(-1e4, -1e4, -1e4, -1e4); MU.uPulse.value.set(-1e4, -1e4, -1e4, -1e4); }
        // the transmitter crosses the cleft; receptors light as it lands
        let landed = 0;
        for (let i = 0; i < NT; i++) { const x = TT[i]; x.t += dt * 0.9; const e = clamp(x.t, 0, 1); const p = x.a.clone().lerp(x.b, 1 - (1 - e) * (1 - e)); tp[i * 3] = p.x; tp[i * 3 + 1] = p.y; tp[i * 3 + 2] = p.z; tA[i] = x.t >= 0 && x.t < 1.6 ? (x.t < 1 ? 1 : 1 - (x.t - 1) / 0.6) : 0; if (x.t >= 1 && x.t < 1.6) landed++; }
        tg.attributes.position.needsUpdate = true; tg.attributes.aAlpha.needsUpdate = true;
        const lit = Math.min(1, landed / (NT * 0.6)); const rc = new THREE.Color('#ffffff').lerp(new THREE.Color('#fff2a0'), lit);
        for (let i = 0; i < NR; i++) receptors.setColorAt(i, rc.clone().multiplyScalar(1 + 2.5 * lit)); receptors.instanceColor.needsUpdate = true;
        // vesicles jostle
        for (let i = 0; i < NV; i++) { sm.compose(vPos[i].clone().add(v3(Math.sin(t * 1.3 + i) * 0.05, Math.cos(t * 1.1 + i * 2) * 0.05, 0)), sq.identity(), one); vesicles.setMatrixAt(i, sm); }
        vesicles.instanceMatrix.needsUpdate = true;
        // the neighbours fire now and then
        for (const n of neighbours) n.m.userData.uniforms.uGlow.value = Math.pow(Math.max(0, Math.sin(t * n.rate + n.phase)), 40) * 1.4;
        cells.update(dt); dust.update(dt, t, camera);
        for (const m of [iMat, tMat]) m.uniforms.uScale.value = (ctx.mobile ? 600 : 900) / Math.tan((camera.fov * Math.PI) / 360) * 0.5;
      },
      dispose() { for (const m of [iMat, tMat]) m.uniforms.uTex.value.dispose(); dust.object.material.uniforms.uTex.value.dispose(); },
    };
  },
};

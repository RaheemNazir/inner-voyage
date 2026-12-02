// The body's major nerves, which BodyParts3D lacks, traced along this body's own landmarks: each runs beside the artery
// it travels with (the artery's centre line, moved aside), past the bony points where it is known to lie (behind the
// medial epicondyle, round the fibular neck, below piriformis), and is swept as a smooth tube. The paths follow standard
// anatomy texts; they are drawn, not segmented from a scan, so they are placed to within a centimetre or two.
const V = (x, y, z) => [x, y, z];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a) => Math.hypot(a[0], a[1], a[2]), nrm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// a smooth tube along points (Catmull–Rom through them), its radius going from r0 to r1
export function sweep(pts, r0, r1 = r0, seg = 10) {
  if (pts.length < 2) return null;
  const P = [pts[0], ...pts, pts[pts.length - 1]], curve = [];
  for (let i = 1; i < P.length - 2; i++) {
    const a = P[i - 1], b = P[i], c = P[i + 1], d = P[i + 2], n = Math.max(2, Math.ceil(len(sub(c, b)) / 0.6));
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; curve.push([0, 1, 2].map((j) => 0.5 * (2 * b[j] + (-a[j] + c[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t3))); }
  }
  curve.push(P[P.length - 2]);
  const N = curve.length, pos = [], idx = [];
  let normal = null;
  for (let i = 0; i < N; i++) {
    const T = nrm(sub(curve[Math.min(N - 1, i + 1)], curve[Math.max(0, i - 1)]));
    if (!normal) { const up = Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; normal = nrm(cross(T, up)); }
    else normal = nrm(sub(normal, T.map((x) => x * dot(normal, T))));   // carried along (parallel transport)
    const B = cross(T, normal), r = r0 + (r1 - r0) * (i / (N - 1));
    for (let k = 0; k < seg; k++) { const a = (k / seg) * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r; pos.push(curve[i][0] + normal[0] * c + B[0] * s, curve[i][1] + normal[1] * c + B[1] * s, curve[i][2] + normal[2] * c + B[2] * s); }
  }
  for (let i = 0; i < N - 1; i++) for (let k = 0; k < seg; k++) { const a = i * seg + k, b = i * seg + ((k + 1) % seg), c = a + seg, d = b + seg; idx.push(a, c, b, b, c, d); }
  // round the ends with a point each
  const capA = pos.length / 3; pos.push(...curve[0]); for (let k = 0; k < seg; k++) idx.push(capA, k, (k + 1) % seg);
  const capB = pos.length / 3, last = (N - 1) * seg; pos.push(...curve[N - 1]); for (let k = 0; k < seg; k++) idx.push(capB, last + ((k + 1) % seg), last + k);
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

export function majorNerves(parts, log = console.log) {
  const by = (re) => parts.filter((p) => re.test(p.name));
  const all = (re) => { const out = []; for (const p of by(re)) for (let i = 0; i < p.pos.length; i += 3) out.push([p.pos[i], p.pos[i + 1], p.pos[i + 2]]); return out; };
  const best = (re, score) => { let b = null, s = -1e9; for (const q of all(re)) { const v = score(q); if (v > s) { s = v; b = q; } } if (!b) throw new Error('no landmark ' + re); return b; };
  const mid = (re) => { const q = all(re); if (!q.length) throw new Error('no part ' + re); const c = [0, 0, 0]; for (const p of q) for (let k = 0; k < 3; k++) c[k] += p[k] / q.length; return c; };
  // a part's centre line: its points binned along its length and averaged, from its upper end to its lower
  const line = (re, n = 8, byY = true) => {
    const q = all(re); if (q.length < 6) throw new Error('no vessel ' + re);
    let lo = 1e9, hi = -1e9; for (const p of q) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
    const bins = Array.from({ length: n }, () => [0, 0, 0, 0]);
    for (const p of q) { const k = Math.min(n - 1, Math.floor(((hi - p[1]) / (hi - lo + 1e-6)) * n)); bins[k][0] += p[0]; bins[k][1] += p[1]; bins[k][2] += p[2]; bins[k][3]++; }
    return bins.filter((b) => b[3]).map((b) => [b[0] / b[3], b[1] / b[3], b[2] / b[3]]);
  };
  const off = (pts, d) => pts.map((p) => add(p, d));
  const out = [];
  const nerve = (id, name, side, pts, r0, r1, extra) => { const m = sweep(pts, r0, r1); if (m) out.push({ id: 'IV-n-' + id + '-' + side, fma: '', name: (side === 'mid' ? '' : side[0].toUpperCase() + side.slice(1) + ' ') + name, layer: 'nerves', system: 'nervous', tissue: 'nerve', side, pos: m.pos, idx: m.idx, extra: { made: 1, ...(extra || {}) } }); };
  const tryN = (label, fn) => { try { fn(); } catch (e) { log('nerve', label, 'not drawn:', e.message); } };

  for (const [S, side, sx] of [['right', 'right', -1], ['left', 'left', 1]]) {
    const R = (s) => new RegExp('^' + S + ' ' + s + '$', 'i'), RS = (s) => new RegExp('^' + S + ' ' + s, 'i'), of = (s) => new RegExp(s + ' of ' + S + ' ', 'i');
    const med = [-sx, 0, 0];   // toward the midline
    // ---- the upper limb: the brachial plexus and its five nerves
    tryN('upper limb ' + side, () => {
      const root = (lv) => best(new RegExp('^spinal nerve ' + lv + ' \\(' + side + '\\)$', 'i'), (p) => sx * p[0]);
      const roots = ['C5', 'C6', 'C7', 'C8', 'T1'].map((lv) => { try { return root(lv); } catch (e) { return null; } }).filter(Boolean);
      const scA = mid(R('scalenus anterior')), scM = mid(R('scalenus medius')), clav = mid(R('clavicle')), ax = line(RS('axillary artery'), 5), br = line(RS('brachial artery'), 8);
      const gap = add(mix(scA, scM, 0.5), [0, -2.5, 0]), behindClav = add(clav, [0, -1.2, -1.6]);
      for (const r of roots) nerve('plexus-root', 'Brachial plexus (roots and trunks)', side, [r, gap, behindClav], 0.22, 0.28, { group: 'Brachial plexus' });
      const cordStart = ax[0], hum = all(R('humerus')); let hlo = 1e9, hhi = -1e9; for (const p of hum) { hlo = Math.min(hlo, p[1]); hhi = Math.max(hhi, p[1]); }
      const humAt = (f, score) => best(R('humerus'), (p) => -Math.abs(p[1] - (hlo + (hhi - hlo) * f)) * 4 + score(p));
      const medEpi = best(R('humerus'), (p) => (p[1] < hlo + (hhi - hlo) * 0.12 ? -sx * p[0] : -1e9)), latEpi = best(R('humerus'), (p) => (p[1] < hlo + (hhi - hlo) * 0.12 ? sx * p[0] : -1e9));
      const wristR = best(R('radius'), (p) => -p[1]), wristU = best(R('ulna'), (p) => -p[1]), wrist = add(mix(wristR, wristU, 0.5), [0, 0.5, 1.4]);
      const fingers = (f) => mid(new RegExp('proximal phalanx of ' + S + ' ' + f + ' finger', 'i'));
      const cubital = add(br[br.length - 1], [0, -1, 0.5]);
      nerve('median', 'Median nerve', side, [behindClav, add(cordStart, [0, 0, 0.8]), ...off(br, [-sx * 0.0 + med[0] * 0.8, 0, 0.5]), cubital, add(mix(cubital, wrist, 0.5), [0, 0, -0.4]), wrist, add(wrist, [0, -2.5, 0.3]), fingers('index'), add(wrist, [0, -2.5, 0.3]), fingers('middle')], 0.3, 0.18);
      const ulnA = line(RS('ulnar artery'), 6), pis = mid(R('pisiform'));
      nerve('ulnar', 'Ulnar nerve', side, [behindClav, add(cordStart, [med[0] * 1.2, -0.5, 0]), ...off(br.slice(0, 4), [med[0] * 1.5, 0, -0.5]), add(medEpi, [med[0] * 0.2, 0.8, -1.2]), add(medEpi, [0, -1.5, -0.8]), ...off(ulnA.slice(1), [med[0] * 0.7, 0, 0]), add(pis, [-sx * -0.7, 0, 0.6]), fingers('little')], 0.27, 0.16);
      const radA = line(RS('radial artery'), 6);
      nerve('radial', 'Radial nerve', side, [behindClav, add(cordStart, [0, -0.5, -1.2]), add(humAt(0.72, (p) => -p[2]), [0, 0, -0.8]), add(humAt(0.5, (p) => -p[2] + sx * p[0] * 0.6), [0, 0, -0.5]), add(humAt(0.3, (p) => sx * p[0]), [sx * 0.8, 0, 0.6]), add(latEpi, [sx * 0.2, 1.5, 1.4]), ...off(radA.slice(1), [sx * 0.6, 0, 0.2]), add(wristR, [sx * 0.5, 0.5, -0.5])], 0.3, 0.16);
      const cb = mid(R('coracobrachialis')), brach = mid(R('brachialis'));
      nerve('musculocutaneous', 'Musculocutaneous nerve', side, [add(cordStart, [0, 0, 1]), cb, add(brach, [0, 0, 1.4]), add(latEpi, [sx * 0.5, 0.5, 2.2]), add(mix(latEpi, wristR, 0.5), [sx * 0.6, 0, 1.4])], 0.22, 0.14);
      nerve('axillary', 'Axillary nerve', side, [add(cordStart, [0, -0.5, -1]), add(humAt(0.86, (p) => -p[2]), [0, 0, -0.6]), add(humAt(0.84, (p) => sx * p[0]), [sx * 1.2, 0, 0])], 0.22, 0.16);
    });
    // ---- the lower limb: femoral (with the saphenous), obturator, sciatic, tibial, common fibular, sural
    tryN('lower limb ' + side, () => {
      const root = (lv) => best(new RegExp('^spinal nerve ' + lv + ' \\(' + side + '\\)$', 'i'), (p) => sx * p[0]);
      const ps = line(RS('psoas major'), 6), fa = line(RS('femoral artery'), 8);
      const top = fa[0];
      const L3 = root('L3'), L4 = root('L4');
      nerve('femoral', 'Femoral nerve', side, [L3, add(ps[Math.floor(ps.length * 0.6)], [sx * 1.2, 0, 0.4]), add(ps[ps.length - 1], [sx * 1.4, 0, 1]), add(top, [sx * 1.3, 0.5, 0]), add(fa[1], [sx * 1.6, 0, 0.4])], 0.35, 0.28);
      const gsv = line(RS('great saphenous vein'), 10), mMal = best(R('tibia'), (p) => -p[1] - sx * p[0] * 0.3);
      nerve('saphenous', 'Saphenous nerve', side, [add(fa[1], [sx * 0.4, 0, 0.8]), ...off(fa.slice(2, 6), [med[0] * 0.6, 0, 0.6]), ...gsv.slice(Math.floor(gsv.length * 0.45)).map((p) => add(p, [0, 0, -0.6])), add(mMal, [0, 0, 1.2])], 0.16, 0.12);
      const obt = mid(RS('obturator externus')), addB = mid(RS('adductor brevis'));
      nerve('obturator', 'Obturator nerve', side, [L4, add(ps[Math.floor(ps.length * 0.7)], [med[0] * 1.5, 0, -0.5]), add(obt, [med[0] * 0.5, 1.5, 0]), obt, add(addB, [0, 0, 1.2])], 0.25, 0.18);
      const pir = all(RS('piriformis')); let pirLow = pir[0]; for (const p of pir) if (p[1] < pirLow[1]) pirLow = p;
      const sac = best(/^sacrum$/i, (p) => sx * p[0] + p[2] * 0.3 - Math.abs(p[1] - (pirLow[1] + 3)) * 2);
      const gt = best(R('femur'), (p) => sx * p[0] * 1 + p[1] * 0.4), it = best(/hip bone|ischium/i, (p) => (sx * p[0] > 0 ? -p[1] - p[2] * 0.2 : -1e9));
      const fem = line(R('femur'), 10), knee = fem[fem.length - 1];
      const thigh = fem.slice(2, 8).map((p) => add(p, [sx * 0.3, 0, -3.6]));
      const split = add(mix(fem[7], knee, 0.4), [0, 0, -3.8]);
      nerve('sciatic', 'Sciatic nerve', side, [L4, add(sac, [0, 0, -0.5]), add(pirLow, [0, -0.6, 0.6]), add(mix(gt, it, 0.55), [0, 0, -0.8]), ...thigh, split], 0.6, 0.5);
      const pop = line(RS('popliteal artery'), 4), pt = line(RS('posterior tibial artery'), 6);
      nerve('tibial', 'Tibial nerve', side, [split, ...off(pop, [0, 0, -0.8]), ...off(pt, [sx * 0.4, 0, -0.5]), add(mMal, [0, -1, -1.8]), add(mMal, [-sx * -0.8, -3, 1.5])], 0.4, 0.22);
      const fib = all(R('fibula')); let fibTop = fib[0], fibLow = fib[0]; for (const p of fib) { if (p[1] > fibTop[1]) fibTop = p; if (p[1] < fibLow[1]) fibLow = p; }
      const neck = add(fibTop, [sx * 0.5, -3, 0]);
      nerve('common-fibular', 'Common fibular nerve', side, [split, add(mix(split, fibTop, 0.6), [sx * 1.2, 0, -0.5]), add(fibTop, [sx * 1.0, 0.5, -0.8]), add(neck, [sx * 0.6, 0, 0.3])], 0.33, 0.28);
      const at = line(RS('anterior tibial artery'), 6);
      nerve('deep-fibular', 'Deep fibular nerve', side, [add(neck, [sx * 0.5, 0, 0.5]), ...off(at.slice(1), [sx * 0.4, 0, 0.3]), add(at[at.length - 1], [0, -2, 2])], 0.2, 0.14);
      nerve('superficial-fibular', 'Superficial fibular nerve', side, [add(neck, [sx * 0.6, 0, 0.4]), add(mix(fibTop, fibLow, 0.4), [sx * 1.4, 0, 0.6]), add(mix(fibTop, fibLow, 0.8), [sx * 1.0, 0, 1.6]), add(fibLow, [-sx * 1.0, -2, 3.6])], 0.17, 0.12);
      nerve('sural', 'Sural nerve', side, [add(pop[pop.length - 1], [0, -1, -2.2]), add(mix(pop[pop.length - 1], fibLow, 0.5), [med[0] * -0.5, 0, -3.2]), add(fibLow, [0, 0, -1.4]), add(fibLow, [sx * 0.3, -2, 1.5])], 0.15, 0.11);
    });
    // ---- the neck and chest: vagus (with its recurrent laryngeal branch), phrenic, accessory, sympathetic trunk, intercostals
    tryN('vagus ' + side, () => {
      const ijv = line(RS('internal jugular vein'), 6), cca = line(RS('common carotid artery'), 6), eso = line(/esophag/i, 8), stom = mid(/^stomach$/i);
      const sheath = cca.map((p, i) => add(mix(p, ijv[Math.min(i, ijv.length - 1)], 0.5), [0, 0, -0.7]));
      const bron = mid(side === 'right' ? /right main bronchus|bronchus intermedius/i : /left main bronchus/i);
      const top = add(ijv[0], [med[0] * 0.6, 0.5, 0]);
      const below = eso.filter((p) => p[1] < bron[1] - 1).map((p) => add(p, [sx * 0.7, 0, side === 'left' ? 0.8 : -0.6]));
      nerve('vagus', 'Vagus nerve', side, [top, ...sheath, add(bron, [sx * 0.2, 0.5, -2.2]), ...below, add(stom, [0, 2, side === 'left' ? 2 : -1])], 0.24, 0.18);
      // the recurrent laryngeal: round the subclavian artery (right) or the arch of the aorta (left), up beside the windpipe
      const tr = line(/^trachea$/i, 5), hook = side === 'right' ? best(RS('subclavian artery'), (p) => -Math.abs(p[0] + 1.5) * 0.5 - p[1] * 0.1) : best(/arch of aorta|aortic arch|^aorta$|thoracic aorta/i, (p) => (p[0] > 0 ? -p[1] * 0.2 + p[0] * 0.2 - Math.abs(p[1] - 133) : -1e9));
      nerve('recurrent-laryngeal', 'Recurrent laryngeal nerve', side, [add(hook, [0, 0.8, 1]), add(hook, [0, -1.2, 0]), add(hook, [0, 0, -1.4]), ...tr.slice().reverse().map((p) => add(p, [sx * 1.0, 0, -1.2])), add(tr[0], [sx * 0.9, 1.5, -0.6])], 0.12, 0.1);
    });
    tryN('phrenic ' + side, () => {
      const scA = line(R('scalenus anterior'), 5), heart = all(/^wall of (ventricle|right atrium|left atrium)$/i), dia = mid(/^diaphragm$/i);
      let lat = heart[0]; for (const p of heart) if (sx * p[0] > sx * lat[0]) lat = p;
      const C4 = best(new RegExp('^spinal nerve C4 \\(' + side + '\\)$', 'i'), (p) => sx * p[0]);
      nerve('phrenic', 'Phrenic nerve', side, [C4, ...scA.map((p) => add(p, [0, 0, 0.7])), add(lat, [sx * 0.6, 6, 0]), add(lat, [sx * 0.8, 0, 0]), add([lat[0] + sx * 0.5, dia[1] + 2, lat[2]], [0, 0, 0])], 0.16, 0.14);
    });
    tryN('accessory ' + side, () => {
      const ijv = line(RS('internal jugular vein'), 4), scm = line(R('sternocleidomastoid'), 6), trap = mid(new RegExp('descending part of ' + S + ' trapezius', 'i'));
      nerve('accessory', 'Accessory nerve', side, [add(ijv[0], [0, 0.2, -0.6]), add(scm[1], [med[0] * 0.8, 0, -0.6]), add(scm[2], [sx * 1.2, 0, -1.2]), add(mix(scm[3], trap, 0.5), [sx * 0.5, 0, 0.5]), add(trap, [0, 0, 1])], 0.14, 0.12);
    });
    tryN('sympathetic trunk ' + side, () => {
      const vs = parts.filter((p) => /cervical vertebra|thoracic vertebra|lumbar vertebra|^axis$/i.test(p.name)).map((p) => { let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p.pos[i + k]); hi[k] = Math.max(hi[k], p.pos[i + k]); } return { lo, hi }; }).sort((a, b) => b.hi[1] - a.hi[1]);
      const pts = vs.map(({ lo, hi }) => [sx * Math.min(2.6, (hi[0] - lo[0]) * 0.32 + 0.6), (lo[1] + hi[1]) / 2, hi[2] - 1.4]);
      nerve('sympathetic', 'Sympathetic trunk', side, pts, 0.14, 0.14);
    });
    tryN('intercostals ' + side, () => {
      for (const [k, ord] of ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh'].entries()) {
        const rib = all(new RegExp('^' + S + ' ' + ord + ' rib$', 'i')); if (rib.length < 10) continue;
        // along the rib, by the angle round the body's axis, at its lower edge
        const bins = Array.from({ length: 10 }, () => []);
        let a0 = 1e9, a1 = -1e9; const ang = (p) => Math.atan2(p[2] - 8, sx * p[0]); for (const p of rib) { const a = ang(p); a0 = Math.min(a0, a); a1 = Math.max(a1, a); }
        for (const p of rib) bins[Math.min(9, Math.floor(((ang(p) - a0) / (a1 - a0 + 1e-6)) * 10))].push(p);
        const pts = bins.filter((b) => b.length).map((b) => { let lowest = b[0]; for (const p of b) if (p[1] < lowest[1]) lowest = p; const c = b.reduce((s, p) => add(s, p), [0, 0, 0]).map((x) => x / b.length); return [c[0] * 0.97, lowest[1] - 0.15, c[2]]; });
        nerve('intercostal-' + (k + 1), 'Intercostal nerve T' + (k + 1), side, pts, 0.11, 0.09, { group: 'Intercostal nerves' });
      }
    });
    // ---- the face: the facial nerve fanning out from the parotid
    tryN('facial ' + side, () => {
      const ear = mid(new RegExp('external ear', 'i')), earS = all(/external ear/i).filter((p) => sx * p[0] > 0), e = earS.length ? earS.reduce((s, p) => add(s, p), [0, 0, 0]).map((x) => x / earS.length) : ear;
      const eye = mid(new RegExp('^' + S + ' eyeball$|vitreous body', 'i'));
      const mand = best(/mandible/i, (p) => sx * p[0] * 0.6 - p[1] * 0.5 - p[2] * 0.3);
      const smf = add(e, [-sx * 0.2, -2.6, -0.6]), parotid = add(e, [-sx * 0.6, -2.6, 2.2]);
      const tgt = { temporal: add(eye, [sx * 2.6, 2.6, -0.8]), zygomatic: add(eye, [sx * 1.6, -1.8, 0.2]), buccal: add(eye, [sx * 0.6, -4.6, 0.6]), 'marginal mandibular': add(mand, [-sx * 3.5, -0.2, 3]), cervical: add(mand, [-sx * 0.5, -3.5, 0.5]) };
      nerve('facial', 'Facial nerve (trunk)', side, [smf, parotid], 0.16, 0.16, { group: 'Facial nerve' });
      for (const [nm, t] of Object.entries(tgt)) nerve('facial-' + nm.replace(' ', '-'), nm[0].toUpperCase() + nm.slice(1) + ' branch of facial nerve', side, [parotid, add(mix(parotid, t, 0.5), [0, 0, 0.6]), t], 0.09, 0.06, { group: 'Facial nerve' });
    });
  }
  log('nerves drawn:', out.length);
  return out;
}

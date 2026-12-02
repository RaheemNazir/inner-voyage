// What a teacher draws on the body: the planes it is cut in, the words for directions, the nine regions and four
// quadrants of the abdomen, the places to feel a pulse and to listen to the heart's valves. Every mark is placed from
// the body's own parts (the clavicles, the costal margin, the iliac crests, the arteries themselves), so it sits right
// on this body.
import * as THREE from 'three';

export const OVERLAYS = [
  { id: 'planes', name: 'Planes' },
  { id: 'directions', name: 'Directions' },
  { id: 'abdomen', name: 'Abdominal regions' },
  { id: 'pulses', name: 'Pulse points' },
  { id: 'valves', name: 'Listening to the heart' },
];

const glowMat = (c, o = 0.9) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.6), transparent: true, opacity: o, depthWrite: false }); m.toneMapped = false; return m; };
const lineMat = (c) => new THREE.LineBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.4), transparent: true, opacity: 0.95, depthTest: false });

export function buildOverlays(body) {
  const g = new THREE.Group(); g.name = 'overlays';
  const groups = {}, pins = {};
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const box = (re) => body.boundsOf(body.find(re));
  const skinBox = box(/^skin$/i), height = skinBox.max.y, front = (y) => { const r = box(/rectus abdominis/i); return Math.max(r.max.z + 0.6, 18); };

  // ---- planes: sagittal (median), coronal, transverse (axial), as tinted sheets through the body
  {
    const G = new THREE.Group(), w = 90, h = height + 20, c = V(0, height / 2, 8);
    const sheet = (col, rot, pos, sw, sh) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })); m.rotation.set(...rot); m.position.copy(pos); G.add(m); const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), lineMat(col)); e.rotation.copy(m.rotation); e.position.copy(m.position); G.add(e); };
    sheet('#ff7a6a', [0, Math.PI / 2, 0], V(0, c.y, c.z), 60, h);           // median (midsagittal)
    sheet('#7ac0ff', [0, 0, 0], V(0, c.y, 8), w, h);                         // coronal (frontal)
    sheet('#9cf09c', [-Math.PI / 2, 0, 0], V(0, 112, 8), w, 60);             // transverse (axial, horizontal)
    groups.planes = G;
    pins.planes = [
      { name: 'Median (midsagittal) plane', desc: 'Divides the body into equal right and left halves; any plane parallel to it is sagittal', anchor: V(0, height - 4, 34) },
      { name: 'Coronal (frontal) plane', desc: 'Divides the body into front (anterior) and back (posterior) parts', anchor: V(-40, height - 30, 8) },
      { name: 'Transverse (axial) plane', desc: 'A horizontal slice: upper (superior) from lower (inferior) parts; CT and MRI show these', anchor: V(38, 112, 34) },
    ];
  }
  // ---- directions: arrows and their words, in the anatomical position
  {
    const G = new THREE.Group(), o = V(0, 118, 30), L = 26;
    const arrow = (dir, col) => G.add(new THREE.ArrowHelper(dir.clone().normalize(), o, L, new THREE.Color(col).multiplyScalar(1.5), 4, 2.4));
    arrow(V(0, 1, 0), '#ffd56a'); arrow(V(0, -1, 0), '#ffd56a'); arrow(V(0, 0, 1), '#7ac0ff'); arrow(V(0, 0, -1), '#7ac0ff'); arrow(V(1, 0, 0), '#ff7a6a'); arrow(V(-1, 0, 0), '#ff7a6a');
    for (const a of G.children) { a.line.material.depthTest = false; a.cone.material.depthTest = false; a.renderOrder = 9; }
    groups.directions = G;
    const hand = body.extreme(/right (distal phalanx of middle finger|middle phalanx of middle finger|third metacarpal)/i, (x, y) => -y) || V(-30, 72, 8);
    pins.directions = [
      { name: 'Superior (cranial)', desc: 'Toward the head', anchor: V(0, 118 + L + 2, 30) },
      { name: 'Inferior (caudal)', desc: 'Toward the feet', anchor: V(0, 118 - L - 2, 30) },
      { name: 'Anterior (ventral)', desc: 'Toward the front', anchor: V(0, 118, 30 + L + 2) },
      { name: 'Medial / lateral', desc: 'Toward / away from the midline (the left arrow points to the body\'s left, lateral)', anchor: V(L + 2, 118, 30) },
      { name: 'Proximal / distal', desc: 'Nearer to / further from where a limb attaches: the hand is distal to the elbow', anchor: hand },
      { name: 'Posterior (dorsal)', desc: 'Toward the back. Superficial / deep: nearer to / further from the surface', anchor: V(0, 118, 30 - L - 2) },
    ];
  }
  // ---- the abdomen: two midclavicular lines and the subcostal and transtubercular planes make nine regions; the
  // median and transumbilical lines make four quadrants
  {
    const G = new THREE.Group();
    const clav = body.extreme(/right clavicle/i, (x) => x), mcl = clav ? Math.abs(clav.x) / 2 + 2.2 : 8;   // halfway along the clavicle
    const sub = body.extreme(/tenth costal cartilage|\btenth rib\b/i, (x, y) => -y), subY = sub ? sub.y : 108;  // the costal margin's lowest point
    const crest = body.extreme(/right hip bone/i, (x, y) => y), ttY = crest ? crest.y - 4.2 : 99;            // the tubercles of the iliac crests
    const pub = body.extreme(/hip bone|pubis/i, (x, y, z) => z - Math.abs(x) * 0.5 - y * 0.02), pubY = pub ? pub.y : 84;
    const top = subY + 9, bot = pubY, z = front(), wide = 17;
    const seg = (a, b, col) => { const geo = new THREE.BufferGeometry().setFromPoints([a, b]); const l = new THREE.Line(geo, lineMat(col)); l.renderOrder = 9; G.add(l); };
    for (const s of [-1, 1]) seg(V(s * mcl, top, z), V(s * mcl * 0.75, bot, z), '#ffd56a');
    seg(V(-wide, subY, z), V(wide, subY, z), '#ffd56a'); seg(V(-wide, ttY, z), V(wide, ttY, z), '#ffd56a');
    const umb = (subY + ttY) / 2 - 1.5;
    seg(V(0, top, z + 0.3), V(0, bot, z + 0.3), '#7ac0ff'); seg(V(-wide, umb, z + 0.3), V(wide, umb, z + 0.3), '#7ac0ff');
    groups.abdomen = G;
    const rx = mcl + 5, mY = (subY + ttY) / 2, uY = (top + subY) / 2, lY = (ttY + bot) / 2;
    pins.abdomen = [
      { name: 'Right hypochondrium', desc: 'Liver, gallbladder', anchor: V(-rx, uY, z) }, { name: 'Epigastric', desc: 'Stomach, liver, pancreas', anchor: V(0, uY, z) }, { name: 'Left hypochondrium', desc: 'Stomach, spleen', anchor: V(rx, uY, z) },
      { name: 'Right lumbar (flank)', desc: 'Ascending colon', anchor: V(-rx, mY, z) }, { name: 'Umbilical', desc: 'Small intestine, transverse colon', anchor: V(0, mY, z) }, { name: 'Left lumbar (flank)', desc: 'Descending colon', anchor: V(rx, mY, z) },
      { name: 'Right iliac fossa (inguinal)', desc: 'Caecum, appendix', anchor: V(-rx, lY, z) }, { name: 'Hypogastric (suprapubic)', desc: 'Bladder, sigmoid colon', anchor: V(0, lY, z) }, { name: 'Left iliac fossa (inguinal)', desc: 'Sigmoid colon', anchor: V(rx, lY, z) },
    ];
  }
  // ---- pulses: where each artery runs over something firm, near the surface
  {
    const G = new THREE.Group(), list = [];
    const add = (name, sub, re, score) => { const p = body.extreme(re, score); if (!p) return; list.push({ name, desc: sub, anchor: p }); const d = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 12), glowMat('#ff4a5a')); d.position.copy(p); d.renderOrder = 9; G.add(d); };
    const thy = box(/thyroid cartilage/i), thyY = thy.isEmpty() ? 148 : (thy.min.y + thy.max.y) / 2;
    add('Superficial temporal pulse', 'In front of the ear, over the zygomatic arch', /right superficial temporal artery/i, (x, y) => -Math.abs(y - 158));
    add('Carotid pulse', 'Beside the larynx, in front of sternocleidomastoid, level with the thyroid cartilage', /right common carotid artery/i, (x, y, z) => -Math.abs(y - thyY) + z * 0.2);
    add('Brachial pulse', 'In the cubital fossa, medial to the biceps tendon', /right brachial artery/i, (x, y) => -y);
    add('Radial pulse', 'At the wrist, lateral to the flexor carpi radialis tendon, over the radius', /right radial artery/i, (x, y) => -y);
    add('Ulnar pulse', 'At the wrist, lateral to the pisiform', /right ulnar artery/i, (x, y) => -y);
    add('Femoral pulse', 'Just below the inguinal ligament, midway between the anterior superior iliac spine and the pubic symphysis', /right femoral artery/i, (x, y) => y);
    add('Popliteal pulse', 'Deep in the popliteal fossa, behind the knee (feel with the knee bent)', /right popliteal artery/i, (x, y, z) => -z - Math.abs(y - 48) * 0.3);
    add('Posterior tibial pulse', 'Behind the medial malleolus', /right posterior tibial artery/i, (x, y) => -y);
    add('Dorsalis pedis pulse', 'On the top of the foot, lateral to the extensor hallucis longus tendon', /right dorsalis pedis artery/i, (x, y, z) => z);
    groups.pulses = G; pins.pulses = list;
  }
  // ---- where to listen to the valves (the sounds are heard where the blood carries them, not over the valves)
  {
    const G = new THREE.Group(), list = [];
    const st = box(/sternum|manubrium/i), sx = 1.8, zf = (st.isEmpty() ? 20 : st.max.z) + 0.8;
    const rib = (n) => { const b = box(new RegExp('^(left|right) ' + n + ' costal cartilage$', 'i')); return b.isEmpty() ? null : (b.min.y + b.max.y) / 2; };
    const ics2 = (rib('second') ?? 136) - 1.6, ics4 = (rib('fourth') ?? 128) - 1.6, ics5 = (rib('fifth') ?? 124) - 1.6;
    const clav = body.extreme(/left clavicle/i, (x) => x), mcl = clav ? clav.x / 2 + 2.2 : 8;
    const add = (name, sub, p) => { list.push({ name, desc: sub, anchor: p }); const d = new THREE.Mesh(new THREE.SphereGeometry(1.0, 16, 12), glowMat('#7ac0ff')); d.position.copy(p); d.renderOrder = 9; G.add(d); };
    add('Aortic area', '2nd intercostal space, right sternal edge', V(-(sx + 1.2), ics2, zf));
    add('Pulmonary area', '2nd intercostal space, left sternal edge', V(sx + 1.2, ics2, zf));
    add('Tricuspid area', '4th–5th intercostal space, lower left sternal edge', V(sx + 0.8, ics4, zf));
    add('Mitral area (apex)', '5th intercostal space, midclavicular line: the apex beat', V(mcl, ics5, zf - 2.5));
    groups.valves = G; pins.valves = list;
  }
  for (const k of Object.keys(groups)) { groups[k].visible = false; g.add(groups[k]); }
  return {
    group: g, pins,
    show(id, on) { if (groups[id]) groups[id].visible = on; },
    shown() { return Object.keys(groups).filter((k) => groups[k].visible); },
    dispose() { g.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); },
  };
}

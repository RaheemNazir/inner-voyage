// The showreel: Inner Voyage's best moments, played by the site itself, with captions and a visible pointer, for a
// video of about 75 seconds. It runs on its own clock: each call of __reel.advance() moves everything on by exactly
// one frame (1/fps of a second), however long the computer takes to draw it, so the recording is perfectly smooth.
// Loading a world takes no time on that clock (the picture just dissolves when it is ready). Open the site with
// ?go&showreel and call setup(fps); tools/record/record.mjs does that, takes a picture after every frame and makes
// the MP4. setup(fps, { live: true }) plays it in real time instead, to watch.
import * as THREE from 'three';

const { engine, api, settings } = window.__iv;
const $ = (id) => document.getElementById(id);
const smooth = (k) => k * k * (3 - 2 * k);
const MAKER = 'Abdul Raheem Nazir';

// ---------- the clock ----------
const R = {
  t: 0, dt: 1 / 30, waits: [], anims: [], busy: null, done: false, error: null,
  until(t) { return new Promise((res) => this.waits.push({ t, res })); },
  wait(s) { return this.until(this.t + s); },
  // run fn(k) every frame for secs (k eased from 0 to 1)
  anim(secs, fn, ease = smooth) { return new Promise((res) => this.anims.push({ t0: this.t, secs: Math.max(1e-6, secs), fn, ease, res })); },
  // something that takes time but not video time (loading a world): no frame passes until it is done
  async hold(p) { this.busy = Promise.resolve(p); try { return await this.busy; } finally { this.busy = null; } },
  async advance() {
    if (this.busy) await this.busy.catch(() => {});
    window.__iv.step(this.dt);
    this.t += this.dt;
    for (const a of this.anims.slice()) { const k = Math.min(1, (this.t - a.t0) / a.secs); a.fn(a.ease(k)); if (k >= 1) { this.anims.splice(this.anims.indexOf(a), 1); a.res(); } }
    const due = this.waits.filter((w) => w.t <= this.t + 1e-6); this.waits = this.waits.filter((w) => w.t > this.t + 1e-6);
    for (const w of due) w.res();
    await new Promise((r) => setTimeout(r, 0));   // the director acts on this frame before its picture is taken
    if (this.busy) await this.busy.catch(() => {});
    return { t: +this.t.toFixed(3), done: this.done, error: this.error };
  },
};

// ---------- what is laid over the site: captions, the title and end cards, a pointer ----------
const css = `
#reel-cap { position: fixed; left: 50%; bottom: 17vh; transform: translateX(-50%); width: min(1300px, 90vw); text-align: center; z-index: 30; pointer-events: none; opacity: 0; text-shadow: 0 2px 24px rgba(0,0,0,0.85), 0 0 2px rgba(0,0,0,0.6); }
#reel-cap b { display: block; font: italic 400 clamp(30px, 5.3vmin, 64px)/1.12 var(--serif); letter-spacing: 0.01em; }
#reel-cap small { display: block; margin-top: 14px; font: 500 clamp(12px, 1.6vmin, 19px)/1.5 var(--sans); letter-spacing: 0.26em; text-transform: uppercase; opacity: 0.88; }
#reel-card { position: fixed; inset: 0; z-index: 40; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; pointer-events: none; opacity: 0; background: radial-gradient(ellipse at center, rgba(0,0,0,0.25), rgba(0,0,0,0.8)); }
#reel-card h1 { margin: 0; font: 400 clamp(40px, 6vw, 112px)/1 var(--serif); letter-spacing: 0.42em; margin-right: -0.42em; text-transform: uppercase; }
#reel-card p { margin: 26px 0 0; font: italic clamp(20px, 2.2vw, 40px)/1.3 var(--serif); }
#reel-card .by { margin-top: 34px; font: 500 clamp(13px, 1.1vw, 19px)/1.4 var(--sans); letter-spacing: 0.3em; text-transform: uppercase; opacity: 0.9; }
#reel-card .fine { position: absolute; bottom: 5vh; left: 0; right: 0; font: clamp(10px, 0.8vw, 14px)/1.6 var(--sans); letter-spacing: 0.06em; opacity: 0.55; }
#reel-black { position: fixed; inset: 0; z-index: 50; background: #000; pointer-events: none; opacity: 1; }
#reel-ptr { position: fixed; left: 0; top: 0; width: 30px; height: 30px; margin: -15px 0 0 -15px; border-radius: 50%; border: 2px solid rgba(255,255,255,0.95); background: rgba(255,255,255,0.22); box-shadow: 0 0 0 1px rgba(0,0,0,0.35), 0 4px 18px rgba(0,0,0,0.55); z-index: 45; pointer-events: none; opacity: 0; }
#reel-ring { position: fixed; left: 0; top: 0; width: 30px; height: 30px; margin: -15px 0 0 -15px; border-radius: 50%; border: 2px solid #ffb0a4; z-index: 44; pointer-events: none; opacity: 0; }
`;
const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);
const make = (id, html = '') => { const e = document.createElement('div'); e.id = id; e.innerHTML = html; document.body.appendChild(e); return e; };
const cap = make('reel-cap', '<b></b><small></small>'), card = make('reel-card'), black = make('reel-black'), ptr = make('reel-ptr'), ring = make('reel-ring');

async function caption(main, sub, hold = 3.6) {
  cap.querySelector('b').textContent = main; cap.querySelector('small').textContent = sub || '';
  await R.anim(0.5, (k) => { cap.style.opacity = k; cap.style.transform = `translateX(-50%) translateY(${(1 - k) * 14}px)`; });
  await R.wait(hold);
  await R.anim(0.45, (k) => { cap.style.opacity = 1 - k; });
}
const say = (main, sub, hold) => { caption(main, sub, hold); };   // (not waited for: the scene goes on under it)

// the pointer: where it is, gliding to things and pressing them
const P = { x: 960, y: 640, on: 0 };
const place = () => { ptr.style.transform = `translate(${P.x.toFixed(1)}px, ${P.y.toFixed(1)}px)`; ptr.style.opacity = P.on; };
const where = (t) => { if (Array.isArray(t)) return t; const r = t.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
async function pointer(on) { const a = P.on; await R.anim(0.3, (k) => { P.on = a + ((on ? 1 : 0) - a) * k; place(); }); }
async function moveTo(t, secs = 0.7) {
  const [x, y] = where(t), x0 = P.x, y0 = P.y;
  if (P.on < 1) { P.x = x + 60; P.y = y + 90; await pointer(true); return moveTo(t, secs * 0.6); }
  await R.anim(secs, (k) => { P.x = x0 + (x - x0) * k; P.y = y0 + (y - y0) * k; place(); });
}
function press() {
  ring.style.transform = `translate(${P.x}px, ${P.y}px) scale(1)`;
  R.anim(0.45, (k) => { ring.style.opacity = 1 - k; ring.style.transform = `translate(${P.x}px, ${P.y}px) scale(${1 + k * 1.6})`; }, (k) => k);
  R.anim(0.12, (k) => { ptr.style.transform = `translate(${P.x}px, ${P.y}px) scale(${1 - 0.18 * Math.sin(k * Math.PI)})`; }, (k) => k);
}
async function click(el, secs = 0.7) { if (!el) throw new Error('nothing to click'); await moveTo(el, secs); press(); el.click(); await R.wait(0.35); }
const button = (sel, text) => [...document.querySelectorAll(sel)].find((b) => b.textContent.trim().toLowerCase() === text.toLowerCase());
// a touch on the screen at (x, y), as a finger or a mouse would make it
function tapAt(x, y) {
  const v = $('view'), o = { clientX: x, clientY: y, pointerId: 7, pointerType: 'mouse', button: 0, bubbles: true };
  v.dispatchEvent(new PointerEvent('pointerdown', o)); v.dispatchEvent(new PointerEvent('pointerup', o));
}
// a drag across the body: the pointer goes with it, the body turns
async function dragTurn(dx, secs, dy = 0) {
  const x0 = P.x, y0 = P.y; let last = 0;
  await R.anim(secs, (k) => { const d = k - last; last = k; engine.drag(dx * d, dy * d); P.x = x0 + dx * k * 0.5; P.y = y0 + dy * k * 0.5; place(); }, (k) => k * k * (3 - 2 * k));
}
const screenOf = (v3) => { const v = v3.clone().project(engine.camera); return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight]; };
const bar = (show) => document.body.classList.toggle('idle', !show);
const body = () => engine.cur && engine.cur.world.body;

// ---------- the film ----------
async function film() {
  const L = () => engine.cur.route.length;
  settings.level = 'med';                  // the cards open in full
  engine.pace = 2; bar(false);
  engine.seek(0.1 * L(), false);
  // 0: the title, over the body as its skin begins to come away
  card.innerHTML = '<h1>Inner Voyage</h1><p>A journey through the human body, in 3D</p>';
  card.style.opacity = 1; card.style.background = 'radial-gradient(ellipse at center, rgba(0,0,0,0.05), rgba(0,0,0,0.55))';
  for (const e of card.children) e.style.opacity = 0;
  R.anim(1.2, (k) => { black.style.opacity = 1 - k; });
  await R.wait(0.3);
  R.anim(1.0, (k) => { card.children[0].style.opacity = k; });
  await R.wait(0.7);
  await R.anim(1.0, (k) => { card.children[1].style.opacity = k; });
  await R.wait(2.4);
  await R.anim(0.9, (k) => { card.style.opacity = 1 - k; });
  // 1: the layers coming away as the camera circles
  say('Peel it back, layer by layer', 'Skin · muscle · skeleton · organs · vessels · nerves', 3.4);
  await R.wait(4.6);
  await R.hold(Promise.resolve(engine.seek(0.405 * L(), true)));
  say('2,400 real anatomical structures', 'Every one named, from anatomists’ 3D scans', 3.6);
  await R.wait(5.4);

  // 2: pause, and the body is held: turn it, take it apart
  bar(true); await R.wait(0.3);
  await click($('b-pause'), 0.8);
  say('Pause, and it’s yours to turn', 'Drag to rotate · scroll to zoom · touch any part to name it', 3.8);
  await R.wait(0.9);
  await moveTo([innerWidth * 0.55, innerHeight * 0.45], 0.6);
  await dragTurn(-520, 3.0, 40);
  await R.wait(0.2);
  say('Every layer, on or off', 'Muscles · bones · organs · arteries · veins · nerves · lymph', 3.6);
  for (const [name, on] of [['Nerves', true], ['Organs', false], ['Veins', false]]) {
    const b = button('#ex-layers button', name); if (b && b.classList.contains('on') !== on) await click(b, 0.55);
  }
  await R.wait(0.3);
  await moveTo([innerWidth * 0.56, innerHeight * 0.5], 0.5);
  await dragTurn(380, 2.6, -30);
  await R.wait(0.4);

  // 3: a region, a cut, a scan
  await click(button('#ex-regions button', 'Thorax'), 0.6);
  await R.wait(1.0);
  // (the slider moves within the region chosen: these are heights through the chest, in centimetres)
  const [lo, hi] = api.cutRange('axial'), at = (y) => (y - lo) / (hi - lo);
  api.ex.cutPos = at(117); $('ex-cut-pos').value = api.ex.cutPos;   // (through the heart)
  for (const k of ['muscles', 'organs', 'veins', 'skin']) api.ex.layers[k] = true;   // a cut shows everything it passes through
  api.drawExplorer();
  await click(button('#ex-cut button', 'Axial'), 0.6);
  engine.focus(new THREE.Vector3(0, 111, 8), 88, 1.1); engine.turnTo(0.45, 0.78);   // down onto the cut face
  say('Slice through it, then read it like a scan', 'CT and MRI views of every cut', 4.4);
  await R.wait(2.0);
  await click(button('#ex-scan button', 'CT'), 0.6);
  const s0 = at(109), s1 = at(134);
  await moveTo($('ex-cut-pos'), 0.4);
  await R.anim(3.0, (k) => { api.ex.cutPos = s0 + (s1 - s0) * k; $('ex-cut-pos').value = api.ex.cutPos; api.applyExplorer(); const r = $('ex-cut-pos').getBoundingClientRect(); P.x = r.left + 8 + (r.width - 16) * api.ex.cutPos; place(); });
  await click(button('#ex-scan button', 'MRI T2'), 0.5);
  await R.wait(1.3);
  api.ex.layers.skin = false;   // (out of the cut, the inside stays in view)
  await click(button('#ex-cut button', 'Off'), 0.6);
  await R.wait(0.3);

  // 4: touch a muscle: everything about it
  await click($('ex-reset'), 0.6);
  for (const [name, on] of [['Skin', false], ['Muscles', true], ['Nerves', false], ['Veins', false]]) { const b = button('#ex-layers button', name); if (b && b.classList.contains('on') !== on) await click(b, 0.5); }
  await R.wait(1.0);
  const B = body(), arms = B ? B.find(/right biceps brachii/i) : [], arm = arms.find((p) => /long head/i.test(p.name)) || arms[0];
  if (arm) {
    engine.focus(new THREE.Vector3(...arm.c), 95); engine.turnTo(-0.45, 0.08);
    await R.wait(1.4);
    const [x, y] = screenOf(new THREE.Vector3(...arm.c));
    await moveTo([x, y], 0.7); press(); tapAt(x, y);
    say('Touch any part to learn it', 'Origin · insertion · action · nerve · blood supply', 3.8);
    await R.wait(4.6);
  }

  // 5: the syllabus: an outcome set up in 3D
  await click($('b-atlas'), 0.7);
  await R.wait(0.6);
  await click(button('#atlas-tabs button', 'Syllabus'), 0.6);
  await click(button('#atlas-systems button', 'Thorax'), 0.6);
  await R.wait(0.5);
  const oc = [...document.querySelectorAll('#atlas-body .pcard')].find((c) => /chambers of the heart/i.test(c.textContent));
  if (oc) { oc.scrollIntoView({ block: 'center' }); await R.wait(0.2); await moveTo(oc, 0.7); press(); await R.hold(Promise.resolve(oc.click())); }
  say('All 156 syllabus outcomes, in 3D', 'The core anatomy syllabus for medicine, explained', 4.0);
  await R.wait(4.8);

  // 6: play, and in at the mouth: the worlds inside
  $('card').hidden = true;
  await click($('b-pause'), 0.7);
  engine.pace = 1;   // (the worlds inside at half speed, so each shot holds; the bar is hidden from here on)
  await R.wait(0.6);
  await moveTo($('b-skip'), 0.7); press(); await R.hold(api.skipNext()); await R.wait(0.35);
  await pointer(false);
  bar(false);
  say('Then fly inside', 'The airways · the air sacs · the heart · the brain · a single neuron', 4.6);
  // through the portal at the mouth, into the windpipe
  for (let i = 0; i < 300 && engine.cur.def.id === 'body'; i++) await R.wait(1 / 30);
  await R.wait(2.8);
  // then a few seconds in each world further in: red cells filling with oxygen round an air sac, the mitral valve,
  // the whole brain, a single nerve cell
  for (const [id, at, secs] of [['alveolus', 0.84, 3.3], ['heart', 0.17, 3.3], ['brain', 0.55, 3.4], ['neuron', 0.2, 3.6]]) {
    const i = api.WORLDS.findIndex((w) => w.id === id);
    await R.hold(api.goSection(i, at));
    await R.wait(secs);
  }

  // 7: the end card
  card.innerHTML = `<h1>Inner Voyage</h1><p>For GCSE, A-level and medical students, and the curious</p><div class="by">Built by ${MAKER}</div><div class="fine">Anatomy: BodyParts3D, © The Database Center for Life Science (CC BY 4.0) · Human Reference Atlas, HuBMAP (CC BY 4.0)<br>The idea of worlds joined by portals comes from Ethan Mollick’s Portals; Inner Voyage is a separate, independent work.</div>`;
  card.style.background = 'radial-gradient(ellipse at center, rgba(0,0,0,0.55), rgba(0,0,0,0.92))';
  for (const e of card.children) e.style.opacity = 1;
  await R.anim(1.1, (k) => { card.style.opacity = k; });
  await R.wait(4.6);
  await R.anim(1.0, (k) => { black.style.opacity = k; });
  await R.wait(0.2);
}

export function setup(fps = 30, { live = false } = {}) {
  engine.manual = true; engine.maxPR = 1; engine.pr = 1; engine.resize();
  R.dt = 1 / fps; window.__reel = R;
  film().then(() => { R.done = true; }, (e) => { R.error = String((e && e.stack) || e); R.done = true; console.error(e); });
  if (live) { (async function run() { while (!R.done) { const t = performance.now(); await R.advance(); await new Promise((r) => setTimeout(r, Math.max(0, R.dt * 1000 - (performance.now() - t)))); } })(); }
  return { fps, w: innerWidth, h: innerHeight };
}

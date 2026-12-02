// Inner Voyage: the page. The voyage itself is the engine's; here are the start, the title cards, the labels pinned
// to the parts you pass, the card that explains a part (plainly, and in full for students), the atlas of every part
// and the syllabus, the control bar (play and pause, ten seconds back, the next section, and a timeline of
// the sections with how long each takes), the settings, and the explorer's tools. Pause while at the body and it is
// held for you to turn, cut through and take apart; play, and the voyage flies on from where it stopped.
import * as THREE from 'three';
import { Engine } from '../engine/engine.js';
import { lookOf } from '../engine/post.js';
import { WORLDS, worldFor } from '../worlds/index.js';
import { SYSTEMS, PARTS, partOf } from '../content/index.js';
import { bodyPartsFor, entryForBodyPart } from '../content/bodymap.js';
import { SYLLABUS, outcomesFor, outcomeParts } from '../content/syllabus.js';
import { LAYERS } from '../body/model.js';
import { REGIONS } from '../worlds/body.js';
import { OVERLAYS, buildOverlays } from '../body/overlays.js';
import { NERVE_NAMES, muscleFor } from '../content/muscles-table.js';
import { nerveFor } from '../content/nerves-table.js';
import { placeLabels } from './labels.js';
import { MAKER, LINKEDIN } from './credit.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const q = new URLSearchParams(location.search);
const toast = (msg, ms = 2600) => { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), ms); };
const store = { get(k, d) { try { const v = localStorage.getItem('iv:' + k); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('iv:' + k, v); } catch (e) { /* private window */ } } };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const fmt = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const compact = () => matchMedia('(max-width: 640px)').matches;
const showreel = q.has('showreel');   // played by tools/record: its own captions, no title cards or notices
if (showreel) document.body.classList.add('showreel');

// ---------- settings (remembered on this device) ----------
// the voyage's one speed: twice the pace its worlds were first made for (the speed people liked best)
const PACE = 2;
const settings = { sex: q.get('sex') || store.get('sex', 'male'), level: store.get('level', 'all') };
if (!['male', 'female'].includes(settings.sex)) settings.sex = 'male';

const engine = new Engine($('view'));
engine.settings.sex = settings.sex; engine.pace = PACE;
window.__iv = { engine, PARTS, settings };
const BODY = WORLDS.findIndex((w) => w.id === 'body');
let index = Math.max(0, WORLDS.findIndex((w) => w.id === q.get('world')));
let started = false;
// the names of every part of the 3D body, for the atlas to search before the body itself is loaded
let bodyIndex = null;
fetch('assets/body/male/manifest.json').then((r) => r.json()).then((m) => { bodyIndex = m; if (!$('atlas').hidden) drawAtlas(); }).catch(() => {});
const curBody = () => (engine.cur && engine.cur.world.body) || null;
const inBody = (entry) => !!(entry && bodyIndex && bodyPartsFor(entry, bodyIndex).length);
// each section's length at 1x: measured once it has been loaded, until then the estimate in the list of worlds
const known = {};
const secsAt1 = (i) => known[WORLDS[i].id] ?? WORLDS[i].secs ?? 80;

// ---------- worlds ----------
engine.events.world = (W) => {
  index = WORLDS.findIndex((w) => w.id === W.def.id);
  known[W.def.id] = engine.timeAt(W, 1);
  const def = WORLDS[index], sys = SYSTEMS.find((s) => s.id === def.system);
  $('t-system').textContent = sys ? sys.name : (W.world.body ? (W.world.sex === 'female' ? 'Female body' : 'Male body') : '');
  $('t-name').textContent = def.title; $('t-line').textContent = def.line || '';
  const t = $('title'); t.classList.remove('show'); clearTimeout(t._t); t._t = setTimeout(() => { t.classList.add('show'); t._t = setTimeout(() => t.classList.remove('show'), 9000); }, 1200);
  clearLabels(); pins.length = 0;
  if (W.world.body && settings.sex === 'female' && W.world.sex !== 'female') toast('The female body is not built yet: showing the male body', 4000);
  // a world arrives flying; it is held to be turned only when you pause at the body
  engine.rotate = false; $('explorer').hidden = true;
  // the next world waits behind this one's portal (the voyage goes round)
  if (WORLDS.length > 1) engine.queue(WORLDS[(index + 1) % WORLDS.length]);
  drawTimeline(); updatePause();
};
engine.events.error = (def, e) => toast('A world could not be built: ' + def.id);

async function boot() {
  const held = q.get('mode') === 'rotate';   // (for a link straight to the body, paused)
  if (held) index = BODY;
  await engine.start(WORLDS[index]);
  if (held) enterRotate();
  $('veil').classList.add('gone');
  const mb = $('made-by'); mb.textContent = 'Made by '; const a = el('a', '', MAKER); a.href = LINKEDIN; a.target = '_blank'; a.rel = 'noopener'; mb.appendChild(a);
  if (q.has('go')) begin(); else { $('start').hidden = false; engine.paused = true; $('start-go').focus(); }
  syncSettings();
}
function begin() {
  if (started) return;
  started = true; engine.paused = false;
  $('start').classList.add('go'); setTimeout(() => { $('start').hidden = true; }, 1200);
  document.body.classList.remove('starting');
  wake();
}
$('start-go').onclick = begin;
boot().catch((e) => { console.error(e); $('veil-sub').textContent = 'something went wrong: ' + (e && e.message); });

// ---------- play and pause: paused at the body, it is held to be turned and taken apart ----------
function updatePause() {
  const paused = engine.mode === 'explore';
  $('i-pause').toggleAttribute('hidden', paused); $('i-play').toggleAttribute('hidden', !paused); $('b-pause-l').textContent = paused ? 'Play' : 'Pause';
  $('b-pause').classList.toggle('on', paused);
  document.body.classList.toggle('rotating', engine.rotate); document.body.classList.toggle('paused', paused);
  $('b-tools').hidden = !engine.rotate;
  showToggle($('b-tools'), engine.rotate && !$('explorer').classList.contains('closed'), 'Tools');
}
function setPaused(on) {
  if (!engine.cur || on === (engine.mode === 'explore')) return;
  if (on) {
    if (curBody()) { enterRotate(); toast('Paused: drag to turn the body, scroll or pinch to come closer, touch any part to name it', 4200); }
    else { engine.explore(); toast('Paused: drag to look round, touch any part to name it', 3200); }
  } else if (engine.rotate) leaveRotate(); else engine.resume();
  updatePause(); wake();
}
$('b-pause').onclick = () => setPaused(engine.mode !== 'explore');
// a button for something that can be hidden shows when it is: crossed out, and says so
function showToggle(b, on, what) {
  b.classList.toggle('on', on); b.classList.toggle('off', !on); b.setAttribute('aria-pressed', String(on));
  const span = b.querySelector('span'); if (span) span.textContent = on ? what : what + ' off';
}
$('b-labels').onclick = () => { const on = !document.body.classList.toggle('nolabels'); showToggle($('b-labels'), on, 'Labels'); $('b-labels').title = (on ? 'Hide' : 'Show') + ' the names of the parts you pass (L)'; };
$('b-full').onclick = () => { const d = document; if (d.fullscreenElement) d.exitFullscreen(); else d.documentElement.requestFullscreen?.().catch(() => {}); };
if (!document.documentElement.requestFullscreen) $('b-full').hidden = true;

// ---------- the timeline: every section, how long it takes, and where you are ----------
function drawTimeline() {
  const segs = $('tl-segs'); segs.textContent = '';
  WORLDS.forEach((w, i) => {
    const s = el('div', 'tl-seg' + (i === index ? ' now' : '')); s.style.flexGrow = secsAt1(i); s.dataset.i = i;
    const bar = el('i', 'tl-bar'); bar.appendChild(el('i', 'tl-fill'));
    const lab = el('span', 'tl-lab'); lab.append(el('b', '', w.title.replace(/^The /, '')), document.createTextNode(' ' + fmt(secsAt1(i) / engine.pace)));
    s.append(bar, lab); segs.appendChild(s);
  });
  $('tl-name').textContent = (index + 1) + ' / ' + WORLDS.length + '  ' + WORLDS[index].title;
  drawSections();
}
function drawSections() {
  const L = $('sections-list'); L.textContent = '';
  let total = 0;
  WORLDS.forEach((w, i) => {
    const secs = secsAt1(i) / engine.pace; total += secs;
    const li = el('li', i === index ? 'now' : ''), b = el('button'); b.type = 'button';
    b.append(el('span', 'n', String(i + 1)), el('b', '', w.title), el('span', 't', fmt(secs)));
    if (i === index) b.append(el('em', '', 'now'));
    b.onclick = () => { $('sections').hidden = true; goSection(i, 0); };
    li.append(b, el('small', '', w.line || '')); L.appendChild(li);
  });
  $('sections-sum').textContent = 'The whole voyage takes about ' + Math.round(total / 60) + ' minutes. Choose a section to go straight to it.';
  $('tl-total').textContent = 'Whole voyage ' + fmt(total);
}
// each frame: the fill of each section, the knob, the clock
function tickTimeline() {
  const W = engine.cur, segs = $('tl-segs').children; if (!W || !segs.length || index < 0) return;
  const T = engine.timeAt(W, 1), t = engine.timeAt(W, clamp(W.dist / W.route.length, 0, 1)), f = T > 0 ? t / T : 0;
  for (let k = 0; k < segs.length; k++) {
    const w = ((k < index ? 1 : k > index ? 0 : f) * 100).toFixed(2) + '%', fill = segs[k].firstChild.firstChild;
    if (fill.style.width !== w) fill.style.width = w;
  }
  const seg = segs[index]; if (seg) $('tl-knob').style.transform = `translateX(${(seg.offsetLeft + seg.offsetWidth * f).toFixed(1)}px)`;
  const txt = fmt(t / engine.pace) + ' / ' + fmt(T / engine.pace); if ($('tl-time').textContent !== txt) $('tl-time').textContent = txt;
}
// the section, and how far into it (0 to 1, in time), under a point of the timeline
function tlAt(x) {
  const segs = [...$('tl-segs').children]; let s = segs[0];
  for (const c of segs) if (x >= c.getBoundingClientRect().left - 2) s = c;
  const r = s.getBoundingClientRect();
  return { i: Number(s.dataset.i), f: clamp((x - r.left) / Math.max(1, r.width), 0, 1) };
}
function showTip(x) {
  const { i, f } = tlAt(x), tip = $('tl-tip'), all = secsAt1(i) / engine.pace;
  tip.textContent = WORLDS[i].title + ' · ' + fmt(f * all) + ' of ' + fmt(all);
  tip.style.left = clamp(x - $('tl').getBoundingClientRect().left, 60, $('tl').clientWidth - 60) + 'px'; tip.hidden = false;
}
let scrub = null;
function scrubTo(x, first) {
  const { i, f } = tlAt(x), W = engine.cur; if (!W) return;
  scrub.i = i; scrub.f = f;
  if (i !== index) return;   // another section: gone to when let go
  if (engine.rotate) leaveRotate(true);
  if (first) $('card').hidden = true;
  engine.seek(engine.uAt(W, f * engine.timeAt(W, 1)) * W.route.length, first);
  updatePause();
}
$('tl').addEventListener('pointerdown', (e) => { e.preventDefault(); try { $('tl').setPointerCapture(e.pointerId); } catch (err) { /* gone */ } scrub = { id: e.pointerId }; scrubTo(e.clientX, true); showTip(e.clientX); });
$('tl').addEventListener('pointermove', (e) => { showTip(e.clientX); if (scrub && e.pointerId === scrub.id) scrubTo(e.clientX, false); });
const endScrub = (e) => { if (!scrub || e.pointerId !== scrub.id) return; const s = scrub; scrub = null; $('tl-tip').hidden = true; if (s.i != null && s.i !== index) goSection(s.i, s.f); };
$('tl').addEventListener('pointerup', endScrub); $('tl').addEventListener('pointercancel', endScrub);
$('tl').addEventListener('pointerleave', () => { if (!scrub) $('tl-tip').hidden = true; });
$('tl').addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); back10(); } else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); fwd10(); } });

// straight to a section, f of the way through it (in time)
async function goSection(i, f = 0) {
  if (engine.rotate) leaveRotate(true);
  $('card').hidden = true;
  if (i !== index) toast('To ' + WORLDS[i].title, 1500);
  const W = await engine.go(WORLDS[i], 0);
  if (f > 0) W.dist = engine.uAt(W, f * engine.timeAt(W, 1)) * Math.max(0, W.route.length - 0.6);
  updatePause();
}
// ten seconds back (at the start of a section: the end of the one before)
function back10() {
  const W = engine.cur; if (!W) return;
  if (engine.rotate) leaveRotate(true);
  const t = engine.timeAt(W, clamp(W.dist / W.route.length, 0, 1)), step = 10 * engine.pace;
  if (t < 1.5) { const p = (index + WORLDS.length - 1) % WORLDS.length; goSection(p, Math.max(0, 1 - step / secsAt1(p))); return; }
  engine.seek(engine.uAt(W, Math.max(0, t - step)) * W.route.length);
  updatePause(); wake();
}
function fwd10() {
  const W = engine.cur; if (!W) return;
  if (engine.rotate) leaveRotate(true);
  const t = engine.timeAt(W, clamp(W.dist / W.route.length, 0, 1)), T = engine.timeAt(W, 1);
  if (t + 10 * engine.pace > T - 3 * engine.pace) { skipNext(); return; }
  engine.seek(engine.uAt(W, t + 10 * engine.pace) * W.route.length);
  updatePause(); wake();
}
// the next section: when it is ready behind the portal, the last few seconds before the portal and through it;
// otherwise straight there
async function skipNext() {
  const W = engine.cur; if (!W) return;
  if (engine.rotate) leaveRotate(true);
  $('card').hidden = true;
  const ni = (index + 1) % WORLDS.length, nx = engine.next;
  if (nx && nx.scene && nx.def.id === WORLDS[ni].id) {
    const T = engine.timeAt(W, 1), t = engine.timeAt(W, clamp(W.dist / W.route.length, 0, 1)), lead = 4 * engine.pace;
    if (t < T - lead) engine.seek(engine.uAt(W, T - lead) * W.route.length); else if (engine.mode === 'explore') engine.resume();
  } else { toast('To ' + WORLDS[ni].title, 1500); await engine.go(WORLDS[ni]); }
  updatePause(); wake();
}
$('b-back').onclick = back10;
$('b-skip').onclick = skipNext;
$('tl-now').onclick = () => { $('settings').hidden = true; $('sections').hidden = !$('sections').hidden; if (!$('sections').hidden) drawSections(); };
$('sections-x').onclick = () => { $('sections').hidden = true; };

// ---------- the control bar goes after 10 seconds with nothing touched, and comes back with any touch or move ----------
let idleT = 0, overHud = false, wokeAt = -1e9;
function wake() {
  if (showreel) return;   // (the showreel shows and hides the bar itself)
  if (document.body.classList.contains('idle')) wokeAt = performance.now();
  document.body.classList.remove('idle'); clearTimeout(idleT);
  idleT = setTimeout(function hide() {
    if (overHud || scrub || !$('settings').hidden || !$('sections').hidden || !$('atlas').hidden || !started) { idleT = setTimeout(hide, 2000); return; }
    document.body.classList.add('idle');
  }, 10000);
}
['mousemove', 'pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((ev) => window.addEventListener(ev, wake, { passive: true, capture: true }));
$('hud').addEventListener('pointerenter', () => { overHud = true; }); $('hud').addEventListener('pointerleave', () => { overHud = false; });
// the panels above the bar keep clear of it, however tall it is
new ResizeObserver(() => document.documentElement.style.setProperty('--hud-h', $('hud').offsetHeight + 'px')).observe($('hud'));

// ---------- settings panel ----------
function syncSettings() {
  for (const [id, v] of [['set-sex', settings.sex], ['set-level', settings.level]]) for (const b of $(id).children) b.classList.toggle('on', b.dataset.v === v);
}
function seg(id, fn) { for (const b of $(id).children) b.onclick = () => fn(b.dataset.v); }
seg('set-sex', async (v) => {
  if (v === settings.sex) return;
  settings.sex = v; store.set('sex', v); engine.settings.sex = v; syncSettings(); $('settings').hidden = true;
  if (!curBody()) { toast((v === 'female' ? 'Female' : 'Male') + ' body: shown when you come to the body', 2600); return; }
  toast(v === 'female' ? 'Female body' : 'Male body', 1600);
  const held = engine.rotate, o = engine.orbit, view = { pivot: o.pivot.clone(), r: o.r, theta: o.theta, phi: o.phi };
  await engine.go(WORLDS[BODY], held ? 0 : clamp(engine.u || 0, 0, 1));
  if (held) {   // held: the same view of the other body
    enterRotate({ keep: true });
    const O = engine.orbit; O.pivot.copy(view.pivot); O.r = view.r; O.theta = view.theta; O.phi = view.phi;
    O.s.pivot.copy(view.pivot); O.s.r = view.r; O.s.theta = view.theta; O.s.phi = view.phi; O.inT = 1;
  }
});
seg('set-level', (v) => { settings.level = v; store.set('level', v); syncSettings(); if (!$('card').hidden) $('card-med').open = v === 'med'; });
$('b-settings').onclick = () => { $('sections').hidden = true; $('settings').hidden = !$('settings').hidden; };
$('settings-x').onclick = () => { $('settings').hidden = true; };

// ---------- the body held still: turned, cut through and taken apart ----------
const ex = { layers: { skin: false, muscles: true, skeleton: true, organs: false, arteries: false, veins: false, nerves: false, lymph: false }, region: 'all', cut: 'off', cutPos: 0.5, side: 'right', overlays: new Set(), scan: 0 };
// the teacher's marks on the body, made once for each body loaded
function overlaysOf(W) { if (!W || !W.world.body) return null; if (!W.world._ov) { W.world._ov = buildOverlays(W.world.body); W.scene.add(W.world._ov.group); } return W.world._ov; }
function overlayPins() { const ov = engine.cur && engine.cur.world._ov; if (!ov) return []; const out = []; for (const id of ex.overlays) out.push(...(ov.pins[id] || [])); return out; }
// pause at the body: it stays as the voyage showed it (the same layers), now to be turned. keep: the explorer's
// settings as they are (the atlas and the syllabus set their own)
function enterRotate(o = {}) {
  const W = engine.cur, B = curBody(); if (!B) return;
  if (!o.keep) {
    const s = W.world.layersAt ? W.world.layersAt(clamp(engine.u || 0, 0, 1)) : null;
    if (s) for (const k of Object.keys(ex.layers)) ex.layers[k] = (s[k] ?? 0) > 0.5;
    if (!Object.values(ex.layers).some(Boolean)) ex.layers.muscles = ex.layers.skeleton = true;
    ex.region = 'all'; ex.cut = 'off'; ex.scan = 0; ex.overlays.clear();
    $('explorer').classList.toggle('closed', compact());   // (on a phone, opened from the bar's Tools button)
  }
  engine.rotate = true; W.world.setMode('rotate');
  engine.explore(W.world.centre, clamp(engine.camera.position.distanceTo(W.world.centre), 170, 330));
  const O = engine.orbit;
  if (!engine.camInit) {   // nothing of this body on the screen yet: the first view, from the front
    O.r = O.s.r = 290; O.theta = O.s.theta = 0.25; O.phi = O.s.phi = 0.06; O.s.pivot.copy(O.pivot); O.inT = 1;
  } else O.phi = clamp(O.phi, -0.5, 0.9);
  O.home = W.world.centre.clone();
  $('explorer').hidden = false; drawExplorer(); applyExplorer(false);
  $('t-line').textContent = 'Drag to turn it, scroll or pinch to come closer, touch any part to name it. Play flies on.';
  pins.length = 0; clearLabels(); updatePause();
}
// play: the body back as the voyage shows it, and on from where it stopped
function leaveRotate(noResume) {
  const W = engine.cur, B = curBody();
  engine.rotate = false; $('explorer').hidden = true; pins.length = 0; clearLabels();
  if (cardPart && (cardPart.bodyPart || cardPart.outcome || (cardPart.id && inBody(partOf(cardPart.id))))) { $('card').hidden = true; cardPart = null; }
  ex.region = 'all'; ex.cut = 'off'; ex.scan = 0; ex.overlays.clear();
  if (B) { B.showAll(); B.setHighlight([]); applyExplorer(false); }
  if (W && W.world.setMode) W.world.setMode('travel');
  if (index >= 0) $('t-line').textContent = WORLDS[index].line || '';
  if (!noResume) engine.resume();
  updatePause();
}
// the body, paused, to be looked at (from the atlas, the syllabus)
async function ensureBody() {
  if (!curBody()) await engine.go(WORLDS[BODY]);
  if (!engine.rotate) enterRotate();
}
function drawExplorer() {
  const L = $('ex-layers'); L.textContent = '';
  for (const l of LAYERS) {
    const B = curBody(); if (B && !B.layers[l.id]) continue;
    const b = el('button', ex.layers[l.id] ? 'on' : ''); const d = el('i'); d.style.background = l.color; b.append(d, document.createTextNode(l.name));
    b.dataset.layer = l.id;
    // a layer under the skin, asked for while the skin is on: the skin comes off to show it
    b.onclick = () => { ex.layers[l.id] = !ex.layers[l.id]; if (ex.layers[l.id] && l.id !== 'skin' && ex.layers.skin && ex.cut === 'off') ex.layers.skin = false; for (const c of L.children) c.classList.toggle('on', !!ex.layers[c.dataset.layer]); applyExplorer(); };
    L.appendChild(b);
  }
  const R = $('ex-regions'); R.textContent = '';
  for (const r of REGIONS) { const b = el('button', ex.region === r.id ? 'on' : '', r.name); b.onclick = () => { ex.region = r.id; if (ex.cut !== 'off') { ex.cutPos = 0.5; $('ex-cut-pos').value = 0.5; } for (const c of R.children) c.classList.toggle('on', c === b); applyExplorer(true); }; R.appendChild(b); }
  for (const b of $('ex-cut').children) b.classList.toggle('on', b.dataset.v === ex.cut);
  $('ex-cut-pos').hidden = ex.cut === 'off'; $('ex-cut-pos').value = ex.cutPos;
  $('ex-scan').hidden = ex.cut === 'off'; if (ex.cut === 'off') ex.scan = 0;
  for (const b of $('ex-scan').children) b.classList.toggle('on', Number(b.dataset.v) === (ex.scan || 0));
  const O = $('ex-overlays'); O.textContent = '';
  for (const o of OVERLAYS) { const b = el('button', ex.overlays.has(o.id) ? 'on' : '', o.name); b.onclick = () => { if (ex.overlays.has(o.id)) ex.overlays.delete(o.id); else ex.overlays.add(o.id); b.classList.toggle('on', ex.overlays.has(o.id)); applyExplorer(); }; O.appendChild(b); }
}
const CUTS = { axial: { n: [0, 1, 0], lo: 0, hi: 176, k: 1 }, sagittal: { n: [1, 0, 0], lo: -36, hi: 36, k: 0 }, coronal: { n: [0, 0, 1], lo: -9, hi: 28, k: 2 } };
// where along its axis a cut can go: through the whole body, or (a region chosen) through that region only, so the
// slider moves the slice through the head, say, or down the leg to the toes
function cutRange(cut = ex.cut, region = ex.region) {
  const c = CUTS[cut], r = REGIONS.find((x) => x.id === region);
  return r && r.min ? [r.min[c.k], r.max[c.k]] : [c.lo, c.hi];
}
const cutAt = () => { const [lo, hi] = cutRange(); return lo + (hi - lo) * ex.cutPos; };
// the cut put at a place (centimetres along its axis), wherever the slider's range now is
function setCutAt(d) { const [lo, hi] = cutRange(); ex.cutPos = clamp((d - lo) / Math.max(1e-6, hi - lo), 0, 1); }
const regionMid = (r) => (r && r.min ? new THREE.Vector3((r.min[0] + r.max[0]) / 2, (r.min[1] + r.max[1]) / 2, (r.min[2] + r.max[2]) / 2) : null);
function applyExplorer(moveCamera) {
  const B = curBody(); if (!B) return;
  // under a whole, opaque skin nothing shows (and is not drawn: where a muscle lies at the surface it would show
  // through in patches)
  const skinned = ex.layers.skin && ex.cut === 'off';   // (cut open, everything inside shows at the cut)
  for (const l of LAYERS) if (B.layers[l.id]) B.setLayer(l.id, !!ex.layers[l.id] && (l.id === 'skin' || !skinned), 1);
  const r = REGIONS.find((x) => x.id === ex.region);
  if (r && r.min) B.setBox(new THREE.Vector3(...r.min), new THREE.Vector3(...r.max)); else B.setBox(null);
  const scan = ex.cut !== 'off' ? (ex.scan || 0) : 0;
  if (ex.cut === 'off') B.setCut(null);
  else {
    const c = CUTS[ex.cut], d = cutAt();
    // a scan is seen as radiologists view it: axial from the feet (the patient's right on your left, front at the top),
    // sagittal from the left side (front to the left), coronal from the front
    if (scan && ex.cut === 'axial') B.setCut(new THREE.Vector3(0, -1, 0), -d); else B.setCut(new THREE.Vector3(...c.n), d);
  }
  B.setScan(scan);
  const W = engine.cur;
  engine.fixedView = null;   // (every view turns, zooms and slides: a scan only starts square on)
  let at = null;
  if (scan) {
    const c = CUTS[ex.cut], d = cutAt();
    const mid = regionMid(r) || new THREE.Vector3(0, 90, 8);
    // framed to the size of the slice: the region's extent across the cut (a slice of the leg fills the view)
    const ext = (a, b, all) => (r && r.min ? Math.max(r.max[a] - r.min[a], r.max[b] - r.min[b]) : all);
    const span = ex.cut === 'axial' ? ext(0, 2, 60) : ex.cut === 'sagittal' ? ext(1, 2, 180) : ext(0, 1, 180);
    const dist = span * 1.6 + 18;
    // the middle of the slice: what the view turns round
    at = ex.cut === 'axial' ? new THREE.Vector3(mid.x, d, mid.z) : ex.cut === 'sagittal' ? new THREE.Vector3(d, mid.y, mid.z) : new THREE.Vector3(mid.x, mid.y, d);
    if (moveCamera || ex._scanView !== ex.cut) {
      // a new slice: round to see it square on, as radiologists do (axial from the feet, the patient's right on your
      // left and the front at the top; sagittal from the left; coronal from the front). From there it turns freely.
      ex._scanView = ex.cut;
      engine.focus(at, dist, 0.9);
      if (ex.cut === 'axial') engine.turnTo(0, -1.45); else if (ex.cut === 'sagittal') engine.turnTo(Math.PI / 2, 0); else engine.turnTo(0, 0);
    } else {
      // the slider moves the slice: the view goes along with it, turned however it has been turned
      const o = engine.orbit, k = ex.cut === 'axial' ? 'y' : ex.cut === 'sagittal' ? 'x' : 'z';
      o.pivot[k] = at[k]; if (o.goal) o.goal.pivot[k] = at[k];
    }
    if (!W._lookSaved) { W._lookSaved = W.look; W._bgSaved = W.scene.background; }
    W.look = lookOf({ exposure: 1, bloom: 0, threshold: 9, saturation: 0, contrast: 1.12, vignette: 0.12, grain: 0.03, fringe: 0 }); W.scene.background = new THREE.Color('#000');
    if (W.world._ov) W.world._ov.group.visible = false;
  } else {
    ex._scanView = null;
    if (W && W._lookSaved) { W.look = W._lookSaved; W.scene.background = W._bgSaved; W._lookSaved = null; }
    if (W && W.world._ov) W.world._ov.group.visible = true;
  }
  // (the marks are made only when one is first asked for)
  const ov = ex.overlays.size ? overlaysOf(W) : W && W.world._ov; if (ov) for (const o of OVERLAYS) ov.show(o.id, ex.overlays.has(o.id));
  if (moveCamera && !scan) {
    const v = r && r.view;
    if (v) { engine.focus(new THREE.Vector3(...v.at), v.r); engine.turnTo(v.theta, v.phi); }
    else { engine.focus(W.world.centre, 290); engine.turnTo(0.25, 0.06); }
  }
  engine.orbit.home = at || (r && r.view ? new THREE.Vector3(...r.view.at) : null) || regionMid(r) || W.world.centre.clone();
}
seg('ex-cut', (v) => { ex.cut = v; drawExplorer(); applyExplorer(); });
seg('ex-scan', (v) => { ex.scan = Number(v); if (ex.scan) { for (const k of Object.keys(ex.layers)) ex.layers[k] = k !== 'lymph'; } drawExplorer(); applyExplorer(); if (ex.scan) toast('Scan view: slide to move through the slices, drag to turn it. A teaching approximation, not a real scan.', 3800); });
$('ex-cut-pos').oninput = (e) => { ex.cutPos = Number(e.target.value); applyExplorer(); };
$('ex-all').onclick = () => { const B = curBody(); if (!B) return; B.showAll(); B.setHighlight([]); pins.length = 0; clearLabels(); $('card').hidden = true; for (const k of Object.keys(ex.layers)) ex.layers[k] = k !== 'skin'; ex.region = 'all'; ex.cut = 'off'; ex.overlays.clear(); drawExplorer(); applyExplorer(true); };
// back to the first view: the whole body from the front, nothing slid or zoomed (in a scan: the slice square on)
$('ex-reset').onclick = () => { ex.region = 'all'; ex._scanView = null; drawExplorer(); applyExplorer(true); toast('View reset', 1200); };
// the explorer comes and goes from the control bar's Tools button
$('b-tools').onclick = () => { $('explorer').classList.toggle('closed'); updatePause(); };
$('ex-x').onclick = () => { $('explorer').classList.add('closed'); updatePause(); };

// make sure what is asked for can be seen: its layer shown, the layers over it put away
function revealLayer(layer) {
  const outer = { skin: [], muscles: ['skin'], skeleton: ['skin', 'muscles'], organs: ['skin', 'muscles'], arteries: ['skin', 'muscles'], veins: ['skin', 'muscles'], nerves: ['skin', 'muscles'], lymph: ['skin', 'muscles'] }[layer] || [];
  ex.layers[layer] = true; for (const o of outer) ex.layers[o] = false;
}
// show a set of the body's parts: lit, framed, named
function focusBodyParts(list, entryId, opts = {}) {
  const B = curBody(); if (!B || !list.length) return;
  const layers = new Set(list.map((p) => p.layer)); for (const l of layers) revealLayer(l);
  for (const p of list) B.setPartShown(p.i, true);
  if (opts.region) ex.region = opts.region; else if (ex.region !== 'all') { ex.region = 'all'; }
  drawExplorer(); applyExplorer();
  B.setHighlight(list.map((p) => p.i));
  const box = B.boundsOf(list), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  engine.focus(c, Math.max(18, Math.max(s.x, s.y, s.z) * 1.9 + 12));
  pins.length = 0;
  const big = list.slice().sort((a, b) => (b.max[1] - b.min[1]) - (a.max[1] - a.min[1]))[0];
  pins.push({ part: entryId, name: entryId && partOf(entryId) ? partOf(entryId).name : big.name, sub: entryId && partOf(entryId) ? partOf(entryId).system.name : big.system, anchor: new THREE.Vector3(...big.c) });
}

// ---------- labels pinned to the parts you pass ----------
const live = new Map();   // stop (or pin) -> element
const pins = [];          // the body's named parts, while it is held
const _v = new THREE.Vector3();
let labelPrev = new Map(), blocks = [], blocksAt = 0;
function clearLabels() { for (const e of live.values()) e.remove(); live.clear(); labelPrev = new Map(); }
function labelFor(stop) {
  const p = stop.part ? partOf(stop.part) : null; if (!p && !stop.name) return null;
  const e = el('div', 'lbl' + (stop.desc ? ' mark' : '')); e.style.setProperty('--c', p ? p.system.color : '#7fd8ff');
  const dot = el('i', 'dot'), line = el('i', 'line'), tag = el('div', 'tag');
  tag.append(el('b', '', stop.name || p.name)); if (!stop.desc) tag.append(el('small', '', stop.sub || p.aka || p.system.name));
  e.append(line, dot, tag); e._line = line; e._tag = tag;
  e.onclick = (ev) => {
    ev.stopPropagation();
    if (stop.desc) { cardPart = null; fillCard('On the body', '#7fd8ff', stop.name, '', stop.desc, []); $('card-outcomes').textContent = ''; $('card-isolate').hidden = $('card-hide').hidden = $('card-atlas').hidden = true; $('card').hidden = false; }
    else if (stop.bodyPart) openBodyCard(stop.bodyPart); else if (stop.part) openCard(stop.part, stop);
  };
  $('labels').appendChild(e);
  return e;
}
// the panels on the screen, for the names to keep clear of (read every few frames)
function panelBlocks() {
  const out = [];
  for (const id of ['card', 'explorer', 'hud', 'settings', 'sections', 'title']) {
    const p = $(id); if (!p || p.hidden) continue;
    if (id === 'hud' && document.body.classList.contains('idle')) continue;
    if (id === 'title' && !p.classList.contains('show')) continue;
    if (id === 'explorer' && p.classList.contains('closed')) continue;
    const r = p.getBoundingClientRect(); if (r.width > 0 && r.height > 0) out.push({ x: r.left - 6, y: r.top - 6, w: r.width + 12, h: r.height + 12 });
  }
  return out;
}
// the body held to be turned sits in the middle of the free part of the screen, between the tools and the card
function centreBody() {
  let shift = 0;
  if (engine.rotate && !compact()) {
    const ex = $('explorer'), card = $('card');
    const L = !ex.hidden && !ex.classList.contains('closed') ? ex.getBoundingClientRect().right : 0;
    const R = !card.hidden ? card.getBoundingClientRect().left : innerWidth;
    if (R - L > 200) shift = (L + R) / 2 - innerWidth / 2;
  }
  engine.viewShift = shift;
}
function updateLabels() {
  const W = engine.cur; if (!W) return;
  const u = engine.u || 0, cam = engine.camera, w = innerWidth, h = innerHeight;
  const list = engine.rotate ? pins.concat(overlayPins()) : W.stops;
  for (const [s, e] of live) if (!list.includes(s)) { e.remove(); live.delete(s); }
  const items = [];
  list.forEach((s, n) => {
    const on = engine.rotate ? true : engine.mode === 'journey' ? u > s.at - 0.07 && u < s.at + 0.1 : s.anchor.distanceTo(cam.position) < (W.world.body ? 140 : 25);
    let e = live.get(s);
    if (!on) { if (e) { e.style.opacity = '0'; if (!e._gone) e._gone = setTimeout(() => { e.remove(); live.delete(s); }, 600); } return; }
    if (!e) { e = labelFor(s); if (!e) return; live.set(s, e); }
    if (e._gone) { clearTimeout(e._gone); e._gone = null; }
    _v.copy(s.anchor).project(cam);
    if (_v.z > 1 || Math.abs(_v.x) > 1.1 || Math.abs(_v.y) > 1.1) { e.style.opacity = '0'; e.style.pointerEvents = 'none'; return; }
    if (!e._w) { e._w = e._tag.offsetWidth; e._h = e._tag.offsetHeight; }
    // most important first: what you touched, then (flying) the names nearest their moment, (stopped) the nearest
    const pri = engine.rotate ? -n : engine.mode === 'journey' ? -Math.abs(u - s.at) : -s.anchor.distanceTo(cam.position);
    items.push({ key: s, e, pri, x: (_v.x * 0.5 + 0.5) * w, y: (-_v.y * 0.5 + 0.5) * h, w: e._w, h: e._h });
  });
  items.sort((a, b) => b.pri - a.pri);
  if (performance.now() - blocksAt > 120) { blocks = panelBlocks(); blocksAt = performance.now(); centreBody(); }
  const placed = placeLabels(items, blocks, w, h, labelPrev);
  labelPrev = new Map();
  for (const it of items) {
    const p = placed.get(it.key), e = it.e; labelPrev.set(it.key, p.place);
    // the name eases to its place beside its point (relative to the point, so it never trails behind it)
    const ox = p.x - it.x, oy = p.y - it.y;
    if (e._ox == null) { e._ox = ox; e._oy = oy; } else { e._ox += (ox - e._ox) * 0.22; e._oy += (oy - e._oy) * 0.22; }
    e.style.transform = `translate(${it.x.toFixed(1)}px, ${it.y.toFixed(1)}px)`;
    e._tag.style.transform = `translate(${e._ox.toFixed(1)}px, ${e._oy.toFixed(1)}px)`;
    // the line from the point to the nearest edge of its name
    const nx = clamp(0, e._ox, e._ox + it.w), ny = clamp(0, e._oy, e._oy + it.h);
    e._line.style.width = Math.hypot(nx, ny).toFixed(1) + 'px'; e._line.style.transform = `rotate(${Math.atan2(ny, nx)}rad)`;
    e.style.opacity = p.hidden ? '0' : '1'; e.style.pointerEvents = p.hidden ? 'none' : '';
  }
}
(function loop() { requestAnimationFrame(loop); if (!engine.manual) { updateLabels(); tickTimeline(); } })();

// ---------- the card ----------
let cardPart = null;
function fillCard(sysName, sysColor, name, aka, plain, rows) {
  const sys = $('card-system'); sys.textContent = ''; const dot = el('i'); dot.style.background = sysColor; sys.append(dot, document.createTextNode(sysName));
  $('card-name').textContent = name; $('card-aka').textContent = aka ? 'Also: ' + aka : '';
  $('card-plain').textContent = plain;
  const dl = $('card-dl'); dl.textContent = '';
  for (const [label, text] of rows) if (text && text !== '-') dl.append(el('dt', '', label), el('dd', '', text));
  $('card-med').hidden = !rows.some(([, t]) => t && t !== '-'); $('card-med').open = settings.level === 'med';
}
function cardOutcomes(entryId) {
  const box = $('card-outcomes'); box.textContent = '';
  const list = entryId ? outcomesFor(entryId) : [];
  if (!list.length) return;
  box.appendChild(el('div', 'co-h', 'In the anatomy syllabus'));
  for (const o of list.slice(0, 6)) { const b = el('button', 'co', o.n + '. ' + o.title); b.onclick = () => openOutcome(o); box.appendChild(b); }
}
function openCard(id, stop) {
  const p = partOf(id); if (!p) { toast('No entry yet for ' + id); return; }
  cardPart = { id, stop };
  fillCard(p.system.name, p.system.color, p.name, p.aka, p.plain, [['What it is', p.what], ['Structure', p.structure], ['Blood supply', p.supply], ['Nerves', p.nerve], ['Clinical', p.clinical]]);
  cardOutcomes(id);
  const B = curBody(), inRotate = engine.rotate && B;
  $('card-isolate').hidden = $('card-hide').hidden = !inRotate || !(stop && stop.bodyPart || inBody(p));
  $('card-atlas').hidden = false;
  $('card').hidden = false;
  highlight(id);
}
// a part of the 3D body that has no atlas entry of its own: its name, what it belongs to, and where it is
const SYS_NAMES = { respiratory: 'Respiratory system', cardiovascular: 'Heart and blood vessels', nervous: 'Nervous system', digestive: 'Digestive system', urinary: 'Urinary system', skeletal: 'Skeleton', muscular: 'Muscles', integumentary: 'Skin', endocrine: 'Hormones', immune: 'Lymphatic and immune system', senses: 'The senses', reproductive: 'Reproductive system' };
const TISSUE_WORD = { muscle: 'a muscle', tendon: 'a tendon', bone: 'a bone', cartilage: 'cartilage', ligament: 'a ligament or fibrous sheet', tooth: 'a tooth', artery: 'an artery, carrying blood from the heart', vein: 'a vein, carrying blood back to the heart', portal: 'a vein of the portal system, carrying blood from the gut to the liver', nerve: 'a nerve', brain: 'a part of the brain', heart: 'a part of the heart', lung: 'a segment of a lung, the part one segmental airway serves', airway: 'an airway', liver: 'a part of the liver', gut: 'a part of the gut' };
const REGION_WORD = { 'upper-limb': 'the upper limb', 'lower-limb': 'the lower limb', back: 'the back', thorax: 'the chest wall', abdomen: 'the abdominal wall', 'head-neck': 'the head and neck', pelvis: 'the pelvic floor and perineum' };
function openBodyCard(bp) {
  const entryId = entryForBodyPart(bp, PARTS);
  // a muscle or a nerve: its full entry from the tables
  const mu = (bp.tissue === 'muscle' || bp.tissue === 'tendon') && muscleFor(bp.name), nv = !mu && bp.layer === 'nerves' && nerveFor(bp.name);
  if (mu || nv) {
    cardPart = { id: entryId, bodyPart: bp };
    const sys = SYSTEMS.find((s) => s.id === (mu ? 'muscular' : 'nervous'));
    const cap = (s) => s[0].toUpperCase() + s.slice(1);
    if (mu) {
      const [n, region, o, ins, act, nk, roots, art] = mu;
      fillCard(sys.name, sys.color, cap(bp.name.replace(/^(Left|Right) /, '')), n !== bp.name.toLowerCase().replace(/^(left|right) /, '') ? 'part of ' + n : '', cap(n) + ', a muscle of ' + (REGION_WORD[region] || 'the body') + (bp.side !== 'mid' ? ' (this is the ' + bp.side + ' one)' : '') + '. ' + act + '.', [['Origin', o], ['Insertion', ins], ['Action', act], ['Nerve', (NERVE_NAMES[nk] || nk) + ' (' + roots + ')'], ['Blood supply', art]]);
    } else {
      const [, name, plain, roots, course, motor, sensory, injury] = nv;
      fillCard(sys.name, sys.color, bp.name, name !== bp.name ? name : '', plain, [['Roots', roots], ['Course', course], ['Muscles it works', motor], ['Skin it feels', sensory], ['Injury', injury]]);
    }
    cardOutcomes(entryId);
    $('card-isolate').hidden = $('card-hide').hidden = !engine.rotate; $('card-atlas').hidden = !entryId;
    $('card').hidden = false; return;
  }
  if (entryId && partOf(entryId) && normal(partOf(entryId).name) === normal(bp.name)) { openCard(entryId, { bodyPart: bp }); return; }
  cardPart = { id: entryId, bodyPart: bp };
  const sys = SYSTEMS.find((s) => s.id === bp.system);
  const parent = entryId ? partOf(entryId) : null;
  const plain = 'This is ' + (TISSUE_WORD[bp.tissue] || 'a part of the ' + (SYS_NAMES[bp.system] || 'body').toLowerCase()) + (bp.side !== 'mid' ? ', on the ' + bp.side + ' side' : '') + '.' + (parent ? ' It is part of: ' + parent.name + '.' : '') + (bp.lobe ? ' It belongs to the ' + bp.lobe.toLowerCase() + '.' : '');
  fillCard(sys ? sys.name : SYS_NAMES[bp.system] || '', sys ? sys.color : '#7fd8ff', bp.name, '', plain, parent ? [['Part of', parent.name + ': ' + parent.plain]] : []);
  cardOutcomes(entryId);
  $('card-isolate').hidden = $('card-hide').hidden = !engine.rotate;
  $('card-atlas').hidden = !entryId;
  $('card').hidden = false;
}
const normal = (s) => s.toLowerCase().replace(/^(left|right) /, '').replace(/s$/, '');
$('card-x').onclick = () => { $('card').hidden = true; highlight(null); const B = curBody(); if (B && engine.rotate) { B.setHighlight([]); pins.length = 0; } };
$('card-atlas').onclick = () => openAtlas(cardPart && cardPart.id);
$('card-isolate').onclick = () => {
  const B = curBody(); if (!B || !cardPart) return;
  const list = cardPart.bodyPart ? [cardPart.bodyPart] : bodyPartsFor(partOf(cardPart.id), B);
  if (!list.length) return;
  B.showOnly(list.map((p) => p.i)); for (const p of list) revealLayer(p.layer); for (const p of list) ex.layers[p.layer] = true; applyExplorer();
  const box = B.boundsOf(list), s = box.getSize(new THREE.Vector3()); engine.focus(box.getCenter(new THREE.Vector3()), Math.max(15, Math.max(s.x, s.y, s.z) * 1.8 + 8));
  toast('Showing only this part: "Show everything" brings the rest back', 3200);
};
$('card-hide').onclick = () => {
  const B = curBody(); if (!B || !cardPart) return;
  const list = cardPart.bodyPart ? [cardPart.bodyPart] : bodyPartsFor(partOf(cardPart.id), B);
  for (const p of list) B.setPartShown(p.i, false);
  B.setHighlight([]); pins.length = 0; $('card').hidden = true;
};
// for the showreel and the tests (tools/record): the page's own moves, by name, and a step of one frame at a time
window.__iv.api = { setPaused, skipNext, back10, goSection, setCutAt, cutRange, openAtlas, closeAtlas, openOutcome: (o) => openOutcome(o), goToEntry: (id) => goToEntry(id), goToBodyPart: (p) => goToBodyPart(p), openBodyCard: (p) => openBodyCard(p), applyExplorer, drawExplorer, centreBody, ex, wake, SYLLABUS, WORLDS, REGIONS };
window.__iv.step = (dt) => { engine.step(dt); updateLabels(); tickTimeline(); };
// the part glows while its card is open (in the voyage's worlds)
let lit = [];
function highlight(id) {
  for (const m of lit) if (m.material.userData.uniforms) { m.material.userData.uniforms.uHighlight.value = 0; m.material.userData.setHighlightRegion?.(null); }
  lit = [];
  if (!id || !engine.cur || engine.cur.world.body) return;
  engine.cur.scene.traverse((o) => {
    if (!o.isMesh || !o.material.userData || !o.material.userData.uniforms || !o.material.userData.uniforms.uHighlight) return;
    const region = o.userData.regions && o.userData.regions[id];
    if (o.userData.part !== id && !region) return;
    o.material.userData.uniforms.uHighlight.value = 1; o.material.userData.setHighlightRegion?.(region || null); lit.push(o);
  });
}

// ---------- going straight to a part ----------
async function goToEntry(id) {
  const e = partOf(id); if (!e) return;
  closeAtlas();
  const w = worldFor(id);
  // flying, a part one of the voyage's worlds flies past: straight there, paused to look at
  if (!engine.rotate && w && w.id !== 'body') {
    if (!engine.cur || engine.cur.def.id !== w.id) { toast('To ' + w.title, 1500); await engine.go(w); }
    const W = engine.cur, s = W.stops.find((x) => x.part === id) || W.stops.find((x) => x.part && partOf(x.part) && partOf(x.part).system.id === e.system.id);
    if (s) engine.jumpTo(W, s);
    updatePause(); openCard(id, s); return;
  }
  // a part of the body itself: the body, paused and turned to it
  if (inBody(e)) {
    await ensureBody();
    const B = curBody(); const list = bodyPartsFor(e, B);
    if (list.length) { focusBodyParts(list, id); openCard(id, { bodyPart: null }); return; }
  }
  if (w) { if (engine.rotate) leaveRotate(true); if (!engine.cur || engine.cur.def.id !== w.id) await engine.go(w); const W = engine.cur, s = W.stops.find((x) => x.part === id); if (s) engine.jumpTo(W, s); updatePause(); }
  openCard(id);
}
async function goToBodyPart(bp) {
  closeAtlas();
  await ensureBody();
  const B = curBody(); const p = B.parts.find((x) => x.id === bp.id) || B.parts.find((x) => x.name === bp.name); if (!p) return;
  focusBodyParts([p], null); pins[0] && (pins[0].bodyPart = p); openBodyCard(p);
}

// ---------- the atlas (parts, and the syllabus) ----------
let atlasSystem = null, atlasTab = 'parts';
function openAtlas(focusId) {
  $('atlas').hidden = false; engine.hold = true; $('settings').hidden = $('sections').hidden = true;
  for (const b of $('atlas-tabs').children) b.classList.toggle('on', b.dataset.v === atlasTab);
  const sys = $('atlas-systems'); sys.textContent = '';
  if (atlasTab === 'parts') {
    const all = el('button', atlasSystem ? '' : 'on', 'All'); all.onclick = () => { atlasSystem = null; openAtlas(); }; sys.appendChild(all);
    for (const s of SYSTEMS) { const b = el('button', atlasSystem === s.id ? 'on' : ''); const d = el('i'); d.style.background = s.color; b.append(d, document.createTextNode(s.name)); b.onclick = () => { atlasSystem = s.id; openAtlas(); }; sys.appendChild(b); }
  } else {
    for (const r of SYLLABUS.regions) { const b = el('button', atlasSystem === r.id ? 'on' : '', r.name); b.onclick = () => { atlasSystem = r.id; openAtlas(); }; sys.appendChild(b); }
  }
  const n3d = bodyIndex ? bodyIndex.parts.length : 0;
  $('atlas-count').textContent = atlasTab === 'parts' ? PARTS.size + ' entries' + (n3d ? ' · ' + n3d.toLocaleString() + ' structures in the 3D body' : '') : SYLLABUS.outcomes.length + ' learning outcomes in ' + SYLLABUS.regions.length + ' regions';
  drawAtlas(focusId);
  if (!focusId && !compact()) setTimeout(() => $('atlas-find').focus(), 30);
}
function drawAtlas(focusId) {
  const body = $('atlas-body'), find = $('atlas-find').value.trim().toLowerCase();
  body.textContent = '';
  if (atlasTab === 'syllabus') return drawSyllabus(find);
  for (const s of SYSTEMS) {
    if (atlasSystem && s.id !== atlasSystem) continue;
    const parts = s.parts.filter((p) => !find || (p.name + ' ' + (p.aka || '') + ' ' + p.plain).toLowerCase().includes(find));
    if (!parts.length) continue;
    const h = el('h3', '', s.name); h.appendChild(el('small', '', parts.length + ' entries')); body.appendChild(h);
    if (!find) body.appendChild(el('p', 'sys-plain', s.plain));
    const g = el('div', 'grid');
    for (const p of parts) {
      const c = el('div', 'pcard'); c.tabIndex = 0; c.append(el('b', '', p.name), el('span', '', p.plain));
      const w = worldFor(p.id), b3 = inBody(p);
      if (w && w.id !== 'body') c.appendChild(el('em', '', 'In ' + w.title)); else if (b3) c.appendChild(el('em', '', 'In the 3D body'));
      c.onclick = () => goToEntry(p.id);
      c.onkeydown = (e) => { if (e.key === 'Enter') c.onclick(); };
      g.appendChild(c);
      if (p.id === focusId) setTimeout(() => { c.scrollIntoView({ block: 'center' }); c.focus(); }, 50);
    }
    body.appendChild(g);
  }
  // every named structure of the 3D body, found by name
  if (find.length >= 3 && bodyIndex) {
    const seen = new Set(), hits = [];
    for (const p of bodyIndex.parts) { const k = p.name.replace(/^(Left|Right) /, ''); if (seen.has(k) || !p.name.toLowerCase().includes(find)) continue; seen.add(k); hits.push(p); if (hits.length >= 60) break; }
    if (hits.length) {
      const h = el('h3', '', 'In the 3D body'); h.appendChild(el('small', '', hits.length + (hits.length >= 60 ? '+' : '') + ' structures')); body.appendChild(h);
      const g = el('div', 'grid');
      for (const p of hits) { const c = el('div', 'pcard small'); c.tabIndex = 0; const nm = p.name.replace(/^(Left|Right) /, ''); c.append(el('b', '', nm[0].toUpperCase() + nm.slice(1)), el('span', '', (SYS_NAMES[p.system] || p.system) + ' · ' + p.layer)); c.onclick = () => goToBodyPart(p); c.onkeydown = (e) => { if (e.key === 'Enter') c.onclick(); }; g.appendChild(c); }
      body.appendChild(g);
    }
  }
  if (!body.children.length) body.appendChild(el('p', 'sys-plain', 'Nothing found for "' + find + '" yet.'));
}
function drawSyllabus(find) {
  const body = $('atlas-body');
  body.appendChild(el('p', 'sys-plain', SYLLABUS.about));
  for (const r of SYLLABUS.regions) {
    if (atlasSystem && r.id !== atlasSystem) continue;
    const list = SYLLABUS.outcomes.filter((o) => o.region === r.id && (!find || (o.title + ' ' + o.plain).toLowerCase().includes(find)));
    if (!list.length) continue;
    const h = el('h3', '', r.name); h.appendChild(el('small', '', list.length + ' outcomes')); body.appendChild(h);
    if (!find && r.plain) body.appendChild(el('p', 'sys-plain', r.plain));
    const g = el('div', 'grid');
    for (const o of list) { const c = el('div', 'pcard'); c.tabIndex = 0; c.append(el('b', '', o.n + '. ' + o.title), el('span', '', o.plain)); c.onclick = () => openOutcome(o); c.onkeydown = (e) => { if (e.key === 'Enter') c.onclick(); }; g.appendChild(c); }
    body.appendChild(g);
  }
}
// a syllabus outcome: the body set up to show it, and the explanation
async function openOutcome(o) {
  closeAtlas();
  await ensureBody();
  const B = curBody();
  const list = []; for (const id of o.parts || []) { const e = partOf(id); if (e) list.push(...bodyPartsFor(e, B)); }
  list.push(...outcomeParts(o, B));
  if (o.layers) { for (const k of Object.keys(ex.layers)) ex.layers[k] = o.layers.includes(k); }
  ex.region = o.box || (REGIONS.some((r) => r.id === o.region) ? o.region : 'all');
  if (o.cut) { ex.cut = o.cut[0]; const c = CUTS[ex.cut]; setCutAt(c.lo + (c.hi - c.lo) * o.cut[1]); } else ex.cut = 'off';
  ex.overlays = new Set(o.overlays || []);
  B.showAll(!!o.genitals);
  for (const p of list) B.setPartShown(p.i, true);
  drawExplorer(); applyExplorer(true);
  B.setHighlight(list.map((p) => p.i));
  if (list.length && o.focus !== false && ex.region === 'all') { const box = B.boundsOf(list), s = box.getSize(new THREE.Vector3()); engine.focus(box.getCenter(new THREE.Vector3()), Math.max(25, Math.max(s.x, s.y, s.z) * 1.6 + 15)); }
  pins.length = 0;
  cardPart = { id: (o.parts || [])[0], outcome: o };
  fillCard('Syllabus outcome ' + o.n + ' · ' + (SYLLABUS.regions.find((r) => r.id === o.region) || {}).name, '#7fd8ff', o.title, '', o.plain, [['What to know', o.med], ['Clinical', o.clinical]]);
  const box = $('card-outcomes'); box.textContent = '';
  if (o.parts && o.parts.length) { box.appendChild(el('div', 'co-h', 'In the atlas')); for (const id of o.parts) { const e = partOf(id); if (!e) continue; const b = el('button', 'co', e.name); b.onclick = () => goToEntry(id); box.appendChild(b); } }
  // the structures lit in the body, each one a touch away
  if (B && o.match && o.match.length) {
    const seen = new Map(); for (const p of outcomeParts(o, B)) { const k = p.name.replace(/^(Left|Right) /, '').replace(/ \((left|right)\)$/, ''); if (!seen.has(k)) seen.set(k, p); }
    if (seen.size) { box.appendChild(el('div', 'co-h', 'Lit in the body (' + seen.size + ')')); const wrap = el('div', 'chips co-chips'); for (const [k, p] of [...seen].slice(0, 40)) { const b = el('button', '', k[0].toUpperCase() + k.slice(1)); b.onclick = () => { B.setHighlight([p.i]); pins.length = 0; pins.push({ bodyPart: p, name: p.name, sub: SYS_NAMES[p.system] || '', anchor: new THREE.Vector3(...p.c) }); const bx = B.boundsOf([p]), s = bx.getSize(new THREE.Vector3()); engine.focus(bx.getCenter(new THREE.Vector3()), Math.max(15, Math.max(s.x, s.y, s.z) * 2 + 10)); }; wrap.appendChild(b); } box.appendChild(wrap); }
  }
  $('card-isolate').hidden = $('card-hide').hidden = true; $('card-atlas').hidden = true;
  $('card').hidden = false; $('card-med').open = settings.level === 'med' || innerWidth > 1200;
  if (compact()) $('explorer').classList.add('closed');
  updatePause();
}
function closeAtlas() { $('atlas').hidden = true; engine.hold = false; engine._last = performance.now(); }
$('atlas-find').oninput = () => drawAtlas();
$('atlas-find').onkeydown = (e) => e.stopPropagation();
$('atlas-x').onclick = closeAtlas;
$('b-atlas').onclick = () => openAtlas();
seg('atlas-tabs', (v) => { atlasTab = v; atlasSystem = null; openAtlas(); });

// ---------- pointer and keys ----------
const view = $('view');
let drag = null, pinchAt = null, wheelAt = null, wheelT = 0;
view.addEventListener('contextmenu', (e) => e.preventDefault());
const touches = new Map();
// the point of the body under the screen point (x, y), to come closer to
const pointAt = (x, y) => { const hit = engine.pick(x, y); return hit ? hit.point.clone() : null; };
view.addEventListener('pointerdown', (e) => {
  // with the bar hidden, a first touch only brings it back (the bar's own wake runs first, on the way down)
  const swallow = e.pointerType !== 'mouse' && performance.now() - wokeAt < 120;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touches.size === 2 && engine.mode === 'explore') { const [a, b] = [...touches.values()]; pinchAt = pointAt((a.x + b.x) / 2, (a.y + b.y) / 2); }
  drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), id: e.pointerId, button: e.button, multi: touches.size > 1, swallow };
  try { view.setPointerCapture(e.pointerId); } catch (err) { /* gone */ }
});
view.addEventListener('pointermove', (e) => {
  const t = touches.get(e.pointerId);
  if (touches.size === 2 && t) {
    // two fingers: pinch to come closer (toward what is between them), move together to slide
    const [a, b] = [...touches.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y);
    const mx0 = (a.x + b.x) / 2, my0 = (a.y + b.y) / 2;
    t.x = e.clientX; t.y = e.clientY;
    const [c, d] = [...touches.values()], d1 = Math.hypot(c.x - d.x, c.y - d.y);
    if (engine.mode === 'explore') { if (d0 > 0 && d1 > 0) engine.zoom(d0 / d1, pinchAt); engine.pan((c.x + d.x) / 2 - mx0, (c.y + d.y) / 2 - my0); }
    if (drag) drag.multi = true;
    return;
  }
  if (t) { t.x = e.clientX; t.y = e.clientY; }
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (drag.button === 2 || e.shiftKey) engine.pan(dx, dy); else engine.drag(dx, dy);
  drag.x = e.clientX; drag.y = e.clientY;
});
const endTouch = (e) => {
  touches.delete(e.pointerId); if (touches.size < 2) pinchAt = null;
  if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null;
  if (d.swallow || d.multi || !started) return;
  if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 6 && performance.now() - d.t < 450) {
    const hit = engine.pick(e.clientX, e.clientY);
    if (!hit) return;
    if (hit.bodyPart) {
      const B = curBody(); B.setHighlight([hit.bodyPart.i]);
      pins.length = 0; if (engine.rotate) pins.push({ bodyPart: hit.bodyPart, name: hit.bodyPart.name, sub: SYS_NAMES[hit.bodyPart.system] || '', anchor: hit.point.clone() });
      openBodyCard(hit.bodyPart);
    } else { const part = hit.object.userData.partAt ? hit.object.userData.partAt(hit.point) : hit.part; openCard(part, { part, anchor: hit.point.clone(), r: Math.max(0.3, hit.distance * 0.5) }); }
  }
};
view.addEventListener('pointerup', endTouch); view.addEventListener('pointercancel', endTouch);
// the wheel (or two fingers on a trackpad): closer to what is under the pointer
view.addEventListener('wheel', (e) => {
  if (engine.mode !== 'explore') return;
  e.preventDefault();
  const now = performance.now(); if (now - wheelT > 180) wheelAt = pointAt(e.clientX, e.clientY); wheelT = now;
  const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
  engine.zoom(Math.exp(clamp(dy, -150, 150) * 0.0011), wheelAt);
}, { passive: false });
// a double click: turn round that point, a little closer
view.addEventListener('dblclick', (e) => { if (engine.mode !== 'explore') return; const p = pointAt(e.clientX, e.clientY); if (p) { engine.focus(p, Math.max(engine.cur.cam.orbitMin * 3, engine.orbit.r * 0.6), 0.7); } });
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (!started) { if (e.key === 'Enter' || e.code === 'Space') { e.preventDefault(); begin(); } return; }
  if (e.key === 'Escape') { if (!$('atlas').hidden) closeAtlas(); else if (!$('sections').hidden) $('sections').hidden = true; else if (!$('settings').hidden) $('settings').hidden = true; else if (!$('card').hidden) $('card-x').click(); else if (engine.mode === 'explore' && !engine.rotate) setPaused(false); return; }
  if (!$('atlas').hidden) return;
  const turning = engine.mode === 'explore';
  if (e.code === 'Space') { e.preventDefault(); setPaused(engine.mode !== 'explore'); }
  // stopped, the arrows turn what you look at; flying, they go back ten seconds or on to the next section
  else if (e.code === 'ArrowLeft') { e.preventDefault(); if (turning) engine.drag(-40, 0); else back10(); }
  else if (e.code === 'ArrowRight') { e.preventDefault(); if (turning) engine.drag(40, 0); else skipNext(); }
  else if (e.code === 'ArrowUp' && turning) { e.preventDefault(); engine.drag(0, 30); }
  else if (e.code === 'ArrowDown' && turning) { e.preventDefault(); engine.drag(0, -30); }
  else if (e.code === 'KeyN') skipNext();
  else if (e.code === 'KeyB') back10();
  else if (e.code === 'KeyA') openAtlas();
  else if (e.code === 'KeyL') $('b-labels').click();
  else if (e.code === 'KeyF') $('b-full').click();
  else if (e.code === 'KeyS') $('b-settings').click();
  else if (e.code === 'KeyT' && engine.rotate) $('b-tools').click();
});

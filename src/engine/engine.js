// The engine: a world on screen, the next world waiting behind a portal at the end of its route, a camera that flies
// the route (and turns to look at what is being named), or stops to let you look round and touch. At the portal the
// worlds swap with no cut: the camera keeps its place relative to the opening, now in the next world, and its speed,
// its lens and the colour grade ease from the one world's to the other's. A jump (the atlas, the timeline, the next
// section) dissolves from the last picture to the new one instead of going through black.
import * as THREE from 'three';
import { Post, lookOf, mixLook } from './post.js';
import { Route } from './route.js';
import { Portal } from './portal.js';
import { makeRng, makeNoise, seedOf, clamp, smoothstep } from '../kit/core.js';

const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qr = new THREE.Quaternion(), _rp = new THREE.Vector3(), _lt = new THREE.Vector3(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _v = new THREE.Vector3(), _uh = new THREE.Vector3(), _uh2 = new THREE.Vector3(), _lu = new THREE.Vector3(), _ax = new THREE.Vector3(1, 0, 0), _az = new THREE.Vector3(0, 0, 1), _up = new THREE.Vector3(0, 1, 0), _s = new THREE.Vector3(), _ray = new THREE.Raycaster();
const bell = (x, a, b, f = 0.25) => { const w = (b - a) * f; return smoothstep(a, a + w, x) * (1 - smoothstep(b - w, b, x)); };
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const wrapPi = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
// let the page breathe between frames when freeing a world (a world is let go of when nothing else is waiting)
const idle = (f) => (window.requestIdleCallback ? window.requestIdleCallback(f, { timeout: 2500 }) : setTimeout(f, 60));

export class Engine {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.mobile = matchMedia('(pointer: coarse)').matches;
    this.maxPR = Math.min(window.devicePixelRatio || 1, this.mobile ? 1.5 : 1.75); this.pr = this.maxPR;
    this.post = new Post(r, this.mobile ? 0 : 4);
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 2000);
    this.portalCam = new THREE.PerspectiveCamera(60, 1, 0.05, 2000); this.portalCam.matrixAutoUpdate = false;
    this.portalRT = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: this.mobile ? 0 : 4 });
    this.res = new THREE.Vector2();
    this.look = lookOf(); this.cur = null; this.next = null; this.time = 0; this.fade = 0; this.speed = 0;
    this.mode = 'journey'; this.pace = 1; this.paused = false;
    this.settings = { sex: 'male' }; this.rotate = false;   // rotate: the body held to be turned, no flight
    this.yaw = 0; this.pitch = 0;                       // the traveller's own look, added to the route's
    // stopped to look: the camera on a sphere round a pivot. pivot, r, theta, phi are where it is going; s is where it
    // is (eased toward them), always looking straight at its pivot, so what you turn stays in the middle and turns in
    // place. home: the middle of what is being looked at, where zooming out drifts back to.
    this.orbit = { pivot: new THREE.Vector3(), r: 6, theta: 0, phi: 0.2, goal: null, home: null, inT: 1, s: { pivot: new THREE.Vector3(), r: 6, theta: 0, phi: 0.2 } };
    this.fovMix = null;                                 // the lens easing from the last world's after a crossing
    this.viewShift = 0; this._shift = 0;                // pixels to move the middle of the picture right (a panel at the left)
    this.camQ = new THREE.Quaternion(); this.camInit = false; this._lastUp = new THREE.Vector3(0, 1, 0);
    this.events = { world() {}, stop() {}, error() {} };
    this.overlay = null;
    this.fps = 60; this._frames = 0; this._fpsAt = performance.now();
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this._last = performance.now();
    this._tick = this._tick.bind(this);
    requestAnimationFrame(this._tick);
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setPixelRatio(this.pr); this.renderer.setSize(w, h, false);
    const bw = Math.floor(w * this.pr), bh = Math.floor(h * this.pr);
    this.post.setSize(bw, bh); this.portalRT.setSize(bw, bh); this.res.set(bw, bh);
    this.camera.aspect = this.portalCam.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  // hand the page back between heavy steps of a build
  yield() { return new Promise((r) => setTimeout(r, 0)); }

  // ---------- worlds ----------
  async load(def) {
    const mod = def.build ? def : (await def.load()).default;
    const seed = seedOf('inner-voyage:' + def.id);
    const ctx = { THREE, seed, rng: makeRng(seed), noise: makeNoise(seed ^ 0x9e37), yield: () => this.yield(), mobile: this.mobile, detail: this.mobile ? 0.6 : 1, renderer: this.renderer, settings: { ...this.settings } };
    const w = await mod.build(ctx);
    const W = { def: { ...def, ...mod, id: def.id }, world: w, scene: w.scene, route: new Route(w.route), duration: w.duration || 50, stops: w.stops || [], dist: 0, time: 0, look: lookOf(w.look || {}) };
    W.cam = { fov: w.camera?.fov ?? 60, near: w.camera?.near ?? 0.05, far: w.camera?.far ?? 800, ahead: w.camera?.ahead ?? 6, sway: w.camera?.sway ?? 1, bank: w.camera?.bank ?? 0.6, dip: w.camera?.dip ?? 0, orbitMin: w.camera?.orbitMin ?? 0.3, orbitMax: w.camera?.orbitMax ?? 200, turn: w.camera?.turn ?? 2.4 };
    W.entry = W.route.frame(false, true); W.exit = W.route.frame(true, true);   // tilted with the route: a portal faces the way you fly, even straight up
    W.portal = new Portal(w.portal || {}); W.portal.place(W.exit); W.scene.add(W.portal.group);
    W.portal.set(0, 0, false, this.portalRT.texture, this.res);
    // a first draw of everything, off screen, so its shaders are made now and not mid-flight
    try { this.renderer.compile(W.scene, this.camera); } catch (e) { /* made when first drawn */ }
    return W;
  }
  async start(def) {
    const W = await this.load(def);
    this._dispose(this.cur); this.cur = W; this.camInit = false; this.fade = 0; this.speed = W.route.length / W.duration;
    this.mode = 'journey'; this.yaw = this.pitch = 0;
    this.events.world(W);
    return W;
  }
  // the world behind this world's portal
  queue(def) {
    const slot = { def, ready: false };
    this.next = slot;
    this.load(def).then((W) => { if (this.next === slot) this.next = W; else this._dispose(W); })
      .catch((e) => { console.error('world failed', def.id, e); this.events.error(def, e); if (this.next === slot) this.next = null; });
  }
  _dispose(W) {
    if (!W) return;
    try { W.world.dispose?.(); } catch (e) { /* none */ }
    W.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) { for (const k in m) if (m[k] && m[k].isTexture && m[k] !== this.portalRT.texture) m[k].dispose(); m.dispose(); } });
  }

  // ---------- time: how long a world takes (it slows and quickens as it goes), for the timeline ----------
  // seconds from the start of W's route to each of N steps along it, at 1x
  timing(W) {
    if (W._T) return W._T;
    const N = 240, T = new Float32Array(N + 1);
    for (let i = 0; i < N; i++) { const u = (i + 0.5) / N; let p = 1; try { p = W.world.pace ? clamp(W.world.pace(u), 0.3, 2.5) : 1; } catch (e) { /* 1 */ } T[i + 1] = T[i] + W.duration / N / p; }
    return (W._T = T);
  }
  timeAt(W, u) { const T = this.timing(W), N = T.length - 1, x = clamp(u, 0, 1) * N, i = Math.min(N - 1, Math.floor(x)); return T[i] + (T[i + 1] - T[i]) * (x - i); }
  uAt(W, t) {
    const T = this.timing(W), N = T.length - 1; t = clamp(t, 0, T[N]);
    let lo = 0, hi = N; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; }
    return (lo + (t - T[lo]) / Math.max(1e-6, T[hi] - T[lo])) / N;
  }

  // ---------- the camera ----------
  // where the route puts the eye at distance d, looking ahead and toward what is being named
  _routePose(W, d, outPos, outQ) {
    const R = W.route, L = R.length, u = clamp(d / L, 0, 1);
    R.at(d, outPos);
    R.at(d + W.cam.ahead, _t);
    _v.subVectors(_t, outPos).normalize();
    for (const s of W.stops) {
      if (!s.look || !s.anchor) continue;
      const w = bell(u, s.from ?? s.at - 0.08, s.to ?? s.at + 0.08, 0.35) * (s.look === true ? 0.5 : s.look) * smoothstep(0, 0.05, u) * (1 - smoothstep(0.9, 0.97, u));
      if (w <= 0.001) continue;
      _s.copy(s.anchor).sub(outPos).normalize();
      _v.multiplyScalar(1 - w).addScaledVector(_s, w).normalize();
    }
    // a world may hold the gaze on something as you pass (the whole figure, as you circle it)
    if (W.world.gaze) { const g = W.world.gaze(u); if (g && g.weight > 0) { _s.copy(g.point).sub(outPos).normalize(); _v.multiplyScalar(1 - g.weight).addScaledVector(_s, g.weight).normalize(); } }
    R.tangent(d, _s); R.tangent(d + W.cam.ahead, _t);
    const turn = _s.z * _t.x - _s.x * _t.z, bank = clamp(-turn * 0.6, -0.3, 0.3) * W.cam.bank;
    // a world may say which way is up where you are (over a curved surface: away from it, so it lies below like ground)
    let U = W.world.upAt ? W.world.upAt(outPos, _uh) : _up;
    if (W.cam.dip) _v.addScaledVector(U, -W.cam.dip * (W.world.dipAt ? W.world.dipAt(u) : 1)).normalize();   // look a little down, at the ground
    // looking (almost) straight up or down, "up" says nothing: hold on to the last good one instead (a dive keeps its
    // sense of which way is ahead, and the view does not spin)
    const vu = Math.abs(_v.dot(U));
    if (vu > 0.8) {
      _lu.copy(this._lastUp).addScaledVector(_v, -_v.dot(this._lastUp));
      if (_lu.lengthSq() < 1e-6) _lu.crossVectors(_v, Math.abs(_v.x) < 0.9 ? _ax : _az);
      _lu.normalize();
      U = _uh2.copy(U).multiplyScalar(1 - smoothstep(0.8, 0.97, vu)).addScaledVector(_lu, smoothstep(0.8, 0.97, vu)).normalize();
    }
    const right = _s.crossVectors(_v, U).normalize(), up = _t.copy(U).addScaledVector(right, bank).normalize();
    this._lastUp.copy(up);
    _m.lookAt(outPos, _p.copy(outPos).add(_v), up);
    outQ.setFromRotationMatrix(_m);
    const t = this.time, sw = W.cam.sway;
    _e.set(sw * (0.012 * Math.sin(t * 0.31) + 0.006 * Math.sin(t * 0.73)), sw * (0.016 * Math.sin(t * 0.23 + 1)), sw * 0.008 * Math.sin(t * 0.19 + 2));
    outQ.multiply(_q2.setFromEuler(_e));
    return u;
  }
  // stop and look: orbit round a point (a part you touched, or the place just ahead), starting from where the camera is
  explore(pivot, radius) {
    const cam = this.camera, o = this.orbit;
    this.mode = 'explore';
    // (no pivot given: a point just ahead, close enough that turning is like turning your head, never through a wall)
    o.pivot.copy(pivot || this.cur.route.at(this.cur.dist + Math.min(2, this.cur.cam.ahead * 0.6), new THREE.Vector3()));
    _v.subVectors(cam.position, o.pivot);
    const len = Math.max(1e-3, _v.length());
    o.r = radius || Math.max(1.2, len);
    o.theta = Math.atan2(_v.x, _v.z); o.phi = Math.asin(clamp(_v.y / len, -0.95, 0.95));
    o.goal = null; o.home = o.pivot.clone();
    // the camera itself goes on from exactly where it is, and turns to its pivot over a moment
    o.s.pivot.copy(o.pivot); o.s.r = len; o.s.theta = o.theta; o.s.phi = Math.asin(clamp(_v.y / len, -0.999, 0.999)); o.inT = 0;
  }
  // glide the orbit to look at a point from a distance (dur seconds, eased at both ends)
  focus(point, radius, dur = 0.9) {
    if (this.mode !== 'explore') this.explore();
    const o = this.orbit;
    o.goal = { from: o.pivot.clone(), fromR: o.r, pivot: point.clone(), r: radius ?? o.r, t: 0, dur };
  }
  // turn to look from an angle round the pivot (the short way round)
  turnTo(theta, phi) { const o = this.orbit; o.theta = o.s.theta + wrapPi(theta - o.s.theta); if (phi != null) o.phi = clamp(phi, -1.45, 1.45); }
  // play again: back onto the route from wherever the camera was taken, still looking at what it was looking at
  // until the route's own view takes over. Round a world with something in its middle (the body), the way back
  // swings round it at a safe distance instead of cutting straight through it.
  resume() {
    if (this.mode !== 'explore' || this.rotate) return;
    const W = this.cur;
    this.mode = 'journey';
    this._resumeFrom = this.camera.position.clone(); this._resumeT = 0;
    this._resumeLook = this.orbit.s.pivot.clone();
    this._resumeAround = (W && W.world.around) || null;
    let dur = 1.4;
    if (this._resumeAround) {
      const C = this._resumeAround.point, to = W.route.at(W.dist, _p);
      dur += 0.9 * Math.abs(wrapPi(Math.atan2(to.x - C.x, to.z - C.z) - Math.atan2(this._resumeFrom.x - C.x, this._resumeFrom.z - C.z))) / Math.PI;
    }
    this._resumeDur = dur;
  }
  drag(dx, dy) {
    if (this.mode === 'explore') { this.orbit.theta -= dx * 0.006; this.orbit.phi = clamp(this.orbit.phi + dy * 0.005, -1.45, 1.45); }
    else { this.yaw -= dx * 0.004; this.pitch = clamp(this.pitch - dy * 0.004, -1.2, 1.2); this._lookIdle = 0; }
  }
  // slide the point you turn round across the screen (two fingers, or the right button)
  pan(dx, dy) {
    if (this.mode !== 'explore') return;
    const o = this.orbit, k = o.r * Math.tan((this.camera.fov * Math.PI) / 360) * 2 / Math.max(1, this.renderer.domElement.clientHeight);
    _v.set(-dx * k, dy * k, 0).applyQuaternion(this.camera.quaternion);
    o.pivot.add(_v); if (o.goal) { o.goal.pivot.add(_v); o.goal.from.add(_v); }
  }
  // come closer (k < 1) or go back (k > 1). Closer goes toward `at`, the point under the pointer, so what you aim at
  // stays under it (and is what you then turn round); further drifts back toward the middle of what you look at.
  zoom(k, at) {
    if (this.mode !== 'explore') return;
    const c = this.cur ? this.cur.cam : { orbitMin: 0.3, orbitMax: 200 }, o = this.orbit, g = o.goal;
    const r0 = g ? g.r : o.r, r1 = clamp(r0 * k, c.orbitMin, c.orbitMax), f = r1 / Math.max(1e-6, r0);
    if (g) g.r = r1; else o.r = r1;
    const P = g ? g.pivot : o.pivot;
    if (f < 1 && at) P.sub(at).multiplyScalar(f).add(at);
    else if (f > 1 && o.home) P.lerp(o.home, Math.min(1, (f - 1) * 1.6));
  }
  // straight to a named part of a world: the flight put where the part is named, then held there to look round it
  jumpTo(W, stop) {
    const L = W.route.length;
    W.dist = clamp((stop.at ?? 0.5) * L - (W.cam.ahead || 6) * 0.35, 0, L - 1);
    this.mode = 'journey'; this.camInit = false;
    this._routePose(W, W.dist, this.camera.position, _q); this.camQ.copy(_q); this.camera.quaternion.copy(_q); this.camInit = true;
    this.explore(stop.anchor, stop.r ? Math.min(stop.r, this.camera.position.distanceTo(stop.anchor)) : undefined);
  }
  // to a place on this world's route (the timeline, "back"): the flight goes on from there. fade: dissolve to it
  seek(d, fade = true) {
    const W = this.cur; if (!W) return;
    if (fade) this.post.grab();
    const L = W.route.length;
    W.dist = clamp(d, 0, L - 0.6);
    this.mode = 'journey'; this.camInit = false; this._resumeFrom = null; this.yaw = this.pitch = 0; this.fixedView = null;
    let p = 1; try { p = W.world.pace ? clamp(W.world.pace(W.dist / L), 0.3, 2.5) : 1; } catch (e) { /* 1 */ }
    this.speed = (L / W.duration) * this.pace * p;
    if (fade) this.post.xfade = 1;
  }

  // which part of the body is under a point of the screen (x, y in pixels)
  pick(x, y) {
    const W = this.cur; if (!W) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    // a world that knows its own parts better (the body: thousands of them, picked on the graphics card)
    if (W.world.pick) { const h = W.world.pick(this.renderer, this.camera, x - rect.left, y - rect.top, rect.width, rect.height); if (h) return { ...h, distance: h.point.distanceTo(this.camera.position) }; }
    _ray.setFromCamera({ x: ((x - rect.left) / rect.width) * 2 - 1, y: -((y - rect.top) / rect.height) * 2 + 1 }, this.camera);
    _ray.far = W.cam.far;
    const hits = _ray.intersectObjects(W.scene.children, true);
    for (const h of hits) { let o = h.object; while (o && !o.userData.part) o = o.parent; if (o && o.userData.part) return { part: o.userData.part, point: h.point, object: o, distance: h.distance }; }
    return null;
  }

  // ---------- each frame ----------
  _tick(now) {
    requestAnimationFrame(this._tick);
    const raw = Math.min(0.1, (now - this._last) / 1000); this._last = now;
    if (this.manual) return;   // (stepped from outside, a frame at a time: see step)
    this._frames++; if (now - this._fpsAt > 1000) { this.fps = (this._frames * 1000) / (now - this._fpsAt); this._frames = 0; this._fpsAt = now; this._adapt(); }
    if (!this.cur || this.hold) return;
    if (this.paused) this.fade = Math.min(1, this.fade + raw * 0.5);   // (still fade in behind a start screen)
    this.frame(this.paused ? 0 : raw);
  }
  // one frame of dt seconds, whatever the clock says (for a recording made frame by frame: every frame the same length)
  step(dt) { if (!this.cur || this.hold) return; this.frame(dt); this._last = performance.now(); }
  _adapt() {
    // keep the frame rate: lower the resolution a little when frames are slow, raise it again when there is room
    const target = this.mobile ? 30 : 45;
    if (this.fps < target - 6 && this.pr > 0.7) { this.pr = Math.max(0.7, this.pr * 0.88); this.resize(); }
    else if (this.fps > target + 12 && this.pr < this.maxPR) { this.pr = Math.min(this.maxPR, this.pr * 1.06); this.resize(); }
  }
  frame(dt) {
    const A = this.cur, cam = this.camera, B = this.next && this.next.scene ? this.next : null;
    this.time += dt; A.time += dt;
    const L = A.route.length, natural = (L / A.duration) * this.pace;
    if (this.mode === 'journey') {
      // the route's own pace, the traveller's pace, slowing before a portal whose world is not ready yet
      let target = natural;
      const remaining = L - A.dist;
      if (!B) target *= smoothstep(0.2, 5, remaining / Math.max(1e-6, natural));
      if (A.world.pace) target *= clamp(A.world.pace(A.dist / L), 0.3, 2.5);
      // over the last stretch, come to the speed the next world starts at, so the crossing has no lurch
      if (B) {
        const vB = (B.route.length / B.duration) * this.pace * (B.world.pace ? clamp(B.world.pace(0), 0.3, 2.5) : 1);
        const brake = 4.5 * (target + vB) / 2;
        target += (vB - target) * (1 - smoothstep(0, brake, remaining));
      }
      this.speed += (target - this.speed) * (1 - Math.exp(-dt * 1.3));
      A.dist += this.speed * dt;
      if (B && A.dist >= L - 0.25) { this._cross(); return this.frame(0); }
      if (!B && A.dist > L - 0.6) A.dist = L - 0.6;
    }
    // the camera, its lens easing in from the last world's after a crossing
    let fov = A.cam.fov;
    if (this.fovMix) { this.fovMix.t += dt / 2.6; if (this.fovMix.t >= 1) this.fovMix = null; else fov = this.fovMix.from + (fov - this.fovMix.from) * ease(this.fovMix.t); }
    cam.fov = fov; cam.near = A.cam.near; cam.far = A.cam.far;
    let u = clamp(A.dist / L, 0, 1);
    if (this.mode === 'journey') {
      u = this._routePose(A, A.dist, cam.position, _q); _qr.copy(_q);
      if (!this.camInit) { this.camQ.copy(_q); this.camInit = true; } else this.camQ.slerp(_q, 1 - Math.exp(-dt * A.cam.turn * Math.max(1, Math.sqrt(this.pace / 2))));   // (how quickly the view follows the route: a world circling something keeps it tight)
      cam.quaternion.copy(this.camQ);
      this._lookIdle = (this._lookIdle || 0) + dt;
      if (this._lookIdle > 3.5) { const k = 1 - Math.exp(-dt * 0.9); this.yaw -= this.yaw * k; this.pitch -= this.pitch * k; }
      if (this.yaw || this.pitch) { cam.quaternion.premultiply(_q2.setFromAxisAngle(_up, this.yaw)).multiply(_q.setFromAxisAngle(_s.set(1, 0, 0), this.pitch)); }
      if (this._resumeFrom) {
        this._resumeT += dt / (this._resumeDur || 1.4);
        if (this._resumeT >= 1) this._resumeFrom = null;
        else {
          const k = ease(this._resumeT), F = this._resumeFrom, R = this._resumeAround;
          _rp.copy(cam.position);   // (where the route has the camera)
          if (R) {
            // out and round the middle: direction and height eased, the distance bowed out to a safe radius
            const C = R.point; _v.subVectors(F, C); _s.subVectors(cam.position, C);
            const r0 = Math.max(1e-3, _v.length()), r1 = Math.max(1e-3, _s.length()), rm = Math.max(r0, r1, R.radius);
            const a = Math.atan2(_v.x, _v.z) + wrapPi(Math.atan2(_s.x, _s.z) - Math.atan2(_v.x, _v.z)) * k;
            const el = Math.asin(clamp(_v.y / r0, -1, 1)) * (1 - k) + Math.asin(clamp(_s.y / r1, -1, 1)) * k;
            const r = (1 - k) * (1 - k) * r0 + 2 * (1 - k) * k * rm + k * k * r1;
            cam.position.set(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)).multiplyScalar(r).add(C);
          } else cam.position.lerpVectors(F, cam.position, k);
          // the view: on a point gliding from what it was looking at to what the route looks at (so what it looks at
          // stays in the picture all the way), settling into the route's own view at the end
          _lt.set(0, 0, -1).applyQuaternion(_qr).multiplyScalar(_rp.distanceTo(this._resumeLook)).add(_rp);
          _lt.sub(this._resumeLook).multiplyScalar(k).add(this._resumeLook);
          _m.lookAt(cam.position, _lt, _up); _q2.setFromRotationMatrix(_m);
          this.camQ.copy(_q2).slerp(_qr, smoothstep(0.7, 1, k)); cam.quaternion.copy(this.camQ);
        }
      }
    } else if (this.fixedView) {
      // a held view (a scan seen square on): straight at its target, its own way up
      const f = this.fixedView;
      cam.position.lerp(f.pos, 1 - Math.exp(-dt * 10)); if (cam.position.distanceTo(f.pos) < 0.05 || dt === 0) cam.position.copy(f.pos);
      _m.lookAt(cam.position, f.target, f.up); _q.setFromRotationMatrix(_m); this.camQ.copy(_q); cam.quaternion.copy(_q);
      // (the orbit keeps up with where the camera is, so letting go of the held view glides on from here)
      const o = this.orbit; o.s.pivot.copy(o.pivot); _v.subVectors(cam.position, o.pivot); const len = Math.max(1e-3, _v.length());
      o.s.r = len; o.s.theta = o.theta + wrapPi(Math.atan2(_v.x, _v.z) - o.theta); o.s.phi = Math.asin(clamp(_v.y / len, -0.999, 0.999)); o.inT = 0;
    } else {
      const o = this.orbit, s = o.s, g = o.goal;
      if (g) { g.t = Math.min(1, g.t + dt / g.dur); const k = ease(g.t); o.pivot.lerpVectors(g.from, g.pivot, k); o.r = g.fromR + (g.r - g.fromR) * k; if (g.t >= 1) o.goal = null; }
      // where the camera is eases toward where it is going, on the sphere (never cutting across it), and it looks
      // straight at the pivot: what you turn stays in the middle of the screen
      const k = dt > 0 ? 1 - Math.exp(-dt * 12) : 1;
      s.pivot.lerp(o.pivot, k); s.r += (o.r - s.r) * k; s.theta += (o.theta - s.theta) * k; s.phi += (o.phi - s.phi) * k;
      cam.position.set(Math.sin(s.theta) * Math.cos(s.phi), Math.sin(s.phi), Math.cos(s.theta) * Math.cos(s.phi)).multiplyScalar(s.r).add(s.pivot);
      _m.lookAt(cam.position, s.pivot, _up); _q.setFromRotationMatrix(_m);
      o.inT = Math.min(1, o.inT + dt / 0.8);
      this.camQ.slerp(_q, Math.max(1 - Math.exp(-dt * 5), smoothstep(0, 1, o.inT))); cam.quaternion.copy(this.camQ);
    }
    // the middle of the picture, eased to where the page wants it (the lens slid sideways, the view unturned)
    this._shift += ((this.viewShift || 0) - this._shift) * (dt > 0 ? 1 - Math.exp(-dt * 6) : 1);
    const sw = this.renderer.domElement.clientWidth || window.innerWidth;
    cam.filmOffset = Math.abs(this._shift) < 0.5 ? 0 : -(this._shift / sw) * cam.aspect * 2 * Math.tan((cam.fov * Math.PI) / 360) * cam.getFilmWidth();
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    // the world's own motion
    try { A.world.update?.(dt, A.time, cam, u); } catch (e) { if (!A._err) { A._err = 1; console.error(e); } }
    // the portal, and the next world in it (open as you near it, and always for the last seconds; none while the
    // body is held to be turned)
    const remaining = L - A.dist, secsLeft = remaining / Math.max(1e-4, this.speed, natural * 0.3);
    const open = B ? Math.max(1 - smoothstep(14, 70, remaining), 1 - smoothstep(3, 9, secsLeft)) : 0;
    A.portal.group.visible = !this.rotate;
    A.portal.set(this.time, open, !!B, this.portalRT.texture, this.res);
    if (B && open > 0.002 && !this.rotate && this._portalVisible(A)) this._drawNext(A, B, dt);
    // the colour grade: this world's, giving way to the next world's over the last seconds before the crossing
    mixLook(A.look, B ? B.look : A.look, B && this.mode === 'journey' ? 1 - smoothstep(0, 3.5, secsLeft) : 0, this.look);
    this.fade = Math.min(1, this.fade + dt * 0.7);
    if (this.post.xfade > 0) this.post.xfade = Math.max(0, this.post.xfade - dt / 0.75);
    this.post.render(A.scene, cam, this.look, this.time, this.fade, this.overlay);
    this.u = u;
  }
  _portalVisible(A) {
    _p.setFromMatrixPosition(A.portal.frame).project(this.camera);
    const R = A.portal.radius;
    return _p.z < 1 && Math.abs(_p.x) < 1.6 + R && Math.abs(_p.y) < 1.6 + R || this.camera.position.distanceTo(_s.setFromMatrixPosition(A.portal.frame)) < R * 3;
  }
  _drawNext(A, B, dt) {
    const pc = this.portalCam, cam = this.camera;
    _m.multiplyMatrices(B.entry, A.portal.inverse);              // A's exit to B's entry
    pc.matrixWorld.multiplyMatrices(_m, cam.matrixWorld);
    pc.matrixWorldInverse.copy(pc.matrixWorld).invert();
    pc.fov = cam.fov; pc.aspect = cam.aspect; pc.filmOffset = cam.filmOffset;
    // draw only what lies beyond the opening: the near plane at the opening's distance
    const local = A.portal.local(cam.position, _p);
    pc.near = Math.max(0.03, Math.abs(local.z) - A.portal.radius * 0.25); pc.far = B.cam.far;
    pc.updateProjectionMatrix();
    B.time += dt;
    try { B.world.update?.(dt, B.time, pc, 0); } catch (e) { /* drawn as it is */ }
    const r = this.renderer;
    r.setRenderTarget(this.portalRT); r.render(B.scene, pc); r.setRenderTarget(null);
  }
  _cross() {
    const A = this.cur, B = this.next, cam = this.camera;
    _m.multiplyMatrices(B.entry, A.portal.inverse);
    _m2.multiplyMatrices(_m, cam.matrixWorld);
    _m2.decompose(cam.position, _q, _s);
    _m.decompose(_p, _q2, _s); this.camQ.premultiply(_q2);
    this.fovMix = { from: cam.fov, t: 0 };
    this.cur = B; this.next = null; B.dist = A.dist - A.route.length; B.time = A.time;
    this.events.world(B, A);
    setTimeout(() => idle(() => this._dispose(A)), 900);
  }
  // jump straight to a world (the atlas, the timeline, the next section): the last picture held while it is made,
  // then dissolved into it. at: how far along its route to start (0 to 1). The next world, when it is the one already
  // waiting behind the portal, is used as it is.
  async go(def, at = 0) {
    this.post.grab();
    const old = this.cur, nx = this.next, ready = nx && nx.scene && nx.def.id === def.id;
    let W = ready ? nx : null;
    if (!W) { this.hold = true; try { W = await this.load(def); } finally { this.hold = false; } }
    this.cur = W; this.next = null; this.camInit = false; this.fade = 1; this.post.xfade = 1; this.fovMix = null; this.fixedView = null; this._resumeFrom = null;
    this.mode = 'journey'; this.yaw = this.pitch = 0;
    W.dist = clamp(at, 0, 1) * Math.max(0, W.route.length - 0.6);
    let p = 1; try { p = W.world.pace ? clamp(W.world.pace(at), 0.3, 2.5) : 1; } catch (e) { /* 1 */ }
    this.speed = (W.route.length / W.duration) * this.pace * p;
    this.events.world(W, null);
    setTimeout(() => idle(() => { if (old !== W) this._dispose(old); if (nx && nx.scene && nx !== W) this._dispose(nx); }), 400);
    return W;
  }
}

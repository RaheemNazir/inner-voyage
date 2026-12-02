// The route a world is flown along: a smooth curve through points, measured by distance, with a level "frame" at
// each end (the entry, and the exit where the portal stands; -Z of a frame looks along the route).
import * as THREE from 'three';

const _a = new THREE.Vector3(), _m = new THREE.Matrix4();

export class Route {
  constructor(points, { closed = false } = {}) {
    const pts = points.map((p) => (p.isVector3 ? p.clone() : new THREE.Vector3(p[0], p[1], p[2])));
    this.curve = new THREE.CatmullRomCurve3(pts, closed, 'centripetal', 0.5);
    this.curve.arcLengthDivisions = Math.max(600, pts.length * 80);
    this.length = this.curve.getLength();
    this.start = this.curve.getPointAt(0, new THREE.Vector3());
    this.end = this.curve.getPointAt(1, new THREE.Vector3());
    this.t0 = this.curve.getTangentAt(0, new THREE.Vector3());
    this.t1 = this.curve.getTangentAt(1, new THREE.Vector3());
    // samples for finding the nearest place on the route
    this.N = 400; this.samples = [];
    for (let i = 0; i <= this.N; i++) this.samples.push(this.curve.getPointAt(i / this.N, new THREE.Vector3()));
  }
  // position at distance d (straight on past either end)
  at(d, out = new THREE.Vector3()) {
    if (d <= 0) return out.copy(this.start).addScaledVector(this.t0, d);
    if (d >= this.length) return out.copy(this.end).addScaledVector(this.t1, d - this.length);
    return this.curve.getPointAt(d / this.length, out);
  }
  tangent(d, out = new THREE.Vector3()) {
    if (d <= 0) return out.copy(this.t0);
    if (d >= this.length) return out.copy(this.t1);
    return this.curve.getTangentAt(d / this.length, out);
  }
  // a frame at the start (end = false) or the end; level unless tilt (then it also pitches with the route)
  frame(end, tilt = false, out = new THREE.Matrix4()) {
    const p = end ? this.end : this.start, t = end ? this.t1 : this.t0;
    const yaw = Math.atan2(-t.x, -t.z);
    out.makeRotationY(yaw);
    if (tilt) out.multiply(_m.makeRotationX(Math.asin(Math.max(-0.95, Math.min(0.95, t.y)))));
    return out.setPosition(p);
  }
  nearest(p) {
    let best = Infinity, bi = 0;
    for (let i = 0; i <= this.N; i++) { const d = this.samples[i].distanceToSquared(p); if (d < best) { best = d; bi = i; } }
    return { dist: (bi / this.N) * this.length, off: Math.sqrt(best) };
  }
  // is a ball at p of this radius clear of the route by margin?
  clear(p, radius = 0, margin = 1) { return this.nearest(_a.copy(p)).off > radius + margin; }
}

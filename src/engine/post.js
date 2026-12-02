// The picture: every world is drawn in high dynamic range, then given a soft glow where it is bright (bloom), a
// filmic tone curve, its own colour grade, a vignette, a little film grain and lens fringing, and only then shown.
// The look of each world is a handful of numbers (LOOK_DEFAULTS), eased from one world to the next at a crossing.
import * as THREE from 'three';

export const LOOK_DEFAULTS = {
  exposure: 1.0, bloom: 0.55, bloomRadius: 0.75, threshold: 0.85, knee: 0.5,
  saturation: 1.05, contrast: 1.05, tint: '#ffffff', shadows: '#000000', vignette: 0.35, grain: 0.03, fringe: 0.0015,
};
export function lookOf(o = {}) {
  const L = { ...LOOK_DEFAULTS, ...o };
  L.tint = new THREE.Color(L.tint); L.shadows = new THREE.Color(L.shadows);
  return L;
}
const NUM = ['exposure', 'bloom', 'bloomRadius', 'threshold', 'knee', 'saturation', 'contrast', 'vignette', 'grain', 'fringe'];
export function mixLook(a, b, t, out) {
  for (const k of NUM) out[k] = a[k] + (b[k] - a[k]) * t;
  out.tint.copy(a.tint).lerp(b.tint, t); out.shadows.copy(a.shadows).lerp(b.shadows, t);
  return out;
}

const VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// 13 taps, weighted, for a downsample that does not shimmer
const DOWN = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThreshold, uKnee, uFirst; varying vec2 vUv;
vec3 tap(vec2 o){ return texture2D(tSrc, vUv + o * uTexel).rgb; }
void main(){
  vec3 a = tap(vec2(-2,-2)), b = tap(vec2(0,-2)), c = tap(vec2(2,-2));
  vec3 d = tap(vec2(-1,-1)), e = tap(vec2(1,-1));
  vec3 f = tap(vec2(-2,0)), g = tap(vec2(0,0)), h = tap(vec2(2,0));
  vec3 i = tap(vec2(-1,1)), j = tap(vec2(1,1));
  vec3 k = tap(vec2(-2,2)), l = tap(vec2(0,2)), m = tap(vec2(2,2));
  vec3 col = (d + e + i + j) * 0.125 + (a + b + g + f) * 0.03125 + (b + c + h + g) * 0.03125 + (f + g + l + k) * 0.03125 + (g + h + m + l) * 0.03125;
  if (uFirst > 0.5) {
    // soft threshold: only the bright parts glow, with a gentle knee
    float br = max(col.r, max(col.g, col.b));
    float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee); soft = soft * soft / (4.0 * uKnee + 1e-4);
    col *= max(soft, br - uThreshold) / max(br, 1e-4);
    col = min(col, vec3(64.0));
  }
  gl_FragColor = vec4(col, 1.0);
}`;
// a 3x3 tent, added onto the level above
const UP = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uRadius; varying vec2 vUv;
void main(){
  vec4 o = vec4(uTexel, -uTexel.x, 0.0) * uRadius;
  vec3 s = texture2D(tSrc, vUv - o.xy).rgb + texture2D(tSrc, vUv - o.wy).rgb * 2.0 + texture2D(tSrc, vUv - o.zy).rgb
         + texture2D(tSrc, vUv + o.zw).rgb * 2.0 + texture2D(tSrc, vUv).rgb * 4.0 + texture2D(tSrc, vUv + o.xw).rgb * 2.0
         + texture2D(tSrc, vUv + o.zy).rgb + texture2D(tSrc, vUv + o.wy).rgb * 2.0 + texture2D(tSrc, vUv + o.xy).rgb;
  gl_FragColor = vec4(s / 16.0, 1.0);
}`;
const FINAL = /* glsl */`
uniform sampler2D tHdr, tBloom; uniform vec2 uRes; uniform float uExposure, uBloom, uSat, uContrast, uVignette, uGrain, uFringe, uTime, uFade;
uniform vec3 uTint, uShadows; varying vec2 vUv;
// a filmic curve (the widely used fit of the ACES tone curve)
vec3 film(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main(){
  vec2 d = vUv - 0.5; float r2 = dot(d, d);
  // lens fringing toward the edges
  vec2 off = d * uFringe * (1.0 + 4.0 * r2);
  vec3 col = vec3(texture2D(tHdr, vUv + off).r, texture2D(tHdr, vUv).g, texture2D(tHdr, vUv - off).b);
  col += texture2D(tBloom, vUv).rgb * uBloom;
  col *= uExposure;
  col = film(col);
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSat);
  col = (col - 0.5) * uContrast + 0.5;
  col *= uTint;
  col += uShadows * (1.0 - smoothstep(0.0, 0.5, l)) * 0.25;
  col *= 1.0 - uVignette * smoothstep(0.08, 0.65, r2 * 1.4);
  col = clamp(col, 0.0, 1.0) * uFade;
  col = toSRGB(col);
  col += (hash(gl_FragCoord.xy + fract(uTime * 7.1) * 311.0) - 0.5) * uGrain;
  gl_FragColor = vec4(col, 1.0);
}`;

export class Post {
  constructor(renderer, samples = 4) {
    this.r = renderer; this.samples = samples;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.tri); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const ht = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.hdr = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples, depthBuffer: true });
    this.levels = 6;
    this.down = Array.from({ length: this.levels }, () => new THREE.WebGLRenderTarget(2, 2, ht));
    this.up = Array.from({ length: this.levels }, () => new THREE.WebGLRenderTarget(2, 2, ht));
    this.mDown = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: DOWN, uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 1 }, uKnee: { value: 0.5 }, uFirst: { value: 0 } }, depthTest: false, depthWrite: false });
    this.mUp = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: UP, uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uRadius: { value: 1 } }, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
    this.mCopy = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: 'uniform sampler2D tSrc; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tSrc, vUv); }', uniforms: { tSrc: { value: null } }, depthTest: false, depthWrite: false });
    this.mFinal = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FINAL, depthTest: false, depthWrite: false, uniforms: {
      tHdr: { value: this.hdr.texture }, tBloom: { value: null }, uRes: { value: new THREE.Vector2() }, uExposure: { value: 1 }, uBloom: { value: 0.5 },
      uSat: { value: 1 }, uContrast: { value: 1 }, uVignette: { value: 0.3 }, uGrain: { value: 0.03 }, uFringe: { value: 0 }, uTime: { value: 0 }, uFade: { value: 1 },
      uTint: { value: new THREE.Color(1, 1, 1) }, uShadows: { value: new THREE.Color(0, 0, 0) } } });
    // a dissolve: the last finished picture, kept (grab), laid over the new one and faded out (xfade 1 to 0)
    this.snap = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false }); this.xfade = 0; this._drawn = false;
    this.mSnap = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: 'uniform sampler2D tSrc; uniform float uA; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tSrc, vUv).rgb, uA); }', uniforms: { tSrc: { value: this.snap.texture }, uA: { value: 0 } }, depthTest: false, depthWrite: false, transparent: true });
  }
  // keep the picture now on screen (drawn again from the last frame's buffers), to dissolve from
  grab() {
    if (!this._drawn) { this.xfade = 0; return; }
    if (this.xfade > 0.02) return;   // (already dissolving: keep the older picture)
    const ac = this.r.autoClear; this.r.autoClear = false;
    this._pass(this.mFinal, this.snap); this.r.setRenderTarget(null);
    this.r.autoClear = ac;
  }
  setSize(w, h) {
    this.w = w; this.h = h;
    this.snap.setSize(w, h); this.xfade = 0;
    this.hdr.setSize(w, h);
    let lw = Math.max(2, w >> 1), lh = Math.max(2, h >> 1);
    for (let i = 0; i < this.levels; i++) { this.down[i].setSize(lw, lh); this.up[i].setSize(lw, lh); lw = Math.max(2, lw >> 1); lh = Math.max(2, lh >> 1); }
    this.mFinal.uniforms.uRes.value.set(w, h);
  }
  _pass(mat, target) { this.tri.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }

  // draw scene through camera with look L; overlay(renderer) draws on top of the finished picture (clip captions)
  render(scene, camera, L, time, fade = 1, overlay = null) {
    const r = this.r, ac = r.autoClear;
    r.autoClear = true; r.setRenderTarget(this.hdr); r.render(scene, camera);
    // (the passes below draw whole-screen triangles; the one that adds glow onto a level must not clear it first)
    r.autoClear = false;
    // bloom: down the chain from the picture, then back up it
    const D = this.mDown.uniforms;
    D.uThreshold.value = L.threshold; D.uKnee.value = Math.max(0.01, L.knee);
    let src = this.hdr.texture, sw = this.w, sh = this.h;
    for (let i = 0; i < this.levels; i++) {
      D.tSrc.value = src; D.uTexel.value.set(1 / sw, 1 / sh); D.uFirst.value = i === 0 ? 1 : 0;
      this._pass(this.mDown, this.down[i]);
      src = this.down[i].texture; sw = this.down[i].width; sh = this.down[i].height;
    }
    // the smallest level is the start of the way up
    this.mCopy.uniforms.tSrc.value = this.down[this.levels - 1].texture; this._pass(this.mCopy, this.up[this.levels - 1]);
    const U = this.mUp.uniforms; U.uRadius.value = L.bloomRadius * 1.6;
    for (let i = this.levels - 2; i >= 0; i--) {
      this.mCopy.uniforms.tSrc.value = this.down[i].texture; this._pass(this.mCopy, this.up[i]);   // this level's own light
      U.tSrc.value = this.up[i + 1].texture; U.uTexel.value.set(1 / this.up[i + 1].width, 1 / this.up[i + 1].height);
      this._pass(this.mUp, this.up[i]);                                                              // plus the wider glow from below
    }
    const F = this.mFinal.uniforms;
    F.tBloom.value = this.up[0].texture; F.uExposure.value = L.exposure; F.uBloom.value = L.bloom; F.uSat.value = L.saturation; F.uContrast.value = L.contrast;
    F.uVignette.value = L.vignette; F.uGrain.value = L.grain; F.uFringe.value = L.fringe; F.uTime.value = time; F.uFade.value = fade;
    F.uTint.value.copy(L.tint); F.uShadows.value.copy(L.shadows);
    this._pass(this.mFinal, null); this._drawn = true;
    if (this.xfade > 0) { this.mSnap.uniforms.uA.value = this.xfade * this.xfade * (3 - 2 * this.xfade); this._pass(this.mSnap, null); }
    if (overlay) overlay(r);
    r.autoClear = ac;
  }
}

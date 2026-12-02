// A portal: a ring of light with the next world inside it, drawn live from where you are looking (so it is a true
// window, not a picture). Until the next world is ready it swirls; as you come near it opens; flying through it is
// the crossing (the engine swaps the worlds there).
import * as THREE from 'three';

const DISC_VERT = /* glsl */`varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const DISC_FRAG = /* glsl */`
uniform sampler2D tNext; uniform vec2 uRes; uniform float uR, uOpen, uTime, uReady, uGain; uniform vec3 uColor; varying vec2 vP;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  float r = length(vP) / uR;                              // 0 at the centre, 1 at the rim
  float a = atan(vP.y, vP.x);
  // the swirl while the next world is not there (and at the rim always)
  float sw = n(vec2(a * 3.0 + uTime * 0.7 - r * 6.0, r * 5.0 - uTime * 0.4)) * n(vec2(a * 7.0 - uTime, r * 11.0));
  vec3 swirl = uColor * (0.25 + 1.6 * sw) * (0.4 + 0.6 * r);
  // the window: the next world, looked up where this pixel is on the screen, with a slight lens at the rim
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 c = uv - 0.5; uv += c * (1.0 - smoothstep(0.75, 1.0, r)) * 0.0 + normalize(vP + 1e-4) * 0.012 * smoothstep(0.82, 1.0, r) * vec2(uRes.y / uRes.x, 1.0);
  vec3 next = texture2D(tNext, uv).rgb * uGain;
  float open = smoothstep(uOpen * 1.15 - 0.15, uOpen * 1.15, 1.0 - r) * uReady;   // opens from the middle out
  vec3 col = mix(swirl, next, open);
  col += uColor * pow(smoothstep(0.7, 1.0, r), 3.0) * 1.4;   // a glowing inner edge
  gl_FragColor = vec4(col, 1.0);
}`;
const RING_FRAG = /* glsl */`
uniform float uTime, uGlow; uniform vec3 uColor; varying vec2 vP; uniform float uR;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  float r = length(vP) / uR, a = atan(vP.y, vP.x);
  float band = exp(-pow((r - 1.0) * 14.0, 2.0)) + 0.35 * exp(-pow((r - 1.0) * 5.0, 2.0));
  float flicker = 0.75 + 0.25 * sin(a * 9.0 + uTime * 2.3) * sin(a * 5.0 - uTime * 1.7);
  gl_FragColor = vec4(uColor * band * flicker * uGlow * 3.0, 1.0);
}`;

export class Portal {
  constructor({ radius = 4, color = '#9fd8ff', glow = 1 } = {}) {
    this.radius = radius;
    this.group = new THREE.Group(); this.group.name = 'portal'; this.group.matrixAutoUpdate = false;
    this.uniforms = { tNext: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uR: { value: radius }, uOpen: { value: 0 }, uTime: { value: 0 }, uReady: { value: 0 }, uGain: { value: 1 }, uColor: { value: new THREE.Color(color) } };
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 96), new THREE.ShaderMaterial({ vertexShader: DISC_VERT, fragmentShader: DISC_FRAG, uniforms: this.uniforms }));
    this.disc.renderOrder = 10;
    const ru = { uTime: this.uniforms.uTime, uColor: this.uniforms.uColor, uR: this.uniforms.uR, uGlow: { value: glow } };
    this.ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.86, radius * 1.22, 128), new THREE.ShaderMaterial({ vertexShader: DISC_VERT, fragmentShader: RING_FRAG, uniforms: ru, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.ring.renderOrder = 11; this.ring.position.z = 0.01;
    this.group.add(this.disc, this.ring);
    this.frame = new THREE.Matrix4(); this.inverse = new THREE.Matrix4();
  }
  // stand at a frame (the route's exit frame): the opening faces back along the route, toward the traveller
  place(frame) {
    this.frame.copy(frame); this.inverse.copy(frame).invert();
    this.group.matrix.copy(frame); this.group.matrixWorldNeedsUpdate = true; this.group.updateMatrixWorld(true);
  }
  set(t, open, ready, tex, res) {
    const u = this.uniforms; u.uTime.value = t; u.uOpen.value = open; u.uReady.value = ready ? 1 : 0;
    if (tex) u.tNext.value = tex; if (res) u.uRes.value.copy(res);
  }
  // is point p (world) inside the opening's circle, and how far in front of its plane (positive = in front)?
  local(p, out = new THREE.Vector3()) { return out.copy(p).applyMatrix4(this.inverse); }
  dispose() { this.disc.geometry.dispose(); this.disc.material.dispose(); this.ring.geometry.dispose(); this.ring.material.dispose(); }
}

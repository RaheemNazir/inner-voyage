// Core helpers for Inner Voyage: seeded random numbers, smooth noise and small maths. Everything a world builds comes
// from a seed, so the same world is built the same way every time (and a label always points at the same place).

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;

// A number from a string, for seeds.
export function seedOf(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

// Random numbers from a seed (a small, fast generator with a good spread).
export function makeRng(seed) {
  let s = (typeof seed === 'string' ? seedOf(seed) : seed >>> 0) || 1;
  const next = () => { s = (s + 0x9e3779b9) | 0; let z = s; z = Math.imul(z ^ (z >>> 16), 0x85ebca6b); z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35); z ^= z >>> 16; return (z >>> 0) / 4294967296; };
  const r = () => next();
  r.range = (a, b) => a + (b - a) * next();
  r.int = (a, b) => Math.floor(a + (b - a + 1) * next());
  r.pick = (arr) => arr[Math.floor(next() * arr.length)];
  r.chance = (p) => next() < p;
  r.sign = () => (next() < 0.5 ? -1 : 1);
  r.normal = () => { let u = 0; while (u === 0) u = next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * next()); };
  r.fork = (label) => makeRng(seedOf(label + ':' + Math.floor(next() * 4294967296)));
  return r;
}

// Smooth 3D noise (gradient noise on a seeded lattice), about -1..1, and sums of it at finer scales.
export function makeNoise(seed) {
  const rng = makeRng(seed);
  const perm = new Uint8Array(512), grads = new Float32Array(256 * 3);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  for (let i = 0; i < 256; i++) {
    // a random direction on the sphere
    const z = rng() * 2 - 1, a = rng() * TAU, r = Math.sqrt(1 - z * z);
    grads[i * 3] = r * Math.cos(a); grads[i * 3 + 1] = r * Math.sin(a); grads[i * 3 + 2] = z;
  }
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  function n3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const u = fade(xf), v = fade(yf), w = fade(zf);
    const X = xi & 255, Y = yi & 255, Z = zi & 255;
    const dot = (h, dx, dy, dz) => { const g = (h & 255) * 3; return grads[g] * dx + grads[g + 1] * dy + grads[g + 2] * dz; };
    const h = (a, b, c) => perm[perm[perm[X + a] + Y + b] + Z + c];
    const c000 = dot(h(0, 0, 0), xf, yf, zf), c100 = dot(h(1, 0, 0), xf - 1, yf, zf);
    const c010 = dot(h(0, 1, 0), xf, yf - 1, zf), c110 = dot(h(1, 1, 0), xf - 1, yf - 1, zf);
    const c001 = dot(h(0, 0, 1), xf, yf, zf - 1), c101 = dot(h(1, 0, 1), xf - 1, yf, zf - 1);
    const c011 = dot(h(0, 1, 1), xf, yf - 1, zf - 1), c111 = dot(h(1, 1, 1), xf - 1, yf - 1, zf - 1);
    const x00 = lerp(c000, c100, u), x10 = lerp(c010, c110, u), x01 = lerp(c001, c101, u), x11 = lerp(c011, c111, u);
    return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w) * 1.6;
  }
  function fbm(x, y, z, octaves = 4, lac = 2.03, gain = 0.5) {
    let a = 1, f = 1, s = 0, n = 0;
    for (let o = 0; o < octaves; o++) { s += a * n3(x * f, y * f, z * f); n += a; a *= gain; f *= lac; }
    return s / n;
  }
  // folded noise: sharp creases (good for the folds of the brain, wrinkles, tissue)
  function ridged(x, y, z, octaves = 4) {
    let a = 0.5, f = 1, s = 0, n = 0;
    for (let o = 0; o < octaves; o++) { const v = 1 - Math.abs(n3(x * f, y * f, z * f)); s += a * v * v; n += a; a *= 0.5; f *= 2.1; }
    return s / n;
  }
  return { n3, fbm, ridged };
}

// GLSL to match: hash and smooth noise for shaders (written for this project)
export const GLSL_NOISE = /* glsl */`
float iv_hash(vec3 p){ p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float iv_noise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(iv_hash(i), iv_hash(i + vec3(1,0,0)), f.x), mix(iv_hash(i + vec3(0,1,0)), iv_hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(iv_hash(i + vec3(0,0,1)), iv_hash(i + vec3(1,0,1)), f.x), mix(iv_hash(i + vec3(0,1,1)), iv_hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float iv_fbm(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * iv_noise(p); p = p * 2.02 + vec3(1.7, 9.2, 3.3); a *= 0.5; } return s; }
`;

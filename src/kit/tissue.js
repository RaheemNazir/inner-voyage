// Materials of the body, all drawn by code (no pictures): living tissue with a wet sheen, a fine surface (folds, pores,
// fibres) and a soft rim of light where it turns away from you; see-through membranes; things that glow.
import * as THREE from 'three';
import { GLSL_NOISE } from './core.js';

// cells in 3D (the distances to the nearest and second-nearest of a scatter of points, one per unit cube)
export const GLSL_CELL = /* glsl */`
vec2 iv_cell(vec3 p){
  vec3 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z)), c = i + g;
    vec3 o = vec3(iv_hash(c), iv_hash(c + 19.1), iv_hash(c + 47.7)) * 0.9 + 0.05;
    vec3 r = g + o - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return vec2(sqrt(d1), sqrt(d2));
}
`;

// tissue({ color, roughness, wet, bump, bumpScale, mottle, mottleColor, rim, rimColor, sheen, emissive, fibres, scaled })
//   wet 0..1: a clear wet coat; bump: surface relief strength; bumpScale: its size (per metre of the world);
//   mottle 0..1 with mottleColor: blotches of a second colour; rim: light at the edges; fibres 0..1: streaks along one axis;
//   scaled: the geometry has an ivscale value per corner that makes the surface detail finer there (narrow places)
export function tissue(o = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(o.color ?? '#c04a4a'), roughness: o.roughness ?? 0.45, metalness: 0,
    clearcoat: o.wet ?? 0.6, clearcoatRoughness: o.wetRoughness ?? 0.18, sheen: o.sheen ?? 0.4, sheenColor: new THREE.Color(o.sheenColor ?? '#ffd0c0'), sheenRoughness: 0.5,
    emissive: new THREE.Color(o.emissive ?? '#000000'), emissiveIntensity: o.emissiveIntensity ?? 1,
    side: o.side ?? THREE.FrontSide, vertexColors: !!o.vertexColors, transparent: !!o.transparent, opacity: o.opacity ?? 1,
  });
  const U = {
    uBump: { value: o.bump ?? 0.35 }, uBumpScale: { value: o.bumpScale ?? 6 }, uMottle: { value: o.mottle ?? 0.3 },
    uMottleColor: { value: new THREE.Color(o.mottleColor ?? '#7a1f2a') }, uRim: { value: o.rim ?? 0.6 }, uRimColor: { value: new THREE.Color(o.rimColor ?? '#ff9a8a') },
    uVessels: { value: o.vessels ?? 0 }, uVesselColor: { value: new THREE.Color(o.vesselColor ?? '#8a1020') },
    uFibres: { value: o.fibres ?? 0 }, uFibreDir: { value: new THREE.Vector3(...(o.fibreDir || [0, 1, 0])).normalize() }, uHighlight: { value: 0 }, uTime: { value: 0 },
    uHiA: { value: new THREE.Vector4() }, uHiB: { value: new THREE.Vector4() },
    // net: a network of fine lines round cells (o.net strength, netScale cells per unit, netWidth, netColor, netBump:
    // raised like the capillaries in a wall); film: the rainbow sheen of a thin wet film (surfactant)
    uNet: { value: o.net ?? 0 }, uNetScale: { value: o.netScale ?? 1 }, uNetWidth: { value: o.netWidth ?? 0.12 }, uNetColor: { value: new THREE.Color(o.netColor ?? '#b0182a') }, uNetBump: { value: o.netBump ?? 0 },
    uFilm: { value: o.film ?? 0 },
    // beat: the geometry carries how each corner moves when the ventricles squeeze (ivbv) and when the atria do (ivba);
    // uSys and uAtr (0..1) say how far through each squeeze the heart is
    uSys: { value: 0 }, uAtr: { value: 0 },
    // pulse: the geometry carries its distance along (ivs, see tubes' along option); up to four bright bands sit at the
    // distances in uPulse (far below 0: none), uPulseW wide; uGlow lights the whole surface (a cell firing)
    uPulse: { value: new THREE.Vector4(-1e4, -1e4, -1e4, -1e4) }, uPulseW: { value: o.pulseWidth ?? 4 }, uPulseColor: { value: new THREE.Color(o.pulseColor ?? '#9fd0ff') }, uGlow: { value: 0 },
  };
  // holes: up to 16 tapered capsules (the openings of neighbouring tubes); the wall is not drawn inside them, so tubes
  // that meet show the inside of their union, with a crisp ridge where they part (as at the carina)
  if (o.holes) { U.uHoleA = { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }; U.uHoleB = { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }; U.uHoleCount = { value: 0 }; }
  m.userData.uniforms = U;
  // list of { a: [x,y,z], b: [x,y,z], ra, rb, flatA, flatB }: flatA/flatB cut the capsule square at that end (a tube's
  // open end), so a wall is left out only where the other tube really is
  m.userData.setHoles = (list) => {
    if (!U.uHoleA) return; U.uHoleCount.value = Math.min(16, list.length);
    list.slice(0, 16).forEach((h, i) => { U.uHoleA.value[i].set(h.a[0], h.a[1], h.a[2], h.flatA ? -h.ra : h.ra); U.uHoleB.value[i].set(h.b[0], h.b[1], h.b[2], (h.flatB ? -1 : 1) * (h.rb ?? h.ra)); });
  };
  // light only the stretch of a long mesh that a part is (a capsule { a, b, r }), or all of it (null)
  m.userData.setHighlightRegion = (g) => { if (g) { U.uHiA.value.set(g.a[0], g.a[1], g.a[2], g.r); U.uHiB.value.set(g.b[0], g.b[1], g.b[2], g.r); } else { U.uHiA.value.set(0, 0, 0, 0); U.uHiB.value.set(0, 0, 0, 0); } };
  // a tapered capsule's distance (negative inside); a negative radius cuts that end square
  const CAP = `float ivCap(vec3 p, vec4 A, vec4 B){ vec3 pa = p - A.xyz, ba = B.xyz - A.xyz; float hr = dot(pa, ba) / max(dot(ba, ba), 1e-8);
      if ((A.w < 0.0 && hr < 0.0) || (B.w < 0.0 && hr > 1.0)) return 1.0;
      float h = clamp(hr, 0.0, 1.0); return length(pa - ba * h) - mix(abs(A.w), abs(B.w), h); }
    uniform vec4 uHiA, uHiB;\n`;
  const HOLES = o.holes ? `uniform vec4 uHoleA[16]; uniform vec4 uHoleB[16]; uniform int uHoleCount;\n` : '';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    if (o.beat) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += ivbv * uSys + ivba * uAtr;');
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIvWorld;\nvarying float vIvScale;' + (o.scaled ? '\nattribute float ivscale;' : '') + (o.cut ? '\nattribute float ivcut;\nvarying float vIvCut;' : '') + (o.beat ? '\nattribute vec3 ivbv;\nattribute vec3 ivba;\nuniform float uSys, uAtr;' : '') + (o.pulse ? '\nattribute float ivs;\nvarying float vIvS;' : ''))
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvIvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvIvScale = ' + (o.scaled ? 'ivscale' : '1.0') + ';' + (o.cut ? '\nvIvCut = ivcut;' : '') + (o.pulse ? '\nvIvS = ivs;' : ''));
    // cut: the geometry carries a signed value per corner (see tubes' cut option); the wall is left out where it is above 0
    if (o.cut) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vIvCut;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vIvCut > 0.0) discard;');
    if (o.holes) sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfor (int i = 0; i < 16; i++) { if (i >= uHoleCount) break; if (ivCap(vIvWorld, uHoleA[i], uHoleB[i]) < 0.0) discard; }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vIvWorld;\nvarying float vIvScale;\nuniform float uBump, uBumpScale, uMottle, uRim, uFibres, uHighlight, uTime, uVessels;\nuniform vec3 uMottleColor, uRimColor, uFibreDir, uVesselColor;\nuniform float uNet, uNetScale, uNetWidth, uNetBump, uFilm, uPulseW, uGlow;\nuniform vec4 uPulse;\nuniform vec3 uNetColor, uPulseColor;\n' + (o.pulse ? 'varying float vIvS;\n' : '') + CAP + HOLES + GLSL_NOISE + GLSL_CELL)
      // blotches of a second colour, and streaks of fibre
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 ivp = vIvWorld * uBumpScale * vIvScale;
        float ivm = smoothstep(0.35, 0.75, iv_fbm(ivp * 0.35 + 3.1));
        diffuseColor.rgb = mix(diffuseColor.rgb, uMottleColor, ivm * uMottle);
        float ivf = 0.0;
        if (uFibres > 0.0) { vec3 q = ivp - uFibreDir * dot(ivp, uFibreDir) * 0.92; ivf = iv_noise(q * 3.0); diffuseColor.rgb *= 1.0 - uFibres * 0.35 * smoothstep(0.4, 0.9, ivf); }
        // fine blood vessels under the surface: the thin ridges of warped noise (so they wander), broken by a slow mask
        // so they run and end instead of closing into loops, a finer layer branching off the larger
        if (uVessels > 0.0) {
          vec3 w1 = ivp * 0.3 + vec3(iv_noise(ivp * 0.11 + 11.0), iv_noise(ivp * 0.11 + 23.0), iv_noise(ivp * 0.11 + 37.0)) * 1.8;
          float v1 = pow(1.0 - abs(iv_noise(w1 + 7.0) * 2.0 - 1.0), 42.0) * smoothstep(0.36, 0.6, iv_noise(ivp * 0.09 + 5.0));
          vec3 w2 = ivp * 0.85 + vec3(iv_noise(ivp * 0.28 + 2.0), iv_noise(ivp * 0.28 + 9.0), iv_noise(ivp * 0.28 + 17.0)) * 1.1;
          float v2 = pow(1.0 - abs(iv_noise(w2 + 3.0) * 2.0 - 1.0), 70.0) * smoothstep(0.42, 0.68, iv_noise(ivp * 0.3 + 13.0)) * 0.6;
          diffuseColor.rgb = mix(diffuseColor.rgb, uVesselColor, clamp((v1 + v2) * uVessels, 0.0, 0.75));
        }
        // a network round cells: the lines are where the nearest two cell centres are almost equally near
        float ivn = 0.0;
        if (uNet > 0.0) {
          vec3 np = vIvWorld * uNetScale + vec3(iv_noise(vIvWorld * uNetScale * 0.35), iv_noise(vIvWorld * uNetScale * 0.35 + 7.0), iv_noise(vIvWorld * uNetScale * 0.35 + 13.0)) * 0.6;
          vec2 cc = iv_cell(np);
          ivn = 1.0 - smoothstep(uNetWidth * 0.4, uNetWidth, cc.y - cc.x);
          diffuseColor.rgb = mix(diffuseColor.rgb, uNetColor, ivn * uNet);
        }`)
      // relief from noise, by the usual derivative bump formula
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float h = (iv_fbm(ivp) + uFibres * 0.6 * ivf) * uBump * 0.02 + ivn * uNetBump * 0.02;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          float dhx = dFdx(h), dhy = dFdy(h);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
          normal = normalize(abs(det) * normal - grad);
        }`)
      // a rim of light at the edges (where the surface turns away), and a glow when chosen
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float ivr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5);
        float ivh = uHighlight * (abs(uHiA.w) > 0.0 ? 1.0 - smoothstep(-0.02, 0.06, ivCap(vIvWorld, uHiA, uHiB)) : 1.0);
        totalEmissiveRadiance += uRimColor * ivr * uRim + uRimColor * ivh * (0.35 + 0.65 * ivr) * (0.6 + 0.4 * sin(uTime * 4.0));
        // pulses travelling along a tube, and the glow of a whole cell firing
        ${o.pulse ? 'totalEmissiveRadiance += uPulseColor * (exp(-pow((vIvS - uPulse.x) / uPulseW, 2.0)) + exp(-pow((vIvS - uPulse.y) / uPulseW, 2.0)) + exp(-pow((vIvS - uPulse.z) / uPulseW, 2.0)) + exp(-pow((vIvS - uPulse.w) / uPulseW, 2.0))) * (0.6 + ivr);' : ''}
        totalEmissiveRadiance += uPulseColor * uGlow * (0.25 + 0.75 * ivr);
        // a thin film's colours: they shift with the angle you see it at and the film's thickness (here, slow noise)
        if (uFilm > 0.0) { float th = 1.6 * (1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0)) + iv_noise(vIvWorld * 0.6 + uTime * 0.05) * 1.4; totalEmissiveRadiance += (0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + th))) * uFilm * (0.25 + ivr); }`);
  };
  m.customProgramCacheKey = () => 'iv-tissue-' + (o.vertexColors ? 'vc' : '') + (o.fibres ? 'f' : '') + (o.holes ? 'h' : '') + (o.scaled ? 's' : '') + (o.cut ? 'c' : '') + (o.beat ? 'b' : '') + (o.pulse ? 'p' : '');
  return m;
}

// a see-through membrane or sheath: bright at its edges, almost clear where you look straight through it
export function membrane(o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(o.color ?? '#ffb0a0') }, uPower: { value: o.power ?? 2.2 }, uStrength: { value: o.strength ?? 1.2 }, uBase: { value: o.base ?? 0.06 }, uHighlight: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uPower, uStrength, uBase, uHighlight; varying vec3 vN; varying vec3 vV;
      void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), uPower); gl_FragColor = vec4(uColor * (uBase + f * uStrength) * (1.0 + uHighlight), 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

// light itself: a colour brighter than white, so the glow pass catches it
export function glow(color, intensity = 3) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) });
  m.toneMapped = false;
  return m;
}

// a soft round light for particles and sprites
export function softDot(size = 64) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), r = size / 2, gr = g.createRadialGradient(r, r, 0, r, r, r);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.7)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace;
  return t;
}

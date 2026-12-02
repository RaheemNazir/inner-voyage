// The realistic body: thousands of real anatomical parts (BodyParts3D, and the Human Reference Atlas for the female
// organs), loaded layer by layer from compressed files, drawn with materials for each tissue, and every part able to
// be shown, hidden, lit up, cut through or picked out by a touch.
//
// One mesh per layer (skin, muscles, skeleton, organs, arteries, veins, nerves, lymph); every corner carries the number
// of its part, and two small textures hold each part's colour and state (shown, lit), so hiding or lighting a part costs
// nothing but a texel.
import * as THREE from 'three';
import { MeshoptDecoder } from '../../vendor/meshopt/meshopt_decoder.mjs';
import { GLSL_NOISE } from '../kit/core.js';

export const LAYERS = [
  { id: 'skin', name: 'Skin', color: '#d9a184' },
  { id: 'muscles', name: 'Muscles', color: '#b8403a' },
  { id: 'skeleton', name: 'Skeleton', color: '#e6dcc4' },
  { id: 'organs', name: 'Organs', color: '#d98a7a' },
  { id: 'arteries', name: 'Arteries', color: '#d0262e' },
  { id: 'veins', name: 'Veins', color: '#3a5cc0' },
  { id: 'nerves', name: 'Nerves', color: '#f2c94c' },
  { id: 'lymph', name: 'Lymph', color: '#6fbf5a' },
];
const SIDE = 64;   // the part textures are SIDE x SIDE (room for 4096 parts)

// each tissue's look: colour, roughness, wetness (a clear coat), how far light wraps round into its shade (as in
// living tissue, where light spreads under the surface), and the kind of surface detail it has
const T = {
  skin:       { c: '#e7c0a8', r: 0.62, w: 0.06, wrap: 0.5, wc: '#ffb49c', d: 1 },
  muscle:     { c: '#a83530', r: 0.42, w: 0.45, wrap: 0.35, wc: '#ff4a3a', d: 2 },
  tendon:     { c: '#e4dfd2', r: 0.35, w: 0.5, wrap: 0.2, wc: '#ffffff', d: 2 },
  bone:       { c: '#e8dec6', r: 0.62, w: 0.08, wrap: 0.12, wc: '#ffe0b0', d: 3 },
  tooth:      { c: '#f4efe2', r: 0.3, w: 0.6, wrap: 0.2, wc: '#ffffff', d: 0 },
  cartilage:  { c: '#c4dadc', r: 0.3, w: 0.55, wrap: 0.35, wc: '#e0f0ff', d: 0 },
  ligament:   { c: '#ded8ca', r: 0.4, w: 0.45, wrap: 0.2, wc: '#ffffff', d: 2 },
  artery:     { c: '#c8222c', r: 0.35, w: 0.55, wrap: 0.3, wc: '#ff4050', d: 0 },
  vein:       { c: '#33549f', r: 0.35, w: 0.55, wrap: 0.3, wc: '#5070ff', d: 0 },
  portal:     { c: '#6c3f9c', r: 0.35, w: 0.55, wrap: 0.3, wc: '#9a60ff', d: 0 },
  nerve:      { c: '#f0c64a', r: 0.45, w: 0.35, wrap: 0.35, wc: '#fff0a0', d: 2 },
  brain:      { c: '#d6a69c', r: 0.5, w: 0.45, wrap: 0.4, wc: '#ff9a8a', d: 4 },
  heart:      { c: '#9c2c2a', r: 0.4, w: 0.55, wrap: 0.35, wc: '#ff4030', d: 2 },
  eye:        { c: '#ece8e0', r: 0.2, w: 0.8, wrap: 0.3, wc: '#ffffff', d: 0 },
  airway:     { c: '#dcb4a8', r: 0.4, w: 0.5, wrap: 0.35, wc: '#ffb0a0', d: 0 },
  lung:       { c: '#e2a8a4', r: 0.55, w: 0.35, wrap: 0.55, wc: '#ffc0c0', d: 5 },
  gut:        { c: '#d98f7e', r: 0.45, w: 0.5, wrap: 0.45, wc: '#ff9a80', d: 4 },
  mucosa:     { c: '#d9818a', r: 0.35, w: 0.6, wrap: 0.4, wc: '#ff8090', d: 0 },
  liver:      { c: '#7c2b22', r: 0.38, w: 0.55, wrap: 0.3, wc: '#c04030', d: 5 },
  pancreas:   { c: '#dbb47e', r: 0.55, w: 0.3, wrap: 0.35, wc: '#ffd0a0', d: 5 },
  bile:       { c: '#4f8a34', r: 0.3, w: 0.6, wrap: 0.35, wc: '#90ff60', d: 0 },
  gland:      { c: '#cf9e74', r: 0.5, w: 0.35, wrap: 0.35, wc: '#ffc090', d: 5 },
  peritoneum: { c: '#eed2a6', r: 0.4, w: 0.5, wrap: 0.5, wc: '#fff0c0', d: 0 },
  kidney:     { c: '#86302a', r: 0.4, w: 0.5, wrap: 0.3, wc: '#c04030', d: 0 },
  urinary:    { c: '#dcae8a', r: 0.45, w: 0.45, wrap: 0.4, wc: '#ffc0a0', d: 0 },
  repro:      { c: '#cf8e82', r: 0.45, w: 0.45, wrap: 0.4, wc: '#ffb0a0', d: 0 },
  genital:    { c: '#cf9282', r: 0.5, w: 0.3, wrap: 0.45, wc: '#ffb0a0', d: 0 },
  spleen:     { c: '#6b2648', r: 0.4, w: 0.5, wrap: 0.3, wc: '#a04070', d: 0 },
  lymph:      { c: '#79c060', r: 0.45, w: 0.45, wrap: 0.35, wc: '#b0ff90', d: 0 },
  blood:      { c: '#5c0b12', r: 0.25, w: 0.7, wrap: 0.3, wc: '#ff2020', d: 0 },
  fat:        { c: '#e9cf8e', r: 0.45, w: 0.4, wrap: 0.55, wc: '#fff0b0', d: 4 },
  csf:        { c: '#9cc8e6', r: 0.2, w: 0.7, wrap: 0.4, wc: '#d0f0ff', d: 0 },
  cord:       { c: '#efe4c8', r: 0.45, w: 0.4, wrap: 0.4, wc: '#fff4d8', d: 0 },
  dura:       { c: '#cdd3dc', r: 0.3, w: 0.6, wrap: 0.3, wc: '#ffffff', d: 2 },
};
export const TISSUES = T;
// how bright each tissue looks on a scan (0 black – 1 white): CT, MRI T1 (fat bright, fluid dark), MRI T2 (fluid and fat
// bright). Teaching approximations of the usual appearances, not measured values. The cut face inside the skin, where no
// other part is, stands for subcutaneous fat.
const SCAN = {
  skin: [0.22, 0.85, 0.75], muscle: [0.45, 0.33, 0.24], tendon: [0.5, 0.06, 0.05], bone: [0.86, 0.7, 0.5], tooth: [1, 0.04, 0.04], cartilage: [0.5, 0.35, 0.6], ligament: [0.5, 0.07, 0.05],
  artery: [0.5, 0.12, 0.1], vein: [0.5, 0.18, 0.14], portal: [0.5, 0.18, 0.14], nerve: [0.42, 0.4, 0.45], brain: [0.4, 0.55, 0.5], heart: [0.46, 0.33, 0.28], eye: [0.3, 0.1, 0.92],
  airway: [0.03, 0.03, 0.03], lung: [0.07, 0.05, 0.05], gut: [0.4, 0.35, 0.55], mucosa: [0.45, 0.4, 0.55], liver: [0.56, 0.5, 0.28], pancreas: [0.46, 0.56, 0.35], bile: [0.3, 0.12, 0.92], gland: [0.5, 0.45, 0.5],
  peritoneum: [0.24, 0.8, 0.7], kidney: [0.5, 0.4, 0.55], urinary: [0.3, 0.1, 0.92], repro: [0.46, 0.4, 0.6], genital: [0.46, 0.4, 0.6], spleen: [0.5, 0.35, 0.6], lymph: [0.46, 0.4, 0.55],
  blood: [0.52, 0.3, 0.2], fat: [0.22, 0.85, 0.75], csf: [0.3, 0.07, 0.95], cord: [0.42, 0.42, 0.45], dura: [0.5, 0.2, 0.2],
};
// particular parts that differ from their tissue's colour
const NAMED = [
  [/gallbladder|bile duct|cystic duct|biliary/i, '#4f8a34'], [/white matter/i, '#efe7da'], [/(lateral|third|fourth) ventricle|aqueduct|choroid plexus|central canal/i, '#82b4dc'],
  [/cerebell/i, '#c99a92'], [/thalam|hypothalam|mammillary/i, '#d8ab9c'], [/lens/i, '#e6dca6'], [/choroid(?! plexus)/i, '#5c2a22'], [/vitreous|chamber of eyeball/i, '#dfe9ee'],
  [/cornea/i, '#e8f2f4'], [/iris/i, '#5e7a8c'], [/retina/i, '#d98a6a'], [/tongue/i, '#c86a6c'], [/valve|leaflet|cusp|chorda/i, '#eadcc4'],
  [/adrenal|suprarenal/i, '#d8a23e'], [/pituitary/i, '#d0a080'], [/testis|epididym/i, '#d8aaa4'], [/prostate/i, '#c78676'], [/esophag/i, '#d39486'],
  [/stomach/i, '#dc9a86'], [/colon|caecum|cecum|appendix|rectum/i, '#cf9470'], [/jejun/i, '#e3a594'], [/ile(um|al)/i, '#dea08c'], [/coronary/i, '#c8222c'],
  [/wall of uterus|cervix|cervicovaginal/i, '#d6a092'], [/ovary/i, '#ecd2c2'], [/uterine tube/i, '#e0aaa2'], [/^vagina$/i, '#d9a3a0'], [/thyroid gland/i, '#b8574e'], [/parathyroid/i, '#d6a05a'],
];

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; };

export class Body {
  constructor(manifest, base) {
    this.manifest = manifest; this.base = base;
    this.group = new THREE.Group(); this.group.name = 'body';
    this.parts = manifest.parts;
    this.layers = {}; this.layerState = {};
    const { min, scale } = manifest.box;
    this.boxMin = new THREE.Vector3(...min); this.boxScale = scale;
    // the part textures: colour (and tissue) and state (shown, lit, picked out)
    const n = SIDE * SIDE;
    this.colorData = new Uint8Array(n * 4); this.stateData = new Uint8Array(n * 4); this.axisData = new Float32Array(n * 4);
    const tissues = Object.keys(T), c = new THREE.Color();
    for (const p of this.parts) {
      const t = T[p.tissue] || T.muscle;
      c.set(t.c);
      for (const [r, col] of NAMED) if (r.test(p.name)) { c.set(col); break; }
      // a little difference between neighbouring parts, as in a real body (and so muscles read apart)
      const v = (hash(p.name.replace(/^(left|right) /i, '')) - 0.5);
      if (p.tissue === 'muscle') c.offsetHSL(v * 0.02, v * 0.08, v * 0.05);
      else if (p.tissue === 'lung') c.offsetHSL(v * 0.03, 0, v * 0.08);   // the lung's segments, faintly told apart
      else c.offsetHSL(v * 0.01, 0, v * 0.03);
      const ti = tissues.indexOf(p.tissue);
      this.colorData.set([c.r * 255, c.g * 255, c.b * 255, ti < 0 ? tissues.indexOf('ligament') : ti], p.i * 4);
      // a few parts start hidden: sheaths that would hide what is inside them, and (unless asked for) the external genitals
      this.stateData.set([p.ghost || p.tissue === 'genital' || /testis|epididym/i.test(p.name) ? 0 : 255, 0, 0, 255], p.i * 4);
      if (p.axis) this.axisData.set([...p.axis, 1], p.i * 4);
    }
    this.colorTex = new THREE.DataTexture(this.colorData, SIDE, SIDE, THREE.RGBAFormat, THREE.UnsignedByteType); this.colorTex.needsUpdate = true;
    this.stateTex = new THREE.DataTexture(this.stateData, SIDE, SIDE, THREE.RGBAFormat, THREE.UnsignedByteType); this.stateTex.needsUpdate = true;
    this.axisTex = new THREE.DataTexture(this.axisData, SIDE, SIDE, THREE.RGBAFormat, THREE.FloatType); this.axisTex.needsUpdate = true;
    // shared by every layer's material
    this.U = {
      uColorTex: { value: this.colorTex }, uStateTex: { value: this.stateTex }, uAxisTex: { value: this.axisTex },
      uQMin: { value: this.boxMin }, uQScale: { value: scale },
      uCut: { value: new THREE.Vector4(0, 1, 0, 1e9) }, uCutOn: { value: 0 },
      uBoxMin: { value: new THREE.Vector3(-1e9, -1e9, -1e9) }, uBoxMax: { value: new THREE.Vector3(1e9, 1e9, 1e9) },
      uTime: { value: 0 }, uHiColor: { value: new THREE.Color('#7fd8ff') }, uAoAmt: { value: 1 }, uCapColor: { value: new THREE.Color('#5a1a18') },
      uScan: { value: 0 },   // 0: the body as it looks; 1: CT; 2: MRI T1; 3: MRI T2
    };
    this.pickScene = new THREE.Scene(); this.pickRoot = new THREE.Group(); this.pickScene.add(this.pickRoot); this.pickRoot.matrixAutoUpdate = false;
    this.byName = new Map();
    for (const p of this.parts) { const k = p.name.toLowerCase(); if (!this.byName.has(k)) this.byName.set(k, []); this.byName.get(k).push(p); }
  }

  static async load(base, onLayer) {
    const manifest = await (await fetch(base + 'manifest.json')).json();
    const body = new Body(manifest, base);
    await MeshoptDecoder.ready;
    // the layers people see first come first
    const order = ['muscles', 'skeleton', 'organs', 'skin', 'arteries', 'veins', 'nerves', 'lymph'].filter((l) => manifest.layers[l]);
    await Promise.all(order.map(async (l) => { await body.loadLayer(l); onLayer?.(l); }));
    return body;
  }

  async loadLayer(id) {
    const L = this.manifest.layers[id];
    const buf = new Uint8Array(await (await fetch(this.base + L.file)).arrayBuffer());
    const A = new Uint8Array(L.vertices * 8), B = new Uint8Array(L.vertices * 4), I = new Uint32Array(L.indices);
    MeshoptDecoder.decodeVertexBuffer(A, L.vertices, 8, buf.subarray(L.a[0], L.a[0] + L.a[1]));
    MeshoptDecoder.decodeVertexBuffer(B, L.vertices, 4, buf.subarray(L.b[0], L.b[0] + L.b[1]));
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(I.buffer), L.indices, 4, buf.subarray(L.i[0], L.i[0] + L.i[1]));
    const g = new THREE.BufferGeometry();
    const ia = new THREE.InterleavedBuffer(new Uint16Array(A.buffer), 4);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(ia, 3, 0, true));
    g.setAttribute('part', new THREE.InterleavedBufferAttribute(ia, 1, 3, false));
    g.setAttribute('ivb', new THREE.BufferAttribute(B, 4, true));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.5, 0.5, 0.5), 0.9);
    g.boundingBox = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 1, 1));
    const mat = this.material(id), mesh = new THREE.Mesh(g, mat);
    mesh.position.copy(this.boxMin); mesh.scale.setScalar(this.boxScale);
    mesh.name = 'layer:' + id; mesh.userData.layer = id; mesh.userData.body = this;
    mesh.renderOrder = id === 'skin' ? 2 : 0;
    this.group.add(mesh); this.layers[id] = mesh;
    const pick = new THREE.Mesh(g, this.pickMaterial()); pick.position.copy(this.boxMin); pick.scale.setScalar(this.boxScale); pick.userData.layer = id;
    this.pickRoot.add(pick);
    this.layerState[id] = { on: true, opacity: 1 };
    return mesh;
  }

  // ---------- materials ----------
  material(layer) {
    const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.25, sheen: 0.25, sheenColor: new THREE.Color('#ffd8c8'), sheenRoughness: 0.6, envMapIntensity: 0.55 });
    const U = this.U, tissues = Object.keys(T);
    const L = { uOpacity: { value: 1 } };
    m.userData.layerUniforms = L;
    // per-tissue roughness, wetness and wrap, looked up by the tissue number carried in the colour texture
    const arr = (k) => 'float[' + tissues.length + '](' + tissues.map((t) => T[t][k].toFixed(3)).join(',') + ')';
    const wc = 'vec3[' + tissues.length + '](' + tissues.map((t) => { const c = new THREE.Color(T[t].wc); return `vec3(${c.r.toFixed(3)},${c.g.toFixed(3)},${c.b.toFixed(3)})`; }).join(',') + ')';
    const det = 'int[' + tissues.length + '](' + tissues.map((t) => T[t].d).join(',') + ')';
    const scan = 'vec3[' + tissues.length + '](' + tissues.map((t) => { const s = SCAN[t] || [0.45, 0.4, 0.5]; return `vec3(${s.map((v) => v.toFixed(3)).join(',')})`; }).join(',') + ')';
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U, L);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float part; attribute vec4 ivb;
          uniform sampler2D uColorTex, uStateTex, uAxisTex; uniform vec3 uQMin; uniform float uQScale;
          varying vec3 vIvBody; varying vec4 vIvCol; varying vec4 vIvState; varying vec3 vIvAxis; varying float vIvAo; varying vec3 vIvN;`)
        .replace('#include <beginnormal_vertex>', `
          vec2 ivf = ivb.xy * 2.0 - 1.0; vec3 ivn = vec3(ivf, 1.0 - abs(ivf.x) - abs(ivf.y)); float ivt = max(-ivn.z, 0.0);
          ivn.x += ivn.x >= 0.0 ? -ivt : ivt; ivn.y += ivn.y >= 0.0 ? -ivt : ivt;
          vec3 objectNormal = normalize(ivn);`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          ivec2 ivuv = ivec2(int(mod(part, ${SIDE}.0)), int(part / ${SIDE}.0));
          vIvState = texelFetch(uStateTex, ivuv, 0); vIvCol = texelFetch(uColorTex, ivuv, 0); vIvAxis = texelFetch(uAxisTex, ivuv, 0).xyz;
          vIvBody = uQMin + position * uQScale; vIvAo = ivb.z; vIvN = objectNormal;
          if (vIvState.r < 0.5) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);   // a hidden part: out of sight`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vIvBody; varying vec4 vIvCol; varying vec4 vIvState; varying vec3 vIvAxis; varying float vIvAo; varying vec3 vIvN;
          uniform vec4 uCut; uniform float uCutOn; uniform vec3 uBoxMin, uBoxMax; uniform float uTime, uAoAmt, uOpacity, uScan; uniform vec3 uHiColor, uCapColor;
          vec3 ivScanT[${tissues.length}] = ${scan};
          float ivRough[${tissues.length}] = ${arr('r')}; float ivWet[${tissues.length}] = ${arr('w')}; float ivWrapA[${tissues.length}] = ${arr('wrap')};
          vec3 ivWrapC[${tissues.length}] = ${wc}; int ivDet[${tissues.length}] = ${det};
          float ivWrap; vec3 ivWrapCol;
          ${GLSL_NOISE}`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          if (any(lessThan(vIvBody, uBoxMin)) || any(greaterThan(vIvBody, uBoxMax))) discard;
          if (uCutOn > 0.5 && dot(vIvBody, uCut.xyz) > uCut.w) discard;
          int ivT = int(vIvCol.a * 255.0 + 0.5);
          bool ivCap = !gl_FrontFacing && uCutOn > 0.5;
          if (uScan > 0.5 && gl_FrontFacing) discard;   // a scan shows only the cut faces`)
        .replace('#include <opaque_fragment>', `if (uScan > 0.5) { vec3 st = ivScanT[ivT]; float g = uScan < 1.5 ? st.x : uScan < 2.5 ? st.y : st.z; outgoingLight = vec3(g * (0.94 + 0.06 * iv_noise(vIvBody * 3.0))); }
          #include <opaque_fragment>`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 ivc = vIvCol.rgb; ivc = ivc * ivc;   // (stored as sRGB-ish; squared is close to linear)
          int ivd = ivDet[ivT]; float ivh = 0.0;
          vec3 ivP = vIvBody;
          if (ivd == 2) {   // fibres: streaks running along the muscle (across them the pattern changes, along it not)
            vec3 ax = length(vIvAxis) > 0.1 ? normalize(vIvAxis) : vec3(0.0, 1.0, 0.0);
            vec3 q = ivP - ax * dot(ivP, ax) * 0.97;
            float f = iv_noise(q * 9.0) * 0.6 + iv_noise(q * 23.0) * 0.4;
            ivh = f; ivc *= 0.8 + 0.32 * f;
          } else if (ivd == 3) {   // bone: a fine pitted surface, faintly mottled
            float f = iv_noise(ivP * 6.0) * 0.5 + iv_noise(ivP * 31.0) * 0.5; ivh = f; ivc *= 0.9 + 0.14 * f;
          } else if (ivd == 4) {   // folded tissue (brain, gut): soft mottling
            float f = iv_fbm(ivP * 2.5); ivh = f; ivc *= 0.86 + 0.24 * f;
          } else if (ivd == 5) {   // a spongy, lobed texture (lung, liver, glands)
            float f = iv_noise(ivP * 14.0) * 0.6 + iv_fbm(ivP * 3.0) * 0.4; ivh = f; ivc *= 0.84 + 0.26 * f;
          } else if (ivd == 1) {   // skin: very fine
            float f = iv_noise(ivP * 40.0); ivh = f * 0.4; ivc *= 0.97 + 0.05 * f;
          }
          // the shade of creases, and a gentle deepening of colour there (as in real tissue)
          float ivao = mix(1.0, vIvAo, uAoAmt);
          ivc *= mix(vec3(0.55, 0.42, 0.40), vec3(1.0), ivao);
          if (ivCap) ivc = uCapColor * (0.6 + 0.4 * vIvCol.rgb);
          diffuseColor.rgb = ivc;
          diffuseColor.a = uOpacity;
          ivWrap = ivWrapA[ivT]; ivWrapCol = ivWrapC[ivT];`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          if (ivCap) normal = vec3(0.0, 0.0, 1.0);
          else if (ivd > 0) {   // relief from the same pattern
            float hh = ivh * (ivd == 1 ? 0.004 : ivd == 2 ? 0.02 : 0.012);
            vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); float dhx = dFdx(hh), dhy = dFdy(hh);
            vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
            normal = normalize(abs(det) * normal - sign(det) * (dhx * r1 + dhy * r2));
          }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = ivRough[ivT];`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
          #ifdef USE_CLEARCOAT
          material.clearcoat = ivCap ? 0.0 : ivWet[ivT]; material.clearcoatRoughness = 0.22;
          #endif`)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
          reflectedLight.indirectDiffuse *= ivao; reflectedLight.indirectSpecular *= ivao * ivao;
          #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= ivao;
          #endif`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float ivrim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.0);
          float ivhi = vIvState.g;
          totalEmissiveRadiance += uHiColor * ivhi * (0.22 + 0.9 * ivrim) * (0.7 + 0.3 * sin(uTime * 3.5));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.85, 1.0, 1.15) + vec3(0.02, 0.05, 0.08), ivhi * 0.6);`)
        .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
          'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
          `reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
          // light that spreads under the surface comes out a little past the edge of the lit side, reddened
          { float wr = saturate( ( dot( geometryNormal, directLight.direction ) + ivWrap ) / ( 1.0 + ivWrap ) ) - dotNL;
            reflectedLight.directDiffuse += max( wr, 0.0 ) * directLight.color * ivWrapCol * BRDF_Lambert( material.diffuseColor ) * 0.8; }`));
    };
    m.customProgramCacheKey = () => 'iv-body-' + layer;   // (each layer may be transparent or not)
    return m;
  }
  pickMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: this.U, glslVersion: THREE.GLSL3,
      vertexShader: `in float part; uniform sampler2D uStateTex; uniform vec3 uQMin; uniform float uQScale; out vec3 vB; flat out float vP; out float vD;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; vB = uQMin + position * uQScale; vP = part; vD = -mv.z;
          vec4 s = texelFetch(uStateTex, ivec2(int(mod(part, ${SIDE}.0)), int(part / ${SIDE}.0)), 0); if (s.r < 0.5) gl_Position = vec4(0.0, 0.0, 2.0, 1.0); }`,
      fragmentShader: `uniform vec4 uCut; uniform float uCutOn; uniform vec3 uBoxMin, uBoxMax; in vec3 vB; flat in float vP; in float vD; out vec4 o;
        void main(){ if (any(lessThan(vB, uBoxMin)) || any(greaterThan(vB, uBoxMax))) discard; if (uCutOn > 0.5 && dot(vB, uCut.xyz) > uCut.w) discard; o = vec4(vP + 1.0, vD, 0.0, 1.0); }`,
      side: THREE.DoubleSide,
    });
  }

  // ---------- what is shown ----------
  setLayer(id, on, opacity = 1) {
    const m = this.layers[id]; if (!m) return;
    this.layerState[id] = { on, opacity };
    m.visible = on && opacity > 0.01;
    const mat = m.material, transparent = opacity < 0.999;
    if (mat.transparent !== transparent) { mat.transparent = transparent; mat.depthWrite = !transparent || id !== 'skin'; mat.needsUpdate = true; }
    mat.userData.layerUniforms.uOpacity.value = opacity;
  }
  layerOn(id) { const s = this.layerState[id]; return !!(s && s.on && s.opacity > 0.01); }
  setPartShown(i, on) { this.stateData[i * 4] = on ? 255 : 0; this.stateTex.needsUpdate = true; }
  // everything back (bar the sheaths and, unless asked for, the external genitals)
  showAll(withGenitals = false) { for (const p of this.parts) this.stateData[p.i * 4] = p.ghost || (!withGenitals && (p.tissue === 'genital' || /testis|epididym/i.test(p.name))) ? 0 : 255; this.stateTex.needsUpdate = true; }
  showOnly(list) { const keep = new Set(list); for (const p of this.parts) this.stateData[p.i * 4] = keep.has(p.i) ? 255 : 0; this.stateTex.needsUpdate = true; }
  setHighlight(list) { for (const p of this.parts) this.stateData[p.i * 4 + 1] = 0; for (const i of list || []) this.stateData[i * 4 + 1] = 255; this.stateTex.needsUpdate = true; }
  // a cut through the body: a plane (normal n, everything beyond distance d hidden), or none
  setCut(n, d) { if (!n) { this.U.uCutOn.value = 0; this._side(THREE.FrontSide); return; } this.U.uCut.value.set(n.x, n.y, n.z, d); this.U.uCutOn.value = 1; this._side(THREE.DoubleSide); }
  _side(s) { for (const m of Object.values(this.layers)) if (m.material.side !== s) { m.material.side = s; m.material.needsUpdate = true; } }
  // show only what lies inside a box (a region of the body), or everything
  setBox(min, max) { if (!min) { this.U.uBoxMin.value.set(-1e9, -1e9, -1e9); this.U.uBoxMax.value.set(1e9, 1e9, 1e9); return; } this.U.uBoxMin.value.copy(min); this.U.uBoxMax.value.copy(max); }
  update(t) { this.U.uTime.value = t; }
  setScan(mode) { this.U.uScan.value = mode; }

  // ---------- finding parts ----------
  find(re) { return this.parts.filter((p) => re.test(p.name)); }
  // the parts whose names match an atlas entry's (either side unless one is asked for)
  partsFor(names, side) {
    const out = [];
    for (const n of names) { const r = n instanceof RegExp ? n : new RegExp('^((left|right) )?' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i'); for (const p of this.parts) if (r.test(p.name) && (!side || p.side === side || p.side === 'mid')) out.push(p); }
    return out;
  }
  boundsOf(list) { const b = new THREE.Box3(); for (const p of list) { b.expandByPoint(new THREE.Vector3(...p.min)); b.expandByPoint(new THREE.Vector3(...p.max)); } return b; }
  // a part's own corners (body centimetres), read back from its layer
  pointsOf(part) {
    this._pts = this._pts || new Map();
    if (this._pts.has(part.i)) return this._pts.get(part.i);
    const m = this.layers[part.layer]; if (!m) return new Float32Array(0);
    const pos = m.geometry.attributes.position, pa = m.geometry.attributes.part, out = [];
    for (let v = 0; v < pos.count; v++) if (Math.round(pa.getX(v)) === part.i) out.push(this.boxMin.x + pos.getX(v) * this.boxScale, this.boxMin.y + pos.getY(v) * this.boxScale, this.boxMin.z + pos.getZ(v) * this.boxScale);
    const f = new Float32Array(out); this._pts.set(part.i, f); return f;
  }
  // the corner of the first part named like `re` that does best by `score(x, y, z)` (largest wins)
  extreme(re, score) {
    let best = null, bs = -1e9;
    for (const p of this.find(re)) { const P = this.pointsOf(p); for (let i = 0; i < P.length; i += 3) { const s = score(P[i], P[i + 1], P[i + 2]); if (s > bs) { bs = s; best = [P[i], P[i + 1], P[i + 2]]; } } }
    return best ? new THREE.Vector3(...best) : null;
  }

  // which part is under a point of the screen, and where on it: drawn once, one pixel, with each part's number
  pick(renderer, camera, x, y, w, h) {
    if (!this._pickRT) { this._pickRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, format: THREE.RGBAFormat }); this._pickBuf = new Float32Array(4); }
    for (const m of this.pickRoot.children) { const s = this.layerState[m.userData.layer]; m.visible = !!(s && s.on && s.opacity > 0.45); }
    this.pickRoot.matrix.copy(this.group.matrixWorld); this.pickRoot.matrixWorldNeedsUpdate = true;
    const cam = camera.clone(); cam.setViewOffset(w, h, Math.round(x), Math.round(y), 1, 1); cam.updateProjectionMatrix();
    const prev = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    renderer.setRenderTarget(this._pickRT); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(this.pickScene, cam);
    renderer.readRenderTargetPixels(this._pickRT, 0, 0, 1, 1, this._pickBuf);
    renderer.setRenderTarget(prev); renderer.setClearColor(cc, ca);
    const id = Math.round(this._pickBuf[0]) - 1; if (id < 0 || !this.parts[id]) return null;
    // where: along the ray through that pixel, as far as the part's surface
    const ndc = new THREE.Vector3((x / w) * 2 - 1, -(y / h) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const point = camera.position.clone().addScaledVector(ndc, this._pickBuf[1] / Math.max(1e-4, ndc.dot(fwd)));
    return { part: this.parts[id], point };
  }
  dispose() { for (const m of [...Object.values(this.layers), ...this.pickRoot.children]) { m.geometry.dispose(); m.material.dispose(); } this.colorTex.dispose(); this.stateTex.dispose(); this.axisTex.dispose(); this._pickRT?.dispose(); }
}

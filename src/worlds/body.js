// THE BODY: a real human body, part by part (BodyParts3D, built from an adult male by anatomists; and for the female
// body, the Human Reference Atlas's organs from the Visible Human female). In travel, the camera circles it as its
// layers come away: skin, then muscle, then the organs, skeleton, vessels and nerves are named; then it comes to the
// face and goes in at the mouth. Paused (rotate mode) it stays, to be turned, cut through and taken apart.
//
// Units are centimetres; the body stands on y = 0, faces +z, its left side toward +x.
import * as THREE from 'three';
import { Body, LAYERS } from '../body/model.js';
import { studioEnvironment, studioLights, studioFloor } from '../body/studio.js';
import { smoothstep } from '../kit/core.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// the regions the anatomy syllabus is written in, as boxes (and a side for the limbs)
export const REGIONS = [
  { id: 'all', name: 'Whole body' },
  { id: 'head-neck', name: 'Head and neck', min: [-16, 136, -8], max: [16, 175, 26], view: { at: [0, 154, 8], r: 75, theta: 0.5, phi: 0.05 } },
  { id: 'back', name: 'Back', min: [-20, 86, -9], max: [20, 160, 9], view: { at: [0, 122, 3], r: 150, theta: Math.PI + 0.35, phi: 0.05 } },
  { id: 'thorax', name: 'Thorax', min: [-17, 104, -5], max: [17, 148, 26], view: { at: [0, 126, 9], r: 105, theta: 0.35, phi: 0.08 } },
  { id: 'upper-limb', name: 'Upper limb', min: [-42, 66, -12], max: [-9, 150, 26], view: { at: [-25, 110, 6], r: 155, theta: -0.75, phi: 0.05 } },
  { id: 'abdomen', name: 'Abdomen', min: [-18, 86, -5], max: [18, 126, 28], view: { at: [0, 106, 9], r: 105, theta: 0.3, phi: 0.06 } },
  { id: 'pelvis', name: 'Pelvis and perineum', min: [-19, 66, -5], max: [19, 102, 24], view: { at: [0, 84, 8], r: 95, theta: 0.3, phi: 0.2 } },
  { id: 'lower-limb', name: 'Lower limb', min: [-24, -2, -14], max: [3, 102, 24], view: { at: [-10, 50, 4], r: 190, theta: -0.4, phi: 0.05 } },
];

export default {
  id: 'body', title: 'The Body', system: null,
  async build(ctx) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b0c11');
    if (ctx.renderer) scene.environment = studioEnvironment(ctx.renderer);
    studioLights(scene);
    scene.add(studioFloor());
    // the body (the female one when asked for and built; otherwise the male)
    let sex = ctx.settings?.sex === 'female' ? 'female' : 'male', body;
    try { body = await Body.load('assets/body/' + sex + '/'); } catch (e) { if (sex === 'female') { sex = 'male'; body = await Body.load('assets/body/male/'); } else throw e; }
    scene.add(body.group);
    await ctx.yield();

    // where things are, from the parts themselves
    const mid = (list) => { const b = body.boundsOf(list); return b.isEmpty() ? null : b.getCenter(new THREE.Vector3()); };
    const at = (re, fallback) => mid(body.find(re)) || fallback;
    const heart = at(/^wall of (ventricle|left atrium|right atrium)$/i, v3(1, 122, 10));
    const lungR = at(/segment of right lung/i, v3(-8, 126, 9)), liver = at(/hepatovenous segment|lobe of liver/i, v3(-6, 112, 11));
    const stomach = at(/^stomach$/i, v3(6, 112, 12)), small = at(/jejun|ileum/i, v3(0, 96, 14)), large = at(/colon|caecum|cecum/i, v3(-9, 100, 12));
    const kidney = at(/^(left|right) kidney$/i, v3(6, 106, 6)), bladder = at(/^urinary bladder$/i, v3(0, 82, 12)), brain = at(/cerebral hemisphere|white matter|cerebell/i, v3(0, 160, 8));
    const spine = at(/thoracic vertebra/i, v3(0, 128, 4)), pelvis = at(/hip bone|sacrum/i, v3(0, 90, 7)), femur = at(/right femur/i, v3(-9, 60, 6));
    const pec = at(/right pectoralis major/i, v3(-8, 130, 18)), delt = at(/right deltoid/i, v3(-18, 135, 8)), quad = at(/right (rectus femoris|vastus lateralis)/i, v3(-10, 62, 12));
    const skull = at(/frontal bone|parietal bone/i, v3(0, 163, 9)), ribs = at(/\brib$/i, v3(0, 126, 9)), aorta = at(/thoracic aorta|abdominal aorta|^aorta$/i, v3(1, 115, 6));
    const trachea = at(/^trachea$/i, v3(0, 142, 9.5)), tongue = at(/^tongue$/i, v3(0, 150, 12));
    // the mouth: in front of the tongue, at the face
    const mouth = v3(0, tongue.y + 0.6, tongue.z + 3.4);
    const centre = v3(0, 96, 8);

    // ---- travel: round the body as its layers come away, then to the face, and in at the mouth
    const R = 265, Y = 100;
    const ring = (a, r = R, y = Y) => [Math.sin(a) * r, y, Math.cos(a) * r + 8];
    const route = [
      ring(0.15, 330, 112), ring(0.7), ring(1.35, R, 104), ring(2.05, R, 98), ring(2.8, R, 104), ring(3.5, R, 108), ring(4.25, R, 112),
      ring(5.0, 240, 120), ring(5.7, 190, 130), ring(6.2, 120, 148), [mouth.x + 4, mouth.y + 4, mouth.z + 60], [mouth.x + 1, mouth.y + 1, mouth.z + 24], [mouth.x, mouth.y, mouth.z + 6], [mouth.x, mouth.y, mouth.z - 1.5],
    ];
    // the layers as you go: skin, then muscle, then what lies under it
    // (what lies under an opaque skin is not drawn at all: nothing shows through it, and it costs nothing)
    const show = (u) => ({
      skin: 1 - smoothstep(0.13, 0.24, u),
      muscles: u < 0.125 ? 0 : (1 - smoothstep(0.43, 0.53, u)),
      skeleton: smoothstep(0.38, 0.5, u), organs: smoothstep(0.42, 0.55, u), arteries: smoothstep(0.45, 0.6, u), veins: smoothstep(0.47, 0.62, u), nerves: smoothstep(0.5, 0.64, u),
    });
    const stops = [
      { part: 'skin', anchor: v3(-12, 128, 16), at: 0.08, look: 0.05, r: 60 },
      { part: 'pectoralis-major', anchor: pec, at: 0.27, look: 0.05, r: 40 },
      { part: 'deltoid', anchor: delt, at: 0.33, look: 0.05, r: 40 },
      { part: 'quadriceps', anchor: quad, at: 0.39, look: 0.05, r: 50 },
      { part: 'skull', anchor: skull, at: 0.5, look: 0.05, r: 40 },
      { part: 'rib-cage', anchor: ribs, at: 0.54, look: 0.05, r: 50 },
      { part: 'heart', anchor: heart, at: 0.58, look: 0.05, r: 30 },
      { part: 'lungs', anchor: lungR, at: 0.61, look: 0.05, r: 35 },
      { part: 'liver', anchor: liver, at: 0.64, look: 0.05, r: 30 },
      { part: 'stomach', anchor: stomach, at: 0.67, look: 0.05, r: 25 },
      { part: 'kidney', anchor: kidney, at: 0.7, look: 0.05, r: 25 },
      { part: 'small-intestine', anchor: small, at: 0.73, look: 0.05, r: 30 },
      { part: 'large-intestine', anchor: large, at: 0.76, look: 0.05, r: 30 },
      { part: 'bladder', anchor: bladder, at: 0.79, look: 0.05, r: 22 },
      { part: 'vertebral-column', anchor: spine, at: 0.47, look: 0.05, r: 50 },
      { part: 'pelvis', anchor: pelvis, at: 0.44, look: 0.05, r: 40 },
      { part: 'femur', anchor: femur, at: 0.41, look: 0.05, r: 50 },
      { part: 'aorta', anchor: aorta, at: 0.82, look: 0.05, r: 30 },
      { part: 'brain', anchor: brain, at: 0.86, look: 0.1, r: 30 },
      { part: 'trachea', anchor: trachea, at: 0.92, look: 0.15, r: 18 },
    ].sort((a, b) => a.at - b.at);
    // the gaze holds on the body as you circle (it stays in the middle of the picture), letting go as you come to the face
    const gaze = (u) => ({ point: v3(0, 100 + 52 * smoothstep(0.8, 0.9, u), 8), weight: 0.995 * (1 - smoothstep(0.9, 0.96, u)) });

    let mode = 'travel';   // or 'rotate': the explorer sets the layers itself
    const world = {
      scene, route, duration: 95, stops, gaze, body, sex, regions: REGIONS, centre,
      camera: { fov: 35, near: 0.5, far: 4000, ahead: 40, sway: 0.25, bank: 0.1, orbitMin: 8, orbitMax: 900, turn: 9 },
      portal: { radius: 2.2, color: '#ffd0c4', glow: 0.6 },
      look: { exposure: 1.0, bloom: 0.22, threshold: 1.1, saturation: 1.03, contrast: 1.07, tint: '#fbf8f6', shadows: '#07080d', vignette: 0.42, grain: 0.022, fringe: 0.0008 },
      pace: (u) => 1.0 - 0.5 * smoothstep(0.9, 0.99, u),
      // which layers the voyage shows at u (so pausing keeps what is on screen, to turn and take apart from there)
      layersAt: show,
      // the middle the camera swings round (never through) when the voyage plays on after the body was turned
      around: { point: centre, radius: 150 },
      setMode(m) { mode = m; },
      // which part is under a point of the screen (drawn once, a pixel wide)
      pick(renderer, camera, x, y, w, h) { const hit = body.pick(renderer, camera, x, y, w, h); return hit ? { bodyPart: hit.part, point: hit.point } : null; },
      update(dt, t, camera, u) {
        body.update(t);
        if (mode === 'travel') { const s = show(u ?? 0); for (const L of LAYERS) if (body.layers[L.id]) body.setLayer(L.id, (s[L.id] ?? 0) > 0.01, Math.min(1, s[L.id] ?? 0)); }
      },
      dispose() { body.dispose(); scene.environment?.dispose(); },
    };
    return world;
  },
};

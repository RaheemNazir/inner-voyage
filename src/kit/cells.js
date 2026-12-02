// Cells and the things that drift: red blood cells in their true shape (a disc dished on both faces), flowing along a
// vessel and tumbling as they go; motes in the fluid; little packets that cross a membrane.
import * as THREE from 'three';
import { softDot } from './tissue.js';

// A red blood cell, from the measured shape of real ones (Evans and Fung, 1972): 7.8 micrometres across, about 2.5
// thick at the rim and 1 in the middle. size: its diameter in world units.
export function redCellGeometry(size = 1, segments = 28) {
  const R = 3.91, C0 = 0.81, C2 = 7.83, C4 = -4.39, k = size / (2 * R), pts = [];
  const N = 18;
  for (let i = 0; i <= N; i++) { const x = Math.sin((i / N) * Math.PI / 2) * 0.999, half = 0.5 * Math.sqrt(1 - x * x) * (C0 + C2 * x * x + C4 * x * x * x * x); pts.push(new THREE.Vector2(x * R * k, half * k)); }
  for (let i = N; i >= 0; i--) { const p = pts[i]; pts.push(new THREE.Vector2(p.x, -p.y)); }
  const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(Math.max(1e-4, p.x), p.y)), segments);
  g.rotateX(Math.PI / 2);   // lying in the x-y plane, facing along z
  g.computeVertexNormals();
  return g;
}

// Cells flowing along a curve (a THREE.Curve): count of them, spread across radius, speed in curve-lengths a second.
// tint(t, colour): a colour for a cell at fraction t along (a red cell darkens or brightens as it gives or takes oxygen)
export function flow({ curve, geometry, material, count = 200, radius = 1, speed = 0.05, rng, tumble = 1, loop = true, tint = null }) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  const col = new THREE.Color();
  if (tint) { for (let i = 0; i < count; i++) mesh.setColorAt(i, col.set(1, 1, 1)); }
  const s = Array.from({ length: count }, () => ({ t: rng(), off: new THREE.Vector2(rng.normal() * 0.38, rng.normal() * 0.38).clampLength(0, 0.95), spin: new THREE.Euler(rng() * 6, rng() * 6, rng() * 6), w: new THREE.Vector3((rng() - 0.5) * tumble, (rng() - 0.5) * tumble, (rng() - 0.5) * tumble), v: 0.8 + 0.4 * rng() }));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), tn = new THREE.Vector3(), nx = new THREE.Vector3(), ny = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  const update = (dt) => {
    for (let i = 0; i < count; i++) {
      const c = s[i];
      // faster in the middle of the stream, slower at the walls, as blood flows
      c.t += dt * speed * c.v * (1.15 - 0.6 * c.off.lengthSq());
      if (c.t > 1) c.t = loop ? c.t - 1 : 1;
      curve.getPointAt(c.t, p); curve.getTangentAt(c.t, tn);
      nx.crossVectors(tn, Math.abs(tn.y) > 0.95 ? nx.set(1, 0, 0) : up).normalize(); ny.crossVectors(tn, nx).normalize();
      p.addScaledVector(nx, c.off.x * radius).addScaledVector(ny, c.off.y * radius);
      c.spin.x += c.w.x * dt; c.spin.y += c.w.y * dt; c.spin.z += c.w.z * dt;
      q.setFromEuler(c.spin);
      m.compose(p, q, one); mesh.setMatrixAt(i, m);
      if (tint) { tint(c.t, col); mesh.setColorAt(i, col); }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (tint) mesh.instanceColor.needsUpdate = true;
  };
  update(0);
  return { object: mesh, update };
}

// Motes in the fluid round the camera: soft specks that drift and glint, always about you.
export function motes({ count = 600, box = 20, color = '#ffd6c8', size = 0.06, rng, drift = [0, 0.05, 0], intensity = 1.2 }) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) { pos[i * 3] = (rng() - 0.5) * box; pos[i * 3 + 1] = (rng() - 0.5) * box; pos[i * 3 + 2] = (rng() - 0.5) * box; seed[i] = rng(); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTex: { value: softDot(64) }, uColor: { value: new THREE.Color(color).multiplyScalar(intensity) }, uBox: { value: box }, uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uDrift: { value: new THREE.Vector3(...drift) }, uSize: { value: size }, uScale: { value: 500 } },
    vertexShader: `attribute float aSeed; uniform vec3 uCam, uDrift; uniform float uBox, uTime, uSize, uScale; varying float vA;
      void main(){ vec3 p = position + uDrift * uTime + vec3(sin(uTime * 0.3 + aSeed * 40.0), cos(uTime * 0.23 + aSeed * 17.0), sin(uTime * 0.17 + aSeed * 9.0)) * 0.15 * uBox * 0.05;
        p = uCam + mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); float d = -mv.z;
        vA = smoothstep(uBox * 0.5, uBox * 0.3, d) * smoothstep(0.05, 0.5, d) * (0.5 + 0.5 * sin(uTime * 1.3 + aSeed * 30.0));
        gl_PointSize = uSize * uScale / max(d, 0.05); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D uTex; uniform vec3 uColor; varying float vA; void main(){ float a = texture2D(uTex, gl_PointCoord).r * vA; if (a < 0.01) discard; gl_FragColor = vec4(uColor * a, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false;
  return { object: pts, update: (dt, t, camera) => { mat.uniforms.uTime.value = t; if (camera) { mat.uniforms.uCam.value.copy(camera.position); mat.uniforms.uScale.value = 900 / Math.tan((camera.fov * Math.PI) / 360) * 0.5; } } };
}

// A photographer's studio for the body: a soft key light from above and in front, a cooler fill, two rim lights that
// draw its outline, a floor that fades into the dark, and reflections of soft light panels for the wet sheen.
import * as THREE from 'three';

// the reflections: an image of the room around (soft panels of light on a dark ground), made once
export function studioEnvironment(renderer) {
  const w = 512, h = 256, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#2a3040'); sky.addColorStop(0.5, '#16181f'); sky.addColorStop(1, '#07070a');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const panel = (x, y, rw, rh, col, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, Math.max(rw, rh)); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = a; g.fillStyle = gr; g.fillRect(x - rw * 2, y - rh * 2, rw * 4, rh * 4); g.globalAlpha = 1; };
  panel(w * 0.5, h * 0.22, 70, 40, '#fff4e6', 1.0);    // key, above the front
  panel(w * 0.2, h * 0.38, 50, 50, '#cfe0ff', 0.7);    // fill
  panel(w * 0.82, h * 0.36, 40, 60, '#ffffff', 0.8);   // rim
  panel(w * 0.0, h * 0.4, 40, 60, '#ffffff', 0.6);
  const tex = new THREE.CanvasTexture(c); tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromEquirectangular(tex).texture;
  tex.dispose(); pm.dispose();
  return env;
}

export function studioLights(scene, height = 172) {
  const k = height / 172;
  const hemi = new THREE.HemisphereLight('#c9d6ff', '#3a2a26', 0.55); scene.add(hemi);
  const key = new THREE.DirectionalLight('#fff3e6', 2.6); key.position.set(60 * k, 260 * k, 220 * k); scene.add(key);
  const fill = new THREE.DirectionalLight('#bcd0ff', 0.9); fill.position.set(-220 * k, 120 * k, 120 * k); scene.add(fill);
  const rimL = new THREE.DirectionalLight('#ffffff', 1.6); rimL.position.set(-160 * k, 180 * k, -220 * k); scene.add(rimL);
  const rimR = new THREE.DirectionalLight('#ffe6d6', 1.3); rimR.position.set(200 * k, 140 * k, -200 * k); scene.add(rimR);
  const under = new THREE.DirectionalLight('#ffb8a0', 0.25); under.position.set(0, -100, 80); scene.add(under);
  return { hemi, key, fill, rimL, rimR, under };
}

// a round floor, lit in a pool under the figure and fading out, with a soft shadow at the feet
export function studioFloor(radius = 140) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uR: { value: radius } }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uR; varying vec2 vP;
      void main(){ float r = length(vP) / uR; float pool = exp(-r * r * 3.0) * 0.16; float shadow = exp(-dot(vP * vec2(1.0, 1.6), vP * vec2(1.0, 1.6)) / 260.0) * 0.55;
        vec3 col = vec3(0.09, 0.085, 0.09) * pool * 6.0; gl_FragColor = vec4(col * (1.0 - shadow), (pool * 4.0 + shadow) * (1.0 - smoothstep(0.7, 1.0, r))); }`,
  });
  const f = new THREE.Mesh(new THREE.CircleGeometry(radius, 64), m); f.rotation.x = -Math.PI / 2; f.position.y = 0.05; f.renderOrder = -1;
  return f;
}

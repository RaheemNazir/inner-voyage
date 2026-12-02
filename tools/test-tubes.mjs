// checks tube faces: from outside they must face outward, made with inside: true they must face the axis
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { if (s === 'three') return { url: ${JSON.stringify(pathToFileURL(process.cwd() + '/vendor/three/three.module.min.js').href)}, shortCircuit: true }; return n(s, c); }`));
const { tube } = await import('../src/kit/tubes.js');
const THREE = await import('three');
let pass = 0, fail = 0;
for (const [inside, caps, capEnd] of [[false, false, false], [true, false, false], [false, true, false], [true, false, true]]) {
  const g = tube([[0, 0, 0, 1], [0.3, 2, 0.2, 0.9], [0, 4, 1, 0.8]], { radial: 16, per: 6, caps, inside, capEnd });
  const p = g.attributes.position.array, n = g.attributes.normal.array, idx = g.index.array;
  let agree = 0, disagree = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    a.fromArray(p, idx[t] * 3); b.fromArray(p, idx[t + 1] * 3); c.fromArray(p, idx[t + 2] * 3);
    const fn = b.clone().sub(a).cross(c.clone().sub(a)); const vn = new THREE.Vector3().fromArray(n, idx[t] * 3);
    if (fn.dot(vn) > 0) agree++; else disagree++;
  }
  const good = disagree === 0;
  console.log((inside ? 'inside' : 'outside') + (caps ? ' with caps' : '') + (capEnd ? ' with closed end' : ''), 'faces agreeing with normals', agree, 'against', disagree, good ? 'OK' : 'WRONG');
  good ? pass++ : fail++;
}
console.log(pass + ' passed, ' + fail + ' failed');

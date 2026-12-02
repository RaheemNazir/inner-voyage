// checks that the surface mesher makes closed, outward-facing surfaces (node tools/test-sdf.mjs)
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { if (s === 'three') return { url: ${JSON.stringify(pathToFileURL(process.cwd() + '/vendor/three/three.module.min.js').href)}, shortCircuit: true }; return n(s, c); }`));
const S = await import('../src/kit/sdf.js');
const THREE = await import('three');
let pass = 0, fail = 0;
const ok = (c, w) => { if (c) pass++; else { fail++; console.log('FAIL', w); } };
for (const [name, f] of [['sphere', S.sphere(0.1, -0.2, 0.05, 1)], ['egg', S.ellipsoid(0, 0, 0, 1.4, 0.8, 1)], ['capsule', S.capsule([-1, 0, 0], [1, 0.5, 0], 0.4, 0.2)], ['blend', S.union(0.4, S.sphere(-0.5, 0, 0, 0.7), S.sphere(0.6, 0.1, 0, 0.6))], ['hollow', S.shell(S.sphere(0, 0, 0, 1), 0.08)]]) {
  const g = await S.mesh(f, [-2, -2, -2], [2, 2, 2], 48);
  const p = g.attributes.position.array, n = g.attributes.normal.array, idx = g.index.array;
  let good = 0, bad = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), fn = new THREE.Vector3(), vn = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    a.fromArray(p, idx[t] * 3); b.fromArray(p, idx[t + 1] * 3); c.fromArray(p, idx[t + 2] * 3);
    fn.subVectors(b, a).cross(c.clone().sub(a));
    vn.fromArray(n, idx[t] * 3).add(new THREE.Vector3().fromArray(n, idx[t + 1] * 3)).add(new THREE.Vector3().fromArray(n, idx[t + 2] * 3));
    if (fn.lengthSq() < 1e-12) continue;
    if (fn.dot(vn) > 0) good++; else bad++;
  }
  // every edge used exactly twice = a closed surface
  const edges = new Map();
  for (let t = 0; t < idx.length; t += 3) for (const [u, v] of [[idx[t], idx[t + 1]], [idx[t + 1], idx[t + 2]], [idx[t + 2], idx[t]]]) { const k = u < v ? u + ',' + v : v + ',' + u; edges.set(k, (edges.get(k) || 0) + 1); }
  let open = 0; for (const v of edges.values()) if (v !== 2) open++;
  console.log(name, 'verts', p.length / 3, 'tris', idx.length / 3, 'outward', good, 'inward', bad, 'open edges', open);
  ok(bad === 0, name + ' faces all point outward');
  ok(open === 0, name + ' is closed');
}
console.log(pass + ' passed, ' + fail + ' failed');

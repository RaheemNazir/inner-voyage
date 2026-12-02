// Reading the Human Reference Atlas's GLB files in Node: every mesh by its node's name, positions (with the node
// transforms applied) and triangles.
import fs from 'node:fs';

export function readGLB(file) {
  const buf = fs.readFileSync(file);
  const jl = buf.readUInt32LE(12), json = JSON.parse(buf.slice(20, 20 + jl).toString('utf8'));
  const binStart = 20 + jl + 8, bin = buf.subarray(binStart);
  const acc = (i) => {
    const a = json.accessors[i], bv = json.bufferViews[a.bufferView], comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const size = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[a.componentType], stride = bv.byteStride || comps * size, base = (bv.byteOffset || 0) + (a.byteOffset || 0);
    const out = new (a.componentType === 5126 ? Float32Array : Uint32Array)(a.count * comps);
    for (let k = 0; k < a.count; k++) for (let c = 0; c < comps; c++) {
      const o = base + k * stride + c * size;
      out[k * comps + c] = a.componentType === 5126 ? bin.readFloatLE(o) : a.componentType === 5125 ? bin.readUInt32LE(o) : a.componentType === 5123 ? bin.readUInt16LE(o) : bin.readUInt8(o);
    }
    return out;
  };
  const meshes = [];
  const mul = (a, b) => { const o = new Array(16).fill(0); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
  const local = (n) => {
    if (n.matrix) return n.matrix;
    const [tx, ty, tz] = n.translation || [0, 0, 0], [qx, qy, qz, qw] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1];
    const xx = qx * qx, yy = qy * qy, zz = qz * qz, xy = qx * qy, xz = qx * qz, yz = qy * qz, wx = qw * qx, wy = qw * qy, wz = qw * qz;
    return [(1 - 2 * (yy + zz)) * sx, 2 * (xy + wz) * sx, 2 * (xz - wy) * sx, 0, 2 * (xy - wz) * sy, (1 - 2 * (xx + zz)) * sy, 2 * (yz + wx) * sy, 0, 2 * (xz + wy) * sz, 2 * (yz - wx) * sz, (1 - 2 * (xx + yy)) * sz, 0, tx, ty, tz, 1];
  };
  const walk = (ni, parent) => {
    const n = json.nodes[ni], M = mul(parent, local(n));
    if (n.mesh !== undefined) for (const p of json.meshes[n.mesh].primitives) {
      const P = acc(p.attributes.POSITION), I = p.indices !== undefined ? acc(p.indices) : Uint32Array.from({ length: P.length / 3 }, (_, i) => i);
      const pos = new Float32Array(P.length);
      for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; pos[i] = M[0] * x + M[4] * y + M[8] * z + M[12]; pos[i + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; pos[i + 2] = M[2] * x + M[6] * y + M[10] * z + M[14]; }
      meshes.push({ name: n.name || 'mesh', pos, idx: Uint32Array.from(I) });
    }
    for (const c of n.children || []) walk(c, M);
  };
  const I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const r of json.scenes[json.scene || 0].nodes) walk(r, I4);
  return meshes;
}

// the best rotation, uniform scale and shift taking points A onto points B (paired), by Horn's method
export function similarity(A, B) {
  const n = A.length / 3; let ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0;
  for (let i = 0; i < n; i++) { ax += A[i * 3]; ay += A[i * 3 + 1]; az += A[i * 3 + 2]; bx += B[i * 3]; by += B[i * 3 + 1]; bz += B[i * 3 + 2]; }
  ax /= n; ay /= n; az /= n; bx /= n; by /= n; bz /= n;
  let Sxx = 0, Sxy = 0, Sxz = 0, Syx = 0, Syy = 0, Syz = 0, Szx = 0, Szy = 0, Szz = 0, sa = 0, sb = 0;
  for (let i = 0; i < n; i++) {
    const x = A[i * 3] - ax, y = A[i * 3 + 1] - ay, z = A[i * 3 + 2] - az, X = B[i * 3] - bx, Y = B[i * 3 + 1] - by, Z = B[i * 3 + 2] - bz;
    Sxx += x * X; Sxy += x * Y; Sxz += x * Z; Syx += y * X; Syy += y * Y; Syz += y * Z; Szx += z * X; Szy += z * Y; Szz += z * Z; sa += x * x + y * y + z * z; sb += X * X + Y * Y + Z * Z;
  }
  const N = [[Sxx + Syy + Szz, Syz - Szy, Szx - Sxz, Sxy - Syx], [Syz - Szy, Sxx - Syy - Szz, Sxy + Syx, Szx + Sxz], [Szx - Sxz, Sxy + Syx, -Sxx + Syy - Szz, Syz + Szy], [Sxy - Syx, Szx + Sxz, Syz + Szy, -Sxx - Syy + Szz]];
  const shift = Math.abs(Sxx) + Math.abs(Syy) + Math.abs(Szz) + Math.abs(Sxy) + Math.abs(Sxz) + Math.abs(Syx) + Math.abs(Syz) + Math.abs(Szx) + Math.abs(Szy) + 1e-9;
  let q = [1, 0, 0, 0];
  for (let it = 0; it < 200; it++) { const r = [0, 0, 0, 0]; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) r[a] += (N[a][b] + (a === b ? shift : 0)) * q[b]; const l = Math.hypot(...r); q = r.map((v) => v / l); }
  const [w, x, y, z] = q;
  const R = [[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)], [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)], [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]];
  const s = Math.sqrt(sb / sa);
  const t = [bx - s * (R[0][0] * ax + R[0][1] * ay + R[0][2] * az), by - s * (R[1][0] * ax + R[1][1] * ay + R[1][2] * az), bz - s * (R[2][0] * ax + R[2][1] * ay + R[2][2] * az)];
  return { R, s, t, apply(pos) { const o = new Float32Array(pos.length); for (let i = 0; i < pos.length; i += 3) { const p = [pos[i], pos[i + 1], pos[i + 2]]; for (let k = 0; k < 3; k++) o[i + k] = s * (R[k][0] * p[0] + R[k][1] * p[1] + R[k][2] * p[2]) + t[k]; } return o; } };
}

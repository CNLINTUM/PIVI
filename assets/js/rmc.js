// Rigid Motion Coupling (RMC) as in the paper (Sec. 3.3), re-implemented for the browser.
//   A_qp = 2 sigmoid(-||e_q - e_p||^2),  w_qp = A_qp exp(-(lambda_p,0 + lambda_p,tau))
//   (R_q, b_q) = argmin sum_p w_qp || R x_p,0 + b - x_p,tau ||^2     (weighted Kabsch, closed form)
//   x^r_q = R_q x_q,0 + b_q
// WebGPU: one workgroup invocation per (query, keyframe). JavaScript: the same arithmetic, used where WebGPU is missing.

// ---------- shared: rotation from a 3x3 cross-covariance H = sum w y x^T (Horn's quaternion, Jacobi on the 4x4) ----------
export function rotationFromH(H, R) {
  let s = 0; for (let i = 0; i < 9; i++) s += H[i] * H[i];
  s = Math.sqrt(s);
  if (!(s > 1e-30)) { R.fill(0); R[0] = R[4] = R[8] = 1; return; }
  // Horn uses S = sum x y^T, i.e. S_ab = H_ba
  const k = 1 / s, sxx = H[0] * k, sxy = H[3] * k, sxz = H[6] * k, syx = H[1] * k, syy = H[4] * k, syz = H[7] * k, szx = H[2] * k, szy = H[5] * k, szz = H[8] * k;
  const A = [[sxx + syy + szz, syz - szy, szx - sxz, sxy - syx], [syz - szy, sxx - syy - szz, sxy + syx, szx + sxz],
    [szx - sxz, sxy + syx, -sxx + syy - szz, syz + szy], [sxy - syx, szx + sxz, syz + szy, -sxx - syy + szz]];
  const V = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  for (let sweep = 0; sweep < 12; sweep++) {
    let off = 0;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 4; q++) off += A[p][q] * A[p][q];
    if (off < 1e-24) break;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 4; q++) {
      if (Math.abs(A[p][q]) < 1e-30) continue;
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), sn = t * c;
      for (let i = 0; i < 4; i++) { const a = A[i][p], b = A[i][q]; A[i][p] = c * a - sn * b; A[i][q] = sn * a + c * b; }
      for (let i = 0; i < 4; i++) { const a = A[p][i], b = A[q][i]; A[p][i] = c * a - sn * b; A[q][i] = sn * a + c * b; }
      for (let i = 0; i < 4; i++) { const a = V[i][p], b = V[i][q]; V[i][p] = c * a - sn * b; V[i][q] = sn * a + c * b; }
    }
  }
  let m = 0; for (let i = 1; i < 4; i++) if (A[i][i] > A[m][m]) m = i;
  const w = V[0][m], x = V[1][m], y = V[2][m], z = V[3][m];
  R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - w * z); R[2] = 2 * (x * z + w * y);
  R[3] = 2 * (x * y + w * z); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - w * x);
  R[6] = 2 * (x * z - w * y); R[7] = 2 * (y * z + w * x); R[8] = 1 - 2 * (x * x + y * y);
}

// xf Float32 [N,K,3], emb Float32 [N,K,C], lv Float32 [N,K]; qs = queries to solve (default all); ks = keyframes. Output xr [N,K,3].
export function rmcCPU(d, qs, ks, xr) {
  const { N, K, C, xf, emb, lv } = d;
  xr = xr || new Float32Array(N * K * 3);
  const H = new Float64Array(9), R = new Float64Array(9), lp = new Float64Array(N);
  const list = qs || Array.from({ length: N }, (_, i) => i);
  for (const k of ks || Array.from({ length: K }, (_, i) => i)) {
    let mx = -Infinity;
    for (let p = 0; p < N; p++) { lp[p] = -(lv[p * K + k] + lv[p * K]); if (lp[p] > mx) mx = lp[p]; }
    for (let p = 0; p < N; p++) lp[p] = Math.exp(lp[p] - mx);
    let c0 = [0, 0, 0], ck = [0, 0, 0];
    for (let p = 0; p < N; p++) for (let a = 0; a < 3; a++) { c0[a] += xf[p * K * 3 + a] / N; ck[a] += xf[(p * K + k) * 3 + a] / N; }
    for (const q of list) {
      let W = 0, m0x = 0, m0y = 0, m0z = 0, mkx = 0, mky = 0, mkz = 0; H.fill(0);
      const eq = (q * K + k) * C;
      for (let p = 0; p < N; p++) {
        let d2 = 0; const ep = (p * K + k) * C;
        for (let c = 0; c < C; c++) { const t = emb[eq + c] - emb[ep + c]; d2 += t * t; }
        const w = d2 < 80 ? lp[p] * 2 / (1 + Math.exp(d2)) : 0;
        if (w === 0) continue;
        const i0 = p * K * 3, ik = (p * K + k) * 3;
        const x = xf[i0] - c0[0], y = xf[i0 + 1] - c0[1], z = xf[i0 + 2] - c0[2], X = xf[ik] - ck[0], Y = xf[ik + 1] - ck[1], Z = xf[ik + 2] - ck[2];
        W += w; m0x += w * x; m0y += w * y; m0z += w * z; mkx += w * X; mky += w * Y; mkz += w * Z;
        H[0] += w * X * x; H[1] += w * X * y; H[2] += w * X * z; H[3] += w * Y * x; H[4] += w * Y * y; H[5] += w * Y * z; H[6] += w * Z * x; H[7] += w * Z * y; H[8] += w * Z * z;
      }
      m0x /= W; m0y /= W; m0z /= W; mkx /= W; mky /= W; mkz /= W;
      H[0] -= W * mkx * m0x; H[1] -= W * mkx * m0y; H[2] -= W * mkx * m0z; H[3] -= W * mky * m0x; H[4] -= W * mky * m0y; H[5] -= W * mky * m0z; H[6] -= W * mkz * m0x; H[7] -= W * mkz * m0y; H[8] -= W * mkz * m0z;
      rotationFromH(H, R);
      const o = (q * K + k) * 3, i0 = q * K * 3, x = xf[i0] - c0[0] - m0x, y = xf[i0 + 1] - c0[1] - m0y, z = xf[i0 + 2] - c0[2] - m0z;
      xr[o] = R[0] * x + R[1] * y + R[2] * z + mkx + ck[0];
      xr[o + 1] = R[3] * x + R[4] * y + R[5] * z + mky + ck[1];
      xr[o + 2] = R[6] * x + R[7] * y + R[8] * z + mkz + ck[2];
    }
  }
  return xr;
}

const WGSL = /* wgsl */`
struct U { N: u32, K: u32, k: u32, C4: u32, };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> x: array<vec4f>;      // [N*K] xyz = free prediction (mean of its keyframe removed), w = lambda
@group(0) @binding(2) var<storage, read> e: array<vec4f>;      // [N*K*C/4] rigid embedding
@group(0) @binding(3) var<storage, read> c: array<vec4f>;      // [K] xyz = mean of the keyframe, w = max log-precision
@group(0) @binding(4) var<storage, read_write> o: array<vec4f>; // [N*K]

fn quat(Hin: mat3x3f) -> vec4f {                                // H columns: H[a] = sum w y x_a
  var s = sqrt(dot(Hin[0], Hin[0]) + dot(Hin[1], Hin[1]) + dot(Hin[2], Hin[2]));
  if (s < 1e-30) { return vec4f(1.0, 0.0, 0.0, 0.0); }
  let H = Hin * (1.0 / s);
  let sxx = H[0].x; let sxy = H[0].y; let sxz = H[0].z; let syx = H[1].x; let syy = H[1].y; let syz = H[1].z; let szx = H[2].x; let szy = H[2].y; let szz = H[2].z;
  var A: array<array<f32, 4>, 4>;
  A[0] = array<f32, 4>(sxx + syy + szz, syz - szy, szx - sxz, sxy - syx);
  A[1] = array<f32, 4>(syz - szy, sxx - syy - szz, sxy + syx, szx + sxz);
  A[2] = array<f32, 4>(szx - sxz, sxy + syx, -sxx + syy - szz, syz + szy);
  A[3] = array<f32, 4>(sxy - syx, szx + sxz, syz + szy, -sxx - syy + szz);
  var V: array<array<f32, 4>, 4>;
  for (var i = 0; i < 4; i++) { for (var j = 0; j < 4; j++) { V[i][j] = select(0.0, 1.0, i == j); } }
  for (var sw = 0; sw < 7; sw++) {
    for (var p = 0; p < 3; p++) { for (var q = p + 1; q < 4; q++) {
      let apq = A[p][q];
      if (abs(apq) < 1e-12) { continue; }
      let th = (A[q][q] - A[p][p]) / (2.0 * apq);
      let t = select(-1.0, 1.0, th >= 0.0) / (abs(th) + sqrt(th * th + 1.0));
      let cs = 1.0 / sqrt(t * t + 1.0); let sn = t * cs;
      for (var i = 0; i < 4; i++) { let a = A[i][p]; let b = A[i][q]; A[i][p] = cs * a - sn * b; A[i][q] = sn * a + cs * b; }
      for (var i = 0; i < 4; i++) { let a = A[p][i]; let b = A[q][i]; A[p][i] = cs * a - sn * b; A[q][i] = sn * a + cs * b; }
      for (var i = 0; i < 4; i++) { let a = V[i][p]; let b = V[i][q]; V[i][p] = cs * a - sn * b; V[i][q] = sn * a + cs * b; }
    } }
  }
  var m = 0;
  for (var i = 1; i < 4; i++) { if (A[i][i] > A[m][m]) { m = i; } }
  return normalize(vec4f(V[0][m], V[1][m], V[2][m], V[3][m]));
}
fn rot(q: vec4f, v: vec3f) -> vec3f { let t = 2.0 * cross(q.yzw, v); return v + q.x * t + cross(q.yzw, t); }

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let q = id.x; if (q >= u.N) { return; }
  let k = u.k; let eq = (q * u.K + k) * u.C4;
  var W = 0.0; var m0 = vec3f(0.0); var mk = vec3f(0.0); var H = mat3x3f();
  for (var p = 0u; p < u.N; p++) {
    let ep = (p * u.K + k) * u.C4; var d2 = 0.0;
    for (var j = 0u; j < u.C4; j++) { let t = e[eq + j] - e[ep + j]; d2 += dot(t, t); }
    let a = x[p * u.K]; let b = x[p * u.K + k];
    let w = 2.0 / (1.0 + exp(min(d2, 80.0))) * exp(-(a.w + b.w) - c[k].w);
    W += w; m0 += w * a.xyz; mk += w * b.xyz;
    let wb = w * b.xyz; H[0] += wb * a.x; H[1] += wb * a.y; H[2] += wb * a.z;
  }
  m0 /= W; mk /= W;
  H[0] -= W * mk * m0.x; H[1] -= W * mk * m0.y; H[2] -= W * mk * m0.z;
  o[q * u.K + k] = vec4f(rot(quat(H), x[q * u.K].xyz - m0) + mk + c[k].xyz, 1.0);
}`;

export class RMCGPU {
  static async create() {
    if (!('gpu' in navigator)) return null;
    const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!ad) return null;
    const dev = await ad.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: ad.limits.maxStorageBufferBindingSize, maxBufferSize: ad.limits.maxBufferSize } });
    const me = new RMCGPU(); me.dev = dev; me.lost = false; dev.lost.then(() => { me.lost = true; });
    const i = ad.info || {}; me.name = [i.vendor, i.architecture].filter(Boolean).join(' ');
    const mod = dev.createShaderModule({ code: WGSL });
    me.pipe = await dev.createComputePipelineAsync({ layout: 'auto', compute: { module: mod, entryPoint: 'main' } });
    return me;
  }
  setScene(d) { // embeddings are fixed per scene
    const { dev } = this, { N, K, C } = d;
    for (const b of this.bufs || []) b.destroy();
    const S = GPUBufferUsage, mk = (n, u) => dev.createBuffer({ size: n, usage: u });
    this.N = N; this.K = K; this.C4 = C / 4;
    this.bx = mk(N * K * 16, S.STORAGE | S.COPY_DST); this.be = mk(N * K * C * 4, S.STORAGE | S.COPY_DST); this.bc = mk(K * 16, S.STORAGE | S.COPY_DST);
    this.bo = mk(N * K * 16, S.STORAGE | S.COPY_SRC); this.br = mk(N * K * 16, S.MAP_READ | S.COPY_DST);
    this.bu = Array.from({ length: K }, (_, k) => { const b = mk(16, S.UNIFORM | S.COPY_DST); dev.queue.writeBuffer(b, 0, new Uint32Array([N, K, k, this.C4])); return b; });
    this.bufs = [this.bx, this.be, this.bc, this.bo, this.br, ...this.bu];
    dev.queue.writeBuffer(this.be, 0, d.emb);
    const L = this.pipe.getBindGroupLayout(0);
    this.bg = this.bu.map((u) => dev.createBindGroup({ layout: L, entries: [u, this.bx, this.be, this.bc, this.bo].map((buffer, binding) => ({ binding, resource: { buffer } })) }));
    this.sx = new Float32Array(N * K * 4); this.sc = new Float32Array(K * 4);
  }
  async run(d, xf) { // -> { xr Float32 [N*K*4], ms }
    const { dev, N, K, sx, sc } = this, lv = d.lv;
    for (let k = 0; k < K; k++) {
      let a = 0, b = 0, c = 0, mx = -1e30;
      for (let p = 0; p < N; p++) { const i = (p * K + k) * 3; a += xf[i]; b += xf[i + 1]; c += xf[i + 2]; const l = -(lv[p * K + k] + lv[p * K]); if (l > mx) mx = l; }
      a /= N; b /= N; c /= N; sc.set([a, b, c, mx], k * 4);
      for (let p = 0; p < N; p++) { const i = (p * K + k) * 3, j = (p * K + k) * 4; sx[j] = xf[i] - a; sx[j + 1] = xf[i + 1] - b; sx[j + 2] = xf[i + 2] - c; sx[j + 3] = lv[p * K + k]; }
    }
    dev.queue.writeBuffer(this.bx, 0, sx); dev.queue.writeBuffer(this.bc, 0, sc);
    const t0 = performance.now(), enc = dev.createCommandEncoder();
    for (let k = 0; k < K; k++) { const ps = enc.beginComputePass(); ps.setPipeline(this.pipe); ps.setBindGroup(0, this.bg[k]); ps.dispatchWorkgroups(Math.ceil(N / 64)); ps.end(); }
    enc.copyBufferToBuffer(this.bo, 0, this.br, 0, N * K * 16);
    dev.queue.submit([enc.finish()]);
    await this.br.mapAsync(GPUMapMode.READ);
    const ms = performance.now() - t0, xr = new Float32Array(this.br.getMappedRange()).slice(); this.br.unmap();
    return { xr, ms };
  }
}

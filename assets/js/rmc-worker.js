import { rmcCPU } from './rmc.js';
onmessage = (e) => {
  const { N, K, C, xf, emb, lv, rows, stride } = e.data, t0 = performance.now();
  // neighbours: every `stride`-th query plus every requested one; queries: the requested ones
  const keep = new Set(rows); for (let p = 0; p < N; p += stride) keep.add(p); const ids = [...keep], n = ids.length;
  const X = new Float32Array(n * K * 3), E = new Float32Array(n * K * C), L = new Float32Array(n * K), idx = new Map();
  ids.forEach((p, i) => { idx.set(p, i); X.set(xf.subarray(p * K * 3, (p + 1) * K * 3), i * K * 3); E.set(emb.subarray(p * K * C, (p + 1) * K * C), i * K * C); L.set(lv.subarray(p * K, (p + 1) * K), i * K); });
  const r = rmcCPU({ N: n, K, C, xf: X, emb: E, lv: L }, rows.map((p) => idx.get(p)));
  const xr = new Float32Array(N * K * 3); rows.forEach((p) => xr.set(r.subarray(idx.get(p) * K * 3, (idx.get(p) + 1) * K * 3), p * K * 3));
  postMessage({ xr, ms: performance.now() - t0 }, [xr.buffer]);
};

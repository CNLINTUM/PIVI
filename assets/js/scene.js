import { loadPack } from './pack.js';
import { V } from './stage.js';

export const img = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const memo = new Map();
export function loadScene(key) { if (!memo.has(key)) memo.set(key, build(key).catch((e) => { memo.delete(key); throw e; })); return memo.get(key); }

async function build(key) {
  const [p, fp, now, end] = await Promise.all([loadPack(`data/fr3_${key}.bin`), loadPack(`data/fill_${key}.bin`).catch(() => null), img(`data/fr3_${key}_now.webp`), img(`data/fr3_${key}_end.webp`)]);
  const m = p.meta, N = m.n, K = m.rel.length, C = 32, f = (a, s) => { const o = new Float32Array(a.length); for (let i = 0; i < o.length; i++) o[i] = a[i] * s; return o; };
  const d = { key, meta: m, N, K, C, g: m.gate, now, end, xf: f(p.xf, 1e-4), xh: f(p.xh, 1e-4), emb: f(p.emb, m.emb_scale), lv: f(p.lv, m.lv_scale), rgb: p.rgb, pca: p.pca, cls: p.cls, trk: p.trk };
  d.px = f(p.px, 1 / 32);
  d.x0 = new Float32Array(N * 3); for (let q = 0; q < N; q++) for (let a = 0; a < 3; a++) d.x0[q * 3 + a] = d.xh[q * K * 3 + a];
  // x^r recovered from the stored outputs: x_hat = x_raw + g (x^r - x_raw)
  d.xr = new Float32Array(N * K * 3); for (let i = 0; i < d.xr.length; i++) d.xr[i] = d.xf[i] + (d.xh[i] - d.xf[i]) / d.g;
  d.raw4 = to4(d.xf, N * K); d.ref4 = to4(d.xh, N * K);
  // camera of the photo
  const R = m.Twc.slice(0, 9), t = m.Twc.slice(9), [fx, fy, cx, cy] = m.K;
  const ray = (u, v) => { const c = [(u - cx) / fx, (v - cy) / fy, 1]; return [R[0] * c[0] + R[1] * c[1] + R[2] * c[2], R[3] * c[0] + R[4] * c[1] + R[5] * c[2], R[6] * c[0] + R[7] * c[1] + R[8] * c[2]]; };
  const at = (u, v, z) => V.add(t, V.mul(ray(u, v), z));
  d.eye = t; d.fwd = V.norm([R[2], R[5], R[8]]); d.up = V.norm([-R[1], -R[4], -R[7]]);
  d.tanX = m.w / 2 / fx; d.tanY = m.h / 2 / fy;
  d.zp = 1.45;
  d.corners = [at(0, 0, d.zp), at(m.w, 0, d.zp), at(0, m.h, d.zp), at(m.w, m.h, d.zp)];
  d.plane = new Float32Array(N * 3); for (let q = 0; q < N; q++) { const p3 = at(d.px[q * 2], d.px[q * 2 + 1], d.zp * 0.995); d.plane.set(p3, q * 3); }
  if (fp) {
    const n = fp.meta.n, pos3 = f(fp.x0, 1e-4), pl = new Float32Array(n * 3); for (let q = 0; q < n; q++) pl.set(at(fp.px[q * 2] / 32, fp.px[q * 2 + 1] / 32, d.zp * 0.998), q * 3);
    d.fill = { n, pos: pos3, plane: pl, rgb: fp.rgb, cls: fp.cls, K };
    if (fp.mv) { // refined tracks of the moving points only; the rest stands still
      const t4 = new Float32Array(n * K * 4); for (let q = 0; q < n; q++) for (let k = 0; k < K; k++) t4.set([pos3[q * 3], pos3[q * 3 + 1], pos3[q * 3 + 2], 0], (q * K + k) * 4);
      fp.mv.forEach((q, j) => { for (let k = 0; k < K; k++) for (let a = 0; a < 3; a++) t4[(q * K + k) * 4 + a] = fp.xt[(j * K + k) * 3 + a] * 1e-4; }); d.fill.trk = t4;
    }
  }
  // table height: densest 1 cm bin of static points below 10 cm
  const hist = new Map(); for (let q = 0; q < N; q++) if (d.cls[q] === 0) { const z = d.x0[q * 3 + 2]; if (z < 0.1) { const b = Math.round(z * 100); hist.set(b, (hist.get(b) || 0) + 1); } }
  d.zt = ([...hist.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0) / 100;
  d.pivot = centroid(d, (q) => d.cls[q] > 0);
  d.obj = nearest(d, (q) => d.cls[q] === 2, true); if (d.obj < 0) d.obj = nearest(d, (q) => d.cls[q] === 1, true);
  return d;
}
export function to4(a, n, o) { o = o || new Float32Array(n * 4); for (let i = 0; i < n; i++) { o[i * 4] = a[i * 3]; o[i * 4 + 1] = a[i * 3 + 1]; o[i * 4 + 2] = a[i * 3 + 2]; } return o; }
export function centroid(d, ok) { const s = [0, 0, 0]; let n = 0; for (let q = 0; q < d.N; q++) if (ok(q)) { n++; for (let a = 0; a < 3; a++) s[a] += d.x0[q * 3 + a]; } return n ? s.map((v) => v / n) : [0.5, 0, 0.2]; }
export function nearest(d, ok) { const ids = []; for (let q = 0; q < d.N; q++) if (ok(q)) ids.push(q); if (!ids.length) return -1; let cx = 0, cy = 0; ids.forEach((q) => { cx += d.px[q * 2] / ids.length; cy += d.px[q * 2 + 1] / ids.length; }); return ids.reduce((b, q) => (Math.hypot(d.px[q * 2] - cx, d.px[q * 2 + 1] - cy) < Math.hypot(d.px[b * 2] - cx, d.px[b * 2 + 1] - cy) ? q : b), ids[0]); }
export const pos = (a, q, k, K) => [a[(q * K + k) * 3], a[(q * K + k) * 3 + 1], a[(q * K + k) * 3 + 2]];
export function affinity(d, q, k = d.K - 1) { const A = new Float32Array(d.N), C = d.C, eq = (q * d.K + k) * C; for (let p = 0; p < d.N; p++) { let s = 0; const ep = (p * d.K + k) * C; for (let c = 0; c < C; c++) { const t = d.emb[eq + c] - d.emb[ep + c]; s += t * t; } A[p] = s < 60 ? 2 / (1 + Math.exp(s)) : 0; } return A; }
// mean absolute change of the pairwise distances inside a group between now and the stage end, in mm
export function distError(x, ids, K) {
  const n = ids.length, st = n > 160 ? Math.ceil(n / 160) : 1, g = ids.filter((_, i) => i % st === 0); let s = 0, c = 0;
  for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) { const a = g[i], b = g[j], d0 = Math.hypot(...V.sub(pos(x, a, 0, K), pos(x, b, 0, K))), d1 = Math.hypot(...V.sub(pos(x, a, K - 1, K), pos(x, b, K - 1, K))); s += Math.abs(d1 - d0); c++; }
  return c ? s / c * 1000 : 0;
}
export function coverTan(d, asp) { const pa = d.tanX / d.tanY; return asp > pa ? d.tanX / asp : d.tanY; }
export function containTan(d, asp) { const pa = d.tanX / d.tanY; return asp > pa ? d.tanY : d.tanX / asp; }
export const lerp = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);
export const ease = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * t * (t * (6 * t - 15) + 10); };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const reduced = matchMedia('(prefers-reduced-motion: reduce)');
export function onVisible(el, cb, margin = '0px') { const io = new IntersectionObserver((es) => es.forEach((e) => cb(e.isIntersecting)), { rootMargin: margin }); io.observe(el); return io; }
export function loop(el, fn) { let on = false, raf = 0, last = 0; const tick = (t) => { if (!on) return; const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t; fn(t / 1000, dt); raf = requestAnimationFrame(tick); }; onVisible(el, (v) => { if (v && !on) { on = true; last = performance.now(); raf = requestAnimationFrame(tick); } else if (!v) { on = false; cancelAnimationFrame(raf); } }, '80px'); }

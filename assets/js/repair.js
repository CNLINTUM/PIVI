import { Stage, V, Orbit, sph, toSph } from './stage.js';
import { loadScene, affinity, distError, reduced, loop, pos, to4, clamp } from './scene.js';
import { RMCGPU } from './rmc.js';
const $ = (id) => document.getElementById(id);
function gauss(n, seed) { const o = new Float32Array(n); let s = seed >>> 0; const r = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; for (let i = 0; i < n; i += 2) { const u = Math.sqrt(-2 * Math.log(r() + 1e-12)), v = 2 * Math.PI * r(); o[i] = u * Math.cos(v); if (i + 1 < n) o[i + 1] = u * Math.sin(v); } return o; }

// Two views of one forecast: left the raw tracks (optionally shaken), right the same tracks after RMC, solved live.
export async function repair() {
  const d = await loadScene('drawer'), { N, K } = d, A = affinity(d, d.obj), grp = []; for (let p = 0; p < N; p++) if (A[p] > 0.5 && d.cls[p] === 2) grp.push(p);
  const amp = Float32Array.from(d.trk, (q) => (A[q] > 0.3 ? 1 : 0.12)), raw = d.xf.slice(), xr = d.xr.slice(), ref = d.xh.slice(), raw4 = to4(raw, N * K), ref4 = to4(ref, N * K), sRaw = raw.slice(), sRef = ref.slice();
  const mk = (id, t4) => { const st = new Stage($(id).querySelector('canvas'), { maxDpr: 1.5 }); st.setCloud({ n: N, pos: d.x0, plane: d.plane, rgb: d.rgb, cls: d.cls }); st.setFill(d.fill); st.setTracks({ N, K, raw: t4, ref: t4, rows: d.trk, rel: d.meta.rel }); st.setAmp(amp); return st; };
  const a = mk('rep-a', raw4), b = mk('rep-b', ref4); Object.assign(a.s, { bgA: [0.2, 0.1, 0.13], bgB: [0.07, 0.035, 0.05] }); Object.assign(b.s, { bgA: [0.08, 0.16, 0.14], bgB: [0.03, 0.06, 0.055] });
  for (const st of [a, b]) Object.assign(st.s, { alpha: 0.6, dim: 0.35, moving: 1, track: 1, head: 1, width: 2.1, glow: 0.6, pglow: 0.1, bloom: 0.7, size: 0.0042, fill: d.fill ? 0.4 : 0, fillDim: 0.35, fillSize: 0.0046 });
  if (!d.fill) { a.s.size = b.s.size = 0.006; }
  const pc = pos(d.xh, d.obj, 0, K), pe = pos(d.xh, d.obj, K - 1, K), c = V.mix(pc, pe, 0.4), view = { pivot: V.add(c, [0, 0, 0.03]), az: toSph(d.eye, c).az + 0.28, el: 0.22, dist: 0.62 };
  const oa = new Orbit($('rep-a'), () => view, { min: 0.3, max: 1.6, minEl: -0.05 }), ob = new Orbit($('rep-b'), () => view, { min: 0.3, max: 1.6, minEl: -0.05 });
  let gpu = null, worker = null; try { gpu = await RMCGPU.create(); if (gpu) gpu.setScene(d); } catch { gpu = null; }
  const z = gauss(N * K * 3, 7); let sig = 0, g = d.g, busy = false, dirty = false, matched = false;
  const perturb = () => { raw.set(d.xf); if (sig > 0) for (let p = 0; p < N; p++) for (let k = 1; k < K; k++) for (let e = 0; e < 3; e++) { const i = (p * K + k) * 3 + e; raw[i] += z[i] * sig; } };
  const blend = () => { for (let i = 0; i < ref.length; i++) ref[i] = raw[i] + g * (xr[i] - raw[i]); $('rep-va').textContent = distError(raw, grp, K).toFixed(1); $('rep-vb').textContent = distError(ref, grp, K).toFixed(1); };
  async function solve() {
    if (busy) { dirty = true; return; } busy = true; perturb();
    try {
      if (gpu && !gpu.lost) { const r = await gpu.run(d, raw); for (let i = 0, n = N * K; i < n; i++) { xr[i * 3] = r.xr[i * 4]; xr[i * 3 + 1] = r.xr[i * 4 + 1]; xr[i * 3 + 2] = r.xr[i * 4 + 2]; } $('live-ms').textContent = `${r.ms < 10 ? r.ms.toFixed(1) : Math.round(r.ms)} ms`; $('live-where').textContent = `for ${(N * K).toLocaleString('en')} rigid fits, computed on your own graphics card right now.`; if (!sig && !matched) { matched = true; match(); } }
      else { worker ||= new Worker(new URL('./rmc-worker.js', import.meta.url), { type: 'module' }); $('live-ms').textContent = 'solving'; const rows = [...new Set([...d.trk.filter((q) => A[q] > 0.3), ...grp])]; const r = await new Promise((ok) => { worker.onmessage = (e) => ok(e.data); worker.postMessage({ N, K, C: d.C, xf: raw, emb: d.emb, lv: d.lv, rows, stride: 3 }); }); xr.set(raw); for (const p of rows) xr.set(r.xr.subarray(p * K * 3, (p + 1) * K * 3), p * K * 3); $('live-ms').textContent = `${(r.ms / 1000).toFixed(1)} s`; $('live-where').textContent = 'in plain JavaScript: this browser has no WebGPU.'; }
    } catch (e) { console.warn(e); gpu = null; xr.set(d.xr); raw.set(d.xf); $('live-ms').textContent = ''; $('live-where').textContent = 'Showing the stored model output.'; }
    blend(); busy = false; if (dirty) { dirty = false; solve(); }
  }
  function match() { const e = []; for (let p = 0; p < N; p++) { const i = (p * K + K - 1) * 3; e.push(Math.hypot(...[0, 1, 2].map((t) => d.xf[i + t] + d.g * (xr[i + t] - d.xf[i + t]) - d.xh[i + t])) * 1000); } e.sort((x, y) => x - y); $('live-match').textContent = `It matches our PyTorch code to ${e[N >> 1].toFixed(2)} mm (median).`; }
  const setS = (v) => { sig = v / 100; $('rep-s').value = v; $('rep-so').textContent = v > 0 ? `${(+v).toFixed(1)} cm` : 'none'; $('rep-shake').textContent = v > 0 ? 'Stop shaking' : 'Shake the forecast'; solve(); };
  $('rep-shake').addEventListener('click', () => setS(sig > 0 ? 0 : 2)); $('rep-s').addEventListener('input', (e) => setS(+e.target.value));
  $('rep-g').addEventListener('input', (e) => { g = +e.target.value; const l = Math.abs(g - 0.75) < 0.015; if (l) g = d.g; $('rep-go').textContent = l ? '0.75, learned' : g.toFixed(2); blend(); });
  perturb(); blend(); solve();
  loop($('repair'), (t, dt) => {
    const f = reduced.matches ? 1 : 1 - Math.exp(-dt * 8); let m1 = false, m2 = false;
    for (let i = 0; i < raw.length; i++) { const e = raw[i] - sRaw[i]; if (Math.abs(e) > 1e-6) { sRaw[i] += e * f; m1 = true; } const h = ref[i] - sRef[i]; if (Math.abs(h) > 1e-6) { sRef[i] += h * f; m2 = true; } }
    if (m1) { to4(sRaw, N * K, raw4); a.updateFloatTex(a.trk.raw, raw4); } if (m2) { to4(sRef, N * K, ref4); b.updateFloatTex(b.trk.raw, ref4); }
    const idle = performance.now() - Math.max(oa.user, ob.user) > 3500 && !reduced.matches ? Math.sin(t * 0.28) * 0.16 : 0, v = { ...view, az: view.az + idle };
    for (const st of [a, b]) { st.cam.eye = sph(v); st.cam.target = v.pivot; st.cam.up = [0, 0, 1]; st.cam.tan = 0.44; st.draw(t); }
  });
}

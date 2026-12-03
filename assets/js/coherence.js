import { Stage, Orbit, sph, toSph } from './stage.js';
import { loadPack } from './pack.js';
import { clamp, reduced, loop, to4 } from './scene.js';
const $ = (id) => document.getElementById(id);
const SIG = [0, 0.5, 1, 2, 3, 5, 10];
// measured success (%), StackCube, DP w/ PIVI, 300 paired episodes (paper, Fig. "Correlation of goal-flow error and success rate")
export const COH = { iid: { 0: 42.3, 0.5: 38.7, 1: 34.3, 2: 34.3, 3: 33.7, 5: 29.0, 10: 33.0 }, shared: { 0: 42.3, 0.5: 44.0, 1: 42.3, 3: 42.7, 5: 43.3, 10: 44.0 }, point: { 0: 42.3, 1: 47.0, 5: 43.0 }, key: { 0: 42.3, 1: 44.3, 5: 41.7 } };
const NAMES = { iid: 'random', shared: 'one shift', point: 'per point', key: 'per moment' };

export async function coherence() {
  const pane = $('coh-pane'), st = new Stage($('coh-gl'), { maxDpr: 1.75 }), s = st.s, p = await loadPack('data/ep_stack.bin'), m = p.meta, K = m.rel.length, k = Math.min(17, m.steps.length - 1);
  let co = 0, to = 0; for (let i = 0; i < k; i++) { co += m.cnt[i]; to += m.tc[i]; }
  const N = m.cnt[k], M = m.tc[k], pos = Float32Array.from(p.x0.subarray(co * 3, (co + N) * 3), (v) => v * 1e-4), g = Float32Array.from(p.g.subarray(to * K * 3, (to + M) * K * 3), (v) => v * 1e-4), x = g.slice(), x4 = to4(x, M * K), shown = g.slice();
  st.setCloud({ n: N, pos, rgb: p.rgb.slice(co * 3, (co + N) * 3) }); st.setTracks({ N: M, K, raw: x4, ref: x4, rows: Uint16Array.from({ length: M }, (_, i) => i), rel: m.rel });
  let seed = 11; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, gs = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2832 * rnd());
  const z = Float32Array.from({ length: M * K * 3 }, gs), zp = Float32Array.from({ length: M * 3 }, gs), zk = Float32Array.from({ length: K * 3 }, gs), zs = [0.75, -0.9, 0.8];
  let kind = 'iid', si = 5;
  const target = () => { const e = SIG[si] / 100; for (let q = 0; q < M; q++) for (let t = 0; t < K; t++) for (let a = 0; a < 3; a++) { const i = (q * K + t) * 3 + a; x[i] = g[i] + e * (kind === 'iid' ? z[i] : kind === 'shared' ? zs[a] : kind === 'point' ? zp[q * 3 + a] : zk[t * 3 + a]); } chart(); };
  const c = [0, 0, 0]; for (let i = 0; i < M; i++) for (let a = 0; a < 3; a++) c[a] += g[(i * K + (K >> 1)) * 3 + a] / M; const sp = toSph(m.Twc.slice(9), c), view = { pivot: c, az: sp.az + 0.5, el: clamp(sp.el, 0.25, 0.5), dist: 0.78 };
  const orbit = new Orbit(pane, () => view, { min: 0.3, max: 1.8, minEl: 0.02 });
  Object.assign(s, { bgA: [0.15, 0.15, 0.178], bgB: [0.055, 0.055, 0.072], glow: 0.45, bloom: 0.55, size: 0.0095, width: 1.7, alpha: 0.75, track: 0.95 });
  document.querySelectorAll('input[name=coh]').forEach((i) => i.addEventListener('change', () => { kind = i.value; target(); }));
  $('coh-s').addEventListener('input', (e) => { si = +e.target.value; $('coh-o').textContent = `${SIG[si]} cm`; target(); });
  function chart() {
    const box = $('c-coh').querySelector('.plot'); box.innerHTML = ''; const H = 230, W = innerWidth > 1000 && box.clientHeight > 60 ? Math.round(Math.min(900, Math.max(400, H * box.clientWidth / box.clientHeight))) : 420, L = 34, R = 100, T = 10, B = 34, X = (v) => L + (W - L - R) * Math.sqrt(v / 10), Y = (v) => T + (H - T - B) * (1 - (v - 24) / 26);
    const col = { iid: 'var(--c-bad)', shared: 'var(--c-ours)', point: 'var(--c-b)', key: 'var(--c-c)' };
    let o = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="StackCube success against error size for four error structures">`;
    for (const y of [25, 30, 35, 40, 45, 50]) o += `<line x1="${L}" x2="${W - R}" y1="${Y(y)}" y2="${Y(y)}" class="gr"/><text x="${L - 6}" y="${Y(y) + 4}" class="ax" text-anchor="end">${y}</text>`;
    for (const v of SIG) o += `<text x="${X(v)}" y="${H - 16}" class="ax" text-anchor="middle">${v}</text>`; o += `<text x="${(L + W - R) / 2}" y="${H - 2}" class="ax" text-anchor="middle">error per point (cm)</text>`;
    for (const n of ['point', 'key', 'shared', 'iid']) { const pts = Object.entries(COH[n]).map(([a, b]) => [+a, b]).sort((a, b) => a[0] - b[0]), on = n === kind; o += `<path d="${pts.map(([a, b], i) => `${i ? 'L' : 'M'}${X(a).toFixed(1)} ${Y(b).toFixed(1)}`).join('')}" fill="none" stroke="${col[n]}" stroke-width="${on ? 2.6 : 1.4}" opacity="${on ? 1 : 0.38}"/>`; for (const [a, b] of pts) o += `<circle cx="${X(a)}" cy="${Y(b)}" r="${on ? 3.4 : 2.2}" fill="${col[n]}" opacity="${on ? 1 : 0.45}"/>`; const e = pts.at(-1); if (on) o += `<text x="${X(e[0]) + 9}" y="${Y(e[1]) + 4}" class="lb on">${NAMES[n]}</text>`; }
    const v = COH[kind][SIG[si]]; $('coh-v').textContent = v === undefined ? '–' : v.toFixed(1); $('coh-v').parentElement.classList.toggle('low', v < 36); if (v !== undefined) o += `<circle cx="${X(SIG[si])}" cy="${Y(v)}" r="7.5" fill="none" stroke="#fff" stroke-width="2"/><text x="${X(SIG[si])}" y="${Y(v) - 13}" class="lb on" text-anchor="middle">${v.toFixed(1)}</text>`;
    o += '</svg>'; $('c-coh').querySelector('.plot').innerHTML = o;
  }
  target();
  loop(pane, (t, dt) => { const f = reduced.matches ? 1 : 1 - Math.exp(-dt * 9); let mv = false; for (let i = 0; i < x.length; i++) { const e = x[i] - shown[i]; if (Math.abs(e) > 1e-6) { shown[i] += e * f; mv = true; } } if (mv) { to4(shown, M * K, x4); st.updateFloatTex(st.trk.raw, x4); }
    const idle = performance.now() - orbit.user > 3500 && !reduced.matches ? Math.sin(t * 0.25) * 0.14 : 0, cc = { ...view, az: view.az + idle }; st.cam.eye = sph(cc); st.cam.target = cc.pivot; st.cam.up = [0, 0, 1]; st.cam.tan = 0.44; st.draw(t); });
}

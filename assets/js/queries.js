import { img, reduced, loop, ease, clamp } from './scene.js';
const $ = (id) => document.getElementById(id);
// measured on LIBERO-Spatial (paper, Section 4 and Fig. "Query layout at deployment"): time on an RTX PRO 6000, gripper error of the forecast
const L = [['64', 'even grid', 12.6, 2.38], ['144', 'even grid', 12.9, 1.56], ['256', 'even grid', 15.0, 1.18], ['256', 'around the gripper', 15.0, 0.99], ['366', 'grid + around + on the gripper', 16.8, 0.94], ['1024', 'even grid', 30.8, 0.97]];
const SAY = ['Very fast, but blind at the hand: 2.5× our default\'s error.', 'Still 1.7× our default\'s error.', 'Spread evenly, few points land on the hand.', 'Same time as 256 grid points, but sharper: the points moved to the hand.', 'Our choice: sharpest at the hand, in 16.8\u00a0ms.', 'Almost 3× our default\'s points, almost 2× its time, no gain at the hand.'];
export async function queries() {
  const [lay, im] = await Promise.all([fetch('data/layout.json').then((r) => r.json()), img('data/layout.webp')]), cv = $('q-cv'), cx = cv.getContext('2d'), c = lay.center;
  const grid = (n) => Array.from({ length: n * n }, (_, i) => [((i % n) + 0.5) / n, (Math.floor(i / n) + 0.5) / n, 0]);
  const polar = []; for (let r = 0; r < 8; r++) for (let a = 0; a < 32; a++) { const R = 0.015 * Math.pow(0.45 / 0.015, r / 7), t = (a + (r % 2 ? 0.5 : 0)) / 32 * 6.28319; polar.push([c[0] + R * Math.cos(t), c[1] + R * Math.sin(t), 1]); }
  const sets = [grid(8), grid(12), grid(16), polar, lay.uv.map((u, i) => [u[0], u[1], i < 128 ? 0 : i < 256 ? 1 : 2]), grid(32)].map((s) => s.filter((p) => p[0] >= 0 && p[0] <= 1 && p[1] >= 0 && p[1] <= 1));
  let k = 4, from = [], t0 = 0; const now = [];
  const opts = $('q-opts'); L.forEach((l, i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', i === k); b.innerHTML = `<b>${l[0]}</b><span>${l[1]}</span>${i === 4 ? '<em class="q-def">Our default</em>' : ''}`; if (i === 4) b.className = 'q-ours'; b.onclick = () => go(i); opts.append(b); });
  const mx = 30.8, me = 2.38;
  function go(i) { from = sets[i].map((_, j) => now[j % Math.max(1, now.length)] || [0.5, 0.5, 0]); k = i; t0 = performance.now(); [...opts.children].forEach((b, j) => b.setAttribute('aria-pressed', j === i)); const [, , ms, e] = L[i]; $('q-say').textContent = SAY[i]; $('q-ms').textContent = ms.toFixed(1); $('q-err').textContent = e.toFixed(2); $('q-ms-b').style.transform = `scaleX(${ms / mx})`; $('q-err-b').style.transform = `scaleX(${e / me})`; }
  go(4); const COL = ['#ffffff', '#ffd166', '#ff5d8f'];
  loop(cv, () => {
    const r = Math.min(devicePixelRatio || 1, 2), w = Math.round(cv.clientWidth * r); if (cv.width !== w) { cv.width = w; cv.height = w; }
    const f = reduced.matches ? 1 : ease((performance.now() - t0) / 900), s = sets[k]; cx.globalAlpha = 1; cx.drawImage(im, 0, 0, w, w); cx.fillStyle = 'rgba(20,48,120,.55)'; cx.fillRect(0, 0, w, w);
    cx.strokeStyle = 'rgba(255,255,255,.16)'; cx.lineWidth = r; for (let i = 1; i < 8; i++) { cx.beginPath(); cx.moveTo(i * w / 8, 0); cx.lineTo(i * w / 8, w); cx.moveTo(0, i * w / 8); cx.lineTo(w, i * w / 8); cx.stroke(); }
    now.length = 0; const R = clamp(w / 150, 2, 6) * (s.length > 900 ? 0.62 : 1);
    s.forEach((p, j) => { const a = from[j], q = [a[0] + (p[0] - a[0]) * f, a[1] + (p[1] - a[1]) * f, p[2]]; now.push(q); cx.fillStyle = COL[p[2]]; cx.beginPath(); cx.arc(q[0] * w, q[1] * w, p[2] === 2 ? Math.max(1.2 * r, w * 0.0031) : R, 0, 7); cx.fill(); });
  });
}

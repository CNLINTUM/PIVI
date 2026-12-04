import { loadScene, clamp, reduced, onVisible, pos } from './scene.js';
const $ = (id) => document.getElementById(id);
const TASKS = [['drawer', 'Cup into drawer'], ['close_drawer', 'Close drawer'], ['pick_place', 'Pick and place'], ['cup_insertion', 'Cup insertion']];
const PL = [[13, 8, 135], [126, 3, 168], [204, 71, 120], [248, 149, 64], [240, 249, 33]], pl = (t) => { const x = clamp(t, 0, 1) * 4, i = Math.min(3, Math.floor(x)), f = x - i; return `rgb(${PL[i].map((v, k) => Math.round(v + (PL[i + 1][k] - v) * f)).join(',')})`; };
// Photo of now with the forecast tracks, wiped against the recorded frame at the stage end with the forecast end points.
export async function wipe() {
  const box = $('wipe-box'), cv = $('wipe-cv'), cx = cv.getContext('2d'), rng = $('wipe-r'), tabs = $('wipe-tabs');
  let d = null, layers = null, x = 0.5, anim = 0, token = 0;
  TASKS.forEach(([k, n], i) => { const b = document.createElement('button'); b.type = 'button'; b.role = 'tab'; b.textContent = n; b.dataset.k = k; b.setAttribute('aria-selected', i === 0); b.onclick = () => pick(k); tabs.append(b); });
  const W = 848, H = 480, S = 2;
  function proj(p) { const m = d.meta, R = m.Twc, [fx, fy, px, py] = m.K, r = [p[0] - R[9], p[1] - R[10], p[2] - R[11]], a = R[0] * r[0] + R[3] * r[1] + R[6] * r[2], b = R[1] * r[0] + R[4] * r[1] + R[7] * r[2], z = R[2] * r[0] + R[5] * r[1] + R[8] * r[2]; return [(fx * a / z + px) * S, (fy * b / z + py) * S]; }
  function build() {
    const mk = () => { const c = document.createElement('canvas'); c.width = W * S; c.height = H * S; return c; }, A = mk(), B = mk(), a = A.getContext('2d'), b = B.getContext('2d'), K = d.K;
    a.drawImage(d.now, 0, 0, W * S, H * S); a.fillStyle = 'rgba(10,10,14,.34)'; a.fillRect(0, 0, W * S, H * S); a.lineCap = 'round';
    b.drawImage(d.end, 0, 0, W * S, H * S); b.fillStyle = 'rgba(10,10,14,.22)'; b.fillRect(0, 0, W * S, H * S);
    d.trk.forEach((q, j) => { if (j % 2) return; let u = proj(pos(d.xh, q, 0, K)); for (let k = 1; k < K; k++) { const v = proj(pos(d.xh, q, k, K)); a.strokeStyle = pl(k / (K - 1)); a.globalAlpha = 0.35 + 0.6 * k / K; a.lineWidth = 1.2 + 2 * k / K; a.beginPath(); a.moveTo(...u); a.lineTo(...v); a.stroke(); u = v; } a.globalAlpha = 1; b.fillStyle = '#f6f13a'; b.strokeStyle = 'rgba(0,0,0,.75)'; b.lineWidth = 1.6; b.beginPath(); b.arc(u[0], u[1], 4, 0, 7); b.fill(); b.stroke(); });
    layers = [A, B];
  }
  function draw() { if (!layers) return; const w = cv.width, h = cv.height, s = Math.max(w / (W * S), h / (H * S)), dw = W * S * s, dh = H * S * s, ox = (w - dw) / 2, oy = (h - dh) / 2, X = x * w; cx.drawImage(layers[0], ox, oy, dw, dh); cx.save(); cx.beginPath(); cx.rect(X, 0, w - X, h); cx.clip(); cx.drawImage(layers[1], ox, oy, dw, dh); cx.restore(); cx.fillStyle = '#fff'; cx.fillRect(X - 1.5, 0, 3, h); $('wipe-knob').style.left = `${x * 100}%`; }
  function size() { const r = Math.min(devicePixelRatio || 1, 1.5); cv.width = Math.round(cv.clientWidth * r); cv.height = Math.round(cv.clientHeight * r); draw(); }
  async function pick(k) { [...tabs.children].forEach((b) => b.setAttribute('aria-selected', b.dataset.k === k)); const my = ++token, nd = await loadScene(k); if (my !== token) return; d = nd; $('wipe-lang').textContent = d.meta.language; $('wipe-warn').hidden = k !== 'close_drawer'; $('wipe-t').textContent = `${((d.meta.t1 - d.meta.t) / d.meta.freq).toFixed(1)} s later`; build(); draw(); sweep(); }
  function sweep() { if (reduced.matches) return; cancelAnimationFrame(anim); const t0 = performance.now(); const f = (t) => { const u = (t - t0) / 2600; if (u > 1) { set(0.5); return; } set(0.5 + 0.42 * Math.sin(u * Math.PI * 2)); anim = requestAnimationFrame(f); }; anim = requestAnimationFrame(f); }
  function set(v) { x = clamp(v, 0.02, 0.98); rng.value = Math.round(x * 100); draw(); }
  rng.addEventListener('input', () => { cancelAnimationFrame(anim); x = rng.value / 100; draw(); });
  let hold = false; const mv = (e) => { const r = cv.getBoundingClientRect(); set((e.clientX - r.left) / r.width); };
  cv.addEventListener('pointerdown', (e) => { hold = true; cancelAnimationFrame(anim); cv.setPointerCapture(e.pointerId); mv(e); }); cv.addEventListener('pointermove', (e) => { if (hold) mv(e); }); cv.addEventListener('pointerup', () => { hold = false; }); cv.addEventListener('pointercancel', () => { hold = false; });
  new ResizeObserver(size).observe(cv); let seen = false; onVisible(box, (v) => { if (v && !seen && layers) { seen = true; sweep(); } });
  await pick('drawer');
}

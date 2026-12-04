import { Stage, V, Orbit, sph, toSph } from './stage.js';
import { loadScene, affinity, containTan, coverTan, lerp, ease, clamp, reduced, loop, pos } from './scene.js';

const TASKS = [['drawer', 'Cup into drawer'], ['pick_place', 'Pick and place'], ['cup_insertion', 'Cup insertion'], ['close_drawer', 'Close drawer']];
// first point shown where the pack marks no object points: the cup in the gripper (photo pixel)
const START = { cup_insertion: [471, 302] };
const $ = (id) => document.getElementById(id);

const plasma = (t) => { const c = [[13, 8, 135], [84, 2, 163], [139, 10, 165], [185, 50, 137], [219, 92, 104], [244, 136, 73], [254, 188, 43], [240, 249, 33]]; const x = clamp(t, 0, 1) * 7, i = Math.min(6, Math.floor(x)), f = x - i; return `rgb(${c[i].map((v, k) => Math.round(v + (c[i + 1][k] - v) * f)).join(',')})`; };

export async function explore() {
  const pane = $('explore-pane'), st = new Stage($('explore-gl'), { maxDpr: 1.75 }), s = st.s, ov = $('photo-ov'), cx = ov.getContext('2d');
  Object.assign(s, { bgA: [0.15, 0.154, 0.18], bgB: [0.06, 0.062, 0.078], glow: 0.35, bloom: 0.55, grid: 0.22, size: 0.0066, width: 1.5 });
  let d = null, ref = null, A = null, grp = [], q = 0, color = 'rgb', cov = 'all', view = null, home = null, fly = 1, play = 0, token = 0;
  const tabs = $('scene-tabs');
  TASKS.forEach(([k, n], i) => { const b = document.createElement('button'); b.type = 'button'; b.role = 'tab'; b.dataset.k = k; b.setAttribute('aria-selected', i === 0); b.innerHTML = `<img src="data/fr3_${k}_now.webp" alt="" loading="lazy" width="848" height="480"><span>${n}</span>`; b.onclick = () => pick(k); tabs.append(b); });
  const orbit = new Orbit(pane, () => view, { min: 0.3, max: 2.4, minEl: -0.05 });

  async function pick(k) {
    [...tabs.children].forEach((b) => b.setAttribute('aria-selected', b.dataset.k === k));
    const my = ++token, nd = await loadScene(k); if (my !== token) return; const go = () => { d = nd; mount(); };
    if (document.startViewTransition && d && !reduced.matches) document.startViewTransition(go); else go();
  }
  function mount() {
    const { N, K } = d; $('photo-img').src = `data/fr3_${d.key}_now.webp`; $('photo-lang').textContent = d.meta.language;
    ref = d.xh;
    st.setCloud({ n: N, pos: d.x0, plane: d.plane, rgb: d.rgb, pca: d.pca, cls: d.cls });
    st.setTracks({ N, K, raw: d.raw4, ref: d.ref4, rows: d.trk, rel: d.meta.rel, col: d.pca });
    st.setPhoto(d.corners, d.now, d.end); st.setFill(d.fill); st.gridC = [d.pivot[0], d.pivot[1], d.zt - 0.004]; st.gridR = 1;
    const focus = lerp(d.pivot, pos(d.xh, d.obj, 0, K), 0.5);
    home = { photo: toSph(d.eye, V.add(d.eye, V.mul(d.fwd, 1.05))), free: { pivot: focus, az: toSph(d.eye, focus).az + 0.42, el: 0.42, dist: 1.02 } };
    view = { ...home.free, pivot: [...home.free.pivot] }; fly = reduced.matches ? 1 : 0; play = 0;
    select(START[d.key] ? near(...START[d.key]) : d.obj); coverage();
  }
  function select(i) { q = i; A = affinity(d, q); grp = []; for (let p = 0; p < d.N; p++) if (A[p] > 0.5) grp.push(p); st.setAff(A); readout(); }
  function coverage() { st.setAmp(Float32Array.from(d.trk, (t) => (cov === 'all' ? 1 : cov === 'one' ? 0 : d.cls[t] === 1 ? 1 : 0))); }
  function readout() {
    const { K } = d, p0 = pos(ref, q, 0, K), p1 = pos(ref, q, K - 1, K), dd = V.len(V.sub(p1, p0)) * 100;
    // who is in the group: its robot points (mostly within 20 cm = the gripper), else its object points
    const n = [0, 0, 0]; let nearR = 0; for (const p of grp) { if (p === q) continue; n[d.cls[p]]++; if (d.cls[p] === 1 && V.len(V.sub(pos(ref, p, 0, K), p0)) < 0.2) nearR++; }
    const all = n[0] + n[1] + n[2], who = dd < 2 || !all ? '' : d.cls[q] === 1 ? (n[2] > 5 ? 'together with the object' : 'together with the robot') : n[1] > 0.3 * all ? (nearR > 0.5 * n[1] ? 'together with the gripper' : 'together with the robot') : n[2] > 0.3 * all ? (d.cls[q] === 2 ? 'together with the rest of the object' : 'together with the object') : '';
    const wrong = d.key === 'close_drawer' && d.cls[q] === 2 && dd >= 2;
    $('readout').innerHTML = `<b>${dd < 2 ? 'stays' : `ends ${dd.toFixed(0)} cm away`}</b><span>${dd < 2 ? 'until the end of the stage' : `by the end of the stage${who ? ', ' + who : ''}`}</span>${wrong ? '<span class="warn">Model error: the forecast pulls the drawer partly open again; the real one stays closed.</span>' : ''}`;
    overlay();
  }
  // ---- photo overlay: the query, its track and the affinity, drawn in the image ----
  function proj(p) { const m = d.meta, R = m.Twc, [fx, fy, px, py] = m.K, r = [p[0] - R[9], p[1] - R[10], p[2] - R[11]], x = R[0] * r[0] + R[3] * r[1] + R[6] * r[2], y = R[1] * r[0] + R[4] * r[1] + R[7] * r[2], z = R[2] * r[0] + R[5] * r[1] + R[8] * r[2]; return [fx * x / z + px, fy * y / z + py]; }
  function overlay() {
    cx.clearRect(0, 0, 848, 480); if (!d) return; const { K } = d;
    for (let p = 0; p < d.N; p++) { const a = A[p]; if (a < 0.12) continue; cx.globalAlpha = 0.15 + 0.7 * a; cx.fillStyle = `rgb(255,${Math.round(90 + 140 * a)},${Math.round(60 + 120 * a * a)})`; cx.beginPath(); cx.arc(d.px[p * 2], d.px[p * 2 + 1], 2.1, 0, 7); cx.fill(); }
    cx.globalAlpha = 1; cx.lineCap = 'round';
    let a = proj(pos(ref, q, 0, K)); for (let k = 1; k < K; k++) { const b = proj(pos(ref, q, k, K)); cx.lineWidth = 6; cx.strokeStyle = 'rgba(0,0,0,.55)'; cx.beginPath(); cx.moveTo(...a); cx.lineTo(...b); cx.stroke(); cx.lineWidth = 3.4; cx.strokeStyle = plasma((k - 0.5) / K); cx.beginPath(); cx.moveTo(...a); cx.lineTo(...b); cx.stroke(); a = b; }
    cx.lineWidth = 2; cx.strokeStyle = '#fff'; cx.beginPath(); cx.arc(d.px[q * 2], d.px[q * 2 + 1], 8, 0, 7); cx.stroke(); cx.strokeStyle = 'rgba(0,0,0,.6)'; cx.beginPath(); cx.arc(d.px[q * 2], d.px[q * 2 + 1], 10, 0, 7); cx.stroke();
  }
  const near = (x, y) => { let b = q, bd = 24 * 24; for (let p = 0; p < d.N; p++) { const e = (d.px[p * 2] - x) ** 2 + (d.px[p * 2 + 1] - y) ** 2; if (e < bd) { bd = e; b = p; } } return b; };
  const at = (e) => { const r = ov.getBoundingClientRect(), z = Math.max(r.width / 848, r.height / 480); return [(e.clientX - r.left - (r.width - 848 * z) / 2) / z, (e.clientY - r.top - (r.height - 480 * z) / 2) / z]; };
  let hold = false;
  ov.addEventListener('pointerdown', (e) => { hold = true; ov.setPointerCapture(e.pointerId); select(near(...at(e))); });
  ov.addEventListener('pointermove', (e) => { if (hold || (e.pointerType === 'mouse' && !ov.dataset.pin)) { const n = near(...at(e)); if (n !== q) select(n); } });
  ov.addEventListener('pointerup', () => { hold = false; ov.dataset.pin = 1; }); ov.addEventListener('pointercancel', () => { hold = false; }); ov.addEventListener('pointerleave', () => { if (!hold) delete ov.dataset.pin; });
  ov.addEventListener('keydown', (e) => { const k = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key]; if (!k) return; e.preventDefault(); let n = q; for (let m = 1; n === q && m < 30; m++) n = near(d.px[q * 2] + k[0] * m, d.px[q * 2 + 1] + k[1] * m); select(n); });
  // ---- controls ----
  document.querySelectorAll('input[name=ex-color]').forEach((i) => i.addEventListener('change', () => { color = i.value; }));
  document.querySelectorAll('input[name=ex-cov]').forEach((i) => i.addEventListener('change', () => { cov = i.value; coverage(); }));
  $('ex-play').addEventListener('click', () => { play = play > 0 ? 0 : 0.0001; });
  $('ex-reset').addEventListener('click', () => { Object.assign(view, home.free, { pivot: [...home.free.pivot] }); fly = reduced.matches ? 1 : 0; });
  await pick('drawer');
  let mp = 0, ma = 0;
  loop(pane, (t, dt) => {
    if (!d) return; if (fly < 1) fly = Math.min(1, fly + dt / 1.6);
    const f = ease(fly), asp = st.w ? st.w / st.h : 1.5, idle = performance.now() - orbit.user > 4000 && !reduced.matches ? Math.sin(t * 0.3) * 0.12 : 0;
    const c = { pivot: lerp(home.photo.pivot, view.pivot, f), az: lerp(home.photo.az, view.az + idle, f), el: lerp(home.photo.el, view.el, f), dist: lerp(home.photo.dist, view.dist, f) };
    st.cam.eye = sph(c); st.cam.target = c.pivot; st.cam.up = V.norm(lerp(d.up, [0, 0, 1], f)); st.cam.tan = lerp(asp > 1.6 ? containTan(d, asp) : coverTan(d, asp), 0.46, f);
    mp += ((color === 'pca') - mp) * 0.15; ma += ((color === 'aff') - ma) * 0.15;
    if (play > 0) { play += dt / 2.6; if (play > 1.5) play = 0; }
    $('ex-play').textContent = play > 0 ? 'Stop' : 'Play the future';
    Object.assign(s, { lift: f, photo: (1 - f) * 0.9, mixPca: mp, mixAff: ma, refine: 1, sel: q, move: play > 0 ? ease(Math.min(1, play)) * (d.K - 1) : 0, moving: 1, dim: color === 'rgb' ? 0.75 : 1, track: (color === 'aff' ? 0.25 : 0.8) * f, head: 1, grid: 0.22 * f, size: 0.0062, glow: 0.5, pglow: lerp(0.08, 0.6, ma), fill: play > 0 && d.fill && !d.fill.trk ? 0.1 : color === 'rgb' ? 0.8 : 0.12, fillSize: 0.0052, fillDim: 0.95 });
    // selected track on top, and beams to its group
    const K = d.K; for (let k = 0; k < K - 1; k++) { const u = (k + 0.5) / K, w = [1, 1, 1, 0.95]; st.seg(pos(ref, q, k, K), pos(ref, q, k + 1, K), w, w, 2.4 * st.h / 700); }
    const p0 = pos(ref, q, 0, K), step = Math.max(1, Math.floor(grp.length / 70)); for (let i = 0; i < grp.length; i += step) { const p = grp[i]; if (p === q) continue; const al = 0.16 * A[p] * f; st.seg(p0, pos(ref, p, 0, K), [1, 0.9, 0.75, al], [1, 0.6, 0.35, al * 0.2], 0.9); }
    st.draw(t);
  });
}

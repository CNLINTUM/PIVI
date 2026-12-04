import { Stage, V, sph, toSph } from './stage.js';
import { loadScene, affinity, distError, nearest, coverTan, containTan, lerp, ease, clamp, reduced, loop, pos } from './scene.js';

const BG = { slate: [[0.205, 0.212, 0.245], [0.085, 0.088, 0.108]], dark: [[0.085, 0.085, 0.11], [0.025, 0.025, 0.035]], mid: [[0.27, 0.278, 0.31], [0.12, 0.124, 0.145]] };

export async function story() {
  const sec = document.getElementById('story'), cv = document.getElementById('story-gl'), steps = [...sec.querySelectorAll('.step')], rail = document.getElementById('rail');
  steps.slice(1).forEach(() => rail.append(document.createElement('li')));
  const d = await loadScene('drawer');
  const st = new Stage(cv, { maxDpr: 1.75 }), s = st.s;
  st.setCloud({ n: d.N, pos: d.x0, plane: d.plane, rgb: d.rgb, pca: d.pca, cls: d.cls });
  const col = new Uint8Array(d.N * 3); col.set(d.pca);
  st.setTracks({ N: d.N, K: d.K, raw: d.raw4, ref: d.ref4, rows: d.trk, rel: d.meta.rel, col });
  st.setPhoto(d.corners, d.now, d.end); st.setFill(d.fill);
  st.gridC = [d.pivot[0], d.pivot[1], d.zt - 0.004]; st.gridR = 1.1;
  // selected point on the cup (object class), its affinity and its group
  const qCup = d.obj, A = affinity(d, qCup), grp = []; for (let p = 0; p < d.N; p++) if (A[p] > 0.5 && d.cls[p] === 2) grp.push(p);
  // rigidity error as in the paper (Figure 7): mean |distance change| of two points from now to each later keyframe (mm), over the
  // 5 x 4 patch of query points in the middle of the cup front (photo x 475-495, y 312-327 px; every point on the cup, its position now within 1 cm of the depth camera)
  const cupAll = [2403, 2404, 2405, 2406, 2407, 2435, 2436, 2437, 2438, 2439, 2465, 2466, 2467, 2468, 2469, 2494, 2495, 2496, 2497, 2498];
  const rigErr = (X) => { let sum = 0, cnt = 0; for (const i of cupAll) for (const j of cupAll) { if (i === j) continue; const d0 = V.len(V.sub(pos(X, i, 0, d.K), pos(X, j, 0, d.K))); for (let k = 1; k < d.K; k++) { sum += Math.abs(V.len(V.sub(pos(X, i, k, d.K), pos(X, j, k, d.K))) - d0); cnt++; } } return cnt ? sum / cnt * 1000 : 0; };
  const e0 = rigErr(d.xf), e1 = rigErr(d.xh);
  const top = [...A.keys()].filter((p) => p !== qCup && A[p] > 0.55 && p % 3 === 0).slice(0, 90);
  st.setAff(A);
  const qTab = nearest(d, (q) => d.cls[q] === 0 && d.x0[q * 3 + 2] < d.zt + 0.02 && d.px[q * 2] < 420 && d.px[q * 2 + 1] > 380);
  const pc = pos(d.xh, qCup, 0, d.K), pg = d.pivot;
  const amp = Float32Array.from(d.trk, () => 1), ampG = Float32Array.from(d.trk, (q) => (A[q] > 0.3 ? 1 : 0.1)), ampT = new Float32Array(d.trk.length); let ampState = -1;
  const samples = (() => { const pool = [...d.trk], out = [qCup]; while (out.length < 11) { let best = -1, bd = -1; for (const q of pool) { let m = 1e9; for (const o of out) m = Math.min(m, Math.hypot(d.px[q * 2] - d.px[o * 2], d.px[q * 2 + 1] - d.px[o * 2 + 1])); if (m > bd) { bd = m; best = q; } } out.push(best); } return out; })();
  const stat = [[560, 250], [640, 130], [420, 430], [700, 300], [250, 400]].map(([x, y]) => nearest(d, (q) => d.cls[q] === 0 && Math.hypot(d.px[q * 2] - x, d.px[q * 2 + 1] - y) < 40)).filter((q) => q >= 0);
  const right = V.norm(V.cross(d.fwd, d.up)), ring = (p3, r, a, w) => { const z = V.dot(V.sub(p3, d.eye), d.fwd), R = r * z * d.tanY / 240; let prev = null; for (let i = 0; i <= 24; i++) { const t = i / 24 * 6.2832, c = V.add(p3, V.add(V.mul(right, Math.cos(t) * R), V.mul(d.up, Math.sin(t) * R))); if (prev) st.seg(prev, c, [1, 1, 1, a], [1, 1, 1, a], w); prev = c; } };
  const PL = [[0.05, 0.03, 0.53], [0.49, 0.01, 0.66], [0.8, 0.28, 0.47], [0.97, 0.58, 0.25], [0.94, 0.98, 0.13]], pl = (t) => { const x = clamp(t, 0, 1) * 4, i = Math.min(3, Math.floor(x)); return lerp(PL[i], PL[i + 1], x - i); };

  const mid = (x, y, z) => [x, y, z];
  const home = toSph(d.eye, V.add(d.eye, V.mul(d.fwd, 1.05)));
  const keys = [
    { cam: { pivot: lerp(pg, pc, 0.35), az: home.az - 0.62, el: 0.36, dist: 1.22 }, photo: 0, lift: 1, refine: 1, track: 0.95, head: 1, alpha: 0.8, mixPca: 0, mixAff: 0, grid: 0.16, bg: 'slate', glow: 0.75, bloom: 0.85, size: 0.0042, dim: 0.5, off: 0.38, width: 1.7, pglow: 0.1, fill: 0.85 },
    { cam: home, photo: 1, lift: 0, refine: 0, track: 0, head: 0, alpha: 1, mixPca: 0, mixAff: 0, grid: 0, bg: 'slate', glow: 0.1, bloom: 0.15, size: 0.0042, dim: 1, off: 0, width: 1.8, photoCam: 1, pglow: 0.1, fill: 0 },
    { cam: { pivot: lerp(pg, pc, 0.2), az: home.az + 0.52, el: 0.5, dist: 1.35 }, photo: 0, lift: 1, refine: 0, track: 0, head: 0, alpha: 1, mixPca: 0, mixAff: 0, grid: 0.3, bg: 'mid', glow: 0.05, bloom: 0.3, size: 0.0050, dim: 1, off: 0.22, width: 1.8, pglow: 0.02, fill: 1 },
    { cam: { pivot: lerp(pg, pc, 0.55), az: home.az + 0.2, el: 0.34, dist: 0.98 }, photo: 0, lift: 1, refine: 0, track: 1, head: 1, alpha: 0.85, mixPca: 0, mixAff: 0, grid: 0.22, bg: 'slate', glow: 0.55, bloom: 0.7, size: 0.0046, dim: 0.6, off: 0.22, width: 1.6, pglow: 0.1, fill: 0.5 },
    { cam: { pivot: lerp(pg, pc, 0.4), az: home.az - 0.18, el: 0.42, dist: 1.12 }, photo: 0, lift: 1, refine: 0, track: 0.12, head: 1, alpha: 1, mixPca: 1, mixAff: 0, grid: 0.1, bg: 'slate', glow: 0.2, bloom: 0.5, size: 0.0085, dim: 1, off: 0.22, width: 1.6, pglow: 0.2, fill: 0 },
    { cam: { pivot: lerp(pc, pg, 0.25), az: home.az - 0.02, el: 0.4, dist: 0.9 }, photo: 0, lift: 1, refine: 0, track: 0, head: 1, alpha: 1, mixPca: 0, mixAff: 1, grid: 0, bg: 'dark', glow: 0.75, bloom: 1.05, size: 0.0085, dim: 1, off: 0.22, width: 1.6, pglow: 0.7, fill: 0 },
    { cam: { pivot: lerp(pc, pg, 0.15), az: home.az + 0.28, el: 0.2, dist: 0.6 }, photo: 0, lift: 1, refine: 1, track: 1, head: 1, alpha: 0.6, mixPca: 0, mixAff: 0, grid: 0.08, bg: 'dark', glow: 0.7, bloom: 0.9, size: 0.0040, dim: 0.35, off: 0.16, width: 2.2, pglow: 0.15, fill: 0.25 },
    { cam: home, photo: 0.0, lift: 1, refine: 1, track: 0.9, head: 1, alpha: 1, mixPca: 0, mixAff: 0, grid: 0, bg: 'slate', glow: 0.35, bloom: 0.5, size: 0.0042, dim: 0.7, off: 0, width: 1.8, photoCam: 1, photoEnd: 1, pglow: 0.05, fill: 1 },
  ];
  const NUM = ['photo', 'lift', 'refine', 'track', 'head', 'alpha', 'mixPca', 'mixAff', 'grid', 'glow', 'bloom', 'size', 'dim', 'off', 'width', 'pglow', 'fill'];
  let pY = 0, mx = 0, my = 0, smx = 0, smy = 0, cur = -1, narrow = false;
  const read = () => { const y = -sec.getBoundingClientRect().top; let i = steps.length - 1; while (i > 0 && steps[i].offsetTop > y) i--; const h = i ? sec.querySelector('.stage-pin').offsetHeight : steps[0].offsetHeight, at = +steps[i].dataset.step, next = i + 1 < steps.length ? +steps[i + 1].dataset.step : keys.length; pY = clamp(Math.min(at + (y - steps[i].offsetTop) / h, next), 0, keys.length - 0.4); };
  addEventListener('scroll', read, { passive: true }); addEventListener('resize', read); read();
  if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; }, { passive: true });
  // drag to orbit, hover to ask
  const pin = sec.querySelector('.stage-pin'), ask = document.getElementById('story-ask'), drag = { on: false, x: 0, y: 0, az: 0, el: 0, taz: 0, tel: 0 }; let hx = -1, hy = -1, hq = -1;
  sec.addEventListener('pointerdown', (e) => { if (e.target.closest('a,button,.cap,.hero-in') || (e.pointerType !== 'mouse')) return; drag.on = true; drag.x = e.clientX; drag.y = e.clientY; pin.classList.add('grabbing'); });
  addEventListener('pointerup', () => { drag.on = false; pin.classList.remove('grabbing'); });
  addEventListener('pointermove', (e) => { if (drag.on) { drag.taz -= (e.clientX - drag.x) * 0.006; drag.tel = clamp(drag.tel + (e.clientY - drag.y) * 0.004, -0.35, 0.7); drag.x = e.clientX; drag.y = e.clientY; e.preventDefault(); } const r = pin.getBoundingClientRect(); hx = e.clientX - r.left; hy = e.clientY - r.top; if (e.pointerType !== 'mouse' || e.target.closest?.('a,button,.cap,.hero-in,.nav')) hx = -1; });
  addEventListener('scroll', () => { drag.taz *= 0.9; drag.tel *= 0.9; }, { passive: true });
  const cap6 = steps.find((x) => x.dataset.step === '6')?.querySelector('.cap');
  // step 4 holds the camera photo: keep its caption pinned until just past the middle of the step, where the affinity view peaks
  const cap4 = steps.find((x) => x.dataset.step === '4')?.querySelector('.cap');
  const fit4 = () => { if (!cap4) return; if (innerWidth <= 820) { cap4.style.marginBottom = ''; return; } const H = cap4.offsetHeight; cap4.style.marginBottom = innerHeight <= 860 ? `calc(100svh - ${H + 144}px)` : `calc(50svh - ${H + 60}px)`; };
  fit4(); addEventListener('resize', fit4); cap4?.querySelector('img')?.addEventListener('load', fit4);
  const legend = document.getElementById('story-legend'), hud = document.getElementById('story-hud'), prov = document.getElementById('story-prov'), poster = document.getElementById('story-poster');
  const la = document.getElementById('legend-a'), lb = document.getElementById('legend-b'), lbar = document.getElementById('legend-bar');
  const labels = document.getElementById('story-labels');
  const tag = (t, c) => { const e = document.createElement('span'); e.className = 'lab ' + c; e.textContent = t; labels.append(e); return e; };
  const tCup = tag('cup', 'l-hot'), tGrip = tag('gripper', 'l-hot'), tTab = tag('table', 'l-cold');
  const cupRing = document.createElement('div'); cupRing.className = 'cup-ring'; labels.append(cupRing); // dashed outline around the grasped cup's points, same colour as in the photo
  const qGrip = nearest(d, (q) => d.cls[q] === 1 && Math.abs(d.px[q * 2] - d.px[qCup * 2]) < 60 && d.px[q * 2 + 1] < d.px[qCup * 2 + 1] && d.px[q * 2 + 1] > d.px[qCup * 2 + 1] - 95);
  const t0 = performance.now() / 1000;
  // the method figure beside the story: the parts that act in the current step leave the figure and point at what they compute
  const FW = 2460, FH = 1562, PB = { Ht: [50, 155, 345, 445], Query: [730, 84, 1070, 238], Fusion: [360, 430, 675, 665], F: [360, 682, 675, 832], Decoder: [735, 256, 1075, 664], Heads: [1086, 200, 1346, 616], Emb: [1100, 274, 1340, 357], Raw: [1362, 290, 1714, 640], Refined: [1760, 290, 2110, 640], Aff: [2146, 145, 2452, 305], Prec: [2146, 350, 2452, 450], Fit: [2146, 458, 2452, 560], Gate: [2146, 570, 2452, 712], Gt: [1985, 985, 2362, 1146], Enc: [1346, 985, 1846, 1146], DP: [503, 1255, 895, 1352], Chunk: [900, 1235, 1235, 1345] };
  const PLN = { 1: ['Query', 'Ht'], 2: ['F', 'Fusion'], 3: ['Decoder', 'Raw'], 4: ['Emb', 'Heads'], 5: ['Aff', 'Emb'], 6: ['Prec', 'Fit', 'Gate', 'Refined'], 7: ['Gt', 'Enc', 'DP', 'Chunk'] };
  const plEl = document.getElementById('pl'), map = document.getElementById('pl-map'), bsv = document.getElementById('pl-beams'), NS = 'http://www.w3.org/2000/svg', part = {};
  for (const [k, [x0, y0, x1, y1]] of Object.entries(PB)) for (const c of ['hole', 'part']) { const e = document.createElement('i'); e.className = 'pl-' + c; e.style.cssText = `left:${x0 / FW * 100}%;top:${y0 / FH * 100}%;width:${(x1 - x0) / FW * 100}%;height:${(y1 - y0) / FH * 100}%;background-size:${FW / (x1 - x0) * 100}% ${FH / (y1 - y0) * 100}%;background-position:${x0 / (FW - x1 + x0) * 100}% ${y0 / (FH - y1 + y0) * 100}%`; map.append(e); (part[k] ||= {})[c] = e; }
  const bl = Array.from({ length: 6 }, () => { const l = document.createElementNS(NS, 'line'), c = document.createElementNS(NS, 'circle'); c.setAttribute('r', 4); bsv.append(l, c); return [l, c]; });
  const some = (a, k) => Array.from({ length: Math.min(k, a.length) }, (_, i) => a[Math.floor(i * a.length / Math.min(k, a.length))]), cls = (c) => [...d.trk].filter((q) => d.cls[q] === c);
  const PT = { 1: some(samples, 6), 2: some(samples, 6), 3: some(samples.filter((q) => d.cls[q] > 0), 6), 4: [qCup, ...some(cls(1), 3), ...stat.slice(0, 2)], 5: [qCup, ...some(top, 5)], 6: some(grp, 6), 7: some(cls(1).concat(grp), 6) };
  const plStep = (n) => {
    const o = PLN[n]; plEl.classList.toggle('on', !!o); if (!o) return; const W = map.clientWidth, H = map.clientHeight; if (!W) return;
    const u = parseFloat(getComputedStyle(plEl).width) / 29, gap = u * 0.9, room = cv.clientHeight - (plEl.offsetTop + H) - u * 3, sumH = o.reduce((a, k) => a + PB[k][3] - PB[k][1], 0), maxW = o.reduce((a, k) => Math.max(a, PB[k][2] - PB[k][0]), 0), z = Math.min(u * (o.length > 3 ? (n === 7 ? 0.039 : 0.046) : 0.052), (room - gap * (o.length + 0.5)) / sumH, W / maxW);
    for (const [k, e] of Object.entries(part)) { const on = o.includes(k); e.part.classList.toggle('lit', on); e.hole.classList.toggle('lit', on); if (!on) e.part.style.transform = ''; }
    let x = W, y = H + gap * 1.5, wide = 0; // columns under the figure, filled from the right
    o.forEach((k) => { const [x0, y0, x1, y1] = PB[k], w = (x1 - x0) * z, h = (y1 - y0) * z; if (y + h > H + room && y > H + gap * 1.6) { x -= wide + gap; y = H + gap * 1.5; wide = 0; } const px = x0 / FW * W, py = y0 / FH * H; part[k].part.style.transform = `translate(${(x - w - px).toFixed(1)}px,${(y - py).toFixed(1)}px) scale(${(w / ((x1 - x0) / FW * W)).toFixed(3)})`; y += h + gap; wide = Math.max(wide, w); });
  };
  addEventListener('resize', () => { if (cur > 0) plStep(cur); });
  cv.addEventListener('webglcontextlost', () => poster.classList.remove('gone'));
  poster.classList.add('gone'); sec.classList.add('ready');

  loop(cv, (t) => {
    const a = clamp(Math.floor(pY), 0, keys.length - 1), b = Math.min(a + 1, keys.length - 1);
    // hold each state for the middle of its step, move between 0.3 and 0.95 of the way
    const f = ease((pY - a - 0.22) / 0.62), A0 = keys[a], B0 = keys[b], now = t - t0, rm = reduced.matches;
    const v = {}; for (const k of NUM) v[k] = lerp(A0[k], B0[k], f);
    narrow = innerWidth < 820;
    const asp = st.w ? st.w / st.h : innerWidth / innerHeight;
    smx += (mx - smx) * 0.05; smy += (my - smy) * 0.05;
    // camera
    const sway = rm ? 0 : 1, cam = { pivot: lerp(A0.cam.pivot, B0.cam.pivot, f), az: lerp(A0.cam.az, B0.cam.az, f), el: lerp(A0.cam.el, B0.cam.el, f), dist: lerp(A0.cam.dist, B0.cam.dist, f) };
    const ph = lerp(A0.photoCam || 0, B0.photoCam || 0, f), free = 1 - ph;
    cam.az += (Math.sin(now * 0.23) * 0.05 * sway + smx * 0.22) * free; cam.el += (Math.sin(now * 0.17) * 0.02 * sway + smy * 0.1) * free;
    drag.az += (drag.taz - drag.az) * 0.14; drag.el += (drag.tel - drag.el) * 0.14; cam.az += drag.az * free; cam.el = clamp(cam.el + drag.el * free, -0.05, 1.4);
    if (narrow) cam.dist *= 1 + 0.25 * free;
    const eye = sph(cam), tanPhoto = narrow ? lerp(coverTan(d, asp), containTan(d, asp), 0.6) : coverTan(d, asp);
    st.cam.eye = eye; st.cam.target = cam.pivot; st.cam.up = V.norm(lerp([0, 0, 1], d.up, ph)); st.cam.tan = lerp(narrow ? 0.62 : 0.5, tanPhoto, ph);
    const side = innerWidth > 1100 && innerHeight >= 540, OF = (K, i) => K.off * (side && i >= 2 ? 0.4 : 1); st.cam.ox = narrow ? 0 : lerp(OF(A0, a), OF(B0, b), f); st.cam.oy = narrow ? lerp(0.34, 0.2, free) : 0;
    // state
    Object.assign(s, { photo: v.photo, photoMix: 0, photoGain: 0.92, photoSat: 1, lift: v.lift, refine: v.refine, track: v.track, head: v.head, alpha: v.alpha, mixPca: v.mixPca, mixAff: v.mixAff, grid: v.grid, glow: v.glow, bloom: v.bloom, size: v.size * (narrow ? 1.25 : 1), dim: v.dim, moving: 1, width: v.width, move: 0, reveal: 1, sel: -1, headGlow: 0, tint: 0, tail: 0, pglow: v.pglow, fill: d.fill ? v.fill : 0, fillSize: 0.0052, fillDim: Math.max(0.55, v.dim), white: 0 });
    if (!d.fill) s.size = v.size * 1.4;
    s.bgA = lerp(BG[A0.bg][0], BG[B0.bg][0], f); s.bgB = lerp(BG[A0.bg][1], BG[B0.bg][1], f); s.ctr = [0.5 + st.cam.ox * 0.5, 0.52];
    const step = pY;
    // step 0: looping reveal of the goal flow; opening reveal of the points
    if (step < 0.9) { const c = rm ? 1 : Math.min(1, Math.max(0, (now - 0.5) / 1.4)); s.reveal = rm ? 1 : clamp(now / 1.2, 0, 1); const cyc = ((now - 0.5) % 5.2) / 5.2, h = rm ? 1 : clamp(cyc * 1.55, 0, 1); s.head = lerp(h, v.head, clamp((step - 0.25) / 0.5, 0, 1)); s.headGlow = rm ? 0 : (1 - clamp(step / 0.5, 0, 1)) * (h < 1 ? 1 : 0); s.track *= c * (cyc > 0.86 && !rm ? (1 - cyc) / 0.14 : 1); }
    // step 1: queries appear on the photo
    if (step > 0.6 && step < 1.9) {
      s.reveal = clamp((step - 0.72) / 0.35, 0, 1); const on = clamp((step - 0.6) / 0.25, 0, 1) * clamp((1.5 - step) / 0.25, 0, 1); s.white = on; s.alpha = v.alpha * lerp(1, 0.5, on); s.size = v.size * lerp(1, 0.8, on); if (step < 1.5) { s.lift = 0; s.fill = 0; s.photo = Math.max(s.photo, on); s.photoGain = lerp(0.92, 0.72, on); }
      // sample queries: rings, and their forecast tracks drawn over the photo
      const cyc = rm ? 1 : clamp(((now % 4.2) / 4.2) * 1.5, 0, 1), P = (q, k) => pos(d.xh, q, k, d.K);
      [...samples, ...stat].forEach((q, j) => { const o = on * clamp((step - 0.72 - j * 0.012) / 0.12, 0, 1); if (o <= 0) return; ring(P(q, 0), 7, 0.95 * o, 1.5 * st.h / 900); if (j >= samples.length) return; const n = cyc * (d.K - 1); for (let k = 0; k < Math.ceil(n); k++) { const a3 = P(q, k), b3 = V.mix(a3, P(q, k + 1), Math.min(1, n - k)); const c0 = pl(k / (d.K - 1)), c1 = pl((k + 1) / (d.K - 1)); st.seg(a3, b3, [...c0, 0.95 * o], [...c1, 0.95 * o], 3 * st.h / 900); } });
    }
    if (step > 1.25 && step < 2.2) s.photo = v.photo * 1;
    // step 3: raw tracks grow while scrolling
    if (step > 2.3 && step < 3.4) { s.head = clamp((step - 2.42) / 0.72, 0, 1); s.headGlow = s.head < 1 ? 0.9 : 0; s.track = Math.max(v.track, s.head > 0 ? 0.95 : 0); }
    // step 5: affinity of the cup, with beams
    const bm = clamp(1 - Math.abs(step - 5) / 0.55, 0, 1);
    if (bm > 0) { s.sel = qCup; const pulse = rm ? 1 : 0.75 + 0.25 * Math.sin(now * 2.4); for (const p of top) { const q = pos(d.xh, p, 0, d.K), al = bm * bm * 0.34 * A[p] * pulse; st.seg(pc, q, [1, 0.86, 0.66, al], [1, 0.62, 0.4, al * 0.15], 0.8 * st.h / 900); } }
    // step 6: raw -> refined, driven by the scroll
    if (step > 5.3 && step < 6.6) { s.refine = ease((step - 5.8) / 0.42); s.headGlow = 0; }
    // step 7: the points follow the forecast, then the recorded frame
    if (step > 6.5) { const r = clamp((step - 6.62) / 0.62, 0, 1); s.move = ease(r) * (d.K - 1); s.tail = 0; const ph2 = clamp((step - 7.12) / 0.34, 0, 1); s.photo = ph2 * 0.96; s.photoMix = 1; s.track = v.track * (1 - 0.55 * ph2); s.alpha = v.alpha * (1 - 0.75 * ph2); }
    // the point under the cursor answers
    hq = -1; if (hx >= 0 && !drag.on && (step < 0.55 || (step > 1.85 && step < 4.6) || (step > 5.9 && step < 6.6)) && st.VP) {
      st.matrices(); const M = st.VP, W2 = cv.clientWidth, H2 = cv.clientHeight; let bd = 30 * 30;
      for (let q = 0; q < d.N; q++) { if (d.cls[q] === 0 && step < 1) continue; const x = d.x0[q * 3], y = d.x0[q * 3 + 1], zz = d.x0[q * 3 + 2], w = M[3] * x + M[7] * y + M[11] * zz + M[15]; if (w <= 0) continue; const px = ((M[0] * x + M[4] * y + M[8] * zz + M[12]) / w * 0.5 + 0.5) * W2 - hx, py = (0.5 - (M[1] * x + M[5] * y + M[9] * zz + M[13]) / w * 0.5) * H2 - hy, e = px * px + py * py; if (e < bd) { bd = e; hq = q; } }
    }
    if (hq >= 0) { const X = s.refine > 0.5 ? d.xh : d.xf; for (let k = 0; k < d.K - 1; k++) st.seg(pos(X, hq, k, d.K), pos(X, hq, k + 1, d.K), [1, 1, 1, 1], [1, 1, 1, 1], 3 * st.h / 900); s.sel = hq; const p0 = pos(X, hq, 0, d.K), mvd = V.len(V.sub(pos(X, hq, d.K - 1, d.K), p0)) * 100, q2 = st.project(p0); ask.hidden = false; ask.firstElementChild.textContent = mvd < 2 ? 'I will stay' : `I will move ${mvd.toFixed(0)} cm by the stage end`; ask.style.transform = `translate(${(q2[0] * cv.clientWidth + 20).toFixed(0)}px,${(q2[1] * cv.clientHeight - 62).toFixed(0)}px)`; } else ask.hidden = true;
    const want = step > 5.35 && step < 6.75 ? 1 : 0; if (want !== ampState) { ampState = want; } let chg = false; const tgt = want ? ampG : amp; for (let i = 0; i < ampT.length; i++) { const e = tgt[i] - ampT[i]; if (Math.abs(e) > 0.004) { ampT[i] += e * 0.12; chg = true; } } if (chg) st.setAmp(ampT);
    st.draw(t);
    // overlays
    const n = clamp(Math.round(step), 0, keys.length - 1);
    if (n !== cur) { cur = n; [...rail.children].forEach((e, i) => e.classList.toggle('on', n > 0 && i === steps.findLastIndex((x) => +x.dataset.step <= n) - 1)); sec.dataset.step = n; plStep(n); }
    const bo = narrow || !PT[n] || !map.clientWidth ? 0 : clamp(1.35 - Math.abs(step - n) * 2.6, 0, 1) * (n === 7 ? clamp((7.15 - step) / 0.15, 0, 1) : 1);
    bsv.style.opacity = bo; if (bo > 0.01) { const R0 = pin.getBoundingClientRect(), P0 = part[PLN[n][0]].part.getBoundingClientRect(), x0 = P0.left - R0.left, y0 = P0.top + P0.height / 2 - R0.top, X = s.refine > 0.5 ? d.xh : d.xf, kk = n === 7 ? d.K - 1 : 0; bl.forEach(([l, c], i) => { const q = PT[n][i], u = q === undefined ? null : st.project(pos(X, q, kk, d.K)), ok = u && u[0] > 0.02 && u[0] * cv.clientWidth < x0 - 10 && u[1] > 0.08 && u[1] < 0.97; l.style.opacity = c.style.opacity = ok ? 1 : 0; if (!ok) return; const x = u[0] * cv.clientWidth, y = u[1] * cv.clientHeight; l.setAttribute('x1', x0); l.setAttribute('y1', y0); l.setAttribute('x2', x); l.setAttribute('y2', y); c.setAttribute('cx', x); c.setAttribute('cy', y); }); }
    const lg = step > 2.55 && step < 3.6 ? 'time' : step > 4.5 && step < 5.5 ? 'aff' : step > 5.6 && step < 7.1 ? 'time' : '';
    legend.hidden = !lg; if (lg) { legend.className = 'legend ' + lg; la.textContent = lg === 'aff' ? 'apart' : 'now'; lb.textContent = lg === 'aff' ? 'together' : 'stage end'; lbar.className = lg; }
    const showHud = step > 5.65 && step < 6.6, hudHome = cap6 || pin; if (cap6 && hud.parentElement !== hudHome) hudHome.append(hud); hud.hidden = !showHud; if (showHud) { document.getElementById('hud-raw').textContent = e0.toFixed(1); document.getElementById('hud-ref').textContent = (e0 + (e1 - e0) * s.refine).toFixed(1); }
    prov.textContent = step > 7.1 ? 'Recorded photo at the stage end, from the demonstration.' : 'Real Franka FR3, held-out demonstration. All points and tracks come from the model.';
    const put = (el, p, o) => { const q = st.project(p); if (q[0] < 0.03 || q[0] > 0.97 || q[1] < 0.06 || q[1] > 0.96) o = 0; el.style.opacity = o; if (o > 0.01) el.style.transform = `translate(${(q[0] * cv.clientWidth).toFixed(1)}px,${(q[1] * cv.clientHeight).toFixed(1)}px)`; };
    put(tCup, pc, bm);
    if (bm > 0.01 && grp.length) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < grp.length; i += 2) { const q = st.project(pos(d.xh, grp[i], 0, d.K)); x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } const W = cv.clientWidth, H = cv.clientHeight, m = 16; cupRing.style.opacity = bm; cupRing.style.width = `${((x1 - x0) * W + 2 * m).toFixed(1)}px`; cupRing.style.height = `${((y1 - y0) * H + 2 * m).toFixed(1)}px`; cupRing.style.transform = `translate(${(x0 * W - m).toFixed(1)}px,${(y0 * H - m).toFixed(1)}px)`; } else cupRing.style.opacity = 0;
    if (qGrip >= 0) put(tGrip, pos(d.xh, qGrip, 0, d.K), bm); if (qTab >= 0) put(tTab, pos(d.xh, qTab, 0, d.K), bm);
  });
}

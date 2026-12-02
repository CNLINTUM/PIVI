import { Stage, V, Orbit, sph, toSph } from './stage.js';
import { loadPack } from './pack.js';
import { lerp, ease, clamp, reduced, loop, to4 } from './scene.js';
const $ = (id) => document.getElementById(id);

const NAME = { spatial: 'Spatial', object: 'Object', goal: 'Goal', long3: 'Long, drawer', long0: 'Long, basket', push: 'PushCube', pick: 'PickCube', stack: 'StackCube' };
export async function loops() {
  const list = await (await fetch('data/episodes.json')).json(), tabs = $('ep-tabs'), pane = $('loop-pane'), st = new Stage($('loop-gl'), { maxDpr: 1.75 }), s = st.s, inset = $('loop-inset'), ic = inset.getContext('2d');
  Object.assign(s, { bgA: [0.15, 0.152, 0.178], bgB: [0.055, 0.056, 0.072], glow: 0.45, bloom: 0.6, size: 0.0062, width: 1.5, grid: 0, dim: 1 });
  let ep = null, i = 0, playing = false, acc = 0, view = null, frames = [], token = 0, fade = 1;
  list.forEach((e, n) => { const b = document.createElement('button'); b.type = 'button'; b.role = 'tab'; b.dataset.k = e.key; b.setAttribute('aria-selected', n === 0); b.innerHTML = `<img src="data/ep_${e.key}.jpg" alt="" loading="lazy" width="256" height="256"><span>${NAME[e.key] || e.suite}</span>`; b.title = e.language; b.onclick = () => pick(e.key); tabs.append(b); });
  const orbit = new Orbit(pane, () => view, { min: 0.35, max: 2.6, minEl: 0.02 });
  async function pick(k) {
    [...tabs.children].forEach((b) => b.setAttribute('aria-selected', b.dataset.k === k)); const my = ++token; setPlay(false); $('loop-tag').textContent = 'loading';
    const p = await loadPack(`data/ep_${k}.bin`); if (my !== token) return; const m = p.meta;
    const co = [0], to = [0]; m.cnt.forEach((c) => co.push(co.at(-1) + c)); m.tc.forEach((c) => to.push(to.at(-1) + c));
    ep = { p, m, co, to, K: m.rel.length, grip: Float32Array.from(p.grip, (v) => v * 1e-4) }; frames.forEach((f) => f.then((b) => b.close(), () => {})); frames = []; i = 0;
    $('loop-tag').textContent = `${m.suite}, DP w/ PIVI`; $('loop-lang').textContent = m.language;
    $('loop-t').max = m.steps.length - 1 + (m.final ? 1 : 0);
    $('tl-marks').innerHTML = m.events.map(([t, n]) => `<i style="left:${(t / 4 / ($('loop-t').max || 1) * 100).toFixed(2)}%"><b>${n}</b></i>`).join('');
    // view from the side of the camera, looking at the middle of the gripper path
    const G = ep.grip, n = G.length / 3, c = [0, 0, 0]; for (let t = 0; t < n; t++) for (let a = 0; a < 3; a++) c[a] += G[t * 3 + a] / n; c[2] -= 0.06;
    const eye = m.Twc.slice(9), sp = toSph(eye, c); view = { pivot: c, az: sp.az + 0.55, el: clamp(sp.el, 0.3, 0.62), dist: clamp(sp.dist * 1.1, 0.95, 1.5) };
    show(0); preload(my);
    if (!reduced.matches) setPlay(true);
  }
  async function frame(n) { if (!frames[n]) { const o = ep.m.img_off; frames[n] = createImageBitmap(new Blob([ep.p.img.slice(o[n], o[n + 1])], { type: 'image/webp' })); } return frames[n]; }
  async function preload(my) { const n = ep.m.img_off.length - 1; for (let k = 0; k < n; k++) { if (my !== token) return; await frame(k); } }
  function show(n) {
    i = n; const { p, m, co, to, K } = ep, D = m.steps.length, k = Math.min(n, D - 1), a = co[k], b = co[k + 1], N = b - a, pos = new Float32Array(N * 3);
    for (let j = 0; j < N * 3; j++) pos[j] = p.x0[a * 3 + j] * 1e-4;
    st.setCloud({ n: N, pos, rgb: p.rgb.slice(a * 3, b * 3) });
    const ta = to[k], M = to[k + 1] - ta, g = new Float32Array(M * K * 3); for (let j = 0; j < g.length; j++) g[j] = p.g[ta * K * 3 + j] * 1e-4;
    const g4 = to4(g, M * K); if (M) st.setTracks({ N: M, K, raw: g4, ref: g4, rows: Uint16Array.from({ length: M }, (_, j) => j), rel: m.rel }); else st.freeTracks();
    fade = 0; $('loop-t').value = n; const t = k < n ? m.T : m.steps[k];
    $('tl-read').textContent = n >= D ? 'task completed' : `decision ${k + 1} of ${D}, ${(t / 20).toFixed(1)} s`;
    const me = ep; frame(n).then((bmp) => { if (i === n && ep === me) { ic.drawImage(bmp, 0, 0, 384, 384); } });
  }
  function setPlay(v) { playing = v; $('loop-play').textContent = v ? '❚❚' : '▶'; $('loop-play').setAttribute('aria-label', v ? 'Pause' : 'Play'); }
  $('loop-play').addEventListener('click', () => { if (!playing && i >= +$('loop-t').max) show(0); setPlay(!playing); });
  $('loop-t').addEventListener('input', (e) => { setPlay(false); show(+e.target.value); });
  await pick('long3');
  loop(pane, (t, dt) => {
    if (!ep) return; const D = +$('loop-t').max;
    if (playing) { acc += dt; if (acc > 0.3) { acc = 0; if (i < D) show(i + 1); else setPlay(false); } }
    fade = Math.min(1, fade + dt * 6); const done = i >= ep.m.steps.length, idle = performance.now() - orbit.user > 3500 && !reduced.matches ? Math.sin(t * 0.22) * 0.16 : 0;
    const c = { ...view, az: view.az + idle, dist: view.dist * (innerWidth > 820 ? 1 : 1.45) }; st.cam.eye = sph(c); st.cam.target = c.pivot; st.cam.up = [0, 0, 1]; st.cam.tan = 0.44; st.cam.ox = innerWidth > 820 ? -0.12 : 0; st.cam.oy = innerWidth > 820 ? 0 : 0.12;
    Object.assign(s, { alpha: 0.9, track: done ? 0.08 : 0.55 + 0.4 * fade, head: done ? 1 : 0.25 + 0.75 * fade, headGlow: playing ? 0.4 * (1 - fade) : 0 });
    const G = ep.grip, T = Math.min(G.length / 3 - 1, done ? ep.m.T : ep.m.steps[i]); for (let k = 0; k < T; k++) { const w = [1, 1, 1, 0.28 + 0.6 * (k / T)]; st.seg([G[k * 3], G[k * 3 + 1], G[k * 3 + 2]], [G[k * 3 + 3], G[k * 3 + 4], G[k * 3 + 5]], w, w, 1.5 * st.h / 700); }
    st.draw(t);
  });
}

// All numbers: the paper's tables (LIBERO, ManiSkill3, real robot) and Section 4 (timings).
const $ = (s, r = document) => r.querySelector(s);
const LIB = [ // name, params (B), average, group
  ['DP w/ PIVI', 0.39, 96.1, 'ours'], ['DiT w/ PIVI', 0.40, 93.2, 'ours'], ['DP w/ RoboFlow4D', 0.91, 85.1, 'rf'], ['DiT w/ RoboFlow4D', 1.12, 87.7, 'rf'], ['DP', 0.12, 78.9, 'base'], ['DiT', 0.33, 83.7, 'base'],
  ['Octo', 0.20, 75.1, 'vla'], ['π₀', 3.3, 94.2, 'vla'], ['SpatialVLA', 4.03, 78.1, 'vla'], ['4D-VLA', 4.15, 88.6, 'vla'], ['CoT-VLA', 7.0, 81.1, 'vla'], ['UniVLA', 7.0, 95.2, 'vla'], ['ThinkAct', 7.4, 84.4, 'vla'], ['OpenVLA', 7.54, 76.5, 'vla'], ['TraceVLA', 7.54, 74.8, 'vla'], ['CogACT', 7.6, 77.3, 'vla']];
const TIP = $('#tip');
function tip(e, h) { TIP.innerHTML = h; TIP.hidden = false; const w = TIP.offsetWidth, x = Math.min(innerWidth - w - 12, Math.max(12, e.clientX - w / 2)); TIP.style.transform = `translate(${x}px,${Math.max(8, e.clientY - TIP.offsetHeight - 14)}px)`; }
const untip = () => { TIP.hidden = true; };
function bindTips(root) { root.querySelectorAll('[data-tip]').forEach((el) => { el.addEventListener('pointermove', (e) => tip(e, el.dataset.tip)); el.addEventListener('pointerleave', untip); el.addEventListener('focus', () => { const r = el.getBoundingClientRect(); tip({ clientX: r.left + r.width / 2, clientY: r.top }, el.dataset.tip); }); el.addEventListener('blur', untip); }); }

function pareto() {
  const el = $('#c-pareto .plot'); el.innerHTML = ''; const small = el.clientWidth < 560, free = el.clientHeight - 48, W = small ? 420 : 1240, H = small ? 420 : free > 160 ? Math.round(Math.min(640, Math.max(270, 1240 * free / el.clientWidth))) : 500, L = 46, R = small ? 16 : 26, T = 22, B = 50;
  const lx = (v) => L + (W - L - R) * (Math.log10(v) - Math.log10(0.09)) / (Math.log10(12) - Math.log10(0.09)), Y = (v) => T + (H - T - B) * (1 - (v - 72) / 28);
  let o = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="LIBERO average success against parameters on a log scale. DP with PIVI reaches 96.1 percent with 0.39 billion parameters.">`;
  for (const y of [75, 80, 85, 90, 95, 100]) o += `<line x1="${L}" x2="${W - R}" y1="${Y(y)}" y2="${Y(y)}" class="gr"/><text x="${L - 8}" y="${Y(y) + 4}" class="ax" text-anchor="end">${y}</text>`;
  for (const x of [0.1, 0.3, 1, 3, 10]) o += `<text x="${lx(x)}" y="${H - 24}" class="ax" text-anchor="middle">${x}</text>`;
  o += `<text x="${(L + W - R) / 2}" y="${H - 4}" class="ax" text-anchor="middle">parameters (billions)</text>`;
  const s = [...LIB].sort((a, b) => a[1] - b[1] || b[2] - a[2]); let best = -1; const fr = []; for (const r of s) if (r[2] > best) { best = r[2]; fr.push(r); }
  let d = `M${lx(fr[0][1])} ${Y(fr[0][2])}`; for (let i = 1; i < fr.length; i++) d += `H${lx(fr[i][1])}V${Y(fr[i][2])}`;
  o += `<path d="${d}" class="front"/>`;
  const lab = small ? { 'DP w/ PIVI': [0, -16, 'middle'], 'DiT w/ RoboFlow4D': [10, 4, 'start'], 'π₀': [-9, 16, 'end'], UniVLA: [-10, 5, 'end'] } : { 'DP w/ PIVI': [-14, -10, 'end'], 'DiT w/ PIVI': [16, 5, 'start'], 'DP w/ RoboFlow4D': [11, 4, 'start'], 'DiT w/ RoboFlow4D': [11, 4, 'start'], DP: [0, -13, 'middle'], DiT: [-11, 4, 'end'], Octo: [11, 4, 'start'], 'π₀': [-11, 4, 'end'], UniVLA: [-11, 12, 'end'], '4D-VLA': [11, 4, 'start'], ThinkAct: [11, 4, 'start'], 'CoT-VLA': [-11, 4, 'end'], SpatialVLA: [-11, 4, 'end'], CogACT: [11, 6, 'start'], OpenVLA: [-11, 2, 'end'], TraceVLA: [11, 6, 'start'] };
  for (const [n, p, v, g] of LIB) {
    const x = lx(p), y = Y(v), t = `<b>${n}</b><br>${v.toFixed(1)} % with ${p} B`;
    o += `<g class="pt ${g}" tabindex="0" data-tip="${t}"><circle cx="${x}" cy="${y}" r="16" fill="transparent"/>${g === 'ours' ? `<path d="${star(x, y, 11)}"/>` : g === 'rf' ? `<rect x="${x - 5.5}" y="${y - 5.5}" width="11" height="11" rx="2"/>` : `<circle cx="${x}" cy="${y}" r="5.5"/>`}</g>`;
    const l = lab[n]; if (l) o += `<text x="${x + l[0]}" y="${y + l[1]}" class="lb ${g === 'ours' ? 'on' : ''}" text-anchor="${l[2]}">${n}${g === 'ours' ? ` ${v.toFixed(1)}` : ''}</text>`;
  }
  el.innerHTML = o + '</svg>' + legend([['ours', 'w/ PIVI'], ['rf', 'w/ RoboFlow4D'], ['base', 'base policy'], ['vla', 'other published policies']]); bindTips(el);
}
const star = (x, y, r) => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.42 : r; return `${i ? 'L' : 'M'}${(x + q * Math.cos(a)).toFixed(1)} ${(y + q * Math.sin(a)).toFixed(1)}`; }).join('') + 'Z';
const legend = (l) => `<ul class="key">${l.map(([c, n]) => `<li class="${c}"><i></i>${n}</li>`).join('')}</ul>`;

function race() {
  const el = $('#c-race .plot'), N = Math.floor(509 / 25.6);
  el.innerHTML = `<div class="race"><div class="rl"><p><b>PIVI</b><span id="r-us-v">0</span></p><div class="cells">${Array.from({ length: N }, () => '<i></i>').join('')}</div></div><div class="rl"><p><b>RoboFlow4D</b><span id="r-rf-v">0</span></p><div class="tr"><i class="fill" id="r-rf"></i></div></div><div class="race-ui"><button type="button" class="mini" id="r-go">True speed</button><button type="button" class="mini" id="r-slow">8× slower</button></div><p class="race-n">PIVI: 26 ms for 366 points. RoboFlow4D: 509 ms for 100 points. Same RTX 5090.</p></div>`;
  const cells = [...el.querySelectorAll('.cells i')], rf = $('#r-rf'), rv = $('#r-rf-v'), uv = $('#r-us-v'); let raf = 0;
  const run = (k) => { cancelAnimationFrame(raf); const t0 = performance.now(); const tick = (t) => { const ms = Math.min(509, Math.max(0, (t - t0) / k)), n = Math.min(N, Math.floor(ms / 25.6)); rf.style.transform = `scaleX(${ms / 509})`; cells.forEach((c, i) => c.classList.toggle('on', i < n)); rv.textContent = ms >= 509 ? 1 : 0; uv.textContent = n; if (ms < 509) raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); };
  $('#r-go').onclick = () => run(1); $('#r-slow').onclick = () => run(8);
  new IntersectionObserver((es, io) => es.forEach((e) => { if (e.isIntersecting) { io.disconnect(); run(matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.001 : 8); } }), { threshold: 0.5 }).observe(el);
}

function tables() {
  const t = (cap, head, rows) => `<div class="tb"><table><caption>${cap}</caption><thead><tr>${head.map((h, i) => `<th${i ? ' class="n"' : ''} scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr class="${/PIVI/.test(r[0]) ? 'us' : ''}">${r.map((c, i) => (i ? `<td class="n">${c}</td>` : `<th scope="row">${c}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
  $('#tbls').innerHTML = t('LIBERO success (%)', ['Method', 'Spatial', 'Object', 'Goal', 'Long', 'Average', 'Params (B)'], [
    ['Octo', 78.9, 85.7, 84.6, 51.1, 75.1, '~0.20'], ['π₀', 96.8, 98.8, 95.8, 85.2, 94.2, 3.3], ['SpatialVLA', 88.2, 89.9, 78.6, 55.5, 78.1, 4.03], ['4D-VLA', 88.9, 95.2, 90.9, 79.1, 88.6, '~4.15'], ['CoT-VLA', 87.5, 91.6, 87.6, '69.0', 81.1, '7.0'], ['UniVLA', 96.5, 96.8, 95.6, '92.0', 95.2, '~7'], ['ThinkAct', 88.3, 91.4, 87.1, 70.9, 84.4, 7.4], ['OpenVLA', 84.7, 88.4, 79.2, 53.7, 76.5, 7.54], ['TraceVLA', 84.6, 85.2, 75.1, 54.1, 74.8, 7.54], ['CogACT', 87.5, 90.2, 78.4, 53.2, 77.3, 7.6], ['OpenVLA-OFT', 97.6, 98.4, 97.9, 94.5, 97.1, 7.7],
    ['DP', 81.6, 91.5, 78.4, '64.0', 78.9, 0.12], ['DP w/ RoboFlow4D', 89.8, 93.2, 85.2, '72.0', 85.1, 0.91], ['DP w/ PIVI', 96.6, 98.8, 97.8, '91.0', 96.1, 0.39], ['DiT', 84.2, 96.3, 85.4, 68.8, 83.7, 0.33], ['DiT w/ RoboFlow4D', 90.2, '97.0', 88.4, 75.2, 87.7, 1.12], ['DiT w/ PIVI', 94.8, 98.6, 94.2, '85.0', 93.2, '0.40']])
    + t('ManiSkill3 success (%), 100 demonstrations per task († 1000 demonstrations, as reported by PhysGen)', ['Method', 'Push', 'Pick', 'Stack', 'Average', 'Params (B)'], [['BC', '26.0', '1.0', '0.0', '9.0', '~0.001'], ['ACT', '30.0', '2.0', '1.0', '11.0', '~0.02'], ['RDT†', '100.0', '77.0', '74.0', 83.7, 1.2], ['π₀†', '100.0', '60.0', '48.0', 69.3, 3.3], ['OpenVLA', '10.0', '0.0', '2.0', '4.0', 7.54], ['DP', '31.0', '3.0', '3.0', 12.3, 0.12], ['DP w/ RoboFlow4D', '41.0', '13.0', '12.0', '22.0', 0.91], ['DP w/ PIVI', '100.0', '97.0', 45.2, 80.7, 0.39], ['DiT', '32.0', '4.0', '2.0', 12.7, 0.33], ['DiT w/ RoboFlow4D', '45.0', '14.0', '12.0', 23.7, 1.12], ['DiT w/ PIVI', '99.0', '97.0', 65.6, 87.2, '0.40']])
    + t('RoboDojo, two arms, success (%), mean over three sampling seeds', ['Method', 'Make kong', 'Match and pick', 'Stack blocks', 'Classify objects', 'Average', 'Params (B)'], [['ACT', 7.3, 4.7, '0.0', '0.0', '3.0', '~0.08'], ['SmolVLA', '2.0', '10.0', '0.0', '0.0', '3.0', 0.45], ['π₀', 9.3, '6.0', 1.3, '0.0', 4.2, 3.3], ['π<sub>0.5</sub>', 26.7, '14.0', 13.3, 12.7, 16.7, '~3.4'], ['DP w/ PIVI', 25.3, 5.3, '0.0', '0.0', 7.7, 0.39], ['DiT w/ PIVI', 48.7, 12.7, '0.0', '0.0', 15.3, '0.40']])
    + t('Real Franka FR3, success (%), ten trials per task', ['Method', 'Pick and place', 'Cup insertion', 'Cup into drawer', 'Close drawer', 'Average'], [['DP', 0, 10, 20, 60, 22.5], ['DP w/ RoboFlow4D', 10, 0, 0, 30, '10.0'], ['DP w/ PIVI', 30, 30, 50, 90, '50.0'], ['DiT', 0, 10, 10, 30, 12.5], ['DiT w/ RoboFlow4D', 0, 0, 0, 70, 17.5], ['DiT w/ PIVI', 10, 10, 60, 100, '45.0']]);
}

const BOARDS = [
  { name: 'LIBERO', sub: 'one arm, four suites', max: 100, tabs: ['Average', 'Spatial', 'Object', 'Goal', 'Long'], rows: [['DP w/ PIVI', 0.39, 'ours', [96.1, 96.6, 98.8, 97.8, 91.0]], ['UniVLA', 7, 'vla', [95.2, 96.5, 96.8, 95.6, 92.0]], ['π₀', 3.3, 'vla', [94.2, 96.8, 98.8, 95.8, 85.2]], ['DiT w/ PIVI', 0.4, 'ours', [93.2, 94.8, 98.6, 94.2, 85.0]], ['PhysGen', 0.73, 'vla', [90.8, 91.0, 99.6, 93.8, 78.8]], ['4D-VLA', 4.15, 'vla', [88.6, 88.9, 95.2, 90.9, 79.1]], ['DiT w/ RoboFlow4D', 1.12, 'rf', [87.7, 90.2, 97.0, 88.4, 75.2]], ['DP w/ RoboFlow4D', 0.91, 'rf', [85.1, 89.8, 93.2, 85.2, 72.0]], ['DiT', 0.33, 'base', [83.7, 84.2, 96.3, 85.4, 68.8]], ['DP', 0.12, 'base', [78.9, 81.6, 91.5, 78.4, 64.0]]] },
  { name: 'ManiSkill3', sub: 'one arm, cubes', max: 100, tabs: ['Average', 'Push', 'Pick', 'Stack'], rows: [['DiT w/ PIVI', 0.4, 'ours', [87.2, 99.0, 97.0, 65.6]], ['RDT†', 1.2, 'vla', [83.7, 100, 77.0, 74.0]], ['DP w/ PIVI', 0.39, 'ours', [80.7, 100, 97.0, 45.2]], ['π₀†', 3.3, 'vla', [69.3, 100, 60.0, 48.0]], ['DiT w/ RoboFlow4D', 1.12, 'rf', [23.7, 45.0, 14.0, 12.0]], ['DP w/ RoboFlow4D', 0.91, 'rf', [22.0, 41.0, 13.0, 12.0]], ['DiT', 0.33, 'base', [12.7, 32.0, 4.0, 2.0]], ['DP', 0.12, 'base', [12.3, 31.0, 3.0, 3.0]], ['ACT', 0.02, 'vla', [11.0, 30.0, 2.0, 1.0]], ['OpenVLA', 7.54, 'vla', [4.0, 10.0, 0, 2.0]]] },
  { name: 'RoboDojo', sub: 'two arms', max: 60, tabs: ['Make kong', 'Match and pick'], rows: [['DiT w/ PIVI', 0.4, 'ours', [48.7, 12.7]], ['π<sub>0.5</sub>', 3.4, 'vla', [26.7, 14.0]], ['DP w/ PIVI', 0.39, 'ours', [25.3, 5.3]], ['π₀', 3.3, 'vla', [9.3, 6.0]], ['ACT', 0.08, 'vla', [7.3, 4.7]], ['SmolVLA', 0.45, 'vla', [2.0, 10.0]]] }];
function score() {
  const el = $('#boards');
  BOARDS.forEach((B, b) => {
    const d = document.createElement('div'); d.className = 'board';
    d.innerHTML = `<h3>${B.name}<span>${B.sub}</span></h3><fieldset class="seg"><legend class="vh">${B.name}</legend>${B.tabs.map((t, i) => `<label><input type="radio" name="sc${b}" value="${i}"${i ? '' : ' checked'}><span>${t}</span></label>`).join('')}</fieldset><ol class="sc-rows" style="--n:${Math.max(...BOARDS.map((x) => x.rows.length))};--m:${B.rows.length}">${B.rows.map(([n, p, g]) => `<li class="${g}"><span class="sc-n">${n} <small>${p === 0.4 ? '0.40' : p}</small></span><i><u></u></i><b></b></li>`).join('')}</ol>`;
    el.append(d); const li = [...d.querySelectorAll('li')];
    const go = (k) => { const ord = B.rows.map((r, i) => [r[3][k], r[2] === 'ours' ? 0 : 1, i]).sort((x, y) => y[0] - x[0] || x[1] - y[1]); ord.forEach(([v, , i], q) => { li[i].style.setProperty('--q', q); li[i].querySelector('u').style.transform = `scaleX(${v / B.max})`; li[i].querySelector('b').textContent = v.toFixed(1); }); };
    d.querySelectorAll('input').forEach((i) => i.addEventListener('change', () => go(+i.value))); go(0);
  });
}

const RB = { DP: [['Close drawer', 'close_drawer', 6, 3, 9], ['Cup into drawer', 'drawer', 2, 0, 5], ['Pick and place', 'pick_place', 0, 1, 3], ['Cup insertion', 'cup_insertion', 1, 0, 3]], DiT: [['Close drawer', 'close_drawer', 3, 7, 10], ['Cup into drawer', 'drawer', 1, 0, 6], ['Pick and place', 'pick_place', 0, 0, 1], ['Cup insertion', 'cup_insertion', 1, 0, 1]] };
export function real() {
  const el = $('#real-cards');
  const draw = (k) => {
    el.innerHTML = RB[k].map(([n, f, b, r, u]) => `<article class="card"><img src="data/fr3_${f}_now.webp" alt="" loading="lazy" width="848" height="480"><h3>${n}</h3><p class="big"><b>${u}</b><span>of 10</span></p><ul>${[['PIVI', u, 'ours'], ['RoboFlow4D', r, 'rf'], [k, b, 'base']].map(([m, v, c]) => `<li class="${c}"><span>${m}</span><i>${Array.from({ length: 10 }, (_, j) => `<em${j < v ? ' class="on"' : ''}></em>`).join('')}</i><b>${v}</b></li>`).join('')}</ul></article>`).join('');
    $('#real-x').textContent = k === 'DP' ? '20 successes instead of 9' : '18 successes instead of 5';
    const t = k === 'DP' ? ['20', '9', '4', '107', '767'] : ['18', '5', '7', '123', '1144'];
    $('#real-sum').innerHTML = `Of 40 trials, ${k} alone succeeds in ${t[1]}, with RoboFlow4D in ${t[2]}, <b>with PIVI in ${t[0]}</b>. Each decision takes about <b>${t[3]} ms</b> instead of ${t[4]} ms with RoboFlow4D.`;
  };
  document.querySelectorAll('input[name=rb]').forEach((i) => i.addEventListener('change', () => { if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(() => draw(i.value)); else draw(i.value); })); draw('DP');
}

export function results() {
  pareto(); race(); score(); tables(); let w = innerWidth, h = innerHeight; addEventListener('resize', () => { if (Math.abs(innerWidth - w) > 60 || (innerWidth > 1000 && Math.abs(innerHeight - h) > 40)) { w = innerWidth; h = innerHeight; pareto(); } });
}

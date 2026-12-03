import { story } from './story.js?v=16';
import { onVisible } from './scene.js';
import { real, results } from './results.js?v=4';
import { queries } from './queries.js';
const fail = (id, e) => { console.warn(id, e); document.getElementById(id)?.classList.add('failed'); };
const gl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
if (!gl) document.documentElement.classList.add('no-gl');
else story().catch((e) => fail('story', e));
// light sections are filled at once, so that the page height is final; the 3D ones start when they come near
real(); results(); queries().catch((e) => fail('queries', e));
const lazy = (id, mod, fn) => { const el = document.getElementById(id); let done = false; onVisible(el, (v) => { if (!v || done) return; done = true; import(mod).then((m) => m[fn]()).catch((e) => fail(id, e)); }, '700px'); };
if (gl) { lazy('try', './explore.js?v=11', 'explore'); lazy('repair', './repair.js?v=13', 'repair'); lazy('loop', './loops.js', 'loops'); lazy('coherence', './coherence.js?v=3', 'coherence'); }
lazy('reality', './wipe.js?v=16', 'wipe');
const nav = document.getElementById('nav'), st = document.getElementById('story'); const upd = () => nav.classList.toggle('solid', st.getBoundingClientRect().bottom < innerHeight); addEventListener('scroll', upd, { passive: true }); upd();
const links = [...nav.querySelectorAll('nav a')]; links.forEach((a) => { const t = document.querySelector(a.getAttribute('href')); if (t) new IntersectionObserver((es) => es.forEach((e) => a.classList.toggle('on', e.isIntersecting)), { rootMargin: '-45% 0px -50% 0px' }).observe(t); });
document.getElementById('bib-copy').addEventListener('click', async (e) => { const t = document.getElementById('bib').textContent; try { await navigator.clipboard.writeText(t); e.target.textContent = 'Copied'; } catch { getSelection().selectAllChildren(document.getElementById('bib')); e.target.textContent = 'Selected'; } setTimeout(() => { e.target.textContent = 'Copy'; }, 1600); });

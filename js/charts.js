// Grafik SVG sederhana tanpa library.
import { fmt } from './standards.js';
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (parent) parent.appendChild(e); return e; };
const dShort = (d) => new Date(d + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });

export function lineChart(host, pts, { unit = '', target = null, sick = [], height = 220 } = {}) {
  host.innerHTML = '';
  if (pts.length === 0) { host.innerHTML = '<p class="empty">Belum ada data di periode ini.</p>'; return; }
  const W = Math.max(300, host.clientWidth || 340), H = height, pl = 44, pr = 12, pt = 14, pb = 28;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', height: H, role: 'img', 'aria-label': 'Grafik' }, host);
  const t0 = new Date(pts[0].date).getTime(), t1 = new Date(pts[pts.length - 1].date).getTime();
  const span = Math.max(t1 - t0, 864e5);
  let lo = Math.min(...pts.map((p) => p.v)), hi = Math.max(...pts.map((p) => p.v));
  if (target !== null) { lo = Math.min(lo, target); hi = Math.max(hi, target); }
  const pad = (hi - lo) * 0.12 || Math.abs(hi) * 0.05 || 1; lo -= pad; hi += pad;
  const x = (d) => pl + ((new Date(d).getTime() - t0) / span) * (W - pl - pr) * (pts.length === 1 ? 0 : 1) + (pts.length === 1 ? (W - pl - pr) / 2 : 0);
  const y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  // pita masa sakit
  for (const s of sick) {
    const a = Math.max(x(s.from), pl), b = Math.min(x(s.to), W - pr);
    if (b > a) el('rect', { x: a, y: pt, width: Math.max(2, b - a), height: H - pt - pb, class: 'c-sick' }, svg);
  }
  // grid
  for (let i = 0; i <= 4; i++) {
    const v = lo + ((hi - lo) * i) / 4, yy = y(v);
    el('line', { x1: pl, x2: W - pr, y1: yy, y2: yy, class: 'c-grid' }, svg);
    const t = el('text', { x: pl - 6, y: yy + 4, class: 'c-axis', 'text-anchor': 'end' }, svg); t.textContent = fmt(v, Math.abs(hi - lo) < 3 ? 2 : 1);
  }
  const ticks = Math.min(4, pts.length);
  for (let i = 0; i < ticks; i++) {
    const p = pts[Math.round((i * (pts.length - 1)) / Math.max(1, ticks - 1))];
    const t = el('text', { x: x(p.date), y: H - 8, class: 'c-axis', 'text-anchor': i === 0 ? 'start' : i === ticks - 1 ? 'end' : 'middle' }, svg); t.textContent = dShort(p.date);
  }
  if (target !== null) {
    el('line', { x1: pl, x2: W - pr, y1: y(target), y2: y(target), class: 'c-target' }, svg);
    const t = el('text', { x: W - pr, y: y(target) - 5, class: 'c-axis', 'text-anchor': 'end' }, svg); t.textContent = 'Target ' + fmt(target);
  }
  el('path', { d: pts.map((p, i) => (i ? 'L' : 'M') + x(p.date).toFixed(1) + ',' + y(p.v).toFixed(1)).join(' '), class: 'c-line' }, svg);
  if (pts.length <= 60) pts.forEach((p) => el('circle', { cx: x(p.date), cy: y(p.v), r: 4, class: 'c-dot' }, svg));
  // hover
  const cross = el('line', { y1: pt, y2: H - pb, class: 'c-cross', visibility: 'hidden' }, svg);
  const hot = el('circle', { r: 6, class: 'c-hot', visibility: 'hidden' }, svg);
  const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; host.style.position = 'relative'; host.appendChild(tip);
  const hit = el('rect', { x: pl, y: 0, width: W - pl - pr, height: H, fill: 'transparent' }, svg);
  const show = (evt) => {
    const r = svg.getBoundingClientRect(); const mx = ((evt.clientX - r.left) / r.width) * W;
    let best = pts[0]; for (const p of pts) if (Math.abs(x(p.date) - mx) < Math.abs(x(best.date) - mx)) best = p;
    const bx = x(best.date), by = y(best.v);
    cross.setAttribute('x1', bx); cross.setAttribute('x2', bx); cross.setAttribute('visibility', 'visible');
    hot.setAttribute('cx', bx); hot.setAttribute('cy', by); hot.setAttribute('visibility', 'visible');
    tip.hidden = false; tip.textContent = `${dShort(best.date)} · ${fmt(best.v, 2)} ${unit}`;
    const px = (bx / W) * r.width; tip.style.left = Math.min(Math.max(px - 60, 0), r.width - 130) + 'px'; tip.style.top = Math.max((by / H) * r.height - 44, 0) + 'px';
  };
  hit.addEventListener('pointermove', show); hit.addEventListener('pointerdown', show);
  hit.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); hot.setAttribute('visibility', 'hidden'); tip.hidden = true; });
}

// Batang kiri-kanan (selisih menyebar dari tengah)
export function lrBars(host, rows) {
  host.innerHTML = '';
  if (!rows.length) { host.innerHTML = '<p class="empty">Belum ada ukuran kiri-kanan.</p>'; return; }
  const max = Math.max(...rows.map((r) => Math.abs(r.l - r.r)), 0.5);
  for (const r of rows) {
    const d = r.r - r.l; const w = (Math.abs(d) / max) * 50;
    const div = document.createElement('div'); div.className = 'lr-row';
    div.innerHTML = `<span class="lr-name"></span><span class="lr-track"><span class="lr-mid"></span><span class="lr-bar ${d >= 0 ? 'r' : 'l'}" style="width:${w}%;${d >= 0 ? 'left:50%' : 'right:50%'}"></span></span><span class="lr-val mono"></span>`;
    div.querySelector('.lr-name').textContent = r.name;
    div.querySelector('.lr-val').textContent = (d === 0 ? 'sama' : (d > 0 ? 'Ka +' : 'Ki +') + fmt(Math.abs(d)));
    div.title = `Kiri ${fmt(r.l)} · Kanan ${fmt(r.r)} cm`;
    host.appendChild(div);
  }
}

export function sparkline(pts, w = 220, h = 44) {
  if (pts.length < 2) return '';
  const lo = Math.min(...pts.map((p) => p.v)), hi = Math.max(...pts.map((p) => p.v)); const sp = hi - lo || 1;
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${((i / (pts.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 4 - ((p.v - lo) / sp) * (h - 8)).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="#1F7A52" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

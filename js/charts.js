// Graphiques SVG faits main, redessinés à la largeur réelle de leur conteneur.
import { esc, monthName, shortDate, fmtPace, addDays, ymd, mondayOf } from './util.js';

const observers = new Map();

// Branche une fonction de dessin sur un <svg> : redessine à chaque changement de taille.
export function mount(svg, draw) {
  const prev = observers.get(svg);
  if (prev) prev.disconnect();
  const render = () => {
    const w = svg.clientWidth, h = svg.clientHeight;
    if (!w || !h) return;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.innerHTML = draw(w, h);
  };
  const ro = new ResizeObserver(render);
  ro.observe(svg);
  observers.set(svg, ro);
  render();
}

const scale = (d0, d1, r0, r1) => v => r0 + ((v - d0) / (d1 - d0 || 1)) * (r1 - r0);
function niceTicks(min, max, count = 4) {
  const span = max - min || 1, step0 = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= step0) || mag * 10;
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}
const path = pts => pts.filter(p => p).map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');

// Forme / fatigue / fraîcheur
export function fitnessChart(svg, rows) {
  mount(svg, (w, h) => {
    if (!rows.length) return `<text x="10" y="24">Pas encore de données de forme.</text>`;
    const m = { l: 34, r: 10, t: 12, b: 24 };
    const tsb = rows.map(r => r.ctl - r.atl);
    const lo = Math.min(0, ...tsb), hi = Math.max(...rows.map(r => Math.max(r.ctl, r.atl)));
    const x = scale(0, rows.length - 1, m.l, w - m.r), y = scale(lo - 2, hi + 4, h - m.b, m.t);
    let s = niceTicks(lo, hi, 4).map(v => `<line class="grid" x1="${m.l}" x2="${w - m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');
    s += `<line x1="${m.l}" x2="${w - m.r}" y1="${y(0)}" y2="${y(0)}" stroke="#55635b" stroke-width="1"/>`;
    // repères de mois
    rows.forEach((r, i) => {
      if (r.id.endsWith('-01')) s += `<text x="${x(i)}" y="${h - 6}" text-anchor="middle">${monthName(+r.id.slice(5, 7) - 1)}</text>`;
    });
    const ctlPts = rows.map((r, i) => [x(i), y(r.ctl)]);
    s += '<g class="lines">';
    s += `<path d="${path(ctlPts)}L${x(rows.length - 1)},${y(lo - 2)}L${x(0)},${y(lo - 2)}Z" fill="#c6ff3d" fill-opacity=".10"/>`;
    s += `<path d="${path(rows.map((r, i) => [x(i), y(r.ctl - r.atl)]))}" fill="none" stroke="#eef3ee" stroke-width="1.5" stroke-dasharray="3 3"/>`;
    s += `<path d="${path(rows.map((r, i) => [x(i), y(r.atl)]))}" fill="none" stroke="#ff6a3d" stroke-width="2"/>`;
    s += `<path d="${path(ctlPts)}" fill="none" stroke="#c6ff3d" stroke-width="3"/>`;
    s += '</g>';
    const last = ctlPts[ctlPts.length - 1];
    s += `<circle class="endpt" cx="${last[0]}" cy="${last[1]}" r="5" fill="#c6ff3d"/>`;
    return s;
  });
}

// Barres : km par semaine
export function weeksChart(svg, weeks) {
  mount(svg, (w, h) => {
    const m = { l: 30, r: 4, t: 22, b: 24 };
    const max = Math.max(10, ...weeks.map(x => x.km));
    const y = scale(0, max, h - m.b, m.t), bw = (w - m.l - m.r) / weeks.length;
    let s = niceTicks(0, max, 3).map(v => `<line class="grid" x1="${m.l}" x2="${w - m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');
    const every = Math.ceil(58 / bw);
    weeks.forEach((wk, i) => {
      const x0 = m.l + i * bw + bw * .14, bwi = bw * .72, cur = i === weeks.length - 1;
      s += `<rect x="${x0}" y="${y(wk.km)}" width="${bwi}" height="${Math.max(0, y(0) - y(wk.km))}" fill="${cur ? '#c6ff3d' : '#3a4a41'}"/>`;
      if ((weeks.length - 1 - i) % every === 0) s += `<text x="${x0 + bwi / 2}" y="${h - 6}" text-anchor="middle">${esc(shortDate(wk.start))}</text>`;
      if (bw > 40 || cur) s += `<text x="${x0 + bwi / 2}" y="${y(wk.km) - 6}" text-anchor="middle" style="fill:${cur ? '#c6ff3d' : '#93a199'}">${Math.round(wk.km)}</text>`;
    });
    return s;
  });
}

// Heatmap annuelle (style « contributions »)
export function heatmap(svg, kmByDay, endDate) {
  const weeks = 53, cell = 13, gap = 3, top = 18, left = 26;
  const end = new Date(endDate);
  const startMon = addDays(mondayOf(end), -(weeks - 1) * 7);
  const w = left + weeks * (cell + gap), h = top + 7 * (cell + gap);
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const vals = [...kmByDay.values()].filter(v => v > 0).sort((a, b) => a - b);
  const q = p => vals[Math.floor(p * (vals.length - 1))] || 0;
  const cuts = [q(.25), q(.5), q(.75)];
  const lvl = v => !v ? 0 : v <= cuts[0] ? 1 : v <= cuts[1] ? 2 : v <= cuts[2] ? 3 : 4;
  const col = ['#1c2420', '#3d5420', '#6b9426', '#9ccc2f', '#c6ff3d'];
  let s = '', lastMonth = -1;
  ['L', '', 'M', '', 'V', '', 'D'].forEach((t, i) => { if (t) s += `<text x="0" y="${top + i * (cell + gap) + 10}">${t}</text>`; });
  for (let wk = 0; wk < weeks; wk++) {
    for (let d = 0; d < 7; d++) {
      const day = addDays(startMon, wk * 7 + d);
      if (day > end) continue;
      if (d === 0 && day.getMonth() !== lastMonth && day.getDate() <= 7) {
        lastMonth = day.getMonth();
        s += `<text x="${left + wk * (cell + gap)}" y="11">${monthName(lastMonth)}</text>`;
      }
      const v = kmByDay.get(ymd(day)) || 0;
      s += `<rect x="${left + wk * (cell + gap)}" y="${top + d * (cell + gap)}" width="${cell}" height="${cell}" fill="${col[lvl(v)]}"><title>${esc(shortDate(day))} : ${v ? v.toFixed(1) + ' km' : 'repos'}</title></rect>`;
    }
  }
  svg.innerHTML = s;
}

// Nuage de points + moyenne glissante (efficacité)
export function effChart(svg, pts) {
  mount(svg, (w, h) => {
    if (pts.length < 3) return `<text x="10" y="24">Pas assez de sorties avec FC pour tracer la tendance.</text>`;
    const m = { l: 40, r: 10, t: 12, b: 24 };
    const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
    const vs = pts.map(p => p.v), lo = Math.min(...vs), hi = Math.max(...vs), pad = (hi - lo) * .1 || .1;
    const x = scale(t0, t1, m.l, w - m.r), y = scale(lo - pad, hi + pad, h - m.b, m.t);
    let s = niceTicks(lo - pad, hi + pad, 4).map(v => `<line class="grid" x1="${m.l}" x2="${w - m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${v.toFixed(2)}</text>`).join('');
    let lastM = -1, lastX = -99;
    for (const p of pts) {
      const d = new Date(p.t);
      if (d.getMonth() !== lastM) {
        lastM = d.getMonth();
        if (x(p.t) - lastX > 44) { lastX = x(p.t); s += `<text x="${lastX}" y="${h - 6}">${monthName(lastM)}</text>`; }
      }
    }
    s += '<g class="dots">' + pts.map(p => `<circle cx="${x(p.t).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="3.5" fill="#93a199" fill-opacity=".55"/>`).join('') + '</g>';
    const k = 8;
    const roll = pts.map((p, i) => { const sl = pts.slice(Math.max(0, i - k + 1), i + 1); return [x(p.t), y(sl.reduce((a, b) => a + b.v, 0) / sl.length)]; });
    s += `<g class="lines"><path d="${path(roll)}" fill="none" stroke="#c6ff3d" stroke-width="3"/></g>`;
    return s;
  });
}

// Détail d'une sortie : allure (vert) + FC (orange) selon la distance
export function runChart(svg, dist, pace, hr) {
  mount(svg, (w, h) => {
    const m = { l: 44, r: 40, t: 12, b: 24 };
    const maxD = dist[dist.length - 1] || 1;
    const x = scale(0, maxD, m.l, w - m.r);
    const pv = pace.filter(v => v && isFinite(v)).sort((a, b) => a - b);
    const pLo = pv[Math.floor(pv.length * .02)] || 240, pHi = pv[Math.floor(pv.length * .98)] || 420;
    const yp = scale(pHi + 10, pLo - 10, h - m.b, m.t);
    let s = '';
    for (const v of niceTicks(pLo, pHi, 4)) s += `<line class="grid" x1="${m.l}" x2="${w - m.r}" y1="${yp(v)}" y2="${yp(v)}"/><text x="${m.l - 6}" y="${yp(v) + 4}" text-anchor="end" style="fill:#c6ff3d">${fmtPace(v)}</text>`;
    for (const v of niceTicks(0, maxD / 1000, 6)) s += `<text x="${x(v * 1000)}" y="${h - 6}" text-anchor="middle">${v} km</text>`;
    const step = Math.max(1, Math.floor(dist.length / w));
    const pp = [], hp = [];
    let hLo = 0, hHi = 0, yh = null;
    const hv = (hr || []).filter(Boolean);
    if (hv.length) {
      hLo = Math.min(...hv); hHi = Math.max(...hv);
      yh = scale(hLo - 5, hHi + 5, h - m.b, m.t);
      for (const v of niceTicks(hLo, hHi, 4)) s += `<text x="${w - m.r + 6}" y="${yh(v) + 4}" style="fill:#ff6a3d">${v}</text>`;
    }
    for (let i = 0; i < dist.length; i += step) {
      const pc = Math.min(Math.max(pace[i], pLo - 10), pHi + 10);
      pp.push(pace[i] ? [x(dist[i]), yp(pc)] : null);
      if (yh && hr[i]) hp.push([x(dist[i]), yh(hr[i])]);
    }
    if (hp.length) s += `<path d="${path(hp)}" fill="none" stroke="#ff6a3d" stroke-width="1.5"/>`;
    s += `<path d="${path(pp)}" fill="none" stroke="#c6ff3d" stroke-width="2"/>`;
    return s;
  });
}

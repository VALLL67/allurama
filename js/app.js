import { IntervalsClient, RUN_TYPES } from './api.js';
import { makeDemo } from './demo.js';
import { fitnessChart, weeksChart, heatmap, effChart, runChart } from './charts.js';
import {
  ymd, parseLocal, addDays, startOfDay, mondayOf, fmtDur, fmtHours, fmtPace, paceOf, km, int, esc,
  dayDate, longDate,
} from './util.js';

const $ = id => document.getElementById(id);
const show = (id, on = true) => $(id).toggleAttribute('hidden', !on);
const KEY = 'allure.creds';
const VERSION = '1.12'; // affichée en bas de page : permet de vérifier que le téléphone a la dernière version

let source = null;   // client Intervals ou objet démo
let isDemo = false;
let runs = [];
let shown = 0;

/* ---------- identifiants ---------- */
function loadCreds() {
  for (const st of [localStorage, sessionStorage]) {
    try { const v = JSON.parse(st.getItem(KEY)); if (v?.athlete && v?.key) return v; } catch { /* stockage indisponible */ }
  }
  return null;
}
function saveCreds(c, remember) {
  try { (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(c)); } catch { /* ignoré */ }
}
function clearCreds() {
  for (const st of [localStorage, sessionStorage]) { try { st.removeItem(KEY); } catch { /* ignoré */ } }
}

/* ---------- démarrage ---------- */
// Relance le tracé de la piste (au chargement, après une déconnexion, au retour arrière du navigateur).
function drawTrack() {
  const el = $('login');
  el.classList.remove('draw');
  void el.getBoundingClientRect(); // force le navigateur à repartir de zéro
  el.classList.add('draw');
}
addEventListener('pageshow', e => { if (e.persisted && !$('login').hidden) drawTrack(); });

function showLogin(msg) {
  $('app').hidden = true; $('login').hidden = false;
  drawTrack();
  $('login-error').hidden = !msg; $('login-error').textContent = msg || '';
}

async function start(creds, { demo = false } = {}) {
  isDemo = demo;
  source = demo ? makeDemo() : new IntervalsClient(creds.athlete, creds.key);
  $('login').hidden = true; $('app').hidden = false;
  $('demo-flag').hidden = !demo;
  const outLabel = demo ? 'Quitter la démo' : 'Déconnexion';
  $('logout-txt').textContent = outLabel;
  $('logout-btn').title = outLabel; $('logout-btn').setAttribute('aria-label', outLabel);
  await load();
}

async function load() {
  detailCache.clear();
  $('loading').hidden = false; $('main').hidden = true; $('app-error').hidden = true;
  const today = startOfDay(new Date()), newest = ymd(today);
  try {
    let profile, acts, well, curves;
    if (isDemo) {
      ({ profile, activities: acts, wellness: well, paceCurves: curves } = source);
    } else {
      setLoading('Connexion à Intervals.icu…');
      profile = await source.athleteProfile();
      setLoading('Récupération de tes sorties…');
      [acts, well, curves] = await Promise.all([
        source.activities(ymd(addDays(today, -400)), newest),
        source.wellness(ymd(addDays(today, -130)), newest),
        source.paceCurves().catch(() => null),
      ]);
    }
    render(profile, acts || [], well || [], curves, today);
    $('loading').hidden = true; $('main').hidden = false;
    setupReveal();
    const sc = $('heatmap').parentElement; sc.scrollLeft = sc.scrollWidth;
  } catch (e) {
    $('loading').hidden = true;
    if (!isDemo && /refusé|introuvable/.test(e.message)) { clearCreds(); showLogin(e.message); return; }
    $('app-error').textContent = e.message; $('app-error').hidden = false;
  }
}
const setLoading = t => { $('loading-text').textContent = t; };

/* ---------- apparition des sections au scroll ---------- */
let revealObs = null;
function setupReveal() {
  if (revealObs || !('IntersectionObserver' in window)) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  revealObs = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) {
      e.target.classList.add('in'); revealObs.unobserve(e.target);
      // Une fois tracées, les courbes ne se redessinent plus (redimensionnement, rotation du téléphone…)
      setTimeout(() => e.target.querySelectorAll('svg').forEach(svg => svg.classList.add('drawn')), 2200);
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  for (const el of document.querySelectorAll('#main .hero, #main .band')) {
    el.classList.add('reveal');
    revealObs.observe(el);
  }
}

/* ---------- rendu ---------- */
function render(profile, acts, well, curves, today) {
  $('who').textContent = profile?.name || [profile?.firstname, profile?.lastname].filter(Boolean).join(' ') || '';
  const stravaOnly = acts.filter(a => a.source === 'STRAVA' && !a.distance).length;
  runs = acts
    .filter(a => RUN_TYPES.includes(a.type) && a.distance > 0)
    .map(a => ({ ...a, date: parseLocal(a.start_date_local) }))
    .sort((a, b) => b.date - a.date);

  renderHero(well, today);
  renderWeek(today);
  renderYear(today);
  renderRecords(curves);
  renderProgress(today);
  shown = 0; $('runs-body').innerHTML = ''; renderMoreRuns();
  $('updated').textContent = `v${VERSION} · mis à jour ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
    + (stravaOnly ? ` · ${stravaOnly} activité(s) importée(s) depuis Strava non lisibles via l'API` : '');
}

// Ordinateur : le graphique garde la hauteur du bloc de gauche *sans* l'explication dépliée,
// pour qu'il ne bouge pas quand on ouvre « Comment lire ces chiffres ? ». Téléphone : rien ne change.
{
  const text = document.querySelector('.hero-text'), chart = document.querySelector('.hero-chart');
  const explain = document.querySelector('.explain'), summary = explain.querySelector('summary');
  const wide = matchMedia('(min-width: 901px)');
  const sync = () => {
    if (!wide.matches) { chart.style.height = ''; return; }
    const extra = explain.open ? explain.offsetHeight - summary.offsetHeight : 0;
    chart.style.height = `${text.offsetHeight - extra}px`;
  };
  const heroRO = new ResizeObserver(sync);
  heroRO.observe(text);
  wide.addEventListener('change', sync);
}

function renderHero(well, today) {
  const rows = well.filter(r => r.ctl != null && r.atl != null).slice(-120);
  $('hero-date').textContent = longDate(today);
  if (!rows.length) {
    $('hero-title').textContent = 'Pas encore de données de forme dans Intervals.';
    $('hero-trend').textContent = '';
    show('tsb-gauge', false);
    ['ctl', 'atl', 'tsb'].forEach(id => { $(id).textContent = '—'; });
    fitnessChart($('fitness-chart'), []);
    return;
  }
  const last = rows[rows.length - 1], tsb = last.ctl - last.atl;
  const before = rows[Math.max(0, rows.length - 29)];
  const ramp = last.ctl - before.ctl;
  $('ctl').textContent = Math.round(last.ctl);
  $('atl').textContent = Math.round(last.atl);
  $('tsb').textContent = (tsb > 0 ? '+' : '') + Math.round(tsb);
  // Jauge de fraîcheur : de -40 (épuisé) à +25 (frais)
  const lo = -40, hi = 25, v = Math.max(lo, Math.min(hi, tsb));
  show('tsb-gauge');
  $('g-val').textContent = (tsb > 0 ? '+' : '') + Math.round(tsb);
  $('g-mark').style.left = `${((v - lo) / (hi - lo) * 100).toFixed(1)}%`;
  const seg = tsb < -30 ? 0 : tsb < -10 ? 1 : tsb <= 5 ? 2 : 3;
  [...document.querySelectorAll('.g-lbls span')].forEach((el, i) => el.classList.toggle('on', i === seg));
  const state = tsb > 5 ? ['Tu es <em>frais</em>', 'bon moment pour une séance clé ou une course.']
    : tsb >= -10 ? ['Tu es <em>dans la zone</em>', 'ta charge est bien dosée.']
    : tsb >= -30 ? ['Tu <em>encaisses</em>', 'la fatigue est là, la forme se construit.']
    : ['Fatigue <em>très élevée</em>', 'pense à récupérer avant la prochaine grosse séance.'];
  const trend = Math.abs(ramp) < 1 ? 'Forme stable sur 4 semaines.'
    : `Forme ${ramp > 0 ? 'en hausse' : 'en baisse'} de ${Math.abs(Math.round(ramp))} point${Math.abs(Math.round(ramp)) > 1 ? 's' : ''} sur 4 semaines.`;
  $('hero-title').innerHTML = `${state[0]}&nbsp;: ${esc(state[1])}`;
  $('hero-trend').textContent = trend;
  fitnessChart($('fitness-chart'), rows);
}

function sumRuns(list) {
  return list.reduce((s, r) => ({
    km: s.km + r.distance / 1000, time: s.time + (r.moving_time || 0),
    elev: s.elev + (r.total_elevation_gain || 0), n: s.n + 1,
  }), { km: 0, time: 0, elev: 0, n: 0 });
}

function renderWeek(today) {
  const mon = mondayOf(today);
  const inRange = (a, b) => runs.filter(r => r.date >= a && r.date < b);
  const cur = sumRuns(inRange(mon, addDays(today, 1)));
  // Comparaison équitable : les 4 semaines précédentes, du lundi au même jour de la semaine.
  const elapsed = Math.round((startOfDay(today) - mon) / 864e5) + 1;
  const prev = [1, 2, 3, 4].map(i => sumRuns(inRange(addDays(mon, -7 * i), addDays(mon, -7 * i + elapsed))));
  const avg = k => prev.reduce((s, w) => s + w[k], 0) / 4;
  const delta = (v, a) => {
    if (!a) return '<span class="delta">pas de référence</span>';
    const p = Math.round((v / a - 1) * 100);
    return `<span class="delta ${p >= 0 ? 'up' : 'down'}">${p >= 0 ? '+' : ''}${p}\u00a0% vs ${elapsed === 7 ? 'moy. 4 sem.' : 'même jour, moy. 4 sem.'}</span>`;
  };
  const figs = [
    ['Distance', `${km(cur.km * 1000)}<small>km</small>`, delta(cur.km, avg('km'))],
    ['Temps', fmtHours(cur.time), delta(cur.time, avg('time'))],
    ['Dénivelé +', `${int(cur.elev)}<small>m</small>`, delta(cur.elev, avg('elev'))],
    ['Sorties', String(cur.n), `<span class="delta">moy. ${avg('n').toFixed(1).replace('.', ',')} au même stade</span>`],
  ];
  $('week-figs').innerHTML = figs.map(([l, v, d]) => `<div><span class="lbl">${l}</span><b class="num">${v}</b>${d}</div>`).join('');
  const weeks = [];
  for (let i = 11; i >= 0; i--) {
    const s = addDays(mon, -7 * i);
    weeks.push({ start: s, km: sumRuns(inRange(s, addDays(s, 7))).km });
  }
  weeksChart($('weeks-chart'), weeks);
}

function renderYear(today) {
  const kmByDay = new Map();
  const from = addDays(today, -371);
  for (const r of runs) if (r.date >= from) { const k = ymd(r.date); kmByDay.set(k, (kmByDay.get(k) || 0) + r.distance / 1000); }
  const y = sumRuns(runs.filter(r => r.date > addDays(today, -365)));
  $('year-title').textContent = `12 mois : ${int(y.km)} km en ${y.n} sorties`;
  heatmap($('heatmap'), kmByDay, today);
}

/* ---------- records & prédictions ---------- */
const DISTS = [['1 km', 1000], ['5 km', 5000], ['10 km', 10000], ['Semi', 21097.5], ['Marathon', 42195]];

function timeAt(curve, d) {
  const xs = curve?.distance || [], ts = curve?.values || curve?.secs || [];
  if (!xs.length || d > xs[xs.length - 1] + 1) return null;
  for (let i = 0; i < xs.length; i++) {
    if (Math.abs(xs[i] - d) < 1) return { t: ts[i], act: curve.activity_id?.[i] };
    if (xs[i] > d && i > 0) {
      const f = (d - xs[i - 1]) / (xs[i] - xs[i - 1]);
      return { t: ts[i - 1] + f * (ts[i] - ts[i - 1]), act: curve.activity_id?.[i] };
    }
  }
  return null;
}

function recordsFromRuns() {
  // Repli si Intervals ne renvoie pas de courbe : meilleure allure moyenne sur une sortie au moins aussi longue.
  const mk = list => ({
    distance: DISTS.map(d => d[1]),
    values: DISTS.map(([, d]) => {
      const c = list.filter(r => r.distance >= d * .98 && r.moving_time);
      return c.length ? Math.min(...c.map(r => r.moving_time / r.distance * d)) : null;
    }),
  });
  const yr = addDays(new Date(), -365);
  return { all: mk(runs), year: mk(runs.filter(r => r.date >= yr)), approx: true };
}

function renderRecords(curves) {
  const list = curves?.list || [];
  let all = list.find(c => c.id === 'all') || list[list.length - 1];
  let year = list.find(c => c.id === '1y') || list[0];
  let approx = false;
  if (!all?.distance?.length) ({ all, year, approx } = recordsFromRuns());
  const acts = curves?.activities || {};
  const get = (c, d) => approx
    ? (c.values[c.distance.indexOf(d)] ? { t: c.values[c.distance.indexOf(d)] } : null)
    : timeAt(c, d);

  $('records').innerHTML = DISTS.map(([label, d]) => {
    const a = get(all, d), y = year && get(year, d);
    if (!a?.t) return `<div class="rec"><span class="d">${label}</span><span class="t">—</span><span class="p">pas encore couru</span></div>`;
    const thisYear = y?.t && Math.abs(y.t - a.t) < 1;
    const info = a.act && acts[a.act] ? ` · ${esc(acts[a.act].name || '')} (${esc(dayDate(parseLocal(acts[a.act].start_date_local)))})` : '';
    const sub = thisYear ? `établi ces 12 derniers mois${info}` : y?.t ? `12 derniers mois : ${fmtDur(y.t)}${info}` : info.slice(3);
    return `<div class="rec${thisYear ? ' best' : ''}"><span class="d">${label}</span><span class="t">${fmtDur(a.t)}</span><span class="p">${fmtPace(a.t / d * 1000)} /km</span>${sub ? `<span class="w">${sub}</span>` : ''}</div>`;
  }).join('') + (approx ? '<p class="sub" style="margin-top:12px">Estimation à partir de tes sorties complètes (courbes d\'allure indisponibles).</p>' : '');

  // Prédictions (formule de Riegel) : chaque distance part de ton vrai temps (12 derniers mois)
  // le plus proche. Une distance déjà courue n'est affichée que si la formule te donne mieux
  // que ton record : c'est alors ton potentiel.
  const riegel = (ref, d) => ref.r.t * Math.pow(d / ref.d, 1.06);
  const refs = DISTS.slice(1).map(([, d]) => ({ d, r: year && get(year, d) })).filter(x => x.r?.t);
  if (!refs.length) {
    $('pred-sub').textContent = 'Il faut au moins un 5 km couru ces 12 derniers mois pour estimer tes temps.';
    $('predictions').innerHTML = '';
    return;
  }
  const lblOf = d => DISTS.find(x => x[1] === d)[0].toLowerCase();
  const closest = (d, pool) => pool.slice().sort((a, b) =>
    Math.abs(Math.log(a.d / d)) - Math.abs(Math.log(b.d / d)) || b.d - a.d)[0];
  const rows = [];
  for (const [label, d] of DISTS.slice(1)) {
    const own = refs.find(x => x.d === d);
    const ref = closest(d, refs.filter(x => x.d !== d));
    if (!own) {
      // Distance jamais courue : vraie prédiction
      if (ref) rows.push({ label, d, t: riegel(ref, d), sub: `d'après ton ${lblOf(ref.d)} (${fmtDur(ref.r.t)})` });
      continue;
    }
    // Distance déjà courue : on compare ton record à ce que la formule prédit
    if (!ref) {
      rows.push({ label, d, t: own.r.t, done: true, sub: "ton record · seule distance courue, rien pour comparer" });
      continue;
    }
    const t = riegel(ref, d);
    const from = `${fmtDur(t)} d'après ton ${lblOf(ref.d)}`;
    const sameRun = own.r.act && ref.r.act === own.r.act;
    if (t >= own.r.t * 0.99) {
      rows.push({ label, d, t: own.r.t, done: true, sub: t >= own.r.t
        ? `déjà ton meilleur temps possible : la formule ne prédit que ${from}`
        : `ton record est déjà au niveau de la formule (${from})` });
    } else if (sameRun) {
      // Ex. : le 5 km couru pendant ton 10 km ne prouve pas que tu peux tenir cette allure sur tout le 10 km
      rows.push({ label, d, t: own.r.t, done: true, sub: `ton record · pas de potentiel calculé : ton meilleur ${lblOf(ref.d)} vient de cette même sortie` });
    } else {
      rows.push({ label, d, t, sub: `potentiel · record actuel ${fmtDur(own.r.t)} · d'après ton ${lblOf(ref.d)} (${fmtDur(ref.r.t)})` });
    }
  }
  $('pred-sub').textContent = 'Formule de Riegel, à partir de ton vrai temps le plus proche sur 12 mois. En gris : les distances où ton record est déjà ton meilleur temps possible selon la formule.';
  $('predictions').innerHTML = rows.map(x => `<div class="rec${x.done ? ' done' : ''}"><span class="d">${x.label}</span><span class="t">${fmtDur(x.t)}</span><span class="p">${fmtPace(x.t / x.d * 1000)} /km</span><span class="w">${esc(x.sub)}</span></div>`).join('');
}

/* ---------- progression ---------- */
function renderProgress(today) {
  const from = addDays(today, -182);
  const pts = runs
    .filter(r => r.date >= from && r.type !== 'TrailRun' && r.average_heartrate > 80 && r.average_speed > 0 && r.moving_time >= 900)
    .map(r => ({ t: r.date.getTime(), v: r.average_speed * 60 / r.average_heartrate }))
    .sort((a, b) => a.t - b.t);
  if (pts.length >= 6) {
    const n = Math.min(8, Math.floor(pts.length / 2));
    const m = a => a.reduce((s, p) => s + p.v, 0) / a.length;
    const ch = (m(pts.slice(-n)) / m(pts.slice(0, n)) - 1) * 100;
    $('prog-title').textContent = Math.abs(ch) < 1.5 ? 'Efficacité stable sur 6 mois'
      : `Efficacité ${ch > 0 ? 'en hausse' : 'en baisse'} de ${Math.abs(Math.round(ch))}\u00a0% sur 6 mois`;
  } else $('prog-title').textContent = 'Progression';
  effChart($('eff-chart'), pts);
}

/* ---------- liste des sorties ---------- */
function renderMoreRuns() {
  const next = runs.slice(shown, shown + 25);
  $('runs-body').insertAdjacentHTML('beforeend', next.map(r => `
    <tr tabindex="0" data-id="${esc(r.id)}">
      <td class="hide-sm">${esc(dayDate(r.date))}</td>
      <td class="n">${esc(r.name || 'Course')}${r.type === 'TrailRun' ? '<span class="tag">trail</span>' : ''}${r.type === 'VirtualRun' ? '<span class="tag">tapis</span>' : ''}<small class="m-date">${esc(dayDate(r.date))}</small></td>
      <td class="r">${km(r.distance)} km</td>
      <td class="r hide-sm">${fmtDur(r.moving_time)}</td>
      <td class="r">${fmtPace(paceOf(r.average_speed))}</td>
      <td class="r hide-sm">${int(r.average_heartrate)}</td>
      <td class="r hide-sm">${int(r.total_elevation_gain)}</td>
      <td class="r hide-sm">${int(r.icu_training_load)}</td>
    </tr>`).join(''));
  shown += next.length;
  $('more-btn').hidden = shown >= runs.length;
  if (!runs.length) $('runs-body').innerHTML = '<tr><td colspan="8">Aucune sortie course à pied sur les 400 derniers jours.</td></tr>';
}

/* ---------- détail ---------- */
let map = null;
let openId = null; // sortie affichée : évite qu'une réponse tardive s'affiche sur une autre sortie

// Mémoire des sorties déjà ouvertes : rouvrir une sortie est instantané.
const detailCache = new Map();
function fetchDetail(id) {
  if (!detailCache.has(id)) {
    const entry = {
      full: Promise.resolve(source.activity(id)).catch(() => null),
      streams: Promise.resolve(source.streams(id)).catch(() => null),
    };
    // Une sortie qui n'a rien renvoyé (réseau coupé…) sera retentée à la prochaine ouverture.
    Promise.all([entry.full, entry.streams]).then(([f, s]) => { if (!f && !s) detailCache.delete(id); });
    detailCache.set(id, entry);
    if (detailCache.size > 40) detailCache.delete(detailCache.keys().next().value);
  }
  return detailCache.get(id);
}

async function openDetail(id, fromKeyboard = false) {
  const r = runs.find(x => String(x.id) === String(id));
  if (!r) return;
  const key = String(r.id);
  openId = key;
  resetSwipe();
  $('detail').hidden = false; document.body.style.overflow = 'hidden';
  $('detail').querySelector('.detail-panel').scrollTop = 0;
  // Une entrée d'historique : le bouton/geste « retour » du téléphone ferme le détail au lieu de quitter le site.
  if (!history.state?.detail) history.pushState({ detail: key }, '');
  const when = longDate(r.date) + ' · ' + r.date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  $('d-date').textContent = [when, deviceLabel(r)].filter(Boolean).join(' · ');
  $('d-title').textContent = r.name || 'Course';
  const figs = [
    ['Distance', `${km(r.distance)} km`], ['Durée', fmtDur(r.moving_time)], ['Allure', `${fmtPace(paceOf(r.average_speed))} /km`],
    ['FC moyenne', int(r.average_heartrate)], ['FC max', int(r.max_heartrate)], ['Dénivelé +', `${int(r.total_elevation_gain)} m`],
    ['Charge', int(r.icu_training_load)], ['Temps total', fmtDur(r.elapsed_time)],
  ];
  $('d-figs').innerHTML = figs.map(([l, v]) => `<div><span class="lbl">${l}</span><b>${esc(v)}</b></div>`).join('');
  for (const k of ['d-map', 'd-chart', 'd-chart-title', 'd-splits-title', 'd-zones-title']) show(k, false);
  $('d-splits').innerHTML = ''; $('d-zones').innerHTML = '';
  if (map) { map.remove(); map = null; }
  $('d-loading').hidden = true;
  $('d-link').hidden = isDemo; $('d-link').href = `https://intervals.icu/activities/${encodeURIComponent(r.id)}`;
  if (fromKeyboard) $('d-close').focus(); // au clavier seulement (évite le cadre vert au toucher)

  // Zones : affichées tout de suite si la liste les contient déjà, complétées par le détail ensuite.
  renderZones(r.icu_hr_zone_times, r.icu_hr_zones);

  const req = fetchDetail(key);
  let gotStreams = false;
  const skelTimer = setTimeout(() => { if (openId === key && !gotStreams) show('d-skel'); }, 120);

  // Chaque partie s'affiche dès que ses données arrivent, sans attendre les autres.
  const pStreams = req.streams.then(streams => {
    gotStreams = true;
    if (openId !== key || $('detail').hidden) return streams;
    clearTimeout(skelTimer); show('d-skel', false);
    renderStreams(streams);
    return streams;
  });
  const pFull = req.full.then(full => {
    if (openId !== key || $('detail').hidden || !full) return full;
    if (full.icu_hr_zone_times) renderZones(full.icu_hr_zone_times, full.icu_hr_zones || r.icu_hr_zones);
    const dev = deviceLabel({ ...r, ...full });
    if (dev) $('d-date').textContent = [when, dev].join(' · ');
    return full;
  });
  const [full, streams] = await Promise.all([pFull, pStreams]);
  if (openId === key && !$('detail').hidden && !streams && !full) {
    $('d-loading').hidden = false; $('d-loading').textContent = 'Détail indisponible pour cette sortie.';
  }
}

// Appareil et source de la sortie (les conditions d'Intervals demandent de garder l'indication
// des activités venant de Garmin et le nom de l'appareil).
function deviceLabel(a) {
  const dev = (a.device_name || '').trim();
  const garmin = /garmin/i.test(a.source || '') || /garmin/i.test(dev);
  if (garmin) return dev ? (/garmin/i.test(dev) ? dev : `Garmin ${dev}`) : 'Garmin';
  return dev;
}

function renderStreams(streams) {
  const st = {};
  for (const s of streams || []) st[s.type] = s;

  // Carte
  const ll = st.latlng;
  if (ll?.data?.length && ll.data2?.length && window.L) {
    show('d-map');
    if (map) { map.remove(); map = null; }
    const pts = [];
    const step = Math.max(1, Math.floor(ll.data.length / 1500));
    for (let i = 0; i < ll.data.length; i += step) if (ll.data[i] != null && ll.data2[i] != null) pts.push([ll.data[i], ll.data2[i]]);
    // Sur téléphone/tablette : carte figée (pas de déplacement ni de zoom), pour pouvoir
    // faire défiler la page et glisser pour fermer par-dessus sans la bouger.
    const locked = matchMedia('(pointer: coarse)').matches;
    $('d-map').classList.toggle('locked', locked);
    map = window.L.map('d-map', locked ? {
      zoomControl: false, attributionControl: true, dragging: false, touchZoom: false,
      scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, tap: false,
    } : { zoomControl: true, attributionControl: true });
    window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>',
    }).addTo(map);
    const line = window.L.polyline(pts, { color: '#c6ff3d', weight: 4, interactive: !locked }).addTo(map);
    map.fitBounds(line.getBounds(), { padding: [20, 20] });
  }

  // Allure + FC
  const dist = st.distance?.data, vel = st.velocity_smooth?.data, time = st.time?.data;
  if (dist?.length && vel?.length) {
    const sm = [];
    let acc = 0; const w = 15;
    for (let i = 0; i < vel.length; i++) {
      acc += vel[i] || 0; if (i >= w) acc -= vel[i - w] || 0;
      const v = acc / Math.min(i + 1, w);
      sm.push(v > .8 ? 1000 / v : null);
    }
    show('d-chart-title'); show('d-chart');
    runChart($('d-chart'), dist, sm, st.heartrate?.data);
  }

  // Splits au km
  if (dist?.length && time?.length) {
    const splits = [];
    let prevT = 0, k = 1;
    for (let i = 0; i < dist.length; i++) {
      if (dist[i] >= k * 1000) { splits.push({ k, s: time[i] - prevT, full: true }); prevT = time[i]; k++; }
    }
    const rest = dist[dist.length - 1] - (k - 1) * 1000;
    if (rest > 200) splits.push({ k: `+${(rest / 1000).toFixed(2).replace('.', ',')}`, s: (time[time.length - 1] - prevT) / rest * 1000, full: false });
    if (splits.length) {
      const sorted = splits.filter(s => s.full).map(s => s.s).sort((a, b) => a - b);
      const fast = sorted[0] || splits[0].s, med = sorted[Math.floor(sorted.length / 2)] || fast;
      $('d-splits-title').hidden = false;
      $('d-splits').innerHTML = splits.map(s => `<div class="split${s.s > med * 1.05 ? ' slow' : ''}"><span>${esc(s.k)}</span><span class="b"><i style="width:${Math.min(100, Math.max(8, Math.pow(fast / s.s, 3) * 100)).toFixed(1)}%"></i></span><span>${fmtPace(s.s)}${s.full ? '' : ' /km'}</span></div>`).join('');
    }
  }
}

// Zones cardio
function renderZones(zt, zb) {
  if (!Array.isArray(zt) || !zt.some(Boolean)) return;
  const tot = zt.reduce((a, b) => a + (b || 0), 0);
  const colors = ['#5b6b62', '#8fb33a', '#c6ff3d', '#ffd23d', '#ff9a3d', '#ff6a3d', '#ff3d3d'];
  $('d-zones-title').hidden = false;
  $('d-zones').innerHTML = zt.map((t, i) => {
    const lo = i && zb ? zb[i - 1] + 1 : null, hi = zb?.[i];
    const rng = zb ? (i === 0 ? `<${hi + 1}` : i === zt.length - 1 || !hi ? `>${lo - 1}` : `${lo}-${hi}`) : '';
    return `<div class="zone"><span>Z${i + 1} <small style="color:var(--mute)">${esc(rng)}</small></span><span class="b"><i style="width:${(t / tot * 100).toFixed(1)}%;background:${colors[i] || '#ff3d3d'}"></i></span><span>${fmtDur(t)}</span></div>`;
  }).join('');
}

// Fermer = revenir en arrière dans l'historique ; c'est l'événement popstate qui cache le panneau.
function closeDetail() {
  if ($('detail').hidden) return;
  if (history.state?.detail) history.back();
  else hideDetail();
}
function hideDetail() {
  $('detail').hidden = true; document.body.style.overflow = '';
  if (map) { map.remove(); map = null; }
  resetSwipe();
}
addEventListener('popstate', () => { if (!$('detail').hidden) hideDetail(); });
if (history.state?.detail) history.replaceState(null, ''); // après un rechargement

/* ---------- glisser vers la droite pour fermer (mobile) ---------- */
const panel = document.querySelector('.detail-panel');
const sw = { on: false, drag: false, x: 0, y: 0, dx: 0 };
function resetSwipe() {
  panel.style.transition = ''; panel.style.transform = '';
  $('detail').style.background = '';
}
panel.addEventListener('touchstart', e => {
  // Pas de geste sur la carte ni sur les zones qui défilent de côté
  sw.on = e.touches.length === 1 && !e.target.closest('.d-map:not(.locked), .scroll');
  sw.drag = false; sw.dx = 0;
  if (sw.on) { sw.x = e.touches[0].clientX; sw.y = e.touches[0].clientY; }
}, { passive: true });
panel.addEventListener('touchmove', e => {
  if (!sw.on) return;
  const dx = e.touches[0].clientX - sw.x, dy = e.touches[0].clientY - sw.y;
  if (!sw.drag) {
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
    if (dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.2) { sw.drag = true; panel.style.transition = 'none'; }
    else { sw.on = false; return; }
  }
  sw.dx = Math.max(0, dx);
  panel.style.transform = `translateX(${sw.dx}px)`;
  $('detail').style.background = `rgba(0,0,0,${(0.67 * (1 - sw.dx / panel.offsetWidth)).toFixed(3)})`;
}, { passive: true });
panel.addEventListener('touchend', () => {
  if (!sw.drag) { sw.on = false; return; }
  sw.on = sw.drag = false;
  panel.style.transition = 'transform .2s ease';
  if (sw.dx > Math.min(110, panel.offsetWidth * 0.28)) {
    panel.style.transform = 'translateX(100%)';
    setTimeout(closeDetail, 180);
  } else {
    panel.style.transform = ''; $('detail').style.background = '';
  }
});
panel.addEventListener('touchcancel', () => { sw.on = sw.drag = false; resetSwipe(); });

/* ---------- événements ---------- */
$('login-form').addEventListener('submit', async e => {
  e.preventDefault();
  const creds = { athlete: $('athlete').value.trim(), key: $('apikey').value.trim() };
  if (!/^i?\d+$/.test(creds.athlete)) { showLogin('L\'ID athlète ressemble à « i123456 ».'); return; }
  if (!creds.athlete.startsWith('i')) creds.athlete = 'i' + creds.athlete;
  $('login-btn').disabled = true; $('login-btn').textContent = 'Vérification…';
  try {
    await new IntervalsClient(creds.athlete, creds.key).athleteProfile();
    saveCreds(creds, $('remember').checked);
    $('apikey').value = '';
    await start(creds);
  } catch (err) {
    showLogin(err.message);
  } finally {
    $('login-btn').disabled = false; $('login-btn').textContent = 'Se connecter';
  }
});
$('demo-btn').addEventListener('click', () => {
  // #demo dans l'adresse : après un retour arrière (ex. depuis les mentions légales), on reste en démo
  history.replaceState(history.state, '', '#demo');
  start(null, { demo: true });
});
$('logout-btn').addEventListener('click', () => {
  if (!isDemo) clearCreds();
  if (location.hash === '#demo') history.replaceState(null, '', location.pathname);
  showLogin();
});
// Clic sur ALLURAMA : retour en haut de page (en douceur, sauf si l'appareil limite les animations)
$('home-link').addEventListener('click', e => {
  e.preventDefault();
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
});
$('refresh-btn').addEventListener('click', () => load());
$('more-btn').addEventListener('click', renderMoreRuns);
$('runs-body').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) openDetail(tr.dataset.id); });
$('runs-body').addEventListener('keydown', e => {
  const tr = e.target.closest('tr[data-id]');
  if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openDetail(tr.dataset.id, true); }
});
$('d-close').addEventListener('click', closeDetail);
$('detail').addEventListener('click', e => { if (e.target === $('detail')) closeDetail(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('detail').hidden) closeDetail();
});

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => { /* PWA facultative */ });
}

const saved = loadCreds();
if (location.hash === '#demo') start(null, { demo: true });
else if (saved) start(saved);
else showLogin();

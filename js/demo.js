// Données fictives pour le mode démo : mêmes formats que l'API Intervals.icu.
import { ymd } from './util.js';

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HR_ZONES = [134, 148, 158, 168, 178, 186, 200];

export function makeDemo() {
  const r = rng(42);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const days = 400;
  const acts = [];
  const loadByDay = new Map();
  let n = 1;

  for (let i = days; i >= 0; i--) {
    const d = new Date(today); d.setDate(d.getDate() - i);
    const dow = (d.getDay() + 6) % 7; // 0 = lundi
    const prog = 1 - i / days;          // 0 → 1 au fil de l'année
    const block = Math.floor(i / 7) % 4 === 0; // une semaine allégée sur 4
    let plan = null;
    if (dow === 1) plan = { kind: 'Fractionné', km: 8 + r() * 3, pace: 4.75 - prog * .35, hr: 160 };
    if (dow === 3) plan = { kind: 'Tempo', km: 9 + r() * 4, pace: 5.0 - prog * .3, hr: 155 };
    if (dow === 2 && r() < .4) plan = { kind: 'Footing', km: 6 + r() * 3, pace: 5.9 - prog * .4, hr: 143 };
    if (dow === 5) plan = { kind: 'Footing', km: 6 + r() * 4, pace: 5.85 - prog * .4, hr: 144 };
    if (dow === 6) plan = { kind: 'Sortie longue', km: 13 + prog * 8 + r() * 4, pace: 5.75 - prog * .35, hr: 147 };
    if (!plan || r() < .08) continue;
    if (block) plan.km *= .7;
    const km = Math.round(plan.km * 100) / 100;
    const pace = plan.pace + (r() - .5) * .15;          // min/km
    const moving = Math.round(km * pace * 60);
    const hr = Math.round(plan.hr + (r() - .5) * 6 - prog * 2);
    const load = Math.round(moving / 60 * (plan.kind === 'Footing' ? .75 : plan.kind === 'Sortie longue' ? .85 : 1.15));
    const trail = plan.kind === 'Sortie longue' && r() < .2;
    const h = plan.kind === 'Sortie longue' ? 8 : dow >= 5 ? 9 : 18;
    const start = `${ymd(d)}T${String(h).padStart(2, '0')}:${String(Math.floor(r() * 50) + 5).padStart(2, '0')}:00`;
    const zt = zoneTimes(moving, plan.kind, r);
    acts.push({
      id: 'demo' + n++, start_date_local: start, type: trail ? 'TrailRun' : 'Run',
      name: trail ? 'Trail du dimanche' : plan.kind, distance: km * 1000, moving_time: moving,
      elapsed_time: moving + Math.round(r() * 120), total_elevation_gain: Math.round(km * (trail ? 32 : 6 + r() * 6)),
      average_speed: km * 1000 / moving, average_heartrate: hr, max_heartrate: hr + 12 + Math.round(r() * 10),
      icu_training_load: load, source: 'GARMIN_CONNECT', device_name: 'Forerunner 265', icu_hr_zone_times: zt, icu_hr_zones: HR_ZONES,
    });
    loadByDay.set(ymd(d), (loadByDay.get(ymd(d)) || 0) + load);
  }

  // Forme / fatigue : moyennes exponentielles 42 j et 7 j, comme Intervals.
  const wellness = [];
  let ctl = 32, atl = 30;
  for (let i = days; i >= 0; i--) {
    const d = new Date(today); d.setDate(d.getDate() - i);
    const l = loadByDay.get(ymd(d)) || 0;
    ctl += (l - ctl) / 42; atl += (l - atl) / 7;
    wellness.push({ id: ymd(d), ctl: Math.round(ctl * 10) / 10, atl: Math.round(atl * 10) / 10 });
  }

  const longest = Math.max(...acts.map(a => a.distance));
  const curve = (t10k) => {
    const distance = [400, 800, 1000, 1609, 2000, 3000, 5000, 10000, 15000, 21097.5, 25000].filter(x => x <= longest);
    return { distance, values: distance.map(x => Math.round(t10k * Math.pow(x / 10000, 1.07))) };
  };
  const paceCurves = { list: [{ id: '1y', label: '1 an', ...curve(2675) }, { id: 'all', label: 'Tout', ...curve(2655) }] };

  return {
    profile: { name: 'Athlète démo' },
    activities: acts.reverse(),
    wellness,
    paceCurves,
    activity: id => acts.find(a => a.id === id),
    streams: id => makeStreams(acts.find(a => a.id === id), rng(id.length * 977 + parseInt(id.slice(4), 10))),
  };
}

function zoneTimes(secs, kind, r) {
  const mix = kind === 'Fractionné' ? [.15, .25, .2, .2, .15, .05, 0]
    : kind === 'Tempo' ? [.1, .2, .35, .3, .05, 0, 0]
    : [.25, .6, .12, .03, 0, 0, 0];
  return mix.map(m => Math.round(secs * m * (.85 + r() * .3)));
}

function makeStreams(a, r) {
  const n = a.moving_time, time = [], distance = [], v = [], hr = [], alt = [], lat = [], lng = [];
  const base = a.average_speed, c = [48.8335, 2.4410];
  const R = a.distance / (2 * Math.PI) / 111000;
  let d = 0, h = a.average_heartrate - 18;
  for (let t = 0; t < n; t++) {
    let s = base * (1 + .05 * Math.sin(t / 240) + (r() - .5) * .06);
    if (a.name === 'Fractionné') s = base * (Math.floor(t / 180) % 2 ? .82 : 1.22);
    d += s;
    const target = a.average_heartrate + (s / base - 1) * 60;
    h += (target - h) / (t < 300 ? 60 : 25);
    const th = (d / a.distance) * 2 * Math.PI;
    time.push(t); distance.push(Math.round(d * 10) / 10); v.push(Math.round(s * 100) / 100);
    hr.push(Math.round(h)); alt.push(Math.round((45 + 12 * Math.sin(th * 3)) * 10) / 10);
    lat.push(c[0] + R * Math.sin(th) * (1 + .15 * Math.sin(th * 5)));
    lng.push(c[1] + R * 1.5 * Math.cos(th));
  }
  return [
    { type: 'time', data: time }, { type: 'distance', data: distance }, { type: 'velocity_smooth', data: v },
    { type: 'heartrate', data: hr }, { type: 'altitude', data: alt }, { type: 'latlng', data: lat, data2: lng },
  ];
}

export const pad = n => String(n).padStart(2, '0');

// Date locale → "YYYY-MM-DD" (jamais toISOString, qui passe en UTC).
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// "2026-12-13T09:17:03" (heure locale Intervals) → Date locale.
export function parseLocal(s) {
  const [d, t = '00:00:00'] = String(s).split('T');
  const [y, m, day] = d.split('-').map(Number);
  const [hh, mm, ss] = t.split(':').map(x => parseInt(x, 10) || 0);
  return new Date(y, m - 1, day, hh, mm, ss);
}

export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const startOfDay = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const mondayOf = d => { const x = startOfDay(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };

export function fmtDur(s) {
  if (s == null || !isFinite(s)) return '—';
  s = Math.round(s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}
export function fmtHours(s) {
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  return h ? `${h}h${pad(m)}` : `${m} min`;
}
// secondes par km → "5:12"
export function fmtPace(spk) {
  if (!spk || !isFinite(spk)) return '—';
  const r = Math.round(spk);
  return `${Math.floor(r / 60)}:${pad(r % 60)}`;
}
export const paceOf = speed => (speed > 0 ? 1000 / speed : null);
export const km = m => (m == null ? '—' : (m / 1000).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
export const int = n => (n == null || !isFinite(n) ? '—' : Math.round(n).toLocaleString('fr-FR'));

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
export const shortDate = d => `${d.getDate()} ${MOIS[d.getMonth()]}`;
export const dayDate = d => `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`;
export const monthName = i => MOIS[i];
export const longDate = d => d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

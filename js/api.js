// Client minimal de l'API Intervals.icu (appelée directement depuis le navigateur).
// Auth : Basic avec l'utilisateur littéral "API_KEY" et ta clé comme mot de passe.

const BASE = 'https://intervals.icu/api/v1';
export const RUN_TYPES = ['Run', 'TrailRun', 'VirtualRun'];

export class IntervalsClient {
  constructor(athleteId, apiKey) {
    this.athlete = athleteId.trim();
    this.auth = 'Basic ' + btoa('API_KEY:' + apiKey.trim());
  }

  async get(path, params = {}) {
    const url = new URL(BASE + path);
    for (const [k, v] of Object.entries(params)) if (v != null) url.searchParams.set(k, v);
    let res;
    try {
      res = await fetch(url, { headers: { Authorization: this.auth, Accept: 'application/json' } });
    } catch (e) {
      throw new Error("Impossible de joindre Intervals.icu (réseau coupé, ou appel bloqué par le navigateur).");
    }
    if (res.status === 401 || res.status === 403) throw new Error('Intervals a refusé l\'accès : vérifie ton ID athlète (il commence par "i") et ta clé API.');
    if (res.status === 404) throw new Error('Athlète introuvable : vérifie ton ID athlète.');
    if (res.status === 429) throw new Error('Trop de requêtes vers Intervals. Réessaie dans une minute.');
    if (!res.ok) throw new Error(`Intervals a répondu ${res.status}.`);
    return res.json();
  }

  athleteProfile() { return this.get(`/athlete/${this.athlete}`); }

  activities(oldest, newest) {
    return this.get(`/athlete/${this.athlete}/activities`, { oldest, newest });
  }

  wellness(oldest, newest) {
    return this.get(`/athlete/${this.athlete}/wellness`, { oldest, newest, fields: 'id,ctl,atl,rampRate' });
  }

  paceCurves() {
    return this.get(`/athlete/${this.athlete}/pace-curves`, { type: 'Run', curves: '1y,all' });
  }

  activity(id) { return this.get(`/activity/${id}`); }

  streams(id) {
    return this.get(`/activity/${id}/streams.json`, { types: 'time,distance,velocity_smooth,heartrate,altitude,latlng' });
  }
}

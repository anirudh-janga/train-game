// Player preferences, kept apart from the valley's save.
const KEY = 'inkwell-settings';
const DEFAULTS = { music: true, sound: true, volume: 0.7, season: 'real', time: 'real', weather: 'real' };

let cur = { ...DEFAULTS };
try { cur = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* private mode */ }
const subs = [];

export const settings = {
  get: (k) => cur[k],
  set(k, v) {
    cur[k] = v;
    try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch (e) { /* ignore */ }
    for (const fn of subs) fn(k, v);
  },
  on: (fn) => subs.push(fn),
};

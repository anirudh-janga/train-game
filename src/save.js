// The valley is saved in localStorage, one save per valley seed, plus a pointer
// to the last valley played. Opening a ?seed= link never overwrites another valley.
const PREFIX = 'inkwell-pixel-v1:';
const LAST = 'inkwell-pixel-v1:last';

export function load(seed) {
  try {
    const s = seed ?? parseInt(localStorage.getItem(LAST), 10);
    if (!s) return null;
    const raw = localStorage.getItem(PREFIX + s);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function save(data) {
  try {
    localStorage.setItem(PREFIX + data.seed, JSON.stringify(data));
    localStorage.setItem(LAST, String(data.seed));
    return true;
  } catch {
    return false;
  }
}

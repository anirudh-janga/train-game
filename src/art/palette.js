import { settings } from '../settings.js';
// The valley's palette: warm, saturated and a little dusty, like a farm game.
export const C = {
  ink: '#2a1d1b',
  ink2: '#3d2a24',
  white: '#fffaf0',
  cream: '#f4e7c5',
  paper: '#e8d4a6',
  // wood
  wood0: '#4a2c1f', wood1: '#6e4128', wood2: '#93592f', wood3: '#b87a3f', wood4: '#d9a35a',
  // stone
  st0: '#3e3c47', st1: '#5d5b68', st2: '#7f7c88', st3: '#a6a2ab', st4: '#cfcad0',
  // water
  w0: '#1f4f7a', w1: '#2a6c9c', w2: '#3d8cbf', w3: '#6cb4d9', w4: '#b4e3f0',
  // sand & dirt
  sa0: '#b58d52', sa1: '#d6b36f', sa2: '#ead08f', sa3: '#f6e4ae',
  d0: '#5c3a22', d1: '#7c5130', d2: '#9b6a3e', d3: '#bb8a52',
  // reds, yellows, blues, purples (flowers, roofs, paint)
  r0: '#6e1f22', r1: '#a3302c', r2: '#d24a35', r3: '#f07a4f',
  y0: '#a8701c', y1: '#e0a52b', y2: '#f7d04a', y3: '#fff08a',
  b0: '#28366e', b1: '#3e57a8', b2: '#5f84d6', b3: '#9cc0f0',
  p0: '#4c2a64', p1: '#7a4396', p2: '#a96cc4', p3: '#d6a8e6',
  pk1: '#d9668f', pk2: '#f29bb8', pk3: '#ffd0de',
  o1: '#c9612a', o2: '#ea8a3a', o3: '#f5b85a',
  snow0: '#9fb3c8', snow1: '#c9d8e6', snow2: '#e8f0f7', snow3: '#ffffff',
};

// Season-specific ground and foliage ramps (dark → light).
export const SEASON = {
  spring: {
    grass: ['#2f6b34', '#3f8a3c', '#57a845', '#7cc556', '#a9dc72'],
    forest: ['#26532c', '#336d35', '#448a3e'],
    leaf: ['#285a2c', '#3c7c34', '#5aa140', '#86c55a', '#b6e07c'],
    pine: ['#1e4430', '#2b5e3c', '#3d7a48', '#5a9a5a'],
    flowers: ['#f29bb8', '#ffffff', '#f7d04a', '#9cc0f0', '#d6a8e6'],
    blossom: ['#b3507a', '#d9668f', '#f29bb8', '#ffd0de', '#fff0f5'],
  },
  summer: {
    grass: ['#2c5f2c', '#3a7c33', '#4f9a3b', '#6cb547', '#96cf5c'],
    forest: ['#224b26', '#2f652f', '#3f7f38'],
    leaf: ['#244f27', '#336d2e', '#4a8c36', '#6aad44', '#93cc5a'],
    pine: ['#1b3f2c', '#285938', '#387343', '#4f8f52'],
    flowers: ['#f07a4f', '#f7d04a', '#ffffff', '#d24a35', '#5f84d6'],
    blossom: ['#244f27', '#336d2e', '#4a8c36', '#6aad44', '#93cc5a'],
  },
  autumn: {
    grass: ['#5a5a2a', '#76712f', '#94873a', '#b39f48', '#d0b960'],
    forest: ['#4c4424', '#62582b', '#7a6c33'],
    leaf: ['#6e2a1c', '#a3402a', '#d06a2c', '#ea9a3a', '#f5c45a'],
    pine: ['#1e4030', '#2a573a', '#3a6f44', '#558650'],
    flowers: ['#ea8a3a', '#a96cc4', '#f7d04a', '#fff0c0', '#d24a35'],
    blossom: ['#6e2a1c', '#a3402a', '#c9612a', '#ea8a3a', '#f5b85a'],
  },
  winter: {
    grass: ['#8fa3b8', '#b4c6d6', '#d3e0ea', '#e8f0f7', '#ffffff'],
    forest: ['#9fb0c0', '#bccbd8', '#d6e1ea'],
    leaf: ['#4a3a34', '#5f4a40', '#77604f', '#8f7762', '#a8907a'],
    pine: ['#1f3c34', '#2c5244', '#3e6a56', '#e8f0f7'],
    flowers: ['#ffffff', '#e8f0f7', '#c9d8e6', '#ffffff', '#d24a35'],
    blossom: ['#4a3a34', '#5f4a40', '#77604f', '#8f7762', '#a8907a'],
  },
};

export const SEASON_NAMES = ['spring', 'summer', 'autumn', 'winter'];

// Southern-hemisphere time zones flip the calendar.
const SOUTHERN_TZ = /^(Australia|Antarctica|Pacific\/(Auckland|Chatham|Fiji|Tongatapu|Apia|Noumea)|America\/(Sao_Paulo|Argentina|Santiago|Montevideo|Asuncion|La_Paz|Lima)|Africa\/(Johannesburg|Maputo|Harare|Windhoek|Gaborone|Maseru|Mbabane|Lusaka|Blantyre)|Indian\/(Mauritius|Reunion|Antananarivo))/;

export function isSouthern() {
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* old browsers */ }
  return SOUTHERN_TZ.test(tz);
}

// The valley follows the player's real season (a ?season= override helps testing).
export function realSeason(date = new Date()) {
  const q = new URLSearchParams(location.search).get('season');
  if (SEASON_NAMES.includes(q)) return q;
  const pick = settings.get('season');
  if (SEASON_NAMES.includes(pick)) return pick;
  let m = date.getMonth();
  if (isSouthern()) m = (m + 6) % 12;
  if (m >= 2 && m <= 4) return 'spring';
  if (m >= 5 && m <= 7) return 'summer';
  if (m >= 8 && m <= 10) return 'autumn';
  return 'winter';
}

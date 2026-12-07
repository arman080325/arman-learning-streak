#!/usr/bin/env node
/**
 * quest-engine.js — the 8-bit game engine behind README.md
 *
 *   node scripts/quest-engine.js
 *
 * Reads every daily-logs/YYYY-MM-DD.md and renders the arcade visuals in assets/arcade/:
 *   title.svg     title screen  (1UP = current chain, HI-SCORE = longest chain, CREDITS = logs)
 *   player.svg    character sheet (level + XP earned from logs, one stat bar per track)
 *   overworld.svg world map, one zone per month, the player walks to the latest zone
 *   savedata.svg  every day as a block: brighter block = more tracks worked, red X = no log
 *   trophies.svg  achievements, unlocked from the real log history
 *   credits.svg   end-credits roll
 *   divider.svg   power-bar divider
 * then rewrites the block between <!-- QUEST-STATS:START --> and <!-- QUEST-STATS:END --> in README.md.
 *
 * Everything is drawn with a hand-made 5x7 pixel font and pixel sprites. No dependencies.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const LOG_DIR = path.join(ROOT, 'daily-logs');
const OUT = path.join(ROOT, 'assets', 'arcade');
const README = path.join(ROOT, 'README.md');

const P = {
  ink: '#0B0618', night: '#140A2E', deep: '#1E1045', grid: '#2A1A5E', purple: '#7C3AED',
  pink: '#FF4FD8', cyan: '#3DF5FF', yellow: '#FFD93D', lime: '#7CFF4F', orange: '#FF8A3D',
  red: '#FF4F6D', white: '#F5F3FF', dim: '#8B7FC7', gray: '#4B4570', skin: '#F4C095',
};
const MONO = "'JetBrains Mono','Fira Code',Consolas,'Courier New',monospace";
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/* ================= pixel font (5x7, hand-drawn) ================= */
const FONT = Object.fromEntries(Object.entries({
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110',
  C: '01110 10001 10000 10000 10000 10001 01110', D: '11110 10001 10001 10001 10001 10001 11110',
  E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000',
  G: '01110 10001 10000 10111 10001 10001 01111', H: '10001 10001 10001 11111 10001 10001 10001',
  I: '01110 00100 00100 00100 00100 00100 01110', J: '00111 00010 00010 00010 00010 10010 01100',
  K: '10001 10010 10100 11000 10100 10010 10001', L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 10001 11001 10101 10011 10001 10001',
  O: '01110 10001 10001 10001 10001 10001 01110', P: '11110 10001 10001 11110 10000 10000 10000',
  Q: '01110 10001 10001 10001 10101 10010 01101', R: '11110 10001 10001 11110 10100 10010 10001',
  S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100',
  U: '10001 10001 10001 10001 10001 10001 01110', V: '10001 10001 10001 10001 10001 01010 00100',
  W: '10001 10001 10001 10101 10101 10101 01010', X: '10001 10001 01010 00100 01010 10001 10001',
  Y: '10001 10001 01010 00100 00100 00100 00100', Z: '11111 00001 00010 00100 01000 10000 11111',
  0: '01110 10001 10011 10101 11001 10001 01110', 1: '00100 01100 00100 00100 00100 00100 01110',
  2: '01110 10001 00001 00010 00100 01000 11111', 3: '11110 00001 00001 01110 00001 00001 11110',
  4: '00010 00110 01010 10010 11111 00010 00010', 5: '11111 10000 11110 00001 00001 10001 01110',
  6: '00110 01000 10000 11110 10001 10001 01110', 7: '11111 00001 00010 00100 01000 01000 01000',
  8: '01110 10001 10001 01110 10001 10001 01110', 9: '01110 10001 10001 01111 00001 00010 01100',
  ' ': '00000 00000 00000 00000 00000 00000 00000', '.': '00000 00000 00000 00000 00000 01100 01100',
  ':': '00000 01100 01100 00000 01100 01100 00000', '-': '00000 00000 00000 11111 00000 00000 00000',
  '/': '00001 00010 00010 00100 01000 01000 10000', '!': '00100 00100 00100 00100 00100 00000 00100',
  '?': '01110 10001 00001 00010 00100 00000 00100', "'": '00100 00100 01000 00000 00000 00000 00000',
  '%': '11001 11010 00010 00100 01000 01011 10011', '+': '00000 00100 00100 11111 00100 00100 00000',
  '>': '01000 00100 00010 00001 00010 00100 01000', '<': '00010 00100 01000 10000 01000 00100 00010',
  '#': '01010 01010 11111 01010 11111 01010 01010', '*': '00000 10101 01110 11111 01110 10101 00000',
  '(': '00010 00100 01000 01000 01000 00100 00010', ')': '01000 00100 00010 00010 00010 00100 01000',
  ',': '00000 00000 00000 00000 01100 00100 01000', '=': '00000 00000 11111 00000 11111 00000 00000',
  '&': '01100 10010 10100 01000 10101 10010 01101',
}).map(([k, v]) => [k, v.split(' ')]));

const f = (n) => +n.toFixed(2);
const glyphs = (s) => [...String(s).toUpperCase()];
const textW = (s, k) => glyphs(s).length * 6 * k - k;

function px(str, x, y, k, fill, anchor = 'start', extra = '') {
  const g = glyphs(str);
  const x0 = anchor === 'middle' ? x - textW(str, k) / 2 : anchor === 'end' ? x - textW(str, k) : x;
  let d = '';
  g.forEach((ch, i) => {
    (FONT[ch] || FONT['?']).forEach((row, r) => {
      for (let c = 0; c < 5;) {
        if (row[c] !== '1') { c++; continue; }
        let e = c; while (e < 5 && row[e] === '1') e++;
        d += `M${f(x0 + (i * 6 + c) * k)} ${f(y + r * k)}h${f((e - c) * k)}v${f(k)}h${f(-(e - c) * k)}z`;
        c = e;
      }
    });
  });
  return `<path d="${d}" fill="${fill}" ${extra}/>`;
}
// pixel text with a hard drop shadow
const pxs = (str, x, y, k, fill, anchor = 'start', shadow = P.ink) =>
  px(str, x + k, y + k, k, shadow, anchor) + px(str, x, y, k, fill, anchor);

/* ================= sprites ================= */
const CODER = [ // 14 x 14 — hooded coder at a laptop
  '....KKKKKK....',
  '...KHHHHHHK...',
  '..KHHHHHHHHK..',
  '..KHSSSSSSHK..',
  '..KHSKSSKSHK..',
  '..KHSSSSSSHK..',
  '...KSSSSSSK...',
  '....KKSSKK....',
  '..KKCCCCCCKK..',
  '.KCCCCCCCCCCK.',
  'KCCKLLLLLLKCCK',
  'KSSKLGGGGLKSSK',
  '.KKKLLLLLLKKK.',
  '...KKKKKKKK...',
];
const CODER_PAL = { K: P.ink, H: P.purple, S: P.skin, C: P.pink, L: '#B8B5D6', G: P.lime };
const TROPHY = [
  '.KKKKKKKKKK.',
  'KYYWYYYYYYYK',
  'KYWYYYYYYYYK',
  '.KYYYYYYYYK.',
  '..KYYYYYYK..',
  '...KYYYYK...',
  '....KYYK....',
  '.....KK.....',
  '....KYYK....',
  '...KYYYYK...',
  '..KKKKKKKK..',
];
const CASTLE = [
  'K.K.K....K.K.K',
  'KKKKK....KKKKK',
  'KWWWK....KWWWK',
  'KWWWKKKKKKWWWK',
  'KWWWWWWWWWWWWK',
  'KWWWWKKKKWWWWK',
  'KWWWWKYYKWWWWK',
  'KWWWWKYYKWWWWK',
  'KKKKKKKKKKKKKK',
];
const HEART = ['.RR.RR.', 'RRRRRRR', 'RRRRRRR', '.RRRRR.', '..RRR..', '...R...'];

function sprite(rows, pal, x, y, k, extra = '') {
  const byColor = {};
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length;) {
      const ch = row[c];
      if (ch === '.' || !pal[ch]) { c++; continue; }
      let e = c; while (e < row.length && row[e] === ch) e++;
      (byColor[ch] = byColor[ch] || []).push(`M${f(x + c * k)} ${f(y + r * k)}h${f((e - c) * k)}v${f(k)}h${f(-(e - c) * k)}z`);
      c = e;
    }
  });
  return `<g ${extra}>${Object.entries(byColor).map(([ch, d]) => `<path d="${d.join('')}" fill="${pal[ch]}"${ch === 'G' ? ' class="glow"' : ''}/>`).join('')}</g>`;
}

/* ================= dates + logs ================= */
const DAY = 86400000;
const parse = (s) => new Date(s + 'T00:00:00Z');
const iso = (d) => d.toISOString().slice(0, 10);
const add = (d, n) => new Date(d.getTime() + n * DAY);
const diff = (a, b) => Math.round((b - a) / DAY);
const dd = (d) => `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
const pretty = (d) => `${d.getUTCDate()} ${MON[d.getUTCMonth()][0]}${MON[d.getUTCMonth()].slice(1).toLowerCase()} ${d.getUTCFullYear()}`;
const pad = (n, w = 3) => String(n).padStart(w, '0');

const WORK = /(chapter|class|part\s*\d|lecture|day\s*\d|java|c\+\+|css|html|javascript|\bjs\b|linux|nvh|network|bit|pointer|array|pattern|flexbox|osi|port|project|portfolio|website|gitatlas|netscope|devvault|devspace|seo|issue|notes|prep|exam|test|interview|hackquest|code|coding|worked|completed|upto|revis|built|learn|lab)/i;
const EMPTY = /^(nothing|none|nil|null|n\/a)\b/i;

function readLog(file) {
  const md = fs.readFileSync(file, 'utf8').replace(/\r/g, '');
  const flags = [0, 0, 0, 0]; // web/build · dsa · security · lore (youtube)
  for (const s of md.split(/\n## /)) {
    const head = s.split('\n')[0];
    const sec = head.match(/Section ([1234])\b/);
    if (!sec) continue;
    const i = +sec[1] - 1;
    if (i < 3) {
      const m = s.match(/\*\*Topic\(s\) covered today:\*\*\n([\s\S]*?)(\n\s*\n|\n\*\*)/);
      const bullets = m ? m[1].split('\n').map((l) => l.replace(/^\s*-\s*/, '').trim()) : [];
      if (bullets.some((b) => b && !b.startsWith('<img') && !b.startsWith('[') && !EMPTY.test(b) && WORK.test(b))) flags[i] = 1;
    } else {
      const rows = s.split('\n').filter((l) => /^\|\s*\d+\s*\|/.test(l));
      if (rows.some((r) => r.split('|').slice(2).some((c) => c.trim()))) flags[3] = 1;
    }
  }
  const tracks = flags.reduce((a, b) => a + b, 0);
  return { flags, tracks, level: 1 + Math.min(tracks, 3) };
}

const logs = fs.readdirSync(LOG_DIR).filter((x) => /^\d{4}-\d{2}-\d{2}\.md$/.test(x)).sort()
  .map((x) => ({ date: x.slice(0, 10), ...readLog(path.join(LOG_DIR, x)) }));
if (!logs.length) { console.error('No daily logs found in', LOG_DIR); process.exit(1); }

const byDate = new Map(logs.map((l) => [l.date, l]));
const first = parse(logs[0].date), last = parse(logs.at(-1).date);
const span = diff(first, last) + 1;
const runs = [];
for (let i = 0, s = 0; i < logs.length; i++) {
  const nx = logs[i + 1];
  if (!nx || diff(parse(logs[i].date), parse(nx.date)) !== 1) {
    runs.push({ len: i - s + 1, from: parse(logs[s].date), to: parse(logs[i].date) }); s = i + 1;
  }
}
const best = runs.reduce((a, b) => (b.len > a.len ? b : a));
const cur = runs.at(-1);
const missed = span - logs.length;
const coverage = (logs.length / span) * 100;
const trackDays = [0, 1, 2, 3].map((i) => logs.filter((l) => l.flags[i]).length);
const workDays = logs.filter((l) => l.tracks > 0).length;
const multiDays = logs.filter((l) => l.tracks >= 2).length;
const perMonth = {};
for (const l of logs) perMonth[l.date.slice(0, 7)] = (perMonth[l.date.slice(0, 7)] || 0) + 1;
const daysIn = (k) => { const [y, m] = k.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
const perfectMonths = Object.keys(perMonth).filter((k) => perMonth[k] === daysIn(k));

// XP: 10 per log written + 15 per track with real work. Level L needs 50·(L-1)·L XP.
const xp = logs.length * 10 + logs.reduce((a, l) => a + l.tracks, 0) * 15;
let level = 1; while (50 * level * (level + 1) <= xp) level++;
const xpFloor = 50 * (level - 1) * level, xpNext = 50 * level * (level + 1);

/* ================= trophies ================= */
const chainDate = (n) => { const r = runs.find((x) => x.len >= n); return r ? add(r.from, n - 1) : null; };
const countDate = (n) => (logs.length >= n ? parse(logs[n - 1].date) : null);
const firstMulti = logs.find((l) => l.tracks >= 3);
const TROPHIES = [
  { name: 'FIRST LOG', got: countDate(1), need: '1 LOG' },
  ...[7, 21, 30, 60, 90].map((n) => ({ name: `${n}-DAY RUN`, got: chainDate(n), prog: [best.len, n] })),
  { name: 'CENTURY', got: countDate(100), prog: [logs.length, 100] },
  { name: '180 CLUB', got: countDate(180), prog: [logs.length, 180] },
  { name: 'FULL MONTH', got: perfectMonths.length ? add(parse(perfectMonths[0] + '-01'), daysIn(perfectMonths[0]) - 1) : null,
    note: perfectMonths.length ? `X${perfectMonths.length} ${perfectMonths.map((k) => MON[+k.slice(5) - 1]).join(' ')}` : null, prog: [Math.max(...Object.values(perMonth)), 31] },
  { name: 'COMEBACK', got: runs.length > 1 ? runs[1].from : null, note: `X${runs.length - 1} RESTARTS`, prog: [runs.length - 1, 1] },
  { name: 'MULTICLASS', got: firstMulti ? parse(firstMulti.date) : null, note: `X${logs.filter((l) => l.tracks >= 3).length} DAYS`, prog: [0, 1] },
  { name: 'YEAR ONE', got: countDate(365), prog: [logs.length, 365] },
];
const unlocked = TROPHIES.filter((t) => t.got).length;

/* ================= svg helpers ================= */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const open = (w, h, label, css = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}" shape-rendering="crispEdges">
<title>${esc(label)}</title>
<style>
  .blink { animation: blink 1.1s steps(1) infinite; }
  @keyframes blink { 50% { opacity: 0; } }
  .glow { animation: glow 0.8s steps(1) infinite; }
  @keyframes glow { 50% { fill: ${P.cyan}; } }
  .bob { animation: bob 0.9s steps(1) infinite; }
  @keyframes bob { 50% { transform: translateY(-3px); } }
  ${css}
</style>
<defs>
  <pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="2" fill="#000" opacity="0.22"/></pattern>
  <radialGradient id="vig" cx="0.5" cy="0.5" r="0.75"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/></radialGradient>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.night}"/><stop offset="1" stop-color="${P.deep}"/></linearGradient>
</defs>
`;
const frame = (w, h) => `<rect width="${w}" height="${h}" fill="url(#sky)"/>`;
const fx = (w, h) => `<rect width="${w}" height="${h}" fill="url(#scan)" pointer-events="none"/><rect width="${w}" height="${h}" fill="url(#vig)"/>
<rect x="3" y="3" width="${w - 6}" height="${h - 6}" fill="none" stroke="${P.pink}" stroke-width="6"/>
<rect x="10" y="10" width="${w - 20}" height="${h - 20}" fill="none" stroke="${P.ink}" stroke-width="2"/>
<path d="M0 0h12v6h-6v6h-6zM${w} 0h-12v6h6v6h6zM0 ${h}h12v-6h-6v-6h-6zM${w} ${h}h-12v-6h6v-6h6z" fill="${P.ink}"/>`;

function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function stars(w, h, n, seed) {
  const r = rng(seed); let s = '';
  for (let i = 0; i < n; i++) {
    const x = Math.round(r() * w), y = Math.round(r() * h), z = r() < 0.2 ? 3 : 2;
    const c = [P.white, P.cyan, P.yellow, P.pink][Math.floor(r() * 4)];
    s += `<rect x="${x}" y="${y}" width="${z}" height="${z}" fill="${c}"><animate attributeName="opacity" values="1;0.15;1" dur="${(1.5 + r() * 3).toFixed(1)}s" begin="${(r() * 2).toFixed(1)}s" repeatCount="indefinite"/></rect>`;
  }
  return s;
}
function mountains(w, base, amp, step, color, seed) {
  const r = rng(seed); let d = `M0 ${base}`; let h = amp / 2;
  for (let x = 0; x <= w; x += step) { h = Math.max(8, Math.min(amp, h + (r() - 0.5) * amp * 0.6)); d += `V${Math.round(base - h)}H${x + step}`; }
  return `<path d="${d}V${base}Z" fill="${color}"/>`;
}
function segBar(x, y, n, filled, segW, h, color, delay0) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const on = i < filled;
    s += `<rect x="${x + i * (segW + 3)}" y="${y}" width="${segW}" height="${h}" fill="${on ? color : P.grid}"${on ? ` class="seg" style="animation-delay:${(delay0 + i * 0.05).toFixed(2)}s"` : ''}/>`;
  }
  return s;
}

/* ================= 1. title screen ================= */
function titleScreen() {
  const W = 960, H = 440;
  const coin = `<g transform="translate(818 262)">
      <rect width="44" height="44" fill="${P.yellow}"/><rect width="44" height="4" fill="#FFF3A8"/><rect width="4" height="44" fill="#FFF3A8"/>
      <rect y="40" width="44" height="4" fill="#B88A00"/><rect x="40" width="4" height="44" fill="#B88A00"/>
      ${px('?', 13, 8, 4, P.ink)}
      <g class="coin"><rect x="14" y="-34" width="16" height="22" fill="${P.yellow}"/><rect x="18" y="-30" width="8" height="14" fill="#FFF3A8"/></g>
    </g>`;
  return `${open(W, H, `Title screen: Arman's Learning Streak — 1UP ${cur.len}, HI-SCORE ${best.len}, CREDITS ${logs.length}`, `
  .brick { animation: run 1.2s linear infinite; }
  @keyframes run { to { transform: translateX(-32px); } }
  .coin { animation: coin 2.4s steps(6) infinite; }
  @keyframes coin { 0% { transform: translateY(30px); opacity: 0; } 15% { opacity: 1; } 40% { transform: translateY(-14px); opacity: 1; } 55%,100% { transform: translateY(-14px); opacity: 0; } }
  .bit { animation: bit 2s steps(8) infinite; }
  @keyframes bit { from { transform: translateY(0); opacity: 1; } to { transform: translateY(-48px); opacity: 0; } }
  .title { animation: float 2.4s steps(2) infinite; }
  @keyframes float { 50% { transform: translateY(-4px); } }`)}
  ${frame(W, H)}
  ${stars(W, 300, 80, 178)}
  ${mountains(W, 372, 120, 24, '#24124F', 7)}
  ${mountains(W, 372, 70, 16, '#341A6E', 21)}
  <g class="brick">${Array.from({ length: 32 }, (_, i) => `<rect x="${i * 32}" y="372" width="31" height="15" fill="#B4532A"/><rect x="${i * 32 + 16}" y="388" width="31" height="15" fill="#B4532A"/><rect x="${i * 32 - 16}" y="388" width="31" height="15" fill="#B4532A"/><rect x="${i * 32}" y="404" width="31" height="15" fill="#8E3F1E"/><rect x="${i * 32}" y="420" width="31" height="15" fill="#8E3F1E"/>`).join('')}</g>
  <rect y="370" width="${W}" height="3" fill="${P.lime}"/>

  ${pxs('1UP', 48, 30, 3, P.pink)}${pxs(pad(cur.len), 48, 58, 3, P.white)}
  ${pxs('HI-SCORE', W / 2, 30, 3, P.yellow, 'middle')}${pxs(pad(best.len), W / 2, 58, 3, P.white, 'middle')}
  ${pxs('CREDITS', W - 48, 30, 3, P.cyan, 'end')}${pxs(pad(logs.length), W - 48, 58, 3, P.white, 'end')}

  <g class="title">
    ${pxs("ARMAN'S", W / 2, 102, 3, P.yellow, 'middle')}
    ${px('LEARNING', W / 2 + 6, 136, 8, P.ink, 'middle')}${px('LEARNING', W / 2, 130, 8, P.pink, 'middle')}
    ${px('STREAK', W / 2 + 6, 208, 8, P.ink, 'middle')}${px('STREAK', W / 2, 202, 8, P.cyan, 'middle')}
  </g>
  <g class="blink">${pxs('> PRESS START <', W / 2, 296, 3, P.white, 'middle')}</g>
  ${px(`DAY ${span} . EST ${dd(first)} ${first.getUTCFullYear()} . ONE LOG A DAY`, W / 2, 334, 2, P.dim, 'middle')}

  <g class="bob">${sprite(CODER, CODER_PAL, 96, 300, 5)}</g>
  ${[0, 1, 2].map((i) => `<rect class="bit" style="animation-delay:${i * 0.6}s" x="${118 + i * 14}" y="292" width="6" height="6" fill="${[P.lime, P.cyan, P.yellow][i]}"/>`).join('')}
  ${coin}
  ${fx(W, H)}
</svg>
`;
}

/* ================= 2. character sheet ================= */
function playerSheet() {
  const W = 960, H = 330;
  const stats = [
    ['WEB', trackDays[0], logs.length, P.pink, `${trackDays[0]} DAYS`],
    ['DSA', trackDays[1], logs.length, P.cyan, `${trackDays[1]} DAYS`],
    ['SEC', trackDays[2], logs.length, P.lime, `${trackDays[2]} DAYS`],
    ['LORE', trackDays[3], logs.length, P.orange, `${trackDays[3]} DAYS`],
    ['HP', coverage, 100, P.red, `${coverage.toFixed(1)}%`],
    ['COMBO', cur.len, best.len, P.yellow, `${cur.len}/${best.len}`],
  ];
  const rows = stats.map(([k, v, max, c, label], i) => {
    const y = 48 + i * 42;
    const filled = Math.max(v > 0 ? 1 : 0, Math.round((v / max) * 20));
    return `${pxs(k, 486, y + 2, 2, c)}${segBar(572, y, 20, filled, 12, 16, c, 0.3 + i * 0.25)}${px(label, 920, y + 2, 2, P.white, 'end')}`;
  }).join('');
  const xpPct = (xp - xpFloor) / (xpNext - xpFloor);
  return `${open(W, H, `Character sheet: Arman, level ${level}, ${xp} XP`, `
  .seg { animation: on .15s steps(1) backwards; }
  @keyframes on { from { opacity: 0; } }`)}
  ${frame(W, H)}
  ${stars(W, H, 30, 42)}
  <rect x="36" y="36" width="140" height="140" fill="${P.ink}"/><rect x="40" y="40" width="132" height="132" fill="${P.grid}"/>
  <g class="bob">${sprite(CODER, CODER_PAL, 50, 52, 8)}</g>
  ${pxs('PLAYER 1', 200, 42, 2, P.dim)}
  ${pxs('ARMAN', 200, 66, 5, P.white)}
  ${pxs(`LV ${pad(level, 2)}`, 200, 116, 4, P.yellow)}
  <text x="200" y="166" fill="${P.dim}" font-family="${MONO}" font-size="13">class: Dev-Sec Hybrid · B.Tech CSE</text>
  ${pxs('XP', 36, 206, 3, P.lime)}
  ${segBar(80, 204, 24, Math.round(xpPct * 24), 13, 20, P.lime, 0.2)}
  ${px(`${xp} / ${xpNext}`, 36, 244, 2, P.white)}
  ${px(`NEXT: LV ${level + 1}`, 36, 266, 2, P.dim)}
  <text x="36" y="300" fill="${P.dim}" font-family="${MONO}" font-size="11">+10 XP per log · +15 XP per track with real work</text>
  <rect x="456" y="30" width="3" height="${H - 60}" fill="${P.grid}"/>
  ${rows}
  ${fx(W, H)}
</svg>
`;
}

/* ================= 3. overworld ================= */
const ZONES = {
  '2026-06': 'FOUNDATION FIELDS', '2026-07': 'GAUNTLET GORGE', '2026-08': "BUILDER'S FORGE",
  '2026-09': 'STORM PASS', '2026-10': 'PLACEMENT PEAKS', '2026-11': 'DEVVAULT DUNGEON', '2026-12': 'HACKQUEST KEEP',
};
function overworld() {
  const W = 960, H = 400;
  const keys = Object.keys(perMonth).slice(-7);
  const n = keys.length;
  const pts = keys.map((k, i) => ({ k, x: n === 1 ? W / 2 : 90 + (i * (W - 270)) / (n - 1), y: i % 2 ? 282 : 172 }));
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < n; i++) { const a = pts[i - 1], b = pts[i]; const mx = (a.x + b.x) / 2; d += ` C${mx} ${a.y} ${mx} ${b.y} ${b.x} ${b.y}`; }
  const nodes = pts.map((p, i) => {
    const c = perMonth[p.k], full = c === daysIn(p.k), isLast = i === n - 1;
    const color = full ? P.yellow : c >= 28 ? P.cyan : P.pink;
    const up = i % 2 === 0;
    const ly = up ? p.y - 66 : p.y + 34;
    const zone = ZONES[p.k] || `ZONE ${i + 1}`;
    return `
    <rect x="${p.x - 20}" y="${p.y - 20}" width="40" height="40" fill="${P.ink}"/>
    <rect x="${p.x - 17}" y="${p.y - 17}" width="34" height="34" fill="${color}"/>
    <rect x="${p.x - 17}" y="${p.y - 17}" width="34" height="4" fill="#FFFFFF" opacity="0.45"/>
    <rect x="${p.x - 17}" y="${p.y + 13}" width="34" height="4" fill="#000" opacity="0.3"/>
    ${full ? px('*', p.x, p.y - 7, 2, P.ink, 'middle') : px(String(i + 1), p.x, p.y - 7, 2, P.ink, 'middle')}
    ${isLast ? `<rect x="${p.x - 26}" y="${p.y - 26}" width="52" height="52" fill="none" stroke="${P.white}" stroke-width="3" class="blink"/>` : ''}
    ${pxs(MON[+p.k.slice(5) - 1], p.x, ly, 2, color, 'middle')}
    <text x="${p.x}" y="${up ? ly - 8 : ly + 30}" text-anchor="middle" fill="${P.white}" font-family="${MONO}" font-size="11" font-weight="700">${esc(zone)}</text>
    <text x="${p.x}" y="${up ? ly - 22 : ly + 44}" text-anchor="middle" fill="${P.dim}" font-family="${MONO}" font-size="10">${c}/${daysIn(p.k)} logs</text>`;
  }).join('');
  const lp = pts.at(-1);
  const cloud = (x, y, k, dur) => `<g><animateTransform attributeName="transform" type="translate" values="0 0;${W + 120} 0" dur="${dur}s" repeatCount="indefinite"/>${sprite(['..WWWW..', '.WWWWWWW', 'WWWWWWWW'], { W: '#3B2A7A' }, x, y, k)}</g>`;
  return `${open(W, H, `Overworld map: ${n} monthly zones, player at ${ZONES[lp.k] || 'the latest zone'}`, `
  .road { animation: march 1s linear infinite; }
  @keyframes march { to { stroke-dashoffset: -24; } }`)}
  ${frame(W, H)}
  ${stars(W, H, 40, 9)}
  ${cloud(-140, 40, 6, 40)}${cloud(-520, 300, 5, 55)}
  ${pxs('WORLD 2026', 36, 30, 3, P.yellow)}
  <text x="236" y="46" fill="${P.dim}" font-family="${MONO}" font-size="12">one zone per month · ★ = every day logged</text>
  <path d="${d}" fill="none" stroke="${P.ink}" stroke-width="20" stroke-linecap="square"/>
  <path d="${d}" fill="none" stroke="#3B2A7A" stroke-width="14" stroke-linecap="square"/>
  <path class="road" d="${d}" fill="none" stroke="${P.yellow}" stroke-width="4" stroke-dasharray="12 12" stroke-linecap="square"/>
  ${nodes}
  ${sprite(CASTLE, { K: P.ink, W: '#C9C3F0', Y: P.yellow }, lp.x + 34, lp.y - 18, 4)}
  <g>
    <animateMotion path="${d}" dur="9s" keyPoints="0;1;1" keyTimes="0;0.8;1" calcMode="linear" repeatCount="indefinite"/>
    <g class="bob">${sprite(CODER, CODER_PAL, -14, -46, 2)}</g>
  </g>
  ${fx(W, H)}
</svg>
`;
}

/* ================= 4. save data ================= */
function saveData() {
  const W = 960;
  const startMon = add(first, -((first.getUTCDay() + 6) % 7));
  const weeks = Math.ceil((diff(startMon, last) + 1) / 7);
  const gap = 3, cell = Math.max(8, Math.min(20, Math.floor(600 / weeks) - gap)), step = cell + gap;
  const gx = 74, gy = 96, H = gy + 7 * step + 86;
  const fills = [null, '#4A3594', P.cyan, P.pink, P.yellow];
  let cells = '', labels = '', lastMonth = -1;
  for (let w = 0; w < weeks; w++) {
    const ws = add(startMon, w * 7);
    let lab = ws < first ? first : ws;
    for (let k = 0; k < 7; k++) { const x = add(ws, k); if (x.getUTCDate() === 1 && x <= last) lab = x; }
    if (lab.getUTCMonth() !== lastMonth) { lastMonth = lab.getUTCMonth(); labels += px(MON[lastMonth], gx + w * step, gy - 22, 2, P.white); }
    for (let k = 0; k < 7; k++) {
      const day = add(startMon, w * 7 + k);
      if (day < first || day > last) continue;
      const x = gx + w * step, y = gy + k * step, key = iso(day), log = byDate.get(key);
      const delay = (w * 0.07 + k * 0.02).toFixed(2);
      if (log) {
        cells += `<g class="drop" style="animation-delay:${delay}s"><title>${key} · ${log.tracks} track${log.tracks === 1 ? '' : 's'} worked</title>
          <rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="${fills[log.level]}"/>
          <rect x="${x}" y="${y}" width="${cell}" height="3" fill="#fff" opacity="0.4"/><rect x="${x}" y="${y}" width="3" height="${cell}" fill="#fff" opacity="0.25"/>
          <rect x="${x}" y="${y + cell - 3}" width="${cell}" height="3" fill="#000" opacity="0.35"/>
          ${log.level === 4 && cell >= 16 ? px('?', x + cell / 2, y + 3, 2, P.ink, 'middle') : ''}</g>`;
        if (key === iso(last)) cells += `<rect x="${x - 4}" y="${y - 4}" width="${cell + 8}" height="${cell + 8}" fill="none" stroke="${P.white}" stroke-width="3" class="blink"/>`;
      } else {
        cells += `<g class="drop" style="animation-delay:${delay}s"><title>${key} · no log — continue used</title><rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="${P.ink}"/>${cell >= 16 ? px('X', x + cell / 2, y + 3, 2, P.red, 'middle') : ''}</g>`;
      }
    }
  }
  ['MON', '', 'WED', '', 'FRI', '', 'SUN'].forEach((t, k) => { if (t) labels += px(t, gx - 10, gy + k * step + (cell - 7) / 2, 1.4, P.dim, 'end'); });
  const bx = gx + weeks * step + 34;
  const board = [['HI-SCORE', pad(best.len), P.yellow], ['1UP', pad(cur.len), P.pink], ['CREDITS', pad(logs.length), P.cyan], ['CONTINUES', pad(missed, 2), P.red]]
    .map(([k, v, c], i) => `${px(k, bx, gy - 22 + i * 52, 2, c)}${pxs(v, bx, gy - 2 + i * 52, 3, P.white)}`).join('');
  const ly = gy + 7 * step + 34;
  const legend = [['#4A3594', 'LOGGED'], [P.cyan, '1 TRACK'], [P.pink, '2 TRACKS'], [P.yellow, '3+ ?BLOCK'], [P.ink, 'NO LOG']]
    .map(([c, t], i) => `<rect x="${gx + i * 150}" y="${ly}" width="16" height="16" fill="${c}" stroke="${P.dim}"/>${px(t, gx + i * 150 + 24, ly + 2, 2, P.white)}`).join('');
  return `${open(W, H, `Save data: ${logs.length} daily logs from ${pretty(first)} to ${pretty(last)}`, `
  .drop { animation: drop .5s steps(5) backwards; }
  @keyframes drop { from { transform: translateY(-40px); opacity: 0; } }`)}
  ${frame(W, H)}
  ${pxs('SAVE DATA', 36, 30, 3, P.yellow)}
  <text x="208" y="46" fill="${P.dim}" font-family="${MONO}" font-size="12">every block is a day · brighter = more tracks worked · X = no log</text>
  ${labels}${cells}${board}${legend}
  ${fx(W, H)}
</svg>
`;
}

/* ================= 5. trophy room ================= */
function trophyRoom() {
  const W = 960, cols = 6, tw = 142, th = 150, g = 10, x0 = 30, y0 = 76;
  const H = y0 + 2 * th + g + 30;
  const tiles = TROPHIES.map((t, i) => {
    const x = x0 + (i % cols) * (tw + g), y = y0 + Math.floor(i / cols) * (th + g);
    const on = !!t.got;
    const pal = on ? { K: P.ink, Y: P.yellow, W: '#FFF3A8' } : { K: P.ink, Y: P.gray, W: '#6B6590' };
    const sub = on ? (t.note || `GOT ${dd(t.got)}`) : t.prog ? `${t.prog[0]}/${t.prog[1]}` : 'LOCKED';
    const bar = !on && t.prog ? `<rect x="${x + 16}" y="${y + 132}" width="${tw - 32}" height="6" fill="${P.grid}"/><rect x="${x + 16}" y="${y + 132}" width="${f((tw - 32) * Math.min(1, t.prog[0] / t.prog[1]))}" height="6" fill="${P.dim}"/>` : '';
    return `<g>
      <rect x="${x}" y="${y}" width="${tw}" height="${th}" fill="${on ? '#2A1660' : P.night}" stroke="${on ? P.yellow : P.gray}" stroke-width="3"${on ? '' : ' stroke-dasharray="6 4"'}/>
      <clipPath id="t${i}"><rect x="${x}" y="${y}" width="${tw}" height="${th}"/></clipPath>
      ${sprite(TROPHY, pal, x + tw / 2 - 30, y + 16, 5, on ? `class="bob" style="animation-delay:${(i * 0.13).toFixed(2)}s"` : '')}
      ${on ? `<g clip-path="url(#t${i})"><rect class="shine" style="animation-delay:${(i * 0.35).toFixed(2)}s" x="${x - 60}" y="${y}" width="22" height="${th}" fill="#fff" opacity="0.22" transform="skewX(-20)"/></g>` : ''}
      ${px(t.name, x + tw / 2, y + 84, 2, on ? P.white : P.dim, 'middle')}
      ${px(sub, x + tw / 2, y + 108, 1.5, on ? P.yellow : P.dim, 'middle')}
      ${bar}
    </g>`;
  }).join('');
  return `${open(W, H, `Trophy room: ${unlocked} of ${TROPHIES.length} achievements unlocked`, `
  .shine { animation: shine 4.5s steps(18) infinite; }
  @keyframes shine { 0% { transform: translateX(0) skewX(-20deg); } 40%,100% { transform: translateX(260px) skewX(-20deg); } }`)}
  ${frame(W, H)}
  ${stars(W, H, 24, 77)}
  ${pxs('TROPHY ROOM', 36, 30, 3, P.yellow)}
  ${pxs(`${unlocked}/${TROPHIES.length}`, W - 36, 30, 3, P.white, 'end')}
  ${tiles}
  ${fx(W, H)}
</svg>
`;
}

/* ================= 6. credits roll ================= */
function credits() {
  const W = 960, H = 300, cx = W / 2;
  const lines = [
    ['H', "ARMAN'S LEARNING STREAK"], [''],
    ['STARRING', 'ARMAN'],
    ['WRITTEN BY', `${logs.length} DAILY LOGS`],
    ['LONGEST TAKE', `${best.len} DAYS IN A ROW`],
    ['TRAINING GROUND', 'APNA COLLEGE SIGMA'],
    ['SECURITY DOJO', 'NEW VERSION HACKER'],
    ['SCRIPT', 'TEMPLATE.MD'],
    ['STAGE CREW', 'NEWDAY + PUSHLOG.PS1'],
    ['GAME ENGINE', 'QUEST-ENGINE.JS'],
    ['STUNT DOUBLE', 'LOW-SCOPE DAYS'],
    ['PLAYTESTERS', 'EVERY BUG AT 2 AM'], [''],
    ['H', 'THANK YOU FOR PLAYING'], [''],
    ['C', `TO BE CONTINUED... DAY ${span + 1}`],
  ];
  let y = 0, body = '';
  for (const [a, b] of lines) {
    if (a === 'H') { body += pxs(b, cx, y, 3, P.yellow, 'middle'); y += 44; continue; }
    if (a === 'C') { body += `<g class="blink">${pxs(b, cx, y, 3, P.pink, 'middle')}</g>`; y += 44; continue; }
    if (!a) { y += 26; continue; }
    body += px(a, cx - 16, y, 2, P.dim, 'end') + px(b, cx + 16, y, 2, P.white);
    y += 32;
  }
  const total = y;
  return `${open(W, H, "End credits — thank you for playing", '')}
  ${frame(W, H)}
  ${stars(W, H, 60, 365)}
  <clipPath id="win"><rect x="14" y="14" width="${W - 28}" height="${H - 28}"/></clipPath>
  <g clip-path="url(#win)"><g>
    <animateTransform attributeName="transform" type="translate" values="0 ${H};0 ${-total}" dur="${(total + H) / 34}s" repeatCount="indefinite"/>
    ${body}
  </g></g>
  ${fx(W, H)}
</svg>
`;
}

/* ================= 7. divider ================= */
function divider() {
  const W = 960, H = 24, n = 60, sw = W / n;
  const cols = [P.pink, P.purple, P.cyan, P.lime, P.yellow, P.orange];
  let s = '';
  for (let i = 0; i < n; i++) s += `<rect x="${f(i * sw + 2)}" y="8" width="${f(sw - 4)}" height="8" fill="${cols[Math.floor((i / n) * cols.length)]}" opacity="0.55"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges" role="img" aria-label="divider">
  <style>.run{animation:run 3.2s steps(60) infinite}@keyframes run{from{transform:translateX(-40px)}to{transform:translateX(${W}px)}}</style>
  ${s}
  ${sprite(HEART, { R: P.red }, 0, 6, 2, 'class="run"')}
</svg>
`;
}

/* ================= README block ================= */
function readmeBlock() {
  const t = TROPHIES.map((x) => (x.got ? '🏆' : '🔒')).join('');
  return [
    '<!-- QUEST-STATS:START — generated by scripts/quest-engine.js, do not edit by hand -->',
    '| 💾 Save file | |',
    '|:--|:--|',
    `| 🧙 **Level** | **LV ${level}** · ${xp} XP · ${xpNext - xp} XP to LV ${level + 1} |`,
    `| 🪙 **Credits** — logs written | **${logs.length}** in ${span} days (${pretty(first)} → ${pretty(last)}) |`,
    `| ❤️ **HP** — show-up rate | **${coverage.toFixed(1)}%** |`,
    `| 👑 **Hi-score** — longest chain | **${best.len} days** · ${pretty(best.from)} → ${pretty(best.to)} |`,
    `| 🔥 **1UP** — current chain | **${cur.len} days** · since ${pretty(cur.from)} |`,
    `| 💀 **Continues used** — unlogged days | **${missed}** |`,
    `| ⚔️ **Days with real work** | **${workDays}** of ${logs.length} · ${multiDays} multi-track combos |`,
    `| 🏆 **Trophies** | ${t} ${unlocked}/${TROPHIES.length} |`,
    '',
    '```mermaid',
    "%%{init: {'themeVariables': {'pie1': '#FF4FD8', 'pie2': '#3DF5FF', 'pie3': '#7CFF4F', 'pie4': '#FF8A3D', 'pieStrokeColor': '#140A2E', 'pieStrokeWidth': '3px', 'pieOuterStrokeColor': '#FFD93D', 'pieOuterStrokeWidth': '4px', 'pieSectionTextColor': '#140A2E'}}}%%",
    'pie showData',
    '    title Where the work went · days with real work per track',
    `    "🌐 Web & building" : ${trackDays[0]}`,
    `    "🧠 DSA" : ${trackDays[1]}`,
    `    "🛡️ Cybersecurity" : ${trackDays[2]}`,
    `    "📺 Lore (YouTube)" : ${trackDays[3]}`,
    '```',
    '',
    `<sub>Auto-generated from \`daily-logs/\` · last save: <b>${iso(last)}</b> · a track counts when its "Topic(s) covered today" is about learning, building or career prep (Sections 1–3), or a YouTube row is filled (Section 4).</sub>`,
    '<!-- QUEST-STATS:END -->',
  ].join('\n');
}

/* ================= write ================= */
fs.mkdirSync(OUT, { recursive: true });
const files = { 'title.svg': titleScreen(), 'player.svg': playerSheet(), 'overworld.svg': overworld(), 'savedata.svg': saveData(), 'trophies.svg': trophyRoom(), 'credits.svg': credits(), 'divider.svg': divider() };
for (const [name, svg] of Object.entries(files)) fs.writeFileSync(path.join(OUT, name), svg);
if (fs.existsSync(README)) {
  const md = fs.readFileSync(README, 'utf8');
  const re = /<!-- QUEST-STATS:START[\s\S]*?<!-- QUEST-STATS:END -->/;
  if (re.test(md)) fs.writeFileSync(README, md.replace(re, readmeBlock()));
}
console.log(`quest-engine ▸ LV ${level} · ${xp} XP · ${logs.length} logs · hi-score ${best.len} · 1UP ${cur.len} · trophies ${unlocked}/${TROPHIES.length}`);

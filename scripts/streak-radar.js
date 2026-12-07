#!/usr/bin/env node
/**
 * streak-radar.js — turns /daily-logs into the animated visuals used by README.md
 *
 *   node scripts/streak-radar.js
 *
 * Reads every daily-logs/YYYY-MM-DD.md file and regenerates:
 *   assets/readme/hero.svg      animated terminal banner (day count, chain, last log)
 *   assets/readme/hud.svg       stats HUD (logs, coverage, longest + current chain)
 *   assets/readme/heatmap.svg   "The Chain" calendar heatmap with animated reveal
 * and rewrites the block between <!-- STREAK-STATS:START --> and <!-- STREAK-STATS:END -->
 * in README.md.
 *
 * Zero dependencies. Safe to run any time: it only reads logs and rewrites the files above.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const LOG_DIR = path.join(ROOT, 'daily-logs');
const OUT_DIR = path.join(ROOT, 'assets', 'readme');
const README = path.join(ROOT, 'README.md');

const C = {
  bg: '#0B1020', panel: '#111833', line: '#1E2A4A', dim: '#64748B', text: '#CBD5E1', white: '#F8FAFC',
  teal: '#2DD4BF', orange: '#FB923C', violet: '#A78BFA', blue: '#60A5FA', green: '#4ADE80', red: '#F87171',
  lv: ['#16203B', '#134E4A', '#0F766E', '#14B8A6', '#5EEAD4'],
};
const MONO = "'JetBrains Mono','Fira Code','Cascadia Code',Consolas,'Courier New',monospace";
const SANS = "'Segoe UI','Inter',system-ui,-apple-system,Helvetica,Arial,sans-serif";
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* ---------- dates ---------- */
const DAY = 86400000;
const parse = (s) => new Date(s + 'T00:00:00Z');
const iso = (d) => d.toISOString().slice(0, 10);
const add = (d, n) => new Date(d.getTime() + n * DAY);
const diff = (a, b) => Math.round((b - a) / DAY);
const pretty = (d) => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
const short = (d) => `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ---------- reading the logs ---------- */
// A bullet counts as real work when it mentions learning, building or career prep.
const WORK = /(chapter|class|part\s*\d|lecture|day\s*\d|java|c\+\+|css|html|javascript|\bjs\b|linux|nvh|network|bit|pointer|array|pattern|flexbox|osi|port|project|portfolio|website|gitatlas|netscope|devvault|devspace|seo|issue|notes|prep|exam|test|interview|hackquest|code|coding|worked|completed|upto|revis|built|learn|lab)/i;
const EMPTY = /^(nothing|none|nil|null|n\/a)\b/i;

function readLog(file) {
  const md = fs.readFileSync(file, 'utf8').replace(/\r/g, '');
  const sections = md.split(/\n## /);
  let tracks = 0;
  for (const s of sections) {
    const head = s.split('\n')[0];
    if (/^[^\n]*Section [123]\b/.test(head)) {
      const m = s.match(/\*\*Topic\(s\) covered today:\*\*\n([\s\S]*?)(\n\s*\n|\n\*\*)/);
      const bullets = m ? m[1].split('\n').map((l) => l.replace(/^\s*-\s*/, '').trim()) : [];
      const real = bullets.filter((b) => b && !b.startsWith('<img') && !b.startsWith('[') && !EMPTY.test(b));
      if (real.some((b) => WORK.test(b))) tracks++;
    } else if (/Section 4/.test(head)) {
      const rows = s.split('\n').filter((l) => /^\|\s*\d+\s*\|/.test(l));
      if (rows.some((r) => r.split('|').slice(2).some((c) => c.trim()))) tracks++;
    }
  }
  return { tracks, level: 1 + Math.min(tracks, 3) };
}

const logs = fs.readdirSync(LOG_DIR)
  .filter((f) => /^\d{4}-\d{2}-\d{2}\.md$/.test(f))
  .sort()
  .map((f) => ({ date: f.slice(0, 10), ...readLog(path.join(LOG_DIR, f)) }));

if (!logs.length) { console.error('No daily logs found in', LOG_DIR); process.exit(1); }

const byDate = new Map(logs.map((l) => [l.date, l]));
const first = parse(logs[0].date);
const last = parse(logs[logs.length - 1].date);
const span = diff(first, last) + 1;

const runs = [];
for (let i = 0, start = 0; i < logs.length; i++) {
  const next = logs[i + 1];
  if (!next || diff(parse(logs[i].date), parse(next.date)) !== 1) {
    runs.push({ len: i - start + 1, from: parse(logs[start].date), to: parse(logs[i].date) });
    start = i + 1;
  }
}
const longest = runs.reduce((a, b) => (b.len > a.len ? b : a));
const current = runs[runs.length - 1];
const missed = span - logs.length;
const coverage = (logs.length / span) * 100;
const workDays = logs.filter((l) => l.tracks > 0).length;
const multiDays = logs.filter((l) => l.tracks >= 2).length;
const perMonth = {};
for (const l of logs) { const k = l.date.slice(0, 7); perMonth[k] = (perMonth[k] || 0) + 1; }

const MILESTONES = [7, 21, 30, 60, 90, 180, 365];
const nextChain = MILESTONES.find((m) => m > current.len) || current.len + 100;
const nextTotal = MILESTONES.find((m) => m > logs.length) || logs.length + 100;

const S = {
  logs: logs.length, span, missed, coverage, workDays, multiDays, longest, current,
  first, last, nextChain, nextTotal, dayNo: span,
};

/* ---------- shared svg bits ---------- */
const svgOpen = (w, h, label) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">\n<title>${esc(label)}</title>\n`;

const gridBg = (w, h, id) => `
  <defs>
    <pattern id="${id}" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M24 0H0V24" fill="none" stroke="${C.line}" stroke-width="0.6" opacity="0.55"/>
    </pattern>
    <linearGradient id="${id}-glow" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${C.teal}" stop-opacity="0.16"/>
      <stop offset="0.5" stop-color="${C.violet}" stop-opacity="0.06"/>
      <stop offset="1" stop-color="${C.orange}" stop-opacity="0.14"/>
    </linearGradient>
  </defs>
  <rect width="${w}" height="${h}" rx="18" fill="${C.bg}"/>
  <rect width="${w}" height="${h}" rx="18" fill="url(#${id})"/>
  <rect width="${w}" height="${h}" rx="18" fill="url(#${id}-glow)"/>
  <rect x="0.75" y="0.75" width="${w - 1.5}" height="${h - 1.5}" rx="17.5" fill="none" stroke="${C.line}" stroke-width="1.5"/>`;

/* ---------- hero: animated terminal ---------- */
function hero() {
  const W = 960, H = 330, LOOP = 16;
  const cw = 8.4; // monospace char width at 14px
  const lines = [
    { t: 'arman@streak:~$ ./newday.ps1', c: C.text, prompt: true },
    { t: `  ✓ Created: daily-logs/${iso(add(last, 1))}.md - Now go fill it.`, c: C.green },
    { t: 'arman@streak:~$ node scripts/streak-radar.js', c: C.text, prompt: true },
    { t: `  day ${S.dayNo} · ${S.logs} logs · chain ${S.current.len}d · best ${S.longest.len}d`, c: C.teal },
    { t: 'arman@streak:~$ ./pushlog.ps1', c: C.text, prompt: true },
    { t: `  Day ${iso(last)} locked in. Sleep well.`, c: C.orange },
  ];
  let t = 0.6;
  const body = lines.map((ln, i) => {
    const y = 104 + i * 30;
    const n = [...ln.t].length;
    const speed = ln.prompt ? 0.045 : 0.012;
    const start = t;
    const end = start + n * speed;
    t = end + (ln.prompt ? 0.35 : 0.55);
    const width = n * cw + 4;
    const vals = [0], keys = [0];
    if (ln.prompt) {
      for (let k = 1; k <= n; k++) { vals.push(+(k * cw + 3).toFixed(1)); keys.push(start + k * speed); }
    } else { vals.push(width); keys.push(start); }
    vals.push(0); keys.push(LOOP - 0.4);
    const kt = keys.map((k, j) => (j === 0 ? 0 : Math.min(k / LOOP, 0.999)).toFixed(4)).join(';');
    const prompt = ln.prompt
      ? `<tspan fill="${C.green}">arman@streak</tspan><tspan fill="${C.dim}">:</tspan><tspan fill="${C.blue}">~</tspan><tspan fill="${C.dim}">$ </tspan><tspan fill="${C.white}">${esc(ln.t.replace('arman@streak:~$ ', ''))}</tspan>`
      : esc(ln.t);
    return `
    <clipPath id="ln${i}"><rect x="36" y="${y - 16}" height="24" width="0">
      <animate attributeName="width" values="${vals.join(';')}" keyTimes="${kt}" dur="${LOOP}s" calcMode="discrete" repeatCount="indefinite"/>
    </rect></clipPath>
    <text x="40" y="${y}" fill="${ln.c}" font-family="${MONO}" font-size="14" clip-path="url(#ln${i})">${prompt}</text>`;
  }).join('');
  const cursorY = 104 + lines.length * 30;

  const orbit = (r, color, dur, dir, label, ang) => `
    <g>
      <circle cx="790" cy="186" r="${r}" fill="none" stroke="${color}" stroke-opacity="0.28" stroke-dasharray="3 6"/>
      <g>
        <animateTransform attributeName="transform" type="rotate" from="${ang} 790 186" to="${ang + dir * 360} 790 186" dur="${dur}s" repeatCount="indefinite"/>
        <circle cx="${790 + r}" cy="186" r="7" fill="${color}"/>
        <circle cx="${790 + r}" cy="186" r="7" fill="none" stroke="${color}" stroke-width="2">
          <animate attributeName="r" values="7;15;7" dur="2.4s" repeatCount="indefinite"/>
          <animate attributeName="stroke-opacity" values="0.8;0;0.8" dur="2.4s" repeatCount="indefinite"/>
        </circle>
      </g>
    </g>`;

  return `${svgOpen(W, H, `Arman's Learning Streak — day ${S.dayNo}, ${S.logs} daily logs, current chain ${S.current.len} days`)}
  ${gridBg(W, H, 'hg')}
  <defs>
    <linearGradient id="title" x1="0" x2="1">
      <stop offset="0" stop-color="${C.teal}"/><stop offset="0.5" stop-color="${C.blue}"/><stop offset="1" stop-color="${C.violet}"/>
      <animateTransform attributeName="gradientTransform" type="translate" values="-0.4 0;0.4 0;-0.4 0" dur="8s" repeatCount="indefinite"/>
    </linearGradient>
    <linearGradient id="scan" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${C.teal}" stop-opacity="0"/><stop offset="0.5" stop-color="${C.teal}" stop-opacity="0.10"/><stop offset="1" stop-color="${C.teal}" stop-opacity="0"/>
    </linearGradient>
  </defs>

  <!-- terminal window -->
  <rect x="20" y="20" width="600" height="290" rx="12" fill="#070B17" stroke="${C.line}"/>
  <rect x="20" y="20" width="600" height="36" rx="12" fill="${C.panel}"/>
  <rect x="20" y="44" width="600" height="12" fill="${C.panel}"/>
  <circle cx="44" cy="38" r="6" fill="#FF5F57"/><circle cx="64" cy="38" r="6" fill="#FEBC2E"/><circle cx="84" cy="38" r="6" fill="#28C840"/>
  <text x="320" y="43" text-anchor="middle" fill="${C.dim}" font-family="${MONO}" font-size="12">~/arman-learning-streak — pwsh</text>
  ${body}
  <rect x="40" y="${cursorY - 13}" width="9" height="17" fill="${C.teal}">
    <animate attributeName="opacity" values="1;0;1" dur="1s" repeatCount="indefinite"/>
  </rect>
  <text x="40" y="${cursorY}" fill="${C.green}" font-family="${MONO}" font-size="14" opacity="0">.</text>
  <rect x="21" y="57" width="598" height="60" fill="url(#scan)">
    <animate attributeName="y" values="57;250;57" dur="6s" repeatCount="indefinite"/>
  </rect>

  <!-- right: title + orbit emblem -->
  <text x="790" y="62" text-anchor="middle" fill="url(#title)" font-family="${SANS}" font-size="27" font-weight="800" letter-spacing="1">LEARNING STREAK</text>
  <text x="790" y="84" text-anchor="middle" fill="${C.dim}" font-family="${MONO}" font-size="10.5" letter-spacing="1.5">BLACK-BOX RECORDER · EST. ${pretty(first).toUpperCase()}</text>
  <g font-family="${MONO}" font-size="11" font-weight="700">
    <circle cx="700" cy="300" r="5" fill="${C.teal}"/><text x="710" y="304" fill="${C.teal}">DEV</text>
    <circle cx="764" cy="300" r="5" fill="${C.orange}"/><text x="774" y="304" fill="${C.orange}">SEC</text>
    <circle cx="828" cy="300" r="5" fill="${C.violet}"/><text x="838" y="304" fill="${C.violet}">DSA</text>
  </g>
  ${orbit(40, C.teal, 9, 1, 'DEV', 0)}
  ${orbit(64, C.orange, 14, -1, 'SEC', 120)}
  ${orbit(88, C.violet, 20, 1, 'DSA', 240)}
  <circle cx="790" cy="186" r="30" fill="${C.panel}" stroke="${C.teal}" stroke-width="2"/>
  <text x="790" y="185" text-anchor="middle" fill="${C.white}" font-family="${SANS}" font-size="20" font-weight="800">${S.logs}</text>
  <text x="790" y="200" text-anchor="middle" fill="${C.dim}" font-family="${MONO}" font-size="9" letter-spacing="1">LOGS</text>
</svg>
`;
}

/* ---------- HUD: stat tiles ---------- */
function hud() {
  const W = 960, H = 210;
  const tiles = [
    { k: 'LOGS WRITTEN', v: S.logs, sub: `across ${S.span} days`, c: C.teal, pct: S.logs / S.nextTotal, foot: `next: ${S.nextTotal}` },
    { k: 'SHOW-UP RATE', v: `${S.coverage.toFixed(1)}%`, sub: `${S.missed} day${S.missed === 1 ? '' : 's'} unlogged`, c: C.blue, pct: S.coverage / 100, foot: 'target: 100%' },
    { k: 'LONGEST CHAIN', v: `${S.longest.len}d`, sub: `${short(S.longest.from)} → ${short(S.longest.to)}`, c: C.violet, pct: S.longest.len / 365, foot: 'goal: 365d' },
    { k: 'CURRENT CHAIN', v: `${S.current.len}d`, sub: `since ${short(S.current.from)}`, c: C.orange, pct: S.current.len / S.nextChain, foot: `next: ${S.nextChain}d`, live: true },
  ];
  const tw = 216, gap = 16, x0 = 24;
  const ring = (cx, cy, pct, color, i) => {
    const r = 26, circ = 2 * Math.PI * r, off = circ * (1 - Math.min(pct, 1));
    return `
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${C.line}" stroke-width="6"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round"
        stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 ${cx} ${cy})">
        <animate attributeName="stroke-dashoffset" from="${circ.toFixed(1)}" to="${off.toFixed(1)}" dur="1.6s" begin="${(0.2 + i * 0.25).toFixed(2)}s" fill="freeze" calcMode="spline" keySplines="0.2 0.8 0.2 1" keyTimes="0;1"/>
      </circle>
      <text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="${C.text}" font-family="${MONO}" font-size="11">${Math.round(Math.min(pct, 1) * 100)}%</text>`;
  };
  const body = tiles.map((t, i) => {
    const x = x0 + i * (tw + gap);
    return `
    <g>
      <rect x="${x}" y="24" width="${tw}" height="162" rx="14" fill="${C.panel}" stroke="${C.line}"/>
      <rect x="${x}" y="24" width="4" height="162" rx="2" fill="${t.c}"/>
      <text x="${x + 20}" y="52" fill="${t.c}" font-family="${MONO}" font-size="11" font-weight="700" letter-spacing="2">${t.k}</text>
      <text x="${x + 20}" y="100" fill="${C.white}" font-family="${SANS}" font-size="40" font-weight="800">${esc(t.v)}
        <animate attributeName="opacity" values="0;1" dur="0.8s" begin="${(i * 0.25).toFixed(2)}s" fill="freeze"/>
      </text>
      <text x="${x + 20}" y="126" fill="${C.text}" font-family="${SANS}" font-size="13">${esc(t.sub)}</text>
      <text x="${x + 20}" y="168" fill="${C.dim}" font-family="${MONO}" font-size="11">${esc(t.foot)}</text>
      ${ring(x + tw - 44, 150, t.pct, t.c, i)}
      ${t.live ? `<circle cx="${x + tw - 22}" cy="46" r="5" fill="${C.orange}"><animate attributeName="opacity" values="1;0.2;1" dur="1.4s" repeatCount="indefinite"/></circle>
      <text x="${x + tw - 32}" y="50" text-anchor="end" fill="${C.orange}" font-family="${MONO}" font-size="10" font-weight="700">LIVE</text>` : ''}
    </g>`;
  }).join('');
  return `${svgOpen(W, H, `Streak HUD — ${S.logs} logs, ${S.coverage.toFixed(1)}% show-up rate, longest chain ${S.longest.len} days, current chain ${S.current.len} days`)}
  ${gridBg(W, H, 'ug')}
  ${body}
</svg>
`;
}

/* ---------- heatmap: The Chain ---------- */
function heatmap() {
  const W = 960;
  const startMon = add(first, -((first.getUTCDay() + 6) % 7));
  const weeks = Math.ceil((diff(startMon, last) + 1) / 7);
  const gap = 4;
  const cell = Math.max(8, Math.min(20, Math.floor(600 / weeks) - gap));
  const step = cell + gap;
  const gx = 70, gy = 92;
  const H = gy + 7 * step + 96;

  let cells = '', labels = '';
  let lastMonth = -1;
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const day = add(startMon, w * 7 + d);
      if (day < first || day > last) continue;
      const key = iso(day);
      const log = byDate.get(key);
      const x = gx + w * step, y = gy + d * step;
      const delay = (w * 0.06 + d * 0.015).toFixed(3);
      if (log) {
        const isLast = key === iso(last);
        cells += `<rect class="c" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="4" fill="${C.lv[log.level]}"><title>${key} · ${log.tracks} track${log.tracks === 1 ? '' : 's'} with real work</title></rect>`;
        if (isLast) {
          cells += `<rect x="${x - 3}" y="${y - 3}" width="${cell + 6}" height="${cell + 6}" rx="6" fill="none" stroke="${C.orange}" stroke-width="2"><animate attributeName="stroke-opacity" values="1;0.15;1" dur="1.6s" repeatCount="indefinite"/></rect>`;
        }
      } else {
        cells += `<rect class="c" style="animation-delay:${delay}s" x="${x + 0.75}" y="${y + 0.75}" width="${cell - 1.5}" height="${cell - 1.5}" rx="4" fill="#1A1020" stroke="${C.red}" stroke-width="1.5" stroke-dasharray="3 2"><title>${key} · chain broken — no log</title></rect>`;
      }
    }
    const weekStart = add(startMon, w * 7);
    let labelDay = weekStart < first ? first : weekStart;
    for (let d = 0; d < 7; d++) { const dd = add(weekStart, d); if (dd.getUTCDate() === 1 && dd <= last) labelDay = dd; }
    if (labelDay.getUTCMonth() !== lastMonth) {
      lastMonth = labelDay.getUTCMonth();
      labels += `<text x="${gx + w * step}" y="${gy - 12}" fill="${C.text}" font-family="${MONO}" font-size="12">${MONTHS[lastMonth]}</text>`;
    }
  }
  ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].forEach((t, d) => {
    if (t) labels += `<text x="${gx - 12}" y="${gy + d * step + cell - 5}" text-anchor="end" fill="${C.dim}" font-family="${MONO}" font-size="11">${t}</text>`;
  });

  // right panel: logs per month bars
  const px = gx + weeks * step + 40;
  const months = Object.keys(perMonth).slice(-8);
  const barMax = W - px - 90;
  let bars = `<text x="${px}" y="${gy - 12}" fill="${C.text}" font-family="${MONO}" font-size="12">LOGS / MONTH</text>`;
  months.forEach((m, i) => {
    const [y, mo] = m.split('-').map(Number);
    const daysIn = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const y0 = gy + i * Math.min(step, 22);
    const bw = Math.max(4, (perMonth[m] / 31) * barMax);
    bars += `
      <text x="${px}" y="${y0 + 12}" fill="${C.dim}" font-family="${MONO}" font-size="11">${MONTHS[mo - 1]}</text>
      <rect x="${px + 36}" y="${y0 + 2}" width="${barMax}" height="12" rx="6" fill="${C.lv[0]}"/>
      <rect x="${px + 36}" y="${y0 + 2}" width="${bw.toFixed(1)}" height="12" rx="6" fill="${perMonth[m] >= daysIn ? C.teal : C.lv[2]}">
        <animate attributeName="width" from="0" to="${bw.toFixed(1)}" dur="1.2s" begin="${(0.3 + i * 0.12).toFixed(2)}s" fill="freeze" calcMode="spline" keySplines="0.2 0.8 0.2 1" keyTimes="0;1"/>
      </rect>
      <text x="${px + 42 + barMax}" y="${y0 + 12}" fill="${perMonth[m] >= daysIn ? C.teal : C.text}" font-family="${MONO}" font-size="11">${perMonth[m]}</text>`;
  });

  const ly = gy + 7 * step + 40;
  const legend = [
    [C.lv[1], 'showed up + logged'], [C.lv[2], '1 track worked'], [C.lv[3], '2 tracks'], [C.lv[4], '3+ tracks'],
  ].map(([c, t], i) => `<rect x="${gx + i * 168}" y="${ly}" width="14" height="14" rx="3" fill="${c}"/><text x="${gx + i * 168 + 22}" y="${ly + 11}" fill="${C.text}" font-family="${SANS}" font-size="12">${t}</text>`).join('')
    + `<rect x="${gx + 4 * 168}" y="${ly}" width="14" height="14" rx="3" fill="#1A1020" stroke="${C.red}" stroke-dasharray="3 2"/><text x="${gx + 4 * 168 + 22}" y="${ly + 11}" fill="${C.text}" font-family="${SANS}" font-size="12">chain broken</text>`;

  return `${svgOpen(W, H, `The Chain — calendar of ${S.logs} daily logs from ${pretty(first)} to ${pretty(last)}`)}
  <style>
    .c { animation: pop .45s cubic-bezier(.2,.8,.2,1) backwards; transform-box: fill-box; transform-origin: center; }
    @keyframes pop { from { opacity: 0; transform: scale(.2); } }
  </style>
  ${gridBg(W, H, 'mg')}
  <text x="${gx - 46}" y="44" fill="${C.white}" font-family="${SANS}" font-size="20" font-weight="800">THE CHAIN</text>
  <text x="${gx + 84}" y="44" fill="${C.dim}" font-family="${MONO}" font-size="12">every square is a day the log was opened · ${pretty(first)} → ${pretty(last)}</text>
  ${labels}
  ${cells}
  ${bars}
  ${legend}
</svg>
`;
}

/* ---------- README block ---------- */
function readmeBlock() {
  const rows = [
    ['📓 Daily logs written', `**${S.logs}**`],
    ['🗓️ Days since day one', `**${S.span}** (${pretty(S.first)} → ${pretty(S.last)})`],
    ['🎯 Show-up rate', `**${S.coverage.toFixed(1)}%** · ${S.missed} unlogged day${S.missed === 1 ? '' : 's'}`],
    ['🏆 Longest chain', `**${S.longest.len} days** · ${pretty(S.longest.from)} → ${pretty(S.longest.to)}`],
    ['🔥 Current chain', `**${S.current.len} days** · since ${pretty(S.current.from)}`],
    ['⚙️ Days with real work logged', `**${S.workDays}** · ${S.multiDays} of them across 2+ tracks`],
    ['🧭 Next milestones', `chain → **${S.nextChain}d** · total logs → **${S.nextTotal}**`],
  ];
  return [
    '<!-- STREAK-STATS:START — generated by scripts/streak-radar.js, do not edit by hand -->',
    '| Signal | Reading |',
    '|:--|:--|',
    ...rows.map(([a, b]) => `| ${a} | ${b} |`),
    '',
    `<sub>Auto-generated from \`daily-logs/\` · last log: <b>${iso(S.last)}</b> · "real work" = a Section 1–3 topic about learning, building or career prep, or a filled YouTube row.</sub>`,
    '<!-- STREAK-STATS:END -->',
  ].join('\n');
}

/* ---------- write ---------- */
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, 'hero.svg'), hero());
fs.writeFileSync(path.join(OUT_DIR, 'hud.svg'), hud());
fs.writeFileSync(path.join(OUT_DIR, 'heatmap.svg'), heatmap());

if (fs.existsSync(README)) {
  const md = fs.readFileSync(README, 'utf8');
  const re = /<!-- STREAK-STATS:START[\s\S]*?<!-- STREAK-STATS:END -->/;
  if (re.test(md)) fs.writeFileSync(README, md.replace(re, readmeBlock()));
}

console.log(`streak-radar ▸ ${S.logs} logs · ${S.coverage.toFixed(1)}% · longest ${S.longest.len}d · current ${S.current.len}d · last ${iso(S.last)}`);

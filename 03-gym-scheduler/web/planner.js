// BreakBoard planner for the browser. Same rules and same greedy algorithm as
// scheduler/breaks.py, so the web page and the command line give identical plans
// (tests/planner.test.js checks this against the Python output).
// Times are minutes since 1970-01-01 on a wall clock, with no time zones involved.

const MIN = 1;
const HOUR = 60;
export const STEP = 15;

export const DEFAULT_RULES = [
  { kind: 'meal', minutes: 30, minShiftHours: 5.0, earliest: 2 * HOUR, latest: 4 * HOUR + 30 },
  { kind: 'rest', minutes: 15, minShiftHours: 7.0, earliest: 5 * HOUR + 30, latest: 6 * HOUR + 45 },
];

const ALIASES = {
  name: ['Employee Name', 'Employee', 'Name', 'DisplayName'],
  employeeId: ['Employee XRefCode', 'XRefCode', 'Employee Number', 'EmployeeId'],
  date: ['Date', 'Shift Date', 'BusinessDate'],
  start: ['Start', 'Start Time', 'TimeStart'],
  end: ['End', 'End Time', 'TimeEnd'],
  role: ['Department', 'Role', 'Position', 'Job'],
};

export function toMinutes(day, time) {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  const t = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(time);
  if (!d || !t || +t[1] > 23 || +t[2] > 59) throw new Error(`can't read date "${day}" and time "${time}" (use YYYY-MM-DD and HH:MM)`);
  return Date.UTC(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]) / 60000;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n) => String(n).padStart(2, '0');
export const fmtDay = (m) => { const d = new Date(m * 60000); return `${DAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${pad(d.getUTCDate())}`; };
export const fmtTime = (m) => { const d = new Date(m * 60000); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
export const dayKey = (m) => new Date(m * 60000).toISOString().slice(0, 10);

function parseCsvRows(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

// Reads a Dayforce schedule export. Only name, id, date, start, end and role are
// read; every other column is ignored and never leaves the browser.
export function loadCsv(text) {
  const rows = parseCsvRows(text.replace(/^\uFEFF/, ''));
  if (!rows.length) throw new Error('The file is empty.');
  if (rows.length > 2501) throw new Error(`That file has ${(rows.length - 1).toLocaleString()} shifts. BreakBoard plans up to 2,500 at a time: export one week at a time from Dayforce.`);
  const head = rows[0].map((h) => h.trim());
  const col = {};
  for (const [field, names] of Object.entries(ALIASES)) {
    col[field] = names.map((n) => head.indexOf(n)).find((i) => i >= 0);
    if (col[field] === undefined) throw new Error(`The CSV is missing a column for "${field}" (looked for: ${names.join(', ')}).`);
  }
  return rows.slice(1).map((r, i) => {
    const get = (f) => (r[col[f]] || '').trim();
    const line = i + 2;
    for (const f of Object.keys(ALIASES)) if (!get(f)) throw new Error(`Line ${line}: "${f}" is empty.`);
    let start, end;
    try { start = toMinutes(get('date'), get('start')); end = toMinutes(get('date'), get('end')); }
    catch (e) { throw new Error(`Line ${line}: ${e.message}`); }
    if (end <= start) throw new Error(`Line ${line}: shift ends before it starts (overnight shifts aren't supported yet).`);
    return { name: get('name'), employeeId: get('employeeId'), start, end, role: get('role') };
  });
}

const covers = (s, t) => s.start <= t && t < s.end;
const overlaps = (b, start, end) => b.start < end && start < b.start + b.minutes;

export function onFloor(role, start, end, shifts, breaks) {
  // Only shifts and breaks in this area that touch the window can matter (keeps big files fast).
  shifts = shifts.filter((s) => s.role === role && s.start < end && start < s.end);
  breaks = breaks.filter((b) => b.role === role && b.start < end && start < b.start + b.minutes);
  let lowest = null;
  for (let t = start; t < end; t += 5) {
    const working = new Set(shifts.filter((s) => s.role === role && covers(s, t)).map((s) => s.employeeId));
    for (const b of breaks) if (b.role === role && b.start <= t && t < b.start + b.minutes) working.delete(b.employeeId);
    lowest = lowest === null ? working.size : Math.min(lowest, working.size);
  }
  return lowest || 0;
}

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const scoreLess = (a, b) => (a[0] !== b[0] ? a[0] < b[0] : a[1] !== b[1] ? a[1] < b[1] : a[2] < b[2]);

// options.keep: breaks already taken, kept exactly as they were (for re-planning mid-day).
// options.notBefore: no new break may start before this minute (it's already past).
export function planBreaks(shifts, minCoverage = 1, rules = DEFAULT_RULES, { keep = [], notBefore = -Infinity } = {}) {
  const need = (role) => (typeof minCoverage === 'object' ? minCoverage[role] ?? 1 : minCoverage);
  const breaks = [...keep];
  // Index by area and by person so each slot only looks at what can affect it.
  // Shifts never cross midnight, so area + day is a safe bucket.
  const bucket = (role, m) => `${role}|${dayKey(m)}`;
  const shiftsByRole = new Map();
  for (const s of shifts) { const k = bucket(s.role, s.start); (shiftsByRole.get(k) || shiftsByRole.set(k, []).get(k)).push(s); }
  const breaksByRole = new Map(), breaksByPerson = new Map();
  const index = (b) => {
    const k = bucket(b.role, b.start);
    (breaksByRole.get(k) || breaksByRole.set(k, []).get(k)).push(b);
    (breaksByPerson.get(b.employeeId) || breaksByPerson.set(b.employeeId, []).get(b.employeeId)).push(b);
  };
  keep.forEach(index);
  const problems = [];
  const ordered = [...shifts].sort((a, b) => a.start - b.start || cmp(a.role, b.role) || cmp(a.name, b.name));
  for (const shift of ordered) {
    const hours = (shift.end - shift.start) / HOUR;
    for (const rule of rules) {
      if (hours < rule.minShiftHours) continue;
      if (keep.some((b) => b.employeeId === shift.employeeId && b.kind === rule.kind && b.start >= shift.start && b.start < shift.end)) continue;
      let best = null, bestScore = null;
      const last = Math.min(shift.start + rule.latest, shift.end - rule.minutes);
      // Meal breaks: late enough that the stretch after the meal is also 5 hours or less (ESA s. 20).
      const earliest = rule.kind === 'meal' ? Math.min(Math.max(rule.earliest, (shift.end - shift.start) - rule.minutes - 5 * HOUR), rule.latest) : rule.earliest;
      for (let slot = shift.start + earliest; slot <= last; slot += STEP) {
        if (slot < notBefore) continue;
        const cand = { employeeId: shift.employeeId, name: shift.name, role: shift.role, kind: rule.kind, start: slot, minutes: rule.minutes };
        if ((breaksByPerson.get(shift.employeeId) || []).some((b) => overlaps(b, slot, slot + rule.minutes))) continue;
        const roleBreaks = breaksByRole.get(bucket(shift.role, slot)) || [];
        const coverage = onFloor(shift.role, slot, slot + rule.minutes, shiftsByRole.get(bucket(shift.role, slot)) || [], [...roleBreaks, cand]);
        const clashes = roleBreaks.filter((b) => overlaps(b, slot, slot + rule.minutes)).length;
        const score = [coverage < need(shift.role) ? 1 : 0, clashes, slot];
        if (bestScore === null || scoreLess(score, bestScore)) { best = cand; bestScore = score; }
      }
      if (!best) { problems.push(`${shift.name} ${fmtDay(shift.start)}: no room for a ${rule.kind} break`); continue; }
      breaks.push(best);
      index(best);
      if (bestScore[0]) {
        problems.push(`${fmtDay(shift.start)} ${fmtTime(best.start)}: ${shift.role} drops below ${need(shift.role)} on floor during ${shift.name}'s ${rule.kind} break — add coverage`);
      }
    }
  }
  return { breaks, problems };
}

// A cell starting with = + - @ (or a tab/return) would run as a formula in Excel or Sheets
// (CSV injection). Prefix it with ' so it shows as text. Plain numbers are left alone.
const defuse = (v) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) && !/^[-+]?\d+(\.\d+)?$/.test(v) ? `'${v}` : v);
export function breaksCsv(plan) {
  const q = (raw) => { const v = defuse(raw); return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  const lines = ['Date,Employee,Role,Break,Start,End'];
  for (const b of [...plan.breaks].sort((a, b) => a.start - b.start || cmp(a.name, b.name))) {
    lines.push([dayKey(b.start), b.name, b.role, b.kind, fmtTime(b.start), fmtTime(b.start + b.minutes)].map(q).join(','));
  }
  return lines.join('\n') + '\n';
}

// Same-day change: someone called in sick, a shift moved. Breaks that already started stay
// exactly as they were (people took them); everything from `now` on is planned again.
export function replan(shifts, previous, now, minCoverage = 1, rules = DEFAULT_RULES) {
  const keep = previous.breaks.filter((b) => b.start < now
    && shifts.some((s) => s.employeeId === b.employeeId && s.start <= b.start && b.start < s.end));
  return planBreaks(shifts, minCoverage, rules, { keep, notBefore: now });
}

// Ontario Employment Standards Act, s. 20: no one may work more than five hours in a row
// without a 30-minute eating period. Checks the finished plan, so long shifts (10 h+) that
// need a second meal break are caught. Rest breaks (15 min) don't count as eating periods.
export const ESA_MAX_STRETCH = 5 * HOUR;
export function esaCheck(shifts, breaks) {
  const out = [];
  const mealsByPerson = new Map();
  for (const b of breaks) if (b.kind === 'meal' && b.minutes >= 30) (mealsByPerson.get(b.employeeId) || mealsByPerson.set(b.employeeId, []).get(b.employeeId)).push(b);
  for (const s of [...shifts].sort((a, b) => a.start - b.start || cmp(a.name, b.name))) {
    const meals = (mealsByPerson.get(s.employeeId) || []).filter((b) => b.start >= s.start && b.start < s.end)
      .sort((a, b) => a.start - b.start);
    let from = s.start;
    for (const m of [...meals, { start: s.end, minutes: 0 }]) {
      const stretch = m.start - from;
      if (stretch > ESA_MAX_STRETCH) {
        out.push(`${s.name} ${fmtDay(s.start)}: works ${Math.floor(stretch / 60)}h ${pad(stretch % 60)}m in a row (${fmtTime(from)}–${fmtTime(m.start)}) without a 30-minute eating period. Ontario's ESA allows 5 hours at most: add a meal break.`);
      }
      from = m.start + m.minutes;
    }
  }
  return out;
}

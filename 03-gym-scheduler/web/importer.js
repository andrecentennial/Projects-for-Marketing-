// Reads a schedule export (CSV or Excel .xlsx) into shifts, entirely in the browser.
// Every company's Dayforce export looks different, so this finds the heading row, recognizes the
// usual column names, dates and times, and says exactly what it couldn't work out instead of
// guessing. The page then asks the person to match the columns.
import { toMinutes, dayKey } from './planner.js';

const MAX_SHIFTS = 2500;
const MAX_BYTES = 20e6;
export const FIELDS = { name: 'Employee name', employeeId: 'Employee number', date: 'Date', start: 'Start time', end: 'End time', role: 'Work area' };
/** Fields a file can do without, but only when a person says so. */
export const OPTIONAL = { employeeId: 'Not in the file: tell people apart by name', role: 'Not in the file: everyone works in one area' };

// First match wins, so the most exact names come first.
const ALIASES = {
  name: ['Employee Name', 'Employee', 'Name', 'Display Name', 'Full Name', 'Employee Full Name', 'Associate', 'Staff', 'Staff Name', 'Team Member'],
  employeeId: ['Employee XRefCode', 'XRefCode', 'Employee Number', 'Employee Id', 'Employee No', 'Employee Code', 'Badge Number', 'Staff Id'],
  date: ['Date', 'Shift Date', 'Business Date', 'Schedule Date', 'Scheduled Date', 'Work Date'],
  start: ['Start', 'Start Time', 'Time Start', 'Shift Start', 'Shift Start Time', 'Scheduled Start', 'Schedule Start', 'Start Date Time'],
  end: ['End', 'End Time', 'Time End', 'Shift End', 'Shift End Time', 'Scheduled End', 'Schedule End', 'End Date Time'],
  shift: ['Shift', 'Shift Time', 'Scheduled Shift', 'Shift Times'], // "9:00 AM - 5:00 PM" in one cell
  role: ['Department', 'Role', 'Position', 'Job', 'Department Name', 'Job Name', 'Position Name', 'Job Assignment', 'Work Area', 'Area', 'Org Unit', 'Location'],
};
const plain = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// ---- Files ----

/** The bytes of a CSV or .xlsx file, as rows: [{ line, cells: ['text', …] }]. */
export async function readRows(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes.length > MAX_BYTES) throw new Error('That file is too big for a schedule. Export one week at a time.');
  const starts = (...b) => b.every((x, i) => bytes[i] === x);
  if (starts(0x50, 0x4b)) return readXlsx(bytes);
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) throw new Error("That's an older Excel file (.xls) or it has a password. Open it in Excel and save it as .xlsx without a password, or as CSV.");
  if (starts(0x25, 0x50, 0x44, 0x46)) throw new Error("That's a PDF. Export the schedule as Excel or CSV instead.");
  const text = decodeText(bytes);
  if (/^\s*<(!doctype|html|table|\?xml)/i.test(text)) throw new Error('That file is a web page saved with an Excel name. Open it in Excel and save it as .xlsx or CSV.');
  return readCsv(text);
}

function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('windows-1252').decode(bytes); } // Excel's plain "CSV", so é stays é
}

/** Comma, semicolon or tab separated text. */
export function readCsv(source) {
  const text = source.replace(/^\uFEFF/, '');
  const top = text.split(/\r?\n/, 20).join('\n').replace(/"[^"]*"/g, '');
  const sep = [',', ';', '\t'].map((s) => [top.split(s).length, s]).sort((a, b) => b[0] - a[0])[0][1];
  const rows = [];
  let row = [], cell = '', quoted = false, line = 1, from = 1;
  const endRow = () => { row.push(cell); if (row.some((c) => c.trim())) rows.push({ line: from, cells: row.map((c) => c.trim()) }); row = []; cell = ''; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const newline = c === '\n' || (c === '\r' && text[i + 1] !== '\n');
    if (newline) line++;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (newline) { endRow(); from = line; }
    else if (c !== '\r') cell += c;
  }
  endRow();
  return rows;
}

// An .xlsx file is a zip of XML files. Only the parts a schedule needs are read.
async function readXlsx(bytes) {
  const damaged = () => new Error("Couldn't read that Excel file. Open it in Excel and save it again as .xlsx, or as CSV.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const files = new Map();
  try {
    let end = bytes.length - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    let at = view.getUint32(end + 16, true);
    for (let n = view.getUint16(end + 10, true); n > 0; n--) {
      if (view.getUint32(at, true) !== 0x02014b50) throw damaged();
      const [nameLen, extra, comment] = [28, 30, 32].map((o) => view.getUint16(at + o, true));
      const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen));
      files.set(name, { method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), at: view.getUint32(at + 42, true) });
      at += 46 + nameLen + extra + comment;
    }
  } catch { throw damaged(); }
  const read = async (name) => {
    const f = files.get(name);
    if (!f) return '';
    const from = f.at + 30 + view.getUint16(f.at + 26, true) + view.getUint16(f.at + 28, true);
    const data = bytes.subarray(from, from + f.size);
    if (f.method === 0) return new TextDecoder().decode(data);
    let unzip;
    try { unzip = new DecompressionStream('deflate-raw'); }
    catch { throw new Error("This browser is too old to open Excel files. Update it, or save the schedule as CSV."); }
    try { return await new Response(new Blob([data]).stream().pipeThrough(unzip)).text(); }
    catch { throw damaged(); }
  };

  const book = await read('xl/workbook.xml');
  if (!book) throw new Error("That isn't an Excel schedule. Choose a .xlsx or CSV file.");
  if (/date1904="(1|true)"/.test(book)) throw new Error('That Excel file counts dates the old Mac way. Save it as CSV and choose that file.');
  const links = new Map([...tags(await read('xl/_rels/workbook.xml.rels'), 'Relationship')].map(({ attrs }) => [attr(attrs, 'Id'), attr(attrs, 'Target')]));
  const shared = [...tags(await read('xl/sharedStrings.xml'), 'si')].map(({ body }) => richText(body));
  let best = [], bestScore = -1;
  for (const { attrs } of tags(book, 'sheet')) {
    if (/hidden/i.test(attr(attrs, 'state'))) continue;
    const target = links.get(attr(attrs, '(?:\\w+:)?id')) || '';
    const rows = sheetRows(await read(target.startsWith('/') ? target.slice(1) : `xl/${target}`), shared);
    const score = rows.length ? headingScore(rows) : -1;
    if (score > bestScore) { best = rows; bestScore = score; }
  }
  return best;
}
function* tags(xml, name) {
  for (const m of xml.matchAll(new RegExp(`<(?:\\w+:)?${name}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${name}>)`, 'g'))) yield { attrs: m[1], body: m[2] || '' };
}
const attr = (attrs, name) => unescape(new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs)?.[1] || '');
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescape = (s) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => (name ? ENTITIES[name] ?? all : String.fromCodePoint(hex ? parseInt(hex, 16) : +dec)));
// Text can be split into styled runs; pronunciation guides (rPh) aren't part of it.
const richText = (xml) => [...tags(xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, ''), 't')].map((t) => unescape(t.body)).join('');
function sheetRows(xml, shared) {
  const rows = [];
  let line = 0;
  for (const r of tags(xml, 'row')) {
    line = +attr(r.attrs, 'r') || line + 1;
    const cells = [];
    for (const c of tags(r.body, 'c')) {
      const letters = /^[A-Z]{1,3}/.exec(attr(c.attrs, 'r'))?.[0];
      const col = letters ? [...letters].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : cells.length;
      const type = attr(c.attrs, 't'), value = unescape([...tags(c.body, 'v')][0]?.body || '');
      cells[col] = (type === 's' ? shared[+value] ?? '' : type === 'inlineStr' ? richText(c.body) : value).trim();
    }
    if (cells.some(Boolean)) rows.push({ line, cells: Array.from(cells, (c) => c || '') });
  }
  return rows;
}

// ---- Columns ----

const recognize = (cells) => {
  const names = cells.map(plain);
  return Object.fromEntries(Object.entries(ALIASES).map(([f, list]) => [f, list.map((a) => names.indexOf(plain(a))).find((i) => i >= 0)]));
};
const headingScore = (rows) => Math.max(...rows.slice(0, 30).map((r) => Object.values(recognize(r.cells)).filter((i) => i !== undefined).length));

/** Finds the heading row (reports often have a title above it). */
export function findTable(rows) {
  if (!rows.length) throw new Error('The file is empty.');
  const score = headingScore(rows);
  const at = score >= 2 ? rows.slice(0, 30).findIndex((r) => Object.values(recognize(r.cells)).filter((i) => i !== undefined).length === score)
    : Math.max(0, rows.findIndex((r) => r.cells.filter(Boolean).length >= 3));
  const head = rows[at].cells;
  if (head.filter((h) => /^(sun|mon|tue|wed|thu|fri|sat)/i.test(h)).length >= 3) {
    throw new Error('That schedule is a weekly grid with a column for each day. BreakBoard needs a list with one row per shift: name, date, start, end and area.');
  }
  return { head, body: rows.slice(at + 1) };
}

const columnValues = (table, col) => (col >= 0 ? table.body.map((r) => r.cells[col] || '').filter(Boolean) : []);

/** Best guess at the columns: { name: 0, … }. A field that wasn't found is undefined. */
export function guessColumns(table) {
  const { shift, ...map } = recognize(table.head);
  if (shift !== undefined && map.start === undefined && map.end === undefined) map.start = map.end = shift;
  if (map.date === undefined && columnValues(table, map.start).some((v) => hasDate(v))) map.date = map.start; // "2026-12-21 09:00"
  return map;
}
export const missingColumns = (map) => Object.keys(FIELDS).filter((f) => map[f] === undefined);

/**
 * Is 05/12 May 12 or December 5? 'mdy' or 'dmy' when some date in the file settles it, 'ask' when
 * none does, null when the dates aren't written that way.
 */
export function dateOrder(table, map) {
  const found = [...new Set([map.date, map.start, map.end])].flatMap((c) => columnValues(table, c)).map((v) => SLASHED.exec(unweekday(v))).filter(Boolean);
  if (!found.length) return null;
  const dmy = found.some((m) => +m[1] > 12), mdy = found.some((m) => +m[2] > 12);
  if (dmy && mdy) throw new Error('Some dates in that file are day first and others are month first. Fix them, or use dates like 2026-12-21.');
  return dmy ? 'dmy' : mdy ? 'mdy' : 'ask';
}

// ---- Dates and times ----

const SLASHED = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const unweekday = (s) => s.trim().replace(/^(sun|mon|tue|wed|thu|fri|sat)[a-z]*\.?,?\s+/i, '');
const EXCEL_DAY = /^[2-7]\d{4}(\.\d+)?$/; // Excel's day count: 46012 is 2025-12-21
const hasDate = (s) => parseDate(s, 'mdy') !== null || parseDate(s, 'dmy') !== null;

/** 'YYYY-MM-DD', or null if it isn't a real date. */
export function parseDate(value, order) {
  const s = unweekday(value);
  let y, m, d, hit;
  if (EXCEL_DAY.test(s)) return new Date((Math.floor(+s) - 25569) * 864e5).toISOString().slice(0, 10);
  if ((hit = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(s))) [, y, m, d] = hit;
  else if ((hit = SLASHED.exec(s)) && (order === 'mdy' || order === 'dmy')) { [, m, d, y] = hit; if (order === 'dmy') [m, d] = [d, m]; }
  else if ((hit = /^([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?!\d)/i.exec(s))) { [, m, d, y] = hit; m = MONTHS.indexOf(m.toLowerCase()) + 1; }
  else if ((hit = /^(\d{1,2})[\s-]([a-z]{3})[a-z]*\.?,?[\s-](\d{4}|\d{2})(?!\d)/i.exec(s))) { [, d, m, y] = hit; m = MONTHS.indexOf(m.toLowerCase()) + 1; }
  else return null;
  y = +y < 100 ? +y + 2000 : +y;
  const real = new Date(Date.UTC(y, m - 1, +d));
  return real.getUTCFullYear() === y && real.getUTCMonth() === m - 1 && real.getUTCDate() === +d ? real.toISOString().slice(0, 10) : null;
}

/** Minutes after midnight, or null. Reads 14:00, 2:00 PM, 2pm, 1400, Excel times, and a time after a date. */
export function parseTime(value) {
  let s = value.trim();
  if (EXCEL_DAY.test(s) || /^0?(\.\d+)?$/.test(s) && s) return Math.round((+s % 1) * 1440) % 1440;
  if (/^0?\.\d+E-\d+$/i.test(s) || /^\d(\.\d+)?E-\d+$/i.test(s)) return Math.round(+s * 1440); // Excel writes tiny fractions this way
  if (/T[\d:.]+Z$/.test(s)) return null; // UTC, not the clock on the gym's wall
  s = s.replace(/(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?)[+-]\d{2}:?\d{2}$/, '$1');
  const t = /(?:^|[\sT,])(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(?:([ap])\.?\s*(?:m\.?)?)?$/i.exec(s) || /(?:^|[\s,])(\d{1,2})()\s*([ap])\.?\s*m?\.?$/i.exec(s) || /^(\d{1,2})(\d{2})$/.exec(s);
  if (!t) return null;
  let h = +t[1];
  if (t[3]) { if (h < 1 || h > 12) return null; h = (h % 12) + (/p/i.test(t[3]) ? 12 : 0); }
  return h < 24 && +t[2] < 60 ? h * 60 + +t[2] : null;
}

// ---- Shifts ----

const NO_SHIFT = /^(|-+|–|—|n\/?a|off|day off)$/i;
// A dash with spaces around it first, so the dashes inside 2026-12-21 aren't taken for it.
const splitShift = (s) => { const m = /^(.*?\d.*?)\s+(?:[-–—]|to)\s+(\S.*)$/i.exec(s) || /^(.*?\d.*?)\s*[-–—]\s*(\S.*)$/.exec(s); return m ? [m[1], m[2]] : [s, '']; };

/** Turns the table into shifts. Rows with no times (days off, totals) are counted, not guessed at. */
export function toShifts(table, map, order) {
  const missing = missingColumns(map);
  if (missing.length) throw new Error(`The file is missing a column for ${missing.map((f) => FIELDS[f].toLowerCase()).join(', ')}.`);
  if (table.body.length > MAX_SHIFTS) throw new Error(`That file has ${table.body.length.toLocaleString()} rows. BreakBoard plans up to 2,500 at a time: export one week at a time from Dayforce.`);
  const shifts = [];
  let skipped = 0;
  for (const { line, cells } of table.body) {
    const get = (f) => (map[f] >= 0 ? cells[map[f]] || '' : '');
    const fail = (why) => { throw new Error(`Line ${line}: ${why}`); };
    if (cells.every((c, i) => c === (table.head[i] || ''))) continue; // headings repeated on each printed page
    let from = get('start'), to = get('end');
    if (NO_SHIFT.test(from) && NO_SHIFT.test(to)) { skipped++; continue; }
    if (map.start === map.end) [from, to] = splitShift(from);
    const start = parseTime(from), end = parseTime(to);
    if (start === null) fail(`can't read the start time "${from}".`);
    if (end === null) fail(`can't read the end time "${to}".`);
    const day = parseDate(from, order) || parseDate(get('date'), order);
    if (!day) fail(`can't read the date "${get('date')}".`);
    const lastDay = parseDate(to, order) || day;
    const at = toMinutes(day, '00:00');
    const shift = { name: get('name'), employeeId: map.employeeId >= 0 ? get('employeeId') : get('name'), start: at + start, end: toMinutes(lastDay, '00:00') + end, role: map.role >= 0 ? get('role') : 'Everyone' };
    for (const f of ['name', 'employeeId', 'role']) if (!shift[f]) fail(`the ${FIELDS[f].toLowerCase()} is empty.`);
    if (shift.end <= shift.start || dayKey(shift.end) !== day) {
      const clock12 = !/[ap]\.?\s*m?\.?$/i.test(from + to) && start < 720 && end < 720;
      fail(`shift ends before it starts, or on another day (overnight shifts aren't supported yet).${clock12 ? ' If these times are in the afternoon, the file needs AM and PM or a 24-hour clock.' : ''}`);
    }
    shifts.push(shift);
  }
  if (!shifts.length) throw new Error('No shifts found in the file.');
  return { shifts, skipped };
}

/** The whole job for a CSV that needs no questions asked. */
export function loadCsv(text) {
  const table = findTable(readCsv(text));
  const map = guessColumns(table);
  const order = dateOrder(table, map);
  if (order === 'ask') throw new Error('The dates could be day first or month first.');
  return toShifts(table, map, order).shifts;
}

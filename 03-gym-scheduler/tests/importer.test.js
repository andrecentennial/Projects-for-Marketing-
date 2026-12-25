// Schedule files come in many shapes. Read the usual ones exactly, and never guess silently.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readRows, readCsv, findTable, guessColumns, missingColumns, dateOrder, toShifts, parseDate, parseTime, loadCsv } from '../web/importer.js';
import { toMinutes } from '../web/planner.js';

const bytes = (s) => new TextEncoder().encode(s).buffer;
const read = (rows, extra = {}) => { const t = findTable(rows), map = { ...guessColumns(t), ...extra }; return toShifts(t, map, dateOrder(t, map)); };
const at = toMinutes;

// A zip with nothing compressed, to try spreadsheets written by other programs.
function zip(files) {
  const local = [], central = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name), d = Buffer.from(text), l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt32LE(d.length, 18); l.writeUInt32LE(d.length, 22); l.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(d.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(offset, 42);
    local.push(l, n, d); central.push(c, n); offset += 30 + n.length + d.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length / 2, 8); end.writeUInt16LE(central.length / 2, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  return Uint8Array.from(Buffer.concat([...local, dir, end])).buffer;
}

test('Excel: finds the right sheet and heading row, real dates and times, accents; skips days off', async () => {
  const file = readFileSync(new URL('./fixtures/schedule.xlsx', import.meta.url));
  const { shifts, skipped } = read(await readRows(Uint8Array.from(file).buffer));
  assert.deepEqual(shifts, [
    { name: 'Zoë Tremblay', employeeId: '101', start: at('2026-12-21', '06:00'), end: at('2026-12-21', '14:00'), role: 'Front Desk' },
    { name: "Sam O'Neil & Co", employeeId: '102', start: at('2026-12-21', '08:15'), end: at('2026-12-21', '16:45'), role: 'Front Desk' },
    { name: 'Ana Lee', employeeId: '103', start: at('2026-12-22', '14:00'), end: at('2026-12-22', '22:00'), role: 'Pool' },
  ]);
  assert.equal(skipped, 1);
});

test('Excel files from report tools: prefixed tags, inline text, styled text, gaps, hidden sheets', async () => {
  const cell = (r, t) => `<x:c r="${r}" t="inlineStr"><x:is><x:r><x:t>${t.slice(0, 1)}</x:t></x:r><x:r><x:t>${t.slice(1)}</x:t></x:r></x:is></x:c>`;
  const row = (n, cells) => `<x:row r="${n}">${cells.map((c, i) => (c ? cell('ABCDEFGH'[i] + n, c) : '')).join('')}</x:row>`;
  const sheet = (...rows) => `<x:worksheet><x:cols><x:col min="1"/></x:cols><x:sheetData>${rows.join('')}<x:row r="99"/></x:sheetData></x:worksheet>`;
  const book = {
    'xl/workbook.xml': '<x:workbook><x:sheets><x:sheet name="Old" state="hidden" r:id="rId1"/><x:sheet name="Now" r:id="rId2"/></x:sheets></x:workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Target="/xl/worksheets/sheet2.xml" Id="rId2"/></Relationships>',
    'xl/worksheets/sheet1.xml': sheet(row(1, ['Employee', 'Employee Number', 'Date', 'Start', 'End', 'Job'])),
    'xl/worksheets/sheet2.xml': sheet(row(1, ['Employee', '', 'Employee Number', 'Date', 'Shift', 'Job']), row(4, ['R&#233;my &amp; Co', '', '7', 'Mon Dec 21, 2026', '9:00 AM - 5:00 PM', 'Desk'])),
  };
  const { shifts } = read(await readRows(zip(book)));
  assert.deepEqual(shifts, [{ name: 'Rémy & Co', employeeId: '7', start: at('2026-12-21', '09:00'), end: at('2026-12-21', '17:00'), role: 'Desk' }]);
  book['xl/workbook.xml'] = book['xl/workbook.xml'].replace('<x:sheets>', '<x:workbookPr date1904="1"/><x:sheets>');
  await assert.rejects(readRows(zip(book)), /old Mac way/);
});

test('files that are not schedules get a useful message', async () => {
  await assert.rejects(readRows(Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 1]).buffer), /older Excel file/);
  await assert.rejects(readRows(bytes('%PDF-1.7')), /PDF/);
  await assert.rejects(readRows(bytes('<html><table></table></html>')), /web page/);
  await assert.rejects(readRows(bytes('PK and then rubbish')), /Couldn't read that Excel/);
  await assert.rejects(readRows(zip({ 'word/document.xml': '<a/>' })), /isn't an Excel schedule/);
  assert.throws(() => findTable([]), /empty/);
  assert.throws(() => findTable(readCsv('Employee,Department,Mon 21,Tue 22,Wed 23\nAna,Desk,9-5,9-5,9-5\n')), /weekly grid/);
});

test('CSV: semicolons, tabs, quotes, title rows and old encodings', async () => {
  const body = 'Employee;Employee Id;Date;Start;End;Job\n"Lee; ""Ana""";9;2026-12-21;09:00;17:00;Desk\n';
  assert.equal(read(readCsv(body)).shifts[0].name, 'Lee; "Ana"');
  assert.equal(read(readCsv(`Schedule report\r\nPrinted, today\r\n\r\n${body.replaceAll(';', '\t')}`)).shifts.length, 1);
  const latin = Uint8Array.from(Buffer.from(body.replace('Lee', 'Zoé'), 'latin1')).buffer;
  assert.match(read(await readRows(latin)).shifts[0].name, /^Zoé/);
  const utf16 = Uint8Array.from(Buffer.from('\uFEFF' + body, 'utf16le')).buffer;
  assert.equal(read(await readRows(utf16)).shifts.length, 1);
  assert.deepEqual(readCsv('a,b\n"two\nlines",c\nd,e').map((r) => r.line), [1, 2, 4]); // matches the line in an editor
});

test('times', () => {
  const m = (h, min = 0) => h * 60 + min;
  for (const [s, want] of [['14:00', m(14)], ['9:05', m(9, 5)], ['2:00 PM', m(14)], ['2:00\u202fp.m.', m(14)], ['2:30p', m(14, 30)], ['2pm', m(14)], ['12:00 AM', 0], ['12:15 PM', m(12, 15)],
    ['1400', m(14)], ['0.375', m(9)], ['0.58333333333333337', m(14)], ['46012.75', m(18)], ['0', 0], ['12/21/2026 2:00:00 PM', m(14)], ['2026-12-21T09:30:00', m(9, 30)], ['2026-12-21T09:30:00-05:00', m(9, 30)]]) assert.equal(parseTime(s), want, s);
  for (const s of ['', '25:00', '13:00 PM', '9:75', 'nine', '9', '9.5', '2026-12-21T09:30:00Z', '12/21/2026']) assert.equal(parseTime(s), null, s);
});

test('dates', () => {
  for (const s of ['2026-12-21', '2026/12/21', '2026-12-21T09:00:00', '12/21/2026', '12-21-26', 'Dec 21, 2026', 'Monday, December 21, 2026', '21-Dec-2026', '21 Dec 26', '46377', '46377.5', 'Mon 12/21/2026 9:00 AM']) assert.equal(parseDate(s, 'mdy'), '2026-12-21', s);
  assert.equal(parseDate('21/12/2026', 'dmy'), '2026-12-21');
  for (const s of ['', '02/30/2026', '2026-13-01', '21/12/2026', 'Monday', '9:00 AM', 'Smarch 3, 2026']) assert.equal(parseDate(s, 'mdy'), null, s);
});

test('day first or month first: worked out when the file shows it, asked when it does not', () => {
  const table = (...dates) => findTable(readCsv(`Name,Employee Id,Date,Start,End,Role\n${dates.map((d) => `Ana,1,${d},9:00 AM,5:00 PM,Desk`).join('\n')}`));
  const order = (...dates) => { const t = table(...dates); return dateOrder(t, guessColumns(t)); };
  assert.equal(order('12/05/2026', '12/21/2026'), 'mdy');
  assert.equal(order('05/12/2026', '21/12/2026'), 'dmy');
  assert.equal(order('12/05/2026', '12/06/2026'), 'ask');
  assert.equal(order('2026-12-05'), null);
  assert.throws(() => order('21/12/2026', '12/21/2026'), /day first and others/);
  assert.throws(() => loadCsv('Name,Employee Id,Date,Start,End,Role\nAna,1,12/05/2026,09:00,17:00,Desk\n'), /day first or month first/);
  const t = table('12/05/2026');
  assert.equal(toShifts(t, guessColumns(t), 'dmy').shifts[0].start, at('2026-05-12', '09:00'));
});

test('unknown headings can be matched by hand, and a missing column is a choice, not a guess', () => {
  const t = findTable(readCsv('Who,Begins,Finishes\nAna,2026-12-21 09:00,2026-12-21 17:00\nBen,OFF,OFF\n'));
  assert.deepEqual(missingColumns(guessColumns(t)), ['name', 'employeeId', 'date', 'start', 'end', 'role']);
  const { shifts, skipped } = toShifts(t, { name: 0, employeeId: -1, date: 1, start: 1, end: 2, role: -1 }, null);
  assert.deepEqual(shifts, [{ name: 'Ana', employeeId: 'Ana', start: at('2026-12-21', '09:00'), end: at('2026-12-21', '17:00'), role: 'Everyone' }]);
  assert.equal(skipped, 1);
  const noId = findTable(readCsv('Employee,Date,Start,End,Department\nAna,2026-12-21,09:00,17:00,Desk\n'));
  assert.deepEqual(missingColumns(guessColumns(noId)), ['employeeId']);
});

test('bad rows stop with the line number; overnight and missing AM/PM are explained', () => {
  const load = (row) => loadCsv(`Name,Employee Id,Date,Start,End,Role\n${row}\n`);
  assert.throws(() => load('Ana,1,2026-12-21,09:00,,Desk'), /Line 2: can't read the end time ""/);
  assert.throws(() => load('Ana,1,2026-12-21,09:00,17:00,'), /Line 2: the work area is empty/);
  assert.throws(() => load('Ana,1,2026-12-21,22:00,06:00,Desk'), /overnight shifts aren't supported yet\)\.$/);
  assert.throws(() => load('Ana,1,2026-12-21,9:00,5:00,Desk'), /AM and PM/);
  assert.throws(() => load('Ana,1,2026-12-21,2026-12-21 22:00,2026-12-22 06:00,Desk'), /overnight/);
  assert.equal(load('Ana,1,2026-12-21,2026-12-21 09:00,2026-12-21 17:00,Desk').length, 1);
  assert.equal(loadCsv('Name,Employee Id,Date,Shift,Role\nAna,1,2026-12-21,9:00AM-5:00PM,Desk\nBo,2,2026-12-21,2026-12-21 09:00 - 2026-12-21 17:00,Desk\n').length, 2);
  assert.equal(loadCsv('Name,Employee Id,Date,Start,End,Role\nAna,1,2026-12-21,09:00,17:00,Desk\nName,Employee Id,Date,Start,End,Role\n').length, 1); // headings on each page
});

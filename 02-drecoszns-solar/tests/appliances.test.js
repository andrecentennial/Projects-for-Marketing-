import { test } from 'node:test';
import assert from 'node:assert/strict';
import { APPLIANCES, backupLoad, cleanLoad, loadText } from '../src/lib/appliances.js';
import { estimate, batteryFor } from '../src/lib/solar.js';
import { reportHtml, INSTALLER_QUESTIONS } from '../src/lib/report.js';
import { restoreSettings } from '../src/lib/settings.js';

test('nothing picked means no custom load', () => {
  for (const v of [null, undefined, {}, [], 'x', { fridge: 0 }, { spaceship: 3 }]) assert.equal(backupLoad(v), null);
});

test('energy uses how long things really run; the inverter covers everything plus one motor starting', () => {
  const l = backupLoad({ fridge: 1, wifi: 1, fan: 2 });
  assert.equal(l.runningW, 190 + 15 + 120);
  assert.equal(l.startingW, 325 + 1010); // the fridge has the biggest start-up jump
  assert.equal(l.averageKw, 0.15); // 63 + 15 + 72 W, rounded to the watt
  assert.equal(loadText(l.items), 'Wi-Fi router, 2 × Standing fan, Fridge'); // in the list's order: devices, cooling, kitchen, home
});

test('every appliance is sane: starting is at least running, share is between 0 and 1', () => {
  for (const [id, a] of Object.entries(APPLIANCES)) {
    assert.ok(a.start >= a.run && a.run > 0 && a.share > 0 && a.share <= 1, id);
    assert.ok(backupLoad({ [id]: 1 }).averageKw > 0, id);
  }
});

test('more appliances never need a smaller battery', () => {
  let last = 0; const load = {};
  for (const id of Object.keys(APPLIANCES)) {
    load[id] = 1;
    const b = batteryFor({ essentialKw: backupLoad(load).averageKw, hours: 12 });
    assert.ok(b.neededKwh >= last); last = b.neededKwh;
  }
});

test('saved appliances come back cleaned up, and old saves still work', () => {
  assert.deepEqual(restoreSettings({ appliances: { fridge: 2, tv: '1', bad: 4, fan: -1, ac: 99 } }).appliances, { fridge: 2, tv: 1, ac: 9 });
  assert.deepEqual(restoreSettings({ essentialKw: 1 }).appliances, {});
  assert.deepEqual(cleanLoad({ fridge: 1e9 }), { fridge: 9 });
  assert.notEqual(restoreSettings(null).appliances, restoreSettings(null).appliances); // never shared between screens
});

const load = backupLoad({ fridge: 1, lights: 1 });
const result = estimate({ regionId: 'JM-Kingston', monthlyKwh: 300, backup: { essentialKw: load.averageKw, hours: 12 } });
const base = { result, monthlyKwh: 300, facing: 'South', shade: 'No shade', load, date: 'December 24, 2026' };

test('the report has the same numbers as the calculator, and every question', () => {
  const html = reportHtml(base);
  assert.ok(html.includes(`${result.panels} panels, ${result.systemKw} kW`));
  assert.ok(html.includes(Math.round(result.range.costLow).toLocaleString('en-CA')));
  assert.ok(html.includes('Fridge, LED lights (5 bulbs)'));
  assert.equal(html.split('<li>').length - 1, INSTALLER_QUESTIONS.length);
  assert.doesNotMatch(html, /undefined|NaN|null|\[object/);
});

test('the report works without a name, backup or appliances, and with every add-on', () => {
  for (const extra of [{ load: null }, { name: 'Andre' }, { result: { ...result, battery: null } },
    { result: estimate({ regionId: 'JM-Kingston', monthlyKwh: 600, nightBattery: true, wind: 'small', shade: 'heavy', facing: 'north' }) }]) {
    assert.doesNotMatch(reportHtml({ ...base, ...extra }), /undefined|NaN|null|false|\[object/);
  }
});

test('a name with HTML in it is shown as text', () => {
  const html = reportHtml({ ...base, name: '<img src=x onerror=alert(1)>' });
  assert.ok(!html.includes('<img') && html.includes('&lt;img'));
});

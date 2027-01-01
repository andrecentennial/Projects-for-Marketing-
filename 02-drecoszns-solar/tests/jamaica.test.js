// Easier for people in Jamaica (and anyone billed in MWh): parishes, units, J$, WhatsApp,
// and a longer, grouped list of things to keep running in an outage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARISHES, parishFor } from '../src/lib/parishes.js';
import { REGIONS } from '../src/lib/regions.js';
import { toKwh, convertText, USAGE_UNITS } from '../src/lib/units.js';
import { summaryText, whatsappLink, money } from '../src/lib/summary.js';
import { restoreSettings } from '../src/lib/settings.js';
import { APPLIANCES, APPLIANCE_GROUPS, backupLoad } from '../src/lib/appliances.js';
import { estimate } from '../src/lib/solar.js';

test('all 14 parishes, each using sun data from a real Jamaican place', () => {
  assert.equal(Object.keys(PARISHES).length, 14);
  for (const p of Object.values(PARISHES)) {
    assert.equal(REGIONS[p.regionId]?.country, 'JM', p.label);
    assert.ok(p.town.length > 2);
  }
  assert.equal(PARISHES.stjames.regionId, 'JM-MoBay');
  assert.equal(PARISHES.manchester.regionId, 'JM-Mandeville');
  assert.equal(PARISHES.portland.regionId, 'JM-Mandeville', 'rainier parish: the cautious figure');
  assert.equal(parishFor('JM-MoBay'), 'stjames');
  assert.equal(parishFor('CA-Sudbury'), 'kingston');
});

test('MWh bills convert to kWh, and switching units keeps the meaning', () => {
  assert.deepEqual(USAGE_UNITS, ['kWh', 'MWh']);
  assert.equal(toKwh('300', 'kWh'), 300);
  assert.equal(toKwh('1.25', 'MWh'), 1250);
  assert.equal(toKwh('0.35', 'MWh'), 350);
  assert.equal(toKwh('1,500', 'kWh'), 1500);
  assert.ok(Number.isNaN(toKwh('abc', 'MWh')));
  assert.equal(convertText('350', 'kWh', 'MWh'), '0.35');
  assert.equal(convertText('0.35', 'MWh', 'kWh'), '350');
  assert.equal(convertText('', 'kWh', 'MWh'), '');
  assert.equal(convertText('abc', 'kWh', 'MWh'), 'abc', 'leaves junk for the checker to flag');
  // Same estimate whichever way it was typed.
  const a = estimate({ regionId: 'JM-Kingston', monthlyKwh: toKwh('350', 'kWh') });
  const b = estimate({ regionId: 'JM-Kingston', monthlyKwh: toKwh('0.35', 'MWh') });
  assert.equal(a.systemKw, b.systemKw);
});

test('money in J$ for Jamaica, and a WhatsApp summary that is honest about being an estimate', () => {
  assert.equal(money(1560000, 'JMD'), 'J$1,560,000');
  assert.equal(money(15600.4, 'CAD'), 'CAD 15,600');
  const r = estimate({ regionId: 'JM-MoBay', monthlyKwh: 400 });
  const text = summaryText(r, { place: 'St. James', name: 'Andre' });
  assert.match(text, /for St\. James \(Andre\)/);
  assert.match(text, /J\$/);
  assert.match(text, /not a quote/);
  assert.equal(summaryText(null), '');
  const link = whatsappLink(text);
  assert.ok(link.startsWith('https://wa.me/?text='));
  assert.equal(decodeURIComponent(link.split('text=')[1]), text);
});

test('saved settings keep the unit and parish, and fix ones that do not match', () => {
  assert.equal(restoreSettings(null).usageUnit, 'kWh');
  assert.equal(restoreSettings(null).parish, 'kingston');
  const ok = restoreSettings({ regionId: 'JM-MoBay', parish: 'westmoreland', usageUnit: 'MWh' });
  assert.equal(ok.parish, 'westmoreland');
  assert.equal(ok.usageUnit, 'MWh');
  const mismatch = restoreSettings({ regionId: 'JM-Mandeville', parish: 'stjames' });
  assert.equal(mismatch.parish, 'manchester', 'parish follows the saved city');
  assert.equal(restoreSettings({ usageUnit: 'GWh', parish: 'atlantis' }).usageUnit, 'kWh');
  assert.equal(restoreSettings({ regionId: 'JM-Kingston' }).parish, 'kingston', 'older saves without a parish');
});

test('more devices, every one in a group, with sensible watts', () => {
  const groups = APPLIANCE_GROUPS.map(([g]) => g);
  for (const [id, a] of Object.entries(APPLIANCES)) {
    assert.ok(groups.includes(a.group), `${id} has a heading`);
    assert.ok(a.run > 0 && a.start >= a.run && a.share > 0 && a.share <= 1, id);
  }
  for (const id of ['tablet', 'powerbank', 'hotspot', 'desktop', 'speaker', 'console', 'cctv', 'freezer', 'minisplit', 'kettle', 'shower', 'cpap']) assert.ok(APPLIANCES[id], id);
  assert.ok(Object.values(APPLIANCES).filter((a) => a.group === 'devices').length >= 8);
  // Two phones, a tablet, a hotspot and a CPAP: a small, real outage kit.
  const kit = backupLoad({ phones: 1, tablet: 1, hotspot: 1, cpap: 1 });
  assert.equal(kit.runningW, 40 + 15 + 5 + 40);
  assert.ok(kit.averageKw < 0.05);
});

test('the PDF report shows Jamaican money as J$ too', async () => {
  const { reportHtml } = await import('../src/lib/report.js');
  const html = reportHtml({ result: estimate({ regionId: 'JM-Kingston', monthlyKwh: 300 }), monthlyKwh: 300, facing: 'South', shade: 'No shade', date: 'today' });
  assert.match(html, /J\$\d/);
  assert.doesNotMatch(html, /JMD \d/);
  const ca = reportHtml({ result: estimate({ regionId: 'CA-Sudbury', monthlyKwh: 700 }), monthlyKwh: 700, facing: 'South', shade: 'No shade', date: 'today' });
  assert.match(ca, /CAD \d/);
});

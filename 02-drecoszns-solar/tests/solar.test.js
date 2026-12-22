import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimate, batteryFor, layout, checkInput } from '../src/lib/solar.js';

test('Kingston home using 300 kWh/month needs a small system that pays back fast', () => {
  const r = estimate({ regionId: 'JM-Kingston', monthlyKwh: 300 });
  // 3600 kWh/yr ÷ (5.4 × 365 × 0.8 = 1576.8 kWh per kW) = 2.28 kW → 6 × 430 W panels
  assert.equal(r.panels, 6);
  assert.equal(r.systemKw, 2.58);
  assert.ok(r.billCoveredPercent >= 100);
  assert.ok(r.paybackYears > 0 && r.paybackYears < 10);
  assert.equal(r.currency, 'JMD');
});

test('Same usage in Sudbury needs more panels than in Kingston', () => {
  const jm = estimate({ regionId: 'JM-Kingston', monthlyKwh: 800 });
  const ca = estimate({ regionId: 'CA-Sudbury', monthlyKwh: 800 });
  assert.ok(ca.panels > jm.panels);
});

test('User bill rate overrides the default rate', () => {
  const a = estimate({ regionId: 'CA-Toronto', monthlyKwh: 700 });
  const b = estimate({ regionId: 'CA-Toronto', monthlyKwh: 700, overrides: { ratePerKwh: 0.32 } });
  assert.ok(b.annualSavings > a.annualSavings);
  assert.ok(b.paybackYears < a.paybackYears);
});

test('Half offset gives roughly half the panels', () => {
  const full = estimate({ regionId: 'CA-Calgary', monthlyKwh: 900 });
  const half = estimate({ regionId: 'CA-Calgary', monthlyKwh: 900, offsetPercent: 50 });
  assert.ok(Math.abs(half.panels - full.panels / 2) <= 1);
});

test('Rejects bad input', () => {
  assert.throws(() => estimate({ regionId: 'Mars', monthlyKwh: 100 }), /Unknown region/);
  assert.throws(() => estimate({ regionId: 'CA-Toronto', monthlyKwh: 0 }), /greater than 0/);
});

test('Panel tilt follows latitude: shallow in Jamaica, steep in Canada', () => {
  assert.equal(estimate({ regionId: 'JM-Kingston', monthlyKwh: 300 }).tiltDegrees, 18);
  assert.equal(estimate({ regionId: 'CA-Sudbury', monthlyKwh: 800 }).tiltDegrees, 47);
});

test('Roof space and inverter size scale with the system', () => {
  // 6 panels × 2.0 m² × 1.4 = 16.8 m² ≈ 17 m², about 180 sq ft; 2.58 kW → 3 kW inverter
  const l = layout({ panels: 6, systemKw: 2.58, latitude: 18 });
  assert.equal(l.roofAreaM2, 17);
  assert.equal(l.roofAreaSqFt, 180);
  assert.equal(l.inverterKw, 3);
  assert.equal(layout({ panels: 1, systemKw: 0.43 }).inverterKw, 1);
});

test('Battery covers essential loads overnight', () => {
  // 0.5 kW × 12 h = 6 kWh ÷ (0.9 × 0.92) = 7.25 kWh → two 5 kWh modules
  const b = batteryFor({ essentialKw: 0.5, hours: 12 });
  assert.equal(b.neededKwh, 7.2);
  assert.equal(b.modules, 2);
  assert.equal(b.totalKwh, 10);
  assert.equal(batteryFor({ essentialKw: 0, hours: 12 }), null);
});

test('Same 5 kW system makes much more power in Kingston than in Sudbury', () => {
  const jm = estimate({ regionId: 'JM-Kingston', monthlyKwh: 600 });
  const ca = estimate({ regionId: 'CA-Sudbury', monthlyKwh: 600 });
  assert.ok(jm.dailyProductionKwh / jm.systemKw > 1.4 * (ca.dailyProductionKwh / ca.systemKw));
});

test('Input checks catch common mistakes in plain words', () => {
  assert.match(checkInput({ regionId: 'CA-Toronto', monthlyKwh: '' }).errors[0], /monthly usage/);
  assert.match(checkInput({ regionId: 'CA-Toronto', monthlyKwh: 'abc' }).errors[0], /number above 0/);
  assert.match(checkInput({ regionId: 'JM-Kingston', monthlyKwh: 10 }).warnings[0], /daily/);
  assert.match(checkInput({ regionId: 'CA-Toronto', monthlyKwh: 9000 }).warnings[0], /year/);
  assert.match(checkInput({ regionId: 'CA-Toronto', monthlyKwh: 700, rate: 16 }).warnings[0], /cents/);
  assert.deepEqual(checkInput({ regionId: 'CA-Toronto', monthlyKwh: 700, rate: 0.17 }), { errors: [], warnings: [] });
});

test('Shade and a poor roof direction mean more panels for the same bill', () => {
  const sunny = estimate({ regionId: 'CA-Sudbury', monthlyKwh: 700 });
  const shaded = estimate({ regionId: 'CA-Sudbury', monthlyKwh: 700, shade: 'some', facing: 'north' });
  assert.ok(shaded.panels > sunny.panels);
  assert.equal(shaded.siteFactor, Math.round(0.85 * 0.6 * 100) / 100);
  assert.equal(sunny.facing, 'south');
  assert.equal(shaded.facing, 'north');
});

test('North-facing costs far less output in Jamaica than in Canada', () => {
  const ja = estimate({ regionId: 'JM-Kingston', monthlyKwh: 300, facing: 'north' }).siteFactor;
  const ca = estimate({ regionId: 'CA-Sudbury', monthlyKwh: 300, facing: 'north' }).siteFactor;
  assert.ok(ja > ca);
});

test('Savings and payback come as an honest range around the middle estimate', () => {
  const e = estimate({ regionId: 'JM-Kingston', monthlyKwh: 300 });
  const { range } = e;
  assert.ok(range.savingsLow < e.annualSavings && e.annualSavings < range.savingsHigh);
  assert.ok(range.costLow < e.systemCost && e.systemCost < range.costHigh);
  assert.ok(range.paybackLow < e.paybackYears && e.paybackYears < range.paybackHigh);
  assert.equal(e.assumptions.panelWatts, 430);
});

test('Unknown shade or facing is rejected', () => {
  assert.throws(() => estimate({ regionId: 'JM-Kingston', monthlyKwh: 300, shade: 'cloudy' }));
  assert.throws(() => estimate({ regionId: 'JM-Kingston', monthlyKwh: 300, facing: 'up' }));
});

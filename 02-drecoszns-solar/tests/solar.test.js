import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimate } from '../src/lib/solar.js';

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

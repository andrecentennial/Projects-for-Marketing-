// JPS bill reader: every line of a real December 2026 bill (personal details replaced), and
// the ways a bill can go wrong or look different.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseJpsBill, checkJpsBill, solarWhatIf, billFor, marginalRate, monthlyKwh, looksLikeJpsBill, money } from '../src/lib/jpsBill.js';

const SAMPLE = readFileSync(new URL('./fixtures/jps-bill-sample.txt', import.meta.url), 'utf8');

test('reads every number off the bill', () => {
  const b = parseJpsBill(SAMPLE);
  assert.ok(b);
  assert.equal(b.kWh, 174.7);
  assert.equal(b.days, 31);
  assert.equal(b.rateClass, 'RT10');
  assert.equal(b.invoiceDate, '15-Dec-2026');
  assert.equal(b.dueDate, '30-Dec-2026');
  assert.equal(b.periodFrom, '12-Nov-2026');
  assert.equal(b.readingType, 'Actual');
  assert.equal(b.total, 10115.04);
  assert.deepEqual(b.exchange, { base: 155, billing: 158.82 });
  const c = b.charges;
  assert.deepEqual(c.tier1, { rate: 8.31, upTo: 100, amount: 831 });
  assert.deepEqual(c.tier2, { rate: 23.86, after: 100, amount: 1782.34 });
  assert.equal(c.customerCharge, 603.54);
  assert.deepEqual(c.fx, { percent: 1.973, amount: 63.47 });
  assert.deepEqual(c.fuel, { rate: 30.033, amount: 5246.77 });
  assert.deepEqual(c.ipp, { rate: 12.36, amount: 2159.29 });
  assert.equal(c.taxable, 10686.41);
  assert.deepEqual(c.gct, { percent: 7, amount: 748.04 });
  assert.equal(c.earlyPayment, -250);
  assert.deepEqual(c.gojSubsidy, { percent: 3, amount: -320.59 });
  assert.equal(c.balanceForward, -0.78);
  assert.deepEqual(b.otherLines, []);
  assert.deepEqual(b.warnings, []);
});

test('never reads personal details', () => {
  const b = parseJpsBill(SAMPLE);
  const all = JSON.stringify(b);
  for (const secret of ['Jane Sample', '000000-000000', 'Sample Road', 'Sample P.O']) assert.ok(!all.includes(secret), secret);
});

test('the real bill adds up, line by line', () => {
  const r = checkJpsBill(parseJpsBill(SAMPLE));
  assert.ok(r.allOk, JSON.stringify(r.problems));
  assert.ok(r.checks.length >= 12);
  assert.equal(r.currentCharges, 10115.82);
  assert.equal(r.effectivePerKwh, 57.9);
  // one more kWh: (23.86 × 1.01973 + 30.033 + 12.36) × (1 + 7% − 7% − 3%)
  assert.equal(marginalRate(parseJpsBill(SAMPLE)), 64.72);
});

test('recomputing the same usage gives the same bill', () => {
  const b = parseJpsBill(SAMPLE);
  assert.ok(Math.abs(billFor(b, b.kWh) - 10115.82) <= 0.02);
});

test('solar what-if: less grid power, smaller bill', () => {
  const b = parseJpsBill(SAMPLE);
  const half = solarWhatIf(b, 87.35);
  assert.ok(half.saved > 4000 && half.saved < 6000, String(half.saved));
  assert.equal(half.coveredKwh, 87.35);
  const all = solarWhatIf(b, 10_000); // can't cover more than was used
  assert.equal(all.coveredKwh, 174.7);
  // even at zero kWh the customer charge (and its FX share) remains, minus the incentive
  assert.ok(all.after > 0 && all.after < 700, String(all.after));
  assert.equal(solarWhatIf(b, -5).saved, 0);
  assert.equal(monthlyKwh(b), 169);
});

test('also reads the plainer text some PDF readers produce', () => {
  const plain = SAMPLE.replace(/ {2,}/g, ' ').replace(/PLEASE PAY TOTAL: /, 'PLEASE PAY\nTOTAL: ');
  const b = parseJpsBill(plain);
  assert.equal(b.kWh, 174.7);
  assert.ok(checkJpsBill(b).allOk);
});

test('a low month stays in the first block', () => {
  const low = SAMPLE
    .replace(/21526\.55\s+174\.70/, '21431.85   80.00')
    .replace(/(Energy 1st \(\$8\.310 for up to 100 kWh\)\s+)\$831\.00/, '$1$$664.80');
  const b = parseJpsBill(low);
  assert.equal(b.kWh, 80);
  const r = checkJpsBill(b);
  assert.equal(r.checks.find((x) => x.label === 'Energy, first block').ok, true);
  assert.equal(r.checks.find((x) => x.label.startsWith('Energy, after')).expected, 0);
  assert.equal(r.checks.find((x) => x.label.startsWith('Energy, after')).ok, false); // the sample still bills 1,782.34 there
});

test('an overcharged line is caught and explained', () => {
  const bad = SAMPLE.replace('Fuel Charge ($30.033 per kWh)   $5,246.77', 'Fuel Charge ($30.033 per kWh)   $5,346.77');
  const r = checkJpsBill(parseJpsBill(bad));
  assert.equal(r.allOk, false);
  const fuel = r.problems.find((x) => x.label === 'Fuel charge');
  assert.ok(fuel);
  assert.equal(fuel.expected, 5246.77);
  assert.equal(fuel.billed, 5346.77);
});

test('an estimated reading and a fee we don\'t know are both flagged', () => {
  const odd = SAMPLE
    .replace('Actual   13-Dec-2026', 'Estimated   13-Dec-2026')
    .replace('Early Payment Incentive   -$250.00', 'Early Payment Incentive   -$250.00\nReconnection Fee   $1,200.00')
    .replace('Subtotal - OTHER   -$1,318.63', 'Subtotal - OTHER   -$118.63')
    .replace('PLEASE PAY   TOTAL: $10,115.04', 'PLEASE PAY   TOTAL: $11,315.04');
  const b = parseJpsBill(odd);
  assert.equal(b.otherLines.length, 1);
  assert.equal(b.otherLines[0].label, 'Reconnection Fee');
  assert.ok(b.warnings.some((w) => /estimated/i.test(w)));
  assert.ok(b.warnings.some((w) => /Reconnection Fee/.test(w)));
  assert.ok(checkJpsBill(b).allOk, 'the unknown fee is still counted in the totals');
});

test('meter readings that disagree with kWh used are flagged', () => {
  const b = parseJpsBill(SAMPLE.replace('21351.85   21526.55', '21351.85   21600.00'));
  assert.ok(b.warnings.some((w) => /meter readings give/.test(w)));
});

test('anything that isn\'t a JPS bill is refused', () => {
  assert.equal(parseJpsBill('Hydro One invoice HOW YOUR BILL IS CALCULATED'), null);
  assert.equal(parseJpsBill(''), null);
  assert.equal(parseJpsBill(undefined), null);
  assert.equal(looksLikeJpsBill('random text'), false);
});

test('money reads JPS formats', () => {
  assert.equal(money('$1,782.34'), 1782.34);
  assert.equal(money('-$0.78'), -0.78);
  assert.equal(money('$-250.00'), -250);
});

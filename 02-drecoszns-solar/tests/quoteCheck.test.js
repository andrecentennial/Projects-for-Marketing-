// "Is my installer's quote fair?": each check against the calculator's own benchmarks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkQuote, PRICE_BANDS } from '../src/lib/quoteCheck.js';
import { REGIONS } from '../src/lib/regions.js';

const jm = (over = {}) => checkQuote({ regionId: 'JM-Kingston', systemKw: 5, price: 5000 * 300, ...over });
const byId = (r, id) => r.checks.find((c) => c.id === id);

test('a typical Jamaican quote is called fair', () => {
  const r = jm();
  assert.equal(r.verdict, 'ok');
  assert.equal(byId(r, 'price').title, 'A normal price');
  assert.equal(r.pricePerWatt, 300);
  assert.equal(r.typicalPrice, 1_500_000);
  assert.match(r.paperwork, /net-billing licence/);
});

test('price bands: good, normal, high, much higher, suspiciously low', () => {
  const at = (mult) => byId(jm({ price: 5000 * 300 * mult }), 'price');
  assert.equal(at(0.75).title, 'A good price');
  assert.equal(at(1.2).title, 'A normal price');
  assert.equal(at(1.4).title, 'Higher than usual');
  assert.equal(at(2).level, 'bad');
  assert.equal(at(0.5).title, 'Much cheaper than usual');
  assert.match(at(0.5).ask, /brands and models/);
  assert.ok(PRICE_BANDS.low < PRICE_BANDS.fairLow && PRICE_BANDS.fairHigh < PRICE_BANDS.veryHigh);
});

test('a battery in the price is taken out before comparing', () => {
  // 5 kW at the typical price plus a 10 kWh battery at J$195,000/kWh
  const r = jm({ price: 1_500_000 + 10 * 195_000, batteryKwh: 10 });
  assert.equal(byId(r, 'price').title, 'A normal price');
  assert.equal(r.pricePerWatt, 300);
  assert.match(byId(r, 'price').detail, /battery taken out/);
  // without saying there's a battery, the same quote looks expensive
  assert.equal(byId(jm({ price: 1_500_000 + 10 * 195_000 }), 'price').level, 'bad');
});

test('panels that do not add up to the quoted size are flagged', () => {
  assert.equal(byId(jm({ panels: 12, panelWatts: 430 }), 'panels').level, 'ok'); // 5.16 kW
  const r = jm({ panels: 10, panelWatts: 430 }); // 4.3 kW on a "5 kW" quote
  assert.equal(byId(r, 'panels').level, 'bad');
  assert.match(byId(r, 'panels').detail, /4\.3 kW, but the quote says 5 kW/);
  assert.equal(r.verdict, 'bad');
});

test('inverter: small, normal, oversized', () => {
  assert.equal(byId(jm({ inverterKw: 3 }), 'inverter').title, 'The inverter looks small');
  assert.equal(byId(jm({ inverterKw: 4.6 }), 'inverter').level, 'ok');
  assert.equal(byId(jm({ inverterKw: 8 }), 'inverter').title, 'The inverter is bigger than needed');
});

test('promised output: too high, realistic, low (Kingston 5 kW ≈ 657 kWh a month)', () => {
  const expected = jm().expectedKwhPerMonth;
  assert.equal(expected, Math.round(5 * 5.4 * 365 / 12 * 0.8));
  assert.equal(byId(jm({ promisedKwhPerMonth: 900 }), 'output').level, 'bad');
  assert.equal(byId(jm({ promisedKwhPerMonth: 640 }), 'output').level, 'ok');
  assert.equal(byId(jm({ promisedKwhPerMonth: 400 }), 'output').level, 'warn');
});

test('Canada uses Canadian prices and Canadian paperwork', () => {
  const r = checkQuote({ regionId: 'CA-Sudbury', systemKw: 8, price: 8000 * REGIONS['CA-Sudbury'].costPerWatt });
  assert.equal(r.verdict, 'ok');
  assert.equal(r.currency, 'CAD');
  assert.match(r.paperwork, /Electrical Safety Authority/);
  assert.match(byId(r, 'price').detail, /C\$2\.75 per watt/);
});

test('bad input gets a clear message, not a crash', () => {
  assert.throws(() => checkQuote({ regionId: 'XX', systemKw: 5, price: 1 }), /Pick your city/);
  assert.throws(() => checkQuote({ regionId: 'JM-Kingston', systemKw: 0, price: 1 }), /system size/);
  assert.throws(() => checkQuote({ regionId: 'JM-Kingston', systemKw: 'abc', price: 1 }), /system size/);
  assert.throws(() => checkQuote({ regionId: 'JM-Kingston', systemKw: 5, price: -3 }), /total price/);
});

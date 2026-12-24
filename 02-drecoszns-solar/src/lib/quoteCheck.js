// "Is my installer's quote fair?" Takes the numbers off a solar quote and checks them against
// the same benchmarks the calculator uses: price per watt, whether the panel count adds up to
// the system size, whether the inverter fits, and whether the promised output is realistic.
//
// Why: homeowners get one or two quotes and have nothing to compare them with, and Jamaican
// installers themselves say badly sized systems are common. A neutral check builds the trust
// that makes homeowners ask for quotes through Drecoszns, which is what installers pay for.
//
// Plain JavaScript with no imports from React Native, so the app, the website and the tests
// all run the same code. Every verdict says what to ask the installer, never "don't buy".
import { REGIONS } from './regions.js';
import { ADD_ON_COSTS, DEFAULT_PERFORMANCE_RATIO, COST_SPREAD } from './solar.js';

const DAYS_PER_MONTH = 365 / 12;
const round = (n, d = 0) => Math.round(n * 10 ** d) / 10 ** d;

// A quote within this band of the typical installed price is normal: installers differ in
// panel brand, roof type and warranty. COST_SPREAD (±15%) is the calculator's own range.
export const PRICE_BANDS = { low: 0.6, fairLow: 1 - COST_SPREAD - 0.05, fairHigh: 1 + COST_SPREAD + 0.1, veryHigh: 1.6 };

/**
 * @param {object} q
 * @param {string} q.regionId        e.g. 'JM-Kingston'
 * @param {number} q.systemKw        size on the quote (kW of panels)
 * @param {number} q.price           total price, in the region's currency
 * @param {number} [q.panels]        number of panels
 * @param {number} [q.panelWatts]    watts per panel
 * @param {number} [q.inverterKw]    inverter size (kW AC)
 * @param {number} [q.batteryKwh]    battery included in the price, kWh (0 if none)
 * @param {number} [q.promisedKwhPerMonth] output the installer promises
 */
export function checkQuote(q) {
  const r = REGIONS[q.regionId];
  if (!r) throw new Error('Pick your city first.');
  const kw = Number(q.systemKw), price = Number(q.price);
  if (!(kw > 0 && kw <= 100)) throw new Error('Enter the system size in kW from the quote (for example 5.2).');
  if (!(price > 0)) throw new Error('Enter the total price on the quote.');

  const checks = [];
  const add = (id, level, title, detail, ask) => checks.push({ id, level, title, detail, ask });
  const money = (n) => `${r.currency === 'JMD' ? 'J$' : 'C$'}${Math.round(n).toLocaleString('en-CA')}`;

  // 1. Price per watt, after taking out any battery at the calculator's battery price.
  const batteryKwh = Math.max(0, Number(q.batteryKwh) || 0);
  const batteryCost = batteryKwh * ADD_ON_COSTS[r.country].batteryPerKwh;
  const solarPrice = Math.max(0, price - batteryCost);
  const perWatt = solarPrice / (kw * 1000);
  const ratio = perWatt / r.costPerWatt;
  const typical = kw * 1000 * r.costPerWatt + batteryCost;
  const perWattText = `${r.currency === 'JMD' ? 'J$' : 'C$'}${round(perWatt, r.currency === 'JMD' ? 0 : 2)} per watt${batteryKwh ? ' (battery taken out)' : ''}`;
  if (ratio < PRICE_BANDS.low) {
    add('price', 'warn', 'Much cheaper than usual', `${perWattText}, about ${Math.round((1 - ratio) * 100)}% below the typical ${money(typical)} for this size. A low price can be real, but it's also how cheap panels, an undersized inverter or no permits get hidden.`,
      'Which panel and inverter brands and models are these? Is the licence, inspection and grid connection included?');
  } else if (ratio < PRICE_BANDS.fairLow) {
    add('price', 'ok', 'A good price', `${perWattText}, below the typical ${money(typical)} for this size.`, 'Get the panel and inverter models and the warranty years in writing.');
  } else if (ratio <= PRICE_BANDS.fairHigh) {
    add('price', 'ok', 'A normal price', `${perWattText}, close to the typical ${money(typical)} for this size.`, 'Compare the warranty years with your other quotes.');
  } else if (ratio <= PRICE_BANDS.veryHigh) {
    add('price', 'warn', 'Higher than usual', `${perWattText}, about ${Math.round((ratio - 1) * 100)}% above the typical ${money(typical)} for this size.`,
      'What makes it cost more (premium panels, a tricky roof, extra warranty)? Ask another installer to quote the same size.');
  } else {
    add('price', 'bad', 'Much higher than usual', `${perWattText}, about ${Math.round((ratio - 1) * 100)}% above the typical ${money(typical)} for this size.`,
      'Get at least two more quotes for the same size before you sign.');
  }

  // 2. Do the panels add up to the size on the quote?
  if (q.panels && q.panelWatts) {
    const fromPanels = (Number(q.panels) * Number(q.panelWatts)) / 1000;
    const diff = Math.abs(fromPanels - kw) / kw;
    if (diff > 0.05) {
      add('panels', 'bad', "The panels don't add up", `${q.panels} × ${q.panelWatts} W = ${round(fromPanels, 2)} kW, but the quote says ${kw} kW.`,
        `Which is right? You'd be paying for ${round(Math.max(kw, fromPanels), 2)} kW.`);
    } else {
      add('panels', 'ok', 'The panels add up', `${q.panels} × ${q.panelWatts} W = ${round(fromPanels, 2)} kW, matching the quote.`);
    }
  }

  // 3. Inverter size: panels are usually 1.0 to 1.3 times the inverter (a little more panel
  // than inverter is normal and cheap). Far less inverter throws away power at midday.
  if (q.inverterKw) {
    const dcAc = kw / Number(q.inverterKw);
    if (dcAc > 1.5) {
      add('inverter', 'warn', 'The inverter looks small', `${kw} kW of panels on a ${q.inverterKw} kW inverter (${round(dcAc, 2)}×). Above about 1.3×, sunny middays get cut off.`,
        'Why this inverter size? What does it lose at midday?');
    } else if (dcAc < 0.8) {
      add('inverter', 'warn', 'The inverter is bigger than needed', `${q.inverterKw} kW inverter for ${kw} kW of panels. Fine if it's for a battery or panels you'll add later; otherwise it costs more for nothing.`,
        'Is the bigger inverter for a battery or future panels?');
    } else {
      add('inverter', 'ok', 'The inverter fits', `${kw} kW of panels on a ${q.inverterKw} kW inverter (${round(dcAc, 2)}×) is a normal match.`);
    }
  }

  // 4. Is the promised output realistic for this city's sun?
  const expected = kw * r.peakSunHours * DAYS_PER_MONTH * DEFAULT_PERFORMANCE_RATIO;
  if (q.promisedKwhPerMonth) {
    const promise = Number(q.promisedKwhPerMonth);
    const vs = promise / expected;
    if (vs > 1.15) {
      add('output', 'bad', 'The promised output looks too high', `${Math.round(promise)} kWh a month promised; about ${Math.round(expected)} is realistic for ${kw} kW in ${r.label} (no shade, good roof).`,
        "How did you work out that number? Will you put the output in the contract?");
    } else if (vs < 0.7) {
      add('output', 'warn', 'The promised output is low', `${Math.round(promise)} kWh a month promised; about ${Math.round(expected)} is typical for ${kw} kW in ${r.label}. They may have seen shade or a poor roof angle.`,
        'What lowers the output on my roof? Would moving the panels help?');
    } else {
      add('output', 'ok', 'The promised output is realistic', `${Math.round(promise)} kWh a month promised; about ${Math.round(expected)} is typical for ${kw} kW in ${r.label}.`);
    }
  }

  // 5. Paperwork that protects the homeowner, by country.
  const paperwork = r.country === 'JM'
    ? 'Ask: will you apply for the net-billing licence and arrange the Government Electrical Inspector, and is that in the price?'
    : 'Ask: are the Electrical Safety Authority permit and the utility connection application included in the price?';

  const worst = checks.some((c) => c.level === 'bad') ? 'bad' : checks.some((c) => c.level === 'warn') ? 'warn' : 'ok';
  return {
    verdict: worst,
    summary: worst === 'ok' ? 'This quote looks reasonable.' : worst === 'warn' ? 'Mostly fine, with questions to ask.' : 'Ask about the red items before you sign.',
    checks,
    pricePerWatt: round(perWatt, 2),
    typicalPrice: Math.round(typical),
    expectedKwhPerMonth: Math.round(expected),
    paperwork,
    currency: r.currency,
  };
}

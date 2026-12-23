// Reads a JPS (Jamaica Public Service) electricity bill from its text, re-does every line of
// the maths, and works out what the same bill would be with less grid power (solar).
//
// Plain JavaScript with no imports: the website runs it on the visitor's own device after
// PDF.js turns the PDF into text, and the tests run it in Node. The bill never leaves the
// device, and the name, account number and address on it are never read.
//
// Built from the layout of a JPS residential (RT10) bill from December 2026. Each line is
// found by its label, so small layout changes don't matter, and lines we don't recognise
// are still counted, so a new fee can't be missed.

const MONEY = /(-?\$-?[\d,]+\.\d{2})\s*$/;
const DATE = String.raw`\d{1,2}-[A-Za-z]{3}-\d{4}`;
const CENT = 0.011; // a bill line may differ from our maths by one cent of rounding

export const money = (s) => {
  if (s == null) return null;
  const neg = /-/.test(s);
  const v = Number(String(s).replace(/[^\d.]/g, ''));
  return Number.isFinite(v) ? (neg ? -v : v) : null;
};
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const num = (s) => (s == null ? null : Number(String(s).replace(/,/g, '')));
const find = (text, re) => { const m = re.exec(text); return m || null; };

/** Collapse spacing but keep line breaks, so each bill line stays one line. */
const tidy = (text) => String(text || '').replace(/\r/g, '').split('\n')
  .map((l) => l.replace(/[ \t\u00a0]+/g, ' ').trim()).filter(Boolean).join('\n');

/** Is this text from a JPS bill at all? */
export const looksLikeJpsBill = (text) => /jpsco\.com|CALL-JPS/i.test(text) && /HOW YOUR BILL IS CALCULATED/i.test(text);

/**
 * Pull the numbers out of a JPS bill's text. Returns null if it isn't one.
 * Personal details (name, account, address, meter number) are deliberately not read.
 */
export function parseJpsBill(rawText) {
  const text = tidy(rawText);
  if (!looksLikeJpsBill(text)) return null;

  const bill = { warnings: [] };
  bill.invoiceDate = find(text, new RegExp(`Invoice Date[\\s\\S]{0,40}?(${DATE})`, 'i'))?.[1] ?? null;
  bill.dueDate = find(text, new RegExp(`BY:\\s*(${DATE})`, 'i'))?.[1] ?? null;
  bill.rateClass = find(text, /RATE:\s*([A-Z]{1,4}\d{1,3}[A-Z]?)/)?.[1] ?? null;
  bill.multiplier = num(find(text, /MULTIPLIER:\s*([\d.]+)/i)?.[1]) ?? 1;
  bill.days = num(find(text, /BILLING PERIOD \((\d+) Days?\)/i)?.[1]);
  const period = find(text, new RegExp(`(${DATE})\\s*-\\s*(${DATE})`));
  bill.periodFrom = period?.[1] ?? null;
  bill.periodTo = period?.[2] ?? null;

  // Meter line: "Actual 13-Dec-2026 21351.85 21526.55 174.70"
  const meter = find(text, new RegExp(`(Actual|Estimated?|Customer)\\s+(${DATE})\\s+([\\d,.]+)\\s+([\\d,.]+)\\s+([\\d,.]+)`, 'i'));
  if (meter) {
    bill.readingType = meter[1];
    bill.previousReading = num(meter[3]);
    bill.currentReading = num(meter[4]);
    bill.kWh = num(meter[5]);
    const fromReadings = round2((bill.currentReading - bill.previousReading) * bill.multiplier);
    if (Math.abs(fromReadings - bill.kWh) > 0.05) {
      bill.warnings.push(`The meter readings give ${fromReadings} kWh, but the bill uses ${bill.kWh} kWh.`);
    }
    if (/^Est/i.test(bill.readingType)) bill.warnings.push('This bill uses an estimated meter reading, not an actual one. The next actual reading will correct it.');
  }
  // Fallback: "Energy Next (… after 100 kWh)" + tier tells us nothing alone, so kWh must come from the meter line.

  bill.total = money(find(text, /PLEASE PAY\s+TOTAL:\s*(-?\$-?[\d,]+\.\d{2})/i)?.[1])
    ?? money(find(text, /\bTotal:\s*(-?\$-?[\d,]+\.\d{2})/)?.[1]);
  bill.exchange = {
    base: num(find(text, /Base Exchange Rate\s+([\d.]+)/i)?.[1]),
    billing: num(find(text, /Billing Exchange Rate\s+([\d.]+)/i)?.[1]),
  };

  // Every "label  $amount" line in the "How your bill is calculated" section, in order.
  const start = text.search(/HOW YOUR BILL IS CALCULATED/i);
  const after = text.slice(Math.max(0, start));
  const end = /Subtotal - OTHER[^\n]*/i.exec(after);
  const section = end ? after.slice(0, end.index + end[0].length) : after;
  const lines = [];
  let group = 'start';
  for (const line of section.split('\n')) {
    if (/^ENERGY$/i.test(line)) { group = 'energy'; continue; }
    if (/^VARIABLE/i.test(line)) { group = 'variable'; continue; }
    if (/^OTHER$/i.test(line)) { group = 'other'; continue; }
    const m = MONEY.exec(line);
    if (!m) continue;
    const label = line.slice(0, m.index).trim();
    if (/^TOTAL TAXABLE/i.test(label)) group = 'tax'; // GCT sits between the variable charges and OTHER
    lines.push({ group, label, amount: money(m[1]) });
  }
  bill.lines = lines;

  const pick = (re) => lines.find((l) => re.test(l.label));
  const r = {};
  let l;
  if ((l = pick(/^BALANCE BROUGHT FORWARD/i))) r.balanceForward = l.amount;
  if ((l = pick(/^Energy 1st/i))) {
    const m = /\(\$([\d.]+) for up to (\d+) kWh\)/i.exec(l.label);
    r.tier1 = { rate: num(m?.[1]), upTo: num(m?.[2]), amount: l.amount };
  }
  if ((l = pick(/^Energy Next/i))) {
    const m = /\(\$([\d.]+) for after (\d+) kWh\)/i.exec(l.label);
    r.tier2 = { rate: num(m?.[1]), after: num(m?.[2]), amount: l.amount };
  }
  if ((l = pick(/^Customer Charge/i))) r.customerCharge = l.amount;
  if ((l = pick(/^Subtotal - ENERGY/i))) r.energySubtotal = l.amount;
  if ((l = pick(/^FX Adjustment/i))) r.fx = { percent: num(/@\s*([\d.]+)%/.exec(l.label)?.[1]), amount: l.amount };
  if ((l = pick(/^Fuel Charge/i))) r.fuel = { rate: num(/\(\$([\d.]+) per kWh\)/i.exec(l.label)?.[1]), amount: l.amount };
  if ((l = pick(/^IPP Variable Charge/i))) r.ipp = { rate: num(/\(\$([\d.]+) per kWh\)/i.exec(l.label)?.[1]), amount: l.amount };
  if ((l = pick(/^Subtotal - VARIABLE/i))) r.variableSubtotal = l.amount;
  if ((l = pick(/^TOTAL TAXABLE CHARGES/i))) r.taxable = l.amount;
  if ((l = pick(/^GCT\b/i))) r.gct = { percent: num(/@\s*([\d.]+)%/.exec(l.label)?.[1]), amount: l.amount };
  if ((l = pick(/^Early Payment Incentive/i))) r.earlyPayment = l.amount;
  if ((l = pick(/^GOJ Tax Rebate/i))) r.gojRebate = { percent: num(/-?([\d.]+)%/.exec(l.label)?.[1]), amount: l.amount };
  if ((l = pick(/^GOJ Subsidy/i))) r.gojSubsidy = { percent: num(/-?([\d.]+)%/.exec(l.label)?.[1]), amount: l.amount };
  if ((l = pick(/^Subtotal - OTHER/i))) r.otherSubtotal = l.amount;
  bill.charges = r;

  const known = /^(BALANCE BROUGHT FORWARD|Energy 1st|Energy Next|Customer Charge|Subtotal|FX Adjustment|Fuel Charge|IPP Variable Charge|TOTAL TAXABLE|GCT\b|Early Payment Incentive|GOJ Tax Rebate|GOJ Subsidy)/i;
  bill.otherLines = lines.filter((x) => !known.test(x.label));
  if (bill.otherLines.length) {
    bill.warnings.push(`This bill has ${bill.otherLines.length === 1 ? 'a charge' : 'charges'} we don't recognise: ${bill.otherLines.map((x) => `${x.label} (${fmt(x.amount)})`).join(', ')}. ${bill.otherLines.length === 1 ? "It's" : "They're"} included in the totals below; ask JPS what ${bill.otherLines.length === 1 ? 'it is' : 'they are'} if you're unsure.`);
  }
  return bill;
}

export const fmt = (n) => (n == null ? '–' : `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-JM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

const sum = (xs) => round2(xs.reduce((a, b) => a + (b || 0), 0));
const groupSum = (bill, group) => sum(bill.lines.filter((x) => x.group === group && !/^Subtotal|^TOTAL TAXABLE/i.test(x.label)).map((x) => x.amount));

/**
 * Re-do the bill's maths line by line. Each check says what the bill shows, what the
 * numbers on the bill itself give, and whether they agree (to the cent).
 */
export function checkJpsBill(bill) {
  const c = bill.charges;
  const k = bill.kWh;
  const checks = [];
  const add = (label, billed, expected, how) => {
    if (billed == null || expected == null || !Number.isFinite(expected)) return;
    checks.push({ label, billed, expected: round2(expected), ok: Math.abs(billed - expected) <= CENT, how });
  };
  if (k != null && c.tier1) add('Energy, first block', c.tier1.amount, round2(Math.min(k, c.tier1.upTo) * c.tier1.rate), `${Math.min(k, c.tier1.upTo)} kWh × $${c.tier1.rate}`);
  if (k != null && c.tier2) add('Energy, after the first block', c.tier2.amount, round2(Math.max(0, k - c.tier2.after) * c.tier2.rate), `${round2(Math.max(0, k - c.tier2.after))} kWh × $${c.tier2.rate}`);
  add('Energy subtotal', c.energySubtotal, groupSum(bill, 'energy'), 'energy lines added up');
  if (c.fx) add('Foreign exchange adjustment', c.fx.amount, round2((c.fx.percent / 100) * c.energySubtotal), `${c.fx.percent}% of the energy subtotal`);
  if (k != null && c.fuel) add('Fuel charge', c.fuel.amount, round2(k * c.fuel.rate), `${k} kWh × $${c.fuel.rate}`);
  if (k != null && c.ipp) add('IPP charge (independent power producers)', c.ipp.amount, round2(k * c.ipp.rate), `${k} kWh × $${c.ipp.rate}`);
  add('Variable charges subtotal', c.variableSubtotal, groupSum(bill, 'variable'), 'variable lines added up');
  add('Total taxable charges', c.taxable, sum([c.energySubtotal, c.variableSubtotal]), 'energy + variable subtotals');
  if (c.gct) {
    const exact = (c.gct.percent / 100) * c.taxable;
    // JPS sometimes drops the fraction of a cent instead of rounding: accept either.
    const expected = Math.abs(round2(exact) - c.gct.amount) <= CENT ? round2(exact) : Math.floor(exact * 100) / 100;
    add('GCT (sales tax)', c.gct.amount, expected, `${c.gct.percent}% of taxable charges`);
  }
  if (c.gojRebate && c.gct) add('Government GCT rebate', c.gojRebate.amount, -c.gct.amount, 'cancels the GCT');
  if (c.gojSubsidy) add('Government subsidy', c.gojSubsidy.amount, -round2((c.gojSubsidy.percent / 100) * c.taxable), `${c.gojSubsidy.percent}% of taxable charges`);
  add('Other subtotal', c.otherSubtotal, groupSum(bill, 'other'), 'other lines added up');
  const current = sum([c.taxable, c.gct?.amount, c.otherSubtotal]);
  add('Amount to pay', bill.total, sum([current, c.balanceForward]), 'this month\'s charges + balance brought forward');

  const problems = checks.filter((x) => !x.ok);
  return {
    checks,
    allOk: checks.length > 0 && problems.length === 0,
    problems,
    currentCharges: current,
    effectivePerKwh: k ? round2(current / k) : null,
    marginalPerKwh: marginalRate(bill),
  };
}

/** What one more kWh adds to this bill, all charges and tax adjustments included. */
export function marginalRate(bill) {
  const c = bill.charges;
  if (!c.tier2 && !c.tier1) return null;
  const k = bill.kWh ?? 0;
  const energy = k > (c.tier2?.after ?? Infinity) ? c.tier2.rate : (c.tier1?.rate ?? c.tier2.rate);
  const fxShare = (c.fx?.percent ?? 0) / 100;
  const perKwh = energy * (1 + fxShare) + (c.fuel?.rate ?? 0) + (c.ipp?.rate ?? 0);
  return round2(perKwh * taxFactor(c));
}
const taxFactor = (c) => 1 + ((c.gct?.percent ?? 0) - (c.gojRebate ? c.gojRebate.percent : 0) - (c.gojSubsidy?.percent ?? 0)) / 100;

/**
 * This month's charges if the home had used `kWh` from the grid instead, with the same
 * rates, fixed charges and early-payment incentive (the balance brought forward is left out).
 */
export function billFor(bill, kWh) {
  const c = bill.charges;
  const used = Math.max(0, kWh);
  const tier1 = c.tier1 ? round2(Math.min(used, c.tier1.upTo) * c.tier1.rate) : 0;
  const tier2 = c.tier2 ? round2(Math.max(0, used - c.tier2.after) * c.tier2.rate) : 0;
  const otherEnergy = bill.lines.filter((x) => x.group === 'energy' && !/^(Energy 1st|Energy Next|Subtotal)/i.test(x.label)).map((x) => x.amount);
  const energy = sum([tier1, tier2, ...otherEnergy]);
  const fx = c.fx ? round2((c.fx.percent / 100) * energy) : 0;
  const fuel = c.fuel ? round2(used * c.fuel.rate) : 0;
  const ipp = c.ipp ? round2(used * c.ipp.rate) : 0;
  const otherVariable = bill.lines.filter((x) => x.group === 'variable' && !/^(FX Adjustment|Fuel Charge|IPP Variable|Subtotal)/i.test(x.label)).map((x) => x.amount);
  const taxable = sum([energy, fx, fuel, ipp, ...otherVariable]);
  const gct = c.gct ? round2((c.gct.percent / 100) * taxable) : 0;
  const rebate = c.gojRebate ? -gct : 0;
  const subsidy = c.gojSubsidy ? -round2((c.gojSubsidy.percent / 100) * taxable) : 0;
  const otherOther = bill.lines.filter((x) => x.group === 'other' && !/^(GOJ Tax Rebate|GOJ Subsidy|Subtotal)/i.test(x.label)).map((x) => x.amount);
  return sum([taxable, gct, rebate, subsidy, ...otherOther]);
}

/** What the bill would have been with `solarKwh` of the month's use covered by panels. */
export function solarWhatIf(bill, solarKwh) {
  const k = bill.kWh ?? 0;
  const covered = Math.min(Math.max(0, solarKwh), k);
  const before = billFor(bill, k);
  const after = billFor(bill, k - covered);
  return { coveredKwh: round2(covered), before, after, saved: round2(before - after), savedPercent: before > 0 ? Math.round(((before - after) / before) * 100) : 0 };
}

/** The bill's usage scaled to a 30-day month, for the solar calculator. */
export const monthlyKwh = (bill) => (bill.kWh && bill.days ? Math.round((bill.kWh * 30) / bill.days) : bill.kWh ?? null);

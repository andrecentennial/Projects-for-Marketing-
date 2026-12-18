import { REGIONS } from './regions.js';

// Real systems lose ~20% to heat, wiring, inverter and dirt.
export const DEFAULT_PERFORMANCE_RATIO = 0.8;
export const DEFAULT_PANEL_WATTS = 430;

/**
 * Size a solar system and estimate savings.
 * @param {object} input
 * @param {string} input.regionId          key from REGIONS
 * @param {number} input.monthlyKwh         from the user's electricity bill
 * @param {number} [input.offsetPercent]    how much of the bill to cover (default 100)
 * @param {object} [input.overrides]        user-supplied ratePerKwh / exportRatePerKwh / costPerWatt
 */
export function estimate({ regionId, monthlyKwh, offsetPercent = 100, overrides = {}, panelWatts = DEFAULT_PANEL_WATTS, performanceRatio = DEFAULT_PERFORMANCE_RATIO }) {
  const base = REGIONS[regionId];
  if (!base) throw new Error(`Unknown region: ${regionId}`);
  if (!(monthlyKwh > 0)) throw new Error('monthlyKwh must be greater than 0');
  if (!(offsetPercent > 0 && offsetPercent <= 150)) throw new Error('offsetPercent must be between 1 and 150');

  const r = { ...base, ...overrides };
  const annualUseKwh = monthlyKwh * 12;
  const targetKwh = annualUseKwh * (offsetPercent / 100);
  const kwhPerKwPerYear = r.peakSunHours * 365 * performanceRatio;

  const panels = Math.ceil((targetKwh / kwhPerKwPerYear) * 1000 / panelWatts);
  const systemKw = (panels * panelWatts) / 1000;
  const annualProductionKwh = systemKw * kwhPerKwPerYear;

  const selfUsedKwh = Math.min(annualProductionKwh, annualUseKwh);
  const exportedKwh = Math.max(0, annualProductionKwh - annualUseKwh);
  const annualSavings = selfUsedKwh * r.ratePerKwh + exportedKwh * r.exportRatePerKwh;
  const systemCost = systemKw * 1000 * r.costPerWatt;

  return {
    region: r.label,
    currency: r.currency,
    panels,
    systemKw: round(systemKw, 2),
    annualProductionKwh: Math.round(annualProductionKwh),
    billCoveredPercent: Math.round((annualProductionKwh / annualUseKwh) * 100),
    annualSavings: Math.round(annualSavings),
    systemCost: Math.round(systemCost),
    paybackYears: annualSavings > 0 ? round(systemCost / annualSavings, 1) : null,
    co2AvoidedKgPerYear: Math.round(annualProductionKwh * (r.country === 'JM' ? 0.7 : 0.1)), // grid intensity estimate
  };
}

const round = (n, dp) => Math.round(n * 10 ** dp) / 10 ** dp;

import { REGIONS } from './regions.js';

// Real systems lose ~20% to heat, wiring, inverter and dirt.
export const DEFAULT_PERFORMANCE_RATIO = 0.8;
export const DEFAULT_PANEL_WATTS = 430;

// Sizing rules of thumb, checked against an installer's selection chart and corrected for
// these markets (the chart assumed India: 4 sun hours, 28° tilt, 12 V lead-acid batteries).
export const PANEL_AREA_M2 = 2.0;        // a 400–450 W panel is about 1.7 m × 1.1 m
export const ROOF_LAYOUT_FACTOR = 1.4;    // gaps between rows plus edge setbacks for fire access
export const BATTERY_USABLE = 0.9;        // lithium (LFP) batteries can use about 90% of their rating
export const BACKUP_INVERTER_EFFICIENCY = 0.92;
export const BATTERY_MODULE_KWH = 5;      // a common home battery module size
export const DEFAULT_BACKUP = { essentialKw: 0.5, hours: 12 }; // fridge, lights, fans, router, phones overnight
const SQFT_PER_M2 = 10.764;

/**
 * Size a solar system and estimate savings.
 * @param {object} input
 * @param {string} input.regionId          key from REGIONS
 * @param {number} input.monthlyKwh         from the user's electricity bill
 * @param {number} [input.offsetPercent]    how much of the bill to cover (default 100)
 * @param {object} [input.overrides]        user-supplied ratePerKwh / exportRatePerKwh / costPerWatt
 */
export function estimate({ regionId, monthlyKwh, offsetPercent = 100, overrides = {}, panelWatts = DEFAULT_PANEL_WATTS, performanceRatio = DEFAULT_PERFORMANCE_RATIO, backup = DEFAULT_BACKUP }) {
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
    dailyProductionKwh: round(annualProductionKwh / 365, 1),
    ...layout({ panels, systemKw, latitude: r.latitude }),
    battery: batteryFor(backup),
  };
}

/** Roof space, panel tilt and inverter size for a system. */
export function layout({ panels, systemKw, latitude }) {
  const roofM2 = panels * PANEL_AREA_M2 * ROOF_LAYOUT_FACTOR;
  return {
    roofAreaM2: Math.round(roofM2),
    roofAreaSqFt: Math.round(roofM2 * SQFT_PER_M2 / 10) * 10,
    // Fixed panels produce the most over a year when tilted at about the site's latitude, facing south.
    tiltDegrees: latitude ? Math.round(latitude) : null,
    facing: 'south',
    // Inverter about the same size as the panels (rounded up to the next 0.5 kW, at least 1 kW).
    inverterKw: Math.max(1, Math.ceil(systemKw * 2) / 2),
  };
}

/**
 * Battery for running essential loads through an outage.
 * @param {{essentialKw:number, hours:number}} backup
 */
export function batteryFor({ essentialKw, hours }) {
  if (!(essentialKw > 0) || !(hours > 0)) return null;
  const neededKwh = (essentialKw * hours) / (BATTERY_USABLE * BACKUP_INVERTER_EFFICIENCY);
  const modules = Math.ceil(neededKwh / BATTERY_MODULE_KWH);
  return {
    essentialKw,
    hours,
    neededKwh: round(neededKwh, 1),
    modules,
    moduleKwh: BATTERY_MODULE_KWH,
    totalKwh: modules * BATTERY_MODULE_KWH,
  };
}

const round = (n, dp) => Math.round(n * 10 ** dp) / 10 ** dp;

/**
 * Plain-language checks for what a person typed, before estimating.
 * errors stop the estimate; warnings show beside it.
 */
export function checkInput({ regionId, monthlyKwh, rate }) {
  const errors = [];
  const warnings = [];
  const r = REGIONS[regionId];
  const kwh = Number(monthlyKwh);
  if (!r) errors.push('Pick a city.');
  if (monthlyKwh === '' || monthlyKwh == null) errors.push('Enter your monthly usage in kWh. It is printed on your electricity bill.');
  else if (!Number.isFinite(kwh) || kwh <= 0) errors.push('Monthly usage must be a number above 0, like 300.');
  else if (kwh > 0 && kwh < 50) warnings.push(`${kwh} kWh is very low for a month. If that is your daily use, multiply it by 30.`);
  else if (kwh > 5000) warnings.push(`${kwh.toLocaleString()} kWh a month is more than most homes use. Check it is one month, not a year (divide a yearly total by 12).`);
  if (r && rate !== '' && rate != null) {
    const v = Number(rate);
    if (!Number.isFinite(v) || v < 0) errors.push('Your rate must be a number above 0, or leave it blank to use the typical rate.');
    else if (r.currency === 'CAD' && v >= 2) warnings.push(`That looks like cents. Enter dollars per kWh, for example ${(v / 100).toFixed(2)} instead of ${v}.`);
    else if (v > 0 && (v < r.ratePerKwh / 4 || v > r.ratePerKwh * 4)) warnings.push(`${v} ${r.currency} per kWh is far from the typical ${r.ratePerKwh}. Check the number on your bill.`);
  }
  return { errors, warnings };
}

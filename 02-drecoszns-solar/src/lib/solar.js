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

// Shade and roof direction change output more than anything else a bill-only calculator
// ignores. Factors are planning estimates: an installer's site visit gives the real number.
export const SHADE = {
  none: { label: 'No shade', factor: 1 },
  some: { label: 'Some shade (a tree or wall for part of the day)', factor: 0.85 },
  heavy: { label: 'Heavy shade', factor: 0.7 },
};
// Facing the equator is best. Near the equator (Jamaica) a north-facing roof loses little;
// in Canada it loses a lot.
export const FACING = {
  south: { label: 'South', factor: { JM: 1, CA: 1 } },
  eastwest: { label: 'East or west', factor: { JM: 0.9, CA: 0.85 } },
  north: { label: 'North', factor: { JM: 0.85, CA: 0.6 } },
};
// Honest range: sunny and cloudy years differ by about ±10%, and real installer quotes by
// about ±15% from the typical cost per watt.
export const PRODUCTION_SPREAD = 0.1;
export const COST_SPREAD = 0.15;

// When you use power matters. Panels make nothing at night, so night use comes from the grid,
// a battery or wind. Where the utility credits exported power at less than it charges
// (Jamaica: about a third), daytime surplus is worth much less than power you use yourself.
export const USAGE = {
  day: { label: 'Mostly daytime (someone home, AC in the day)', nightShare: 0.3 },
  even: { label: 'About even', nightShare: 0.5 },
  night: { label: 'Mostly evenings and nights', nightShare: 0.65 },
};

// Optional small wind turbine. Output uses the Ontario government's first-estimate formula
// AEO = 1.64 × D² × V³ (kWh/year; D = rotor diameter in m, V = average wind speed in m/s),
// capped at a 35% capacity factor. Sizes are typical rotors for each rating.
export const WIND_TURBINES = {
  none: null,
  small: { label: '1.5 kW turbine', kw: 1.5, rotorM: 3.0 },
  medium: { label: '3 kW turbine', kw: 3, rotorM: 4.0 },
  large: { label: '5 kW turbine', kw: 5, rotorM: 5.5 },
};
export const WIND_SITES = {
  sheltered: { label: 'Town or suburb (trees and houses around)', speed: 3.5 },
  open: { label: 'Open field or farmland', speed: 4.5 },
  exposed: { label: 'Open hilltop or coast', speed: 6.0 },
};
export const WIND_MIN_SPEED = 4.0;         // Ontario: 4.0–4.5 m/s average needed for a small turbine
export const WIND_MAX_CAPACITY_FACTOR = 0.35;
export const WIND_NIGHT_SHARE = 0.5;       // assume wind blows about as much at night as by day

// Installed costs, per country, in local currency. Planning figures only: get quotes.
//   Wind: Ontario guide C$8,000–11,000 per kW (US$6,000–8,200); Jamaica at US$7,000 × J$160.
//   Battery: Ontario installs ≈ C$1,200 per kWh; Jamaica ≈ US$1,000 per kWh plus 22% GCT.
export const ADD_ON_COSTS = {
  JM: { windPerKw: 1_120_000, batteryPerKwh: 195_000 },
  CA: { windPerKw: 9_500, batteryPerKwh: 1_200 },
};

/** Annual output of a small wind turbine at an average wind speed (kWh/year). */
export function windOutputKwh(turbine, speed) {
  if (!turbine) return 0;
  const formula = 1.64 * turbine.rotorM ** 2 * speed ** 3;
  return Math.round(Math.min(formula, turbine.kw * 8760 * WIND_MAX_CAPACITY_FACTOR));
}

/**
 * Split a year of power between what the home uses directly, what a battery shifts to the
 * night, and what goes back to the grid. Works on yearly totals (a planning estimate).
 */
export function energyFlows({ annualUseKwh, nightShare, solarKwh, windKwh = 0, batteryUsableKwh = 0 }) {
  const nightUse = annualUseKwh * nightShare;
  const dayUse = annualUseKwh - nightUse;
  const windNight = windKwh * WIND_NIGHT_SHARE;
  const dayMade = solarKwh + (windKwh - windNight);
  const dayUsed = Math.min(dayUse, dayMade);
  let surplus = dayMade - dayUsed;
  const nightFromWind = Math.min(nightUse, windNight);
  surplus += windNight - nightFromWind;
  // A battery fills from the daytime surplus and empties at night, once a day.
  const canStore = Math.min(surplus, batteryUsableKwh * 365);
  const nightFromBattery = Math.min(nightUse - nightFromWind, canStore * BACKUP_INVERTER_EFFICIENCY);
  surplus -= nightFromBattery / BACKUP_INVERTER_EFFICIENCY;
  return {
    usedKwh: dayUsed + nightFromWind + nightFromBattery,
    exportedKwh: Math.max(0, surplus),
    fromGridKwh: annualUseKwh - dayUsed - nightFromWind - nightFromBattery,
    nightFromBatteryKwh: nightFromBattery,
  };
}

/**
 * Size a solar system and estimate savings.
 * @param {object} input
 * @param {string} input.regionId          key from REGIONS
 * @param {number} input.monthlyKwh         from the user's electricity bill
 * @param {number} [input.offsetPercent]    how much of the bill to cover (default 100)
 * @param {object} [input.overrides]        user-supplied ratePerKwh / exportRatePerKwh / costPerWatt
 */
export function estimate({ regionId, monthlyKwh, offsetPercent = 100, overrides = {}, panelWatts = DEFAULT_PANEL_WATTS, performanceRatio = DEFAULT_PERFORMANCE_RATIO, backup = DEFAULT_BACKUP, shade = 'none', facing = 'south', usage = 'even', nightBattery = false, wind = 'none', windSite = 'open' }) {
  const base = REGIONS[regionId];
  if (!base) throw new Error(`Unknown region: ${regionId}`);
  if (!(monthlyKwh > 0)) throw new Error('monthlyKwh must be greater than 0');
  if (!(offsetPercent > 0 && offsetPercent <= 150)) throw new Error('offsetPercent must be between 1 and 150');

  if (!SHADE[shade]) throw new Error(`Unknown shade: ${shade}`);
  if (!FACING[facing]) throw new Error(`Unknown facing: ${facing}`);
  if (!USAGE[usage]) throw new Error(`Unknown usage: ${usage}`);
  if (!(wind in WIND_TURBINES)) throw new Error(`Unknown wind turbine: ${wind}`);
  if (!WIND_SITES[windSite]) throw new Error(`Unknown wind site: ${windSite}`);

  const r = { ...base, ...ADD_ON_COSTS[base.country], ...overrides };
  const nightShare = USAGE[usage].nightShare;
  const turbine = WIND_TURBINES[wind];
  const windSpeed = WIND_SITES[windSite].speed;
  const windKwh = windOutputKwh(turbine, windSpeed);
  const siteFactor = SHADE[shade].factor * FACING[facing].factor[r.country];
  const annualUseKwh = monthlyKwh * 12;
  const targetKwh = annualUseKwh * (offsetPercent / 100);
  const kwhPerKwPerYear = r.peakSunHours * 365 * performanceRatio * siteFactor;

  // Wind replaces some panels: solar covers what the turbine doesn't (at least one panel).
  const panels = Math.max(1, Math.ceil((Math.max(0, targetKwh - windKwh) / kwhPerKwPerYear) * 1000 / panelWatts));
  const systemKw = (panels * panelWatts) / 1000;
  const annualProductionKwh = systemKw * kwhPerKwPerYear;

  // Night battery: sized to carry the night's use from the daytime surplus.
  const nightDailyKwh = (annualUseKwh * nightShare) / 365;
  const nightBatteryInfo = nightBattery ? (() => {
    const modules = Math.max(1, Math.ceil(nightDailyKwh / (BATTERY_USABLE * BACKUP_INVERTER_EFFICIENCY) / BATTERY_MODULE_KWH));
    const totalKwh = modules * BATTERY_MODULE_KWH;
    return { modules, totalKwh, cost: Math.round(totalKwh * r.batteryPerKwh) };
  })() : null;
  const batteryUsableKwh = nightBatteryInfo ? nightBatteryInfo.totalKwh * BATTERY_USABLE : 0;

  const flowsAt = (k) => energyFlows({ annualUseKwh, nightShare, solarKwh: annualProductionKwh * k, windKwh: windKwh * k, batteryUsableKwh });
  const savingsFrom = (f) => f.usedKwh * r.ratePerKwh + f.exportedKwh * r.exportRatePerKwh;
  const flows = flowsAt(1);
  const annualSavings = savingsFrom(flows);
  const solarCost = systemKw * 1000 * r.costPerWatt;
  const windCost = turbine ? Math.round(turbine.kw * r.windPerKw) : 0;
  const systemCost = solarCost + windCost + (nightBatteryInfo ? nightBatteryInfo.cost : 0);

  // Range: a cloudy, calm year with a pricier quote, to a sunny, windy year with a cheaper one.
  const savingsAt = (k) => savingsFrom(flowsAt(k));
  const savingsLow = savingsAt(1 - PRODUCTION_SPREAD);
  const savingsHigh = savingsAt(1 + PRODUCTION_SPREAD);
  const costLow = systemCost * (1 - COST_SPREAD);
  const costHigh = systemCost * (1 + COST_SPREAD);

  return {
    region: r.label,
    currency: r.currency,
    panels,
    systemKw: round(systemKw, 2),
    annualProductionKwh: Math.round(annualProductionKwh),
    billCoveredPercent: Math.round(((annualProductionKwh + windKwh) / annualUseKwh) * 100),
    usage,
    nightShare,
    usedYourselfKwh: Math.round(flows.usedKwh),
    exportedKwh: Math.round(flows.exportedKwh),
    fromGridKwh: Math.round(flows.fromGridKwh),
    costParts: { solar: Math.round(solarCost), wind: windCost, nightBattery: nightBatteryInfo ? nightBatteryInfo.cost : 0 },
    nightBattery: nightBatteryInfo,
    wind: turbine ? {
      label: turbine.label, kw: turbine.kw, site: windSite, speed: windSpeed, annualKwh: windKwh,
      cost: windCost, belowMinimum: windSpeed < WIND_MIN_SPEED,
    } : null,
    annualSavings: Math.round(annualSavings),
    systemCost: Math.round(systemCost),
    paybackYears: annualSavings > 0 ? round(systemCost / annualSavings, 1) : null,
    co2AvoidedKgPerYear: Math.round((annualProductionKwh + windKwh) * (r.country === 'JM' ? 0.7 : 0.1)), // grid intensity estimate
    dailyProductionKwh: round(annualProductionKwh / 365, 1),
    ...layout({ panels, systemKw, latitude: r.latitude }),
    battery: batteryFor(backup),
    shade,
    facing,
    siteFactor: round(siteFactor, 2),
    range: {
      savingsLow: Math.round(savingsLow),
      savingsHigh: Math.round(savingsHigh),
      costLow: Math.round(costLow),
      costHigh: Math.round(costHigh),
      paybackLow: savingsHigh > 0 ? round(costLow / savingsHigh, 1) : null,
      paybackHigh: savingsLow > 0 ? round(costHigh / savingsLow, 1) : null,
    },
    // Every number the estimate rests on, so a homeowner can check it (and an installer can't hide behind it).
    assumptions: {
      peakSunHours: r.peakSunHours,
      performanceRatio,
      panelWatts,
      ratePerKwh: r.ratePerKwh,
      exportRatePerKwh: r.exportRatePerKwh,
      costPerWatt: r.costPerWatt,
      shadeFactor: SHADE[shade].factor,
      facingFactor: FACING[facing].factor[r.country],
      nightShare,
      ...(turbine ? { windSpeed, windPerKw: r.windPerKw } : {}),
      ...(nightBatteryInfo ? { batteryPerKwh: r.batteryPerKwh } : {}),
    },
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
 * Read a number the way people type it: "1,200", "1 200", "$0.16", "300 kWh", "J$60", or
 * "0,16" (a French decimal comma). Returns NaN for anything that isn't a number.
 */
export function readNumber(v) {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string') return NaN;
  let t = v.trim().replace(/^(J\$|C\$|CA\$|\$)/i, '').replace(/\s*(kwh|kw|jmd|cad|\$)$/i, '').replace(/[\s\u00A0\u202F]/g, '');
  if (/^\d+,\d{1,2}$/.test(t)) t = t.replace(',', '.');      // 0,16 -> 0.16
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, ''); // 1,200 -> 1200
  if (!/^\d*\.?\d+$/.test(t)) return NaN;
  return Number(t);
}

/**
 * Plain-language checks for what a person typed, before estimating.
 * errors stop the estimate; warnings show beside it.
 */
export function checkInput({ regionId, monthlyKwh, rate }) {
  const errors = [];
  const warnings = [];
  const r = REGIONS[regionId];
  const kwh = readNumber(monthlyKwh);
  if (!r) errors.push('Pick a city.');
  if (monthlyKwh === '' || monthlyKwh == null) errors.push('Enter your monthly usage in kWh. It is printed on your electricity bill.');
  else if (!Number.isFinite(kwh) || kwh <= 0) errors.push('Monthly usage must be a number above 0, like 300.');
  else if (kwh > 0 && kwh < 50) warnings.push(`${kwh} kWh is very low for a month. If that is your daily use, multiply it by 30.`);
  else if (kwh > 100000) errors.push('That is far more than any home uses in a month. Enter the kWh from one monthly bill.');
  else if (kwh > 5000) warnings.push(`${kwh.toLocaleString()} kWh a month is more than most homes use. Check it is one month, not a year (divide a yearly total by 12).`);
  if (r && rate !== '' && rate != null) {
    const v = readNumber(rate);
    if (!Number.isFinite(v) || v < 0) errors.push('Your rate must be a number above 0, or leave it blank to use the typical rate.');
    else if (r.currency === 'CAD' && v >= 2) warnings.push(`That looks like cents. Enter dollars per kWh, for example ${(v / 100).toFixed(2)} instead of ${v}.`);
    else if (v > 0 && (v < r.ratePerKwh / 4 || v > r.ratePerKwh * 4)) warnings.push(`${v} ${r.currency} per kWh is far from the typical ${r.ratePerKwh}. Check the number on your bill.`);
  }
  return { errors, warnings };
}

/**
 * What each add-on is worth on its own: extra cost, extra savings per year and its own payback.
 * Lets a homeowner see that a battery or turbine is optional, and what it would buy them.
 */
export function addOnValue(input) {
  const base = estimate({ ...input, nightBattery: false, wind: 'none' });
  const value = (opts) => {
    const e = estimate({ ...input, nightBattery: false, wind: 'none', ...opts });
    const extraCost = e.systemCost - base.systemCost;
    const extraSavings = e.annualSavings - base.annualSavings;
    return { extraCost, extraSavings, paybackYears: extraSavings > 0 ? round(extraCost / extraSavings, 1) : null };
  };
  return {
    base,
    nightBattery: value({ nightBattery: true }),
    wind: input.wind && input.wind !== 'none' ? value({ wind: input.wind, windSite: input.windSite }) : null,
  };
}

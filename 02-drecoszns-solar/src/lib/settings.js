// Save is lost: what a person typed in the calculator is kept on the phone, so closing the
// app, the back button or a restart brings it all back. Anything saved that isn't valid
// any more (an old version, a removed city, corrupt data) falls back to the default.
import { REGIONS } from './regions.js';
import { cleanLoad } from './appliances.js';
import { SHADE, FACING, USAGE, WIND_TURBINES, WIND_SITES } from './solar.js';
import { USAGE_UNITS } from './units.js';
import { PARISHES, parishFor } from './parishes.js';

export const SETTINGS_KEY = 'drecoszns.settings.v1';

export const DEFAULTS = {
  country: 'JM', regionId: 'JM-Kingston', monthlyKwh: '300', rate: '',
  shade: 'none', facing: 'south', usage: 'even', nightBattery: false, wind: 'none', windSite: 'open',
  essentialKw: 0.5, hours: 12, appliances: {}, usageUnit: 'kWh', parish: 'kingston',
};

const oneOf = (v, allowed) => (allowed.includes(v) ? v : undefined);
const text = (v, max) => (typeof v === 'string' && v.length <= max ? v : undefined);

/** Turn whatever was saved (string, object, garbage) into safe settings. */
export function restoreSettings(raw) {
  let saved = raw;
  if (typeof raw === 'string') { try { saved = JSON.parse(raw); } catch { saved = null; } }
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return { ...DEFAULTS, appliances: {} };
  const out = { ...DEFAULTS, appliances: cleanLoad(saved.appliances) };
  const pick = (key, value) => { if (value !== undefined) out[key] = value; };
  pick('regionId', oneOf(saved.regionId, Object.keys(REGIONS)));
  out.country = REGIONS[out.regionId].country; // country always matches the city
  pick('monthlyKwh', text(saved.monthlyKwh, 12));
  pick('rate', text(saved.rate, 12));
  pick('shade', oneOf(saved.shade, Object.keys(SHADE)));
  pick('facing', oneOf(saved.facing, Object.keys(FACING)));
  pick('usage', oneOf(saved.usage, Object.keys(USAGE)));
  pick('nightBattery', typeof saved.nightBattery === 'boolean' ? saved.nightBattery : undefined);
  pick('wind', oneOf(saved.wind, Object.keys(WIND_TURBINES)));
  pick('windSite', oneOf(saved.windSite, Object.keys(WIND_SITES)));
  pick('essentialKw', oneOf(saved.essentialKw, [0.5, 1, 2]));
  pick('hours', oneOf(saved.hours, [4, 8, 12, 24]));
  pick('usageUnit', oneOf(saved.usageUnit, USAGE_UNITS));
  // Jamaica: the parish picks the sun data. A saved parish must agree with the saved city.
  const parish = oneOf(saved.parish, Object.keys(PARISHES));
  out.parish = parish && PARISHES[parish].regionId === out.regionId ? parish : parishFor(out.regionId);
  return out;
}

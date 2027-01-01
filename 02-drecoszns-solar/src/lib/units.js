// Usage can be typed in kWh (most home bills, including JPS) or MWh (some business and
// building bills). 1 MWh = 1,000 kWh.
export const USAGE_UNITS = ['kWh', 'MWh'];

export function toKwh(value, unit) {
  const n = Number(String(value ?? '').replace(/[,\s]/g, ''));
  if (!Number.isFinite(n)) return NaN;
  return unit === 'MWh' ? Math.round(n * 1000 * 1000) / 1000 : n;
}

// What to show when switching units, so the number someone typed keeps its meaning.
export function convertText(text, from, to) {
  if (from === to) return text;
  const n = Number(String(text ?? '').replace(/[,\s]/g, ''));
  if (!String(text ?? '').trim() || !Number.isFinite(n)) return text;
  const v = from === 'kWh' ? n / 1000 : n * 1000;
  return String(Math.round(v * 1000) / 1000);
}

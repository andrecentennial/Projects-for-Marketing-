// "Hi Andre" from the signed-in name. Uses the first word only, keeps the person's own
// capitalisation (so "DeShawn" and "Ana-María" stay right), and falls back to plain "Hi"
// for an empty or odd name. Long first names are cut so the header never wraps badly.
export function firstName(full) {
  const first = String(full ?? '').trim().split(/\s+/)[0] || '';
  if (!/\p{L}/u.test(first)) return '';
  return first.length > 20 ? `${first.slice(0, 19)}…` : first;
}

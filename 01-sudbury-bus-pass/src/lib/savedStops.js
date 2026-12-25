// "Your stops": the stops a rider uses every day, kept on the phone only.
export const MAX_SAVED = 6;
export const cleanStops = (v) => (Array.isArray(v) ? [...new Set(v.filter((id) => typeof id === 'string' && id && id.length <= 40))].slice(0, MAX_SAVED) : []);

/** Add or remove a stop. New ones go first; past the limit the oldest drops off. */
export function toggleStop(saved, id) {
  const list = cleanStops(saved);
  return list.includes(id) ? list.filter((x) => x !== id) : cleanStops([id, ...list]);
}

/** Saved stops that still exist in the City's timetable, in the rider's order. */
export function savedFrom(stops, saved) {
  if (!Array.isArray(stops)) return [];
  const byId = new Map(stops.map((s) => [s.id, s]));
  return cleanStops(saved).map((id) => byId.get(id)).filter(Boolean);
}

// "Buses near me": distance maths and wording, all worked out on the phone so the rider's
// location never leaves it. No React here, so it's easy to test.

const R = 6_371_000; // Earth's radius in metres
const rad = (d) => (d * Math.PI) / 180;

// Straight-line distance in metres between two { lat, lon } points.
export function distanceM(a, b) {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// The closest stops, nearest first, each with its distance. If none is within maxM (the rider is
// out of town), the closest few are still returned so the screen is never empty.
export function nearestStops(stops, here, { limit = 5, maxM = 1_200 } = {}) {
  if (!here || !Array.isArray(stops)) return [];
  const all = stops.map((s) => ({ ...s, distanceM: distanceM(here, s) })).sort((a, b) => a.distanceM - b.distanceM);
  const near = all.filter((s) => s.distanceM <= maxM);
  return (near.length ? near : all).slice(0, limit);
}

// Buses within maxM of the rider, nearest first.
export function nearbyBuses(buses, here, { maxM = 2_000, limit = 6 } = {}) {
  if (!here || !Array.isArray(buses)) return [];
  return buses.map((b) => ({ ...b, distanceM: distanceM(here, b) }))
    .filter((b) => b.distanceM <= maxM).sort((a, b) => a.distanceM - b.distanceM).slice(0, limit);
}

// Stops whose name contains the search, for riders who said no to location (or are planning ahead).
export function searchStops(stops, query, limit = 8) {
  const q = String(query || '').trim().toLowerCase();
  if (q.length < 2 || !Array.isArray(stops)) return [];
  const starts = [], contains = [];
  for (const s of stops) {
    const name = s.name.toLowerCase();
    if (name.startsWith(q)) starts.push(s); else if (name.includes(q) || s.id === q) contains.push(s);
  }
  return [...starts, ...contains].slice(0, limit);
}

// "350 m" / "1.2 km". Rounded so it doesn't flicker as GPS wobbles.
export function formatDistance(m) {
  if (!Number.isFinite(m)) return '';
  if (m < 1000) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  return `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km`;
}

// Walking minutes at an easy 80 m a minute (about 5 km/h), at least 1.
export const walkMinutes = (m) => Math.max(1, Math.round(m / 80));

// How late a bus is running, as a phrase to translate plus its number.
// Under a minute either way counts as on time, the way riders think of it.
export function delayPhrase(delaySec) {
  if (delaySec == null || !Number.isFinite(delaySec)) return null;
  const min = Math.round(Math.abs(delaySec) / 60);
  if (min < 1) return { text: 'On time', n: 0, kind: 'ok' };
  if (delaySec > 0) return { text: min === 1 ? '1 min late' : '{n} min late', n: min, kind: min >= 5 ? 'bad' : 'warn' };
  return { text: min === 1 ? '1 min early' : '{n} min early', n: min, kind: 'warn' };
}

// Time until a bus comes, as a phrase to translate: "Now", "1 min", "{n} min", then a clock time
// for anything over an hour away.
export function untilPhrase(atMs, nowMs, timeZone = 'America/Toronto') {
  const min = Math.floor((atMs - nowMs) / 60_000);
  if (min <= 0) return { text: 'Now', n: 0 };
  if (min === 1) return { text: '1 min', n: 1 };
  if (min < 60) return { text: '{n} min', n: min };
  const clock = new Intl.DateTimeFormat('en-CA', { hour: 'numeric', minute: '2-digit', timeZone }).format(new Date(atMs));
  return { text: '{time}', time: clock, n: min };
}

// Whether a rider can still make it: the bus comes after the walk to the stop.
export const canMakeIt = (atMs, nowMs, walkMin) => atMs - nowMs >= walkMin * 60_000;

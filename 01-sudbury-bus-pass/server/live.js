// Live Sudbury buses: the City's GTFS schedule plus its GTFS Realtime feed (bus positions, arrival
// predictions and service alerts). Both are open data under the City of Greater Sudbury Open Data
// Licence, which allows commercial use with attribution and without implying City endorsement.
//
// Rider privacy: the phone works out which stops are near it. The server only ever hears a stop ID,
// never the rider's location.
import GtfsRealtimeBindings from 'gtfs-realtime-bindings';
import { unzipSync, strFromU8 } from 'fflate';

const RT = GtfsRealtimeBindings.transit_realtime;

export const SUDBURY = {
  staticUrl: 'https://www.greatersudbury.ca/image/opendata/gtfs.zip',
  realtimeUrls: {
    vehicles: 'https://sudbury.tmix.se/gtfs-realtime/vehiclepositions.pb',
    trips: 'https://sudbury.tmix.se/gtfs-realtime/tripupdates.pb',
    alerts: 'https://sudbury.tmix.se/gtfs-realtime/alerts.pb',
  },
  timeZone: 'America/Toronto',
};
export const ATTRIBUTION = 'Contains information licensed under the Open Data Licence – City of Greater Sudbury.';

const NEEDED = new Set(['routes.txt', 'stops.txt', 'trips.txt', 'stop_times.txt', 'calendar.txt', 'calendar_dates.txt']);
const STALE_BUS_MS = 5 * 60_000; // a position older than this is a parked or switched-off bus
const EFFECTS = ['', 'NO_SERVICE', 'REDUCED_SERVICE', 'SIGNIFICANT_DELAYS', 'DETOUR', 'ADDITIONAL_SERVICE',
  'MODIFIED_SERVICE', 'OTHER_EFFECT', 'UNKNOWN_EFFECT', 'STOP_MOVED', 'NO_EFFECT', 'ACCESSIBILITY_ISSUE'];

// ---------- small helpers ----------

// protobuf 64-bit numbers can arrive as Long objects.
// Decoded protobuf messages read 0 for any number the feed left out, so "no delay given" would look
// like "on time". `given` asks whether the feed actually sent the field.
const given = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k) && o[k] != null;
export const toNum = (v) => (v == null ? null : typeof v === 'object' && typeof v.toNumber === 'function' ? v.toNumber() : Number(v));

// GTFS CSV: a header row, commas, and double quotes around values that contain commas.
export function parseCsv(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const split = (line) => {
    if (!line.includes('"')) return line.split(',');
    const out = []; let cur = ''; let q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur);
    return out;
  };
  const head = split(lines[0] || '').map((h) => h.trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i]) continue;
    const cells = split(lines[i]);
    const row = {};
    head.forEach((h, j) => { row[h] = (cells[j] ?? '').trim(); });
    rows.push(row);
  }
  return rows;
}

// "25:10:00" → seconds after the service day began (GTFS allows hours past 24).
export const gtfsSeconds = (hms) => { const [h, m, s] = String(hms).split(':').map(Number); return h * 3600 + m * 60 + (s || 0); };

// The date (YYYYMMDD), weekday and seconds since midnight in Sudbury for a moment in time.
export function localParts(ms, timeZone = SUDBURY.timeZone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short', hourCycle: 'h23',
  }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { ymd: `${p.year}${p.month}${p.day}`, weekday: p.weekday.toLowerCase(), secs: Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second) };
}
const WEEKDAYS = { sun: 'sunday', mon: 'monday', tue: 'tuesday', wed: 'wednesday', thu: 'thursday', fri: 'friday', sat: 'saturday' };
const prevDay = (ymd) => {
  const d = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8) - 1));
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
};
const weekdayOf = (ymd) => ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][
  new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8))).getUTCDay()];

// ---------- the schedule ----------

export function buildSchedule(files) {
  const routes = new Map();
  for (const r of parseCsv(files['routes.txt'] || '')) {
    routes.set(r.route_id, { id: r.route_id, short: r.route_short_name || r.route_id, long: r.route_long_name || '',
      color: /^[0-9a-f]{6}$/i.test(r.route_color) ? `#${r.route_color}` : null });
  }
  const trips = new Map();
  for (const r of parseCsv(files['trips.txt'] || '')) trips.set(r.trip_id, { routeId: r.route_id, serviceId: r.service_id, headsign: r.trip_headsign || '' });
  const stops = new Map();
  for (const s of parseCsv(files['stops.txt'] || '')) {
    if (s.location_type && s.location_type !== '0') continue; // stations and entrances, not boarding points
    const lat = Number(s.stop_lat), lon = Number(s.stop_lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    stops.set(s.stop_id, { id: s.stop_id, name: s.stop_name, lat, lon, routes: new Set() });
  }
  const byStop = new Map(); // stopId -> [[seconds, tripId], …] sorted by time
  for (const st of parseCsv(files['stop_times.txt'] || '')) {
    const trip = trips.get(st.trip_id);
    const stop = stops.get(st.stop_id);
    if (!trip || !stop || !(st.departure_time || st.arrival_time)) continue;
    if (st.pickup_type === '1') continue; // drop-off only: no one can board here
    stop.routes.add(trip.routeId);
    if (!byStop.has(st.stop_id)) byStop.set(st.stop_id, []);
    byStop.get(st.stop_id).push([gtfsSeconds(st.departure_time || st.arrival_time), st.trip_id]);
  }
  for (const list of byStop.values()) list.sort((a, b) => a[0] - b[0]);
  const calendar = parseCsv(files['calendar.txt'] || '');
  const exceptions = new Map(); // ymd -> Map(serviceId -> 1 added | 2 removed)
  for (const c of parseCsv(files['calendar_dates.txt'] || '')) {
    if (!exceptions.has(c.date)) exceptions.set(c.date, new Map());
    exceptions.get(c.date).set(c.service_id, Number(c.exception_type));
  }
  const running = new Map(); // ymd -> Set of serviceIds, worked out once per date
  const servicesOn = (ymd) => {
    if (running.has(ymd)) return running.get(ymd);
    const set = new Set();
    const day = weekdayOf(ymd);
    for (const c of calendar) if (c[day] === '1' && c.start_date <= ymd && ymd <= c.end_date) set.add(c.service_id);
    for (const [id, type] of exceptions.get(ymd) || []) { if (type === 1) set.add(id); else set.delete(id); }
    if (running.size > 14) running.clear();
    running.set(ymd, set);
    return set;
  };
  const routeOf = (id) => { const r = routes.get(id); return r ? { id: r.id, short: r.short, long: r.long, color: r.color } : null; };
  const stopList = [...stops.values()].filter((s) => s.routes.size)
    .map((s) => ({ id: s.id, name: s.name, lat: s.lat, lon: s.lon, routes: [...s.routes].map((r) => routes.get(r)?.short || r).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })) }));
  return { routes, trips, stops, byStop, servicesOn, routeOf, stopList };
}

// ---------- the live feed ----------

export const decodeFeed = (bytes) => RT.FeedMessage.decode(bytes);
const firstText = (t) => t?.translation?.find((x) => !x.language || x.language.startsWith('en'))?.text || t?.translation?.[0]?.text || '';

export function readRealtime({ vehicles, trips, alerts }, nowMs) {
  const buses = [];
  for (const e of vehicles?.entity || []) {
    const v = e.vehicle;
    if (!v?.position) continue;
    const at = given(v, 'timestamp') && toNum(v.timestamp) ? toNum(v.timestamp) * 1000 : null;
    if (at && nowMs - at > STALE_BUS_MS) continue;
    buses.push({ id: v.vehicle?.id || e.id, label: v.vehicle?.label || '', lat: v.position.latitude, lon: v.position.longitude,
      bearing: given(v.position, 'bearing') ? v.position.bearing : null, at, tripId: v.trip?.tripId || null, routeId: v.trip?.routeId || null });
  }
  const tripUpdates = new Map();
  for (const e of trips?.entity || []) {
    const u = e.tripUpdate;
    if (!u?.trip?.tripId) continue;
    const stops = new Map();
    for (const s of u.stopTimeUpdate || []) {
      const ev = given(s.departure, 'time') || given(s.departure, 'delay') ? s.departure : s.arrival;
      stops.set(s.stopId, { time: given(ev, 'time') ? toNum(ev.time) || null : null, delay: given(ev, 'delay') ? ev.delay : null,
        skipped: s.scheduleRelationship === 1, seq: given(s, 'stopSequence') ? s.stopSequence : null });
    }
    tripUpdates.set(u.trip.tripId, { vehicleId: u.vehicle?.id || null, delay: given(u, 'delay') ? u.delay : null, cancelled: u.trip.scheduleRelationship === 3, stops });
  }
  const now = nowMs / 1000;
  const alertList = [];
  for (const e of alerts?.entity || []) {
    const a = e.alert;
    if (!a) continue;
    const periods = a.activePeriod || [];
    const active = !periods.length || periods.some((p) => (!toNum(p.start) || toNum(p.start) <= now) && (!toNum(p.end) || now <= toNum(p.end)));
    if (!active) continue;
    const text = firstText(a.headerText) || firstText(a.descriptionText);
    alertList.push({ id: e.id, effect: EFFECTS[a.effect] || 'UNKNOWN_EFFECT',
      title: text.split(/(?<=[.:])\s/)[0].trim().slice(0, 140), text: (firstText(a.descriptionText) || text).trim().slice(0, 600),
      routes: [...new Set((a.informedEntity || []).filter((x) => x.routeId && !x.stopId).map((x) => x.routeId))],
      stops: (a.informedEntity || []).filter((x) => x.stopId).map((x) => ({ stopId: x.stopId, routeId: x.routeId || null })) });
  }
  return { buses, tripUpdates, alerts: alertList };
}

// ---------- putting them together ----------

export function createLiveFeed({ fetchImpl = fetch, now = () => Date.now(), source = SUDBURY,
  realtimeTtlMs = 20_000, scheduleTtlMs = 12 * 3600_000, timeoutMs = 20_000, log = console } = {}) {
  let schedule = null, scheduleAt = 0, scheduleLoading = null;
  let live = null, liveAt = 0, liveLoading = null;

  const get = async (url) => {
    const r = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) throw new Error(`${url} answered ${r.status}`);
    return new Uint8Array(await r.arrayBuffer());
  };

  async function loadSchedule() {
    if (schedule && now() - scheduleAt < scheduleTtlMs) return schedule;
    scheduleLoading ||= get(source.staticUrl).then((zip) => {
      const files = unzipSync(zip, { filter: (f) => NEEDED.has(f.name.split('/').pop()) });
      const texts = Object.fromEntries(Object.entries(files).map(([k, v]) => [k.split('/').pop(), strFromU8(v)]));
      if (!texts['stops.txt'] || !texts['stop_times.txt']) throw new Error('Schedule file is missing stops or stop times');
      schedule = buildSchedule(texts);
      scheduleAt = now();
      return schedule;
    }).catch((e) => { log.warn?.(`Live: schedule not refreshed (${e.message})`); if (schedule) return schedule; throw e; })
      .finally(() => { scheduleLoading = null; });
    return scheduleLoading;
  }

  async function loadLive() {
    if (live && now() - liveAt < realtimeTtlMs) return live;
    liveLoading ||= (async () => {
      const names = Object.keys(source.realtimeUrls);
      const results = await Promise.allSettled(names.map((n) => get(source.realtimeUrls[n]).then(decodeFeed)));
      if (results.every((r) => r.status === 'rejected')) {
        if (live) return live; // keep showing the last good copy
        throw results[0].reason;
      }
      const feeds = Object.fromEntries(names.map((n, i) => [n, results[i].status === 'fulfilled' ? results[i].value : null]));
      live = { ...readRealtime(feeds, now()), updatedAt: now() };
      liveAt = now();
      return live;
    })().finally(() => { liveLoading = null; });
    return liveLoading;
  }

  // How late a trip is running right now: its next stop's prediction, else the trip-wide delay.
  const tripDelay = (tu, nowMs) => {
    if (!tu) return null;
    for (const s of tu.stops.values()) if (s.delay != null && (!s.time || s.time * 1000 >= nowMs - 60_000)) return s.delay;
    return tu.delay;
  };

  return {
    attribution: ATTRIBUTION,
    warm: () => loadSchedule().catch(() => {}),

    async stops() { return (await loadSchedule()).stopList; },

    async buses() {
      const [s, l] = await Promise.all([loadSchedule(), loadLive()]);
      const nowMs = now();
      return {
        updatedAt: l.updatedAt,
        buses: l.buses.map((b) => {
          const trip = b.tripId ? s.trips.get(b.tripId) : null;
          const tu = b.tripId ? l.tripUpdates.get(b.tripId) : null;
          return { id: b.id, lat: b.lat, lon: b.lon, bearing: b.bearing, ageSec: b.at ? Math.max(0, Math.round((nowMs - b.at) / 1000)) : null,
            route: s.routeOf(trip?.routeId || b.routeId), headsign: trip?.headsign || '', delaySec: tripDelay(tu, nowMs) };
        }),
      };
    },

    async arrivals(stopId, { windowMin = 90, limit = 12 } = {}) {
      const s = await loadSchedule();
      const stop = s.stops.get(stopId);
      if (!stop) return null;
      let l = null;
      try { l = await loadLive(); } catch { /* schedule only */ }
      const nowMs = now();
      const today = localParts(nowMs, source.timeZone);
      const days = [{ ymd: today.ymd, offset: 0 }, { ymd: prevDay(today.ymd), offset: -86_400 }]; // last night's trips run past midnight
      const out = [];
      for (const [secs, tripId] of s.byStop.get(stopId) || []) {
        const trip = s.trips.get(tripId);
        for (const d of days) {
          const rel = secs + d.offset - today.secs; // seconds from now, by the timetable
          if (rel < -30 * 60 || rel > windowMin * 60 || !s.servicesOn(d.ymd).has(trip.serviceId)) continue;
          const scheduledAt = nowMs + rel * 1000;
          const tu = l?.tripUpdates.get(tripId);
          const st = tu?.stops.get(stopId);
          let expectedAt = scheduledAt, delaySec = null;
          if (st?.time) { expectedAt = st.time * 1000; delaySec = st.delay ?? Math.round((expectedAt - scheduledAt) / 1000); }
          else if (tu) { delaySec = st?.delay ?? tripDelay(tu, nowMs); if (delaySec != null) expectedAt = scheduledAt + delaySec * 1000; }
          if (expectedAt < nowMs - 60_000) continue; // already gone
          const busId = tu?.vehicleId;
          const bus = l?.buses.find((b) => (busId && b.id === busId) || b.tripId === tripId) || null;
          out.push({ tripId, route: s.routeOf(trip.routeId), headsign: trip.headsign, scheduledAt, expectedAt,
            delaySec, live: !!tu, cancelled: !!(tu?.cancelled || st?.skipped), bus: bus ? { id: bus.id, lat: bus.lat, lon: bus.lon } : null });
        }
      }
      out.sort((a, b) => a.expectedAt - b.expectedAt);
      const routeIds = new Set(stop.routes);
      const alerts = (l?.alerts || []).filter((a) => a.stops.some((x) => x.stopId === stopId) || a.routes.some((r) => routeIds.has(r)))
        .map((a) => ({ ...a, here: a.stops.some((x) => x.stopId === stopId) }));
      return { stop: { id: stop.id, name: stop.name, lat: stop.lat, lon: stop.lon }, updatedAt: l?.updatedAt ?? null,
        liveAvailable: !!l, arrivals: out.slice(0, limit), alerts };
    },

    async alerts() { const l = await loadLive(); return { updatedAt: l.updatedAt, alerts: l.alerts }; },
  };
}

// Live buses: the City's timetable + GTFS Realtime. Uses two real Sudbury feed samples
// (tests/fixtures, captured Dec 24, 2026) and a small made-up timetable in the City's format.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { zipSync, strToU8 } from 'fflate';
import GtfsRealtimeBindings from 'gtfs-realtime-bindings';
import { createLiveFeed, parseCsv, gtfsSeconds, localParts, readRealtime, decodeFeed, buildSchedule, ATTRIBUTION } from '../live.js';
import { createApp, ensureIndexes } from '../app.js';
import { fakeDb } from './fake-db.js';
import { freshDb, skip } from './db.js';

const RT = GtfsRealtimeBindings.transit_realtime;
const fixture = (f) => new Uint8Array(fs.readFileSync(new URL(`./fixtures/${f}`, import.meta.url)));
const encode = (obj) => RT.FeedMessage.encode(RT.FeedMessage.fromObject({ header: { gtfsRealtimeVersion: '2.0' }, ...obj })).finish();

// Mon Dec 28, 2026, 17:00 in Sudbury (22:00 UTC).
const FIVE_PM = Date.UTC(2026, 11, 28, 22, 0, 0);
const sec = (ms) => Math.round(ms / 1000);

const TIMETABLE = {
  'routes.txt': 'route_id,route_short_name,route_long_name,route_type,route_color,route_text_color\n2,2,Barry Downe - Cambrian,3,000000,FFFFFF\n1N,1N,Main Line New Sudbury,3,000000,FFFFFF\n4,4,"Laurentian via Paris, Regent",3,000000,FFFFFF\n',
  'stops.txt': 'stop_id,stop_name,stop_lat,stop_lon,wheelchair_boarding\n1000,Downtown Transit Hub,46.49257,-80.99162,0\n1002,Durham,46.49226,-80.99462,0\n1110,Paris at Walford,46.47,-80.98,0\n9999,Unused stop,46.5,-81,0\n',
  'trips.txt': 'route_id,service_id,trip_id,trip_headsign,shape_id\n2,MON,T1,Barry Downe to Cambrian,1\n2,MON,T2,Barry Downe to Cambrian,1\n1N,MON,T3,Main Line to New Sudbury,2\n2,SUN,T4,Sunday only,1\n4,MON,T5,Laurentian,3\n',
  'stop_times.txt': 'trip_id,arrival_time,departure_time,stop_id,stop_sequence,shape_dist_traveled,stop_headsign,pickup_type,drop_off_type,timepoint\n'
    + 'T1,17:10:00,17:10:00,1000,1,0,,0,0,1\nT1,17:14:00,17:14:00,1002,2,0,,0,0,0\n'
    + 'T2,17:40:00,17:40:00,1000,1,0,,0,0,1\n'
    + 'T3,24:20:00,24:20:00,1000,5,0,,0,0,1\n'
    + 'T4,17:20:00,17:20:00,1000,1,0,,0,0,1\n'
    + 'T5,17:30:00,17:30:00,1110,1,0,,0,0,1\n',
  'calendar_dates.txt': 'service_id,date,exception_type\nMON,20261228,1\nSUN,20261227,1\n',
};
const zip = zipSync(Object.fromEntries(Object.entries(TIMETABLE).map(([k, v]) => [k, strToU8(v)])));

function fakeFetch(feeds) {
  const calls = [];
  const fn = async (url) => {
    calls.push(url);
    const body = url.endsWith('.zip') ? zip : feeds[url.split('/').pop().replace('.pb', '')];
    if (body instanceof Error) throw body;
    if (!body) return { ok: false, status: 404 };
    return { ok: true, status: 200, arrayBuffer: async () => body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) };
  };
  fn.calls = calls;
  return fn;
}

test('CSV, GTFS times and Sudbury local time are read correctly', () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n1,"x, y"\r\n2,"say ""hi"""\r\n'), [{ a: '1', b: 'x, y' }, { a: '2', b: 'say "hi"' }]);
  assert.equal(gtfsSeconds('25:10:30'), 25 * 3600 + 630);
  assert.deepEqual(localParts(FIVE_PM), { ymd: '20261228', weekday: 'mon', secs: 17 * 3600 });
  // Summer time (EDT, UTC-4) is handled by the time zone, not a fixed offset.
  assert.equal(localParts(Date.UTC(2026, 6, 1, 21, 0, 0)).secs, 17 * 3600);
});

test('the timetable keeps only boarding stops that a route serves', () => {
  const s = buildSchedule(TIMETABLE);
  assert.deepEqual(s.stopList.map((x) => x.id).sort(), ['1000', '1002', '1110']);
  assert.deepEqual(s.stopList.find((x) => x.id === '1000').routes, ['1N', '2']);
  assert.equal(s.routes.get('4').long, 'Laurentian via Paris, Regent');
  assert.ok(s.servicesOn('20261228').has('MON') && !s.servicesOn('20261228').has('SUN'));
});

test('real Sudbury bus positions: parked buses with old positions are left out', () => {
  const feed = decodeFeed(fixture('sudbury-vehiclepositions.pb'));
  const at = Number(feed.header.timestamp) * 1000;
  const { buses } = readRealtime({ vehicles: feed }, at);
  const withPosition = feed.entity.filter((e) => e.vehicle?.position).length;
  assert.ok(buses.length > 0 && buses.length < withPosition, `${buses.length} fresh of ${withPosition}`);
  for (const b of buses) {
    assert.ok(at - b.at <= 5 * 60_000);
    assert.ok(b.lat > 46.2 && b.lat < 46.8 && b.lon > -81.4 && b.lon < -80.6, 'in Greater Sudbury');
  }
});

test('real Sudbury alerts: detours by route, and stops a detour skips', () => {
  const feed = decodeFeed(fixture('sudbury-alerts.pb'));
  const { alerts } = readRealtime({ alerts: feed }, Number(feed.header.timestamp) * 1000);
  const detour = alerts.find((a) => a.routes.includes('4'));
  assert.match(detour.text, /Route 4/);
  assert.match(detour.title, /^GOVA Detour: Effective August 24/, 'title is a whole sentence, not cut at the colon');
  assert.ok(detour.title.length <= 140);
  const skipped = alerts.find((a) => a.effect === 'NO_SERVICE' && a.stops.some((x) => x.stopId === '1110'));
  assert.ok(skipped, 'stop-level "no service" alert for Paris St stops');
  // Alerts whose time is over are not shown.
  assert.equal(readRealtime({ alerts: feed }, Date.UTC(2030, 0, 1)).alerts.some((a) => a.id === 'ft-TX1002353'), false);
});

test('arrivals: timetable times, with how late each bus is running', async () => {
  const trips = encode({ entity: [
    { id: 'a', tripUpdate: { trip: { tripId: 'T1' }, vehicle: { id: 'BUS7' }, stopTimeUpdate: [{ stopId: '1000', departure: { delay: 240 } }] } },
    { id: 'b', tripUpdate: { trip: { tripId: 'T2' }, stopTimeUpdate: [{ stopId: '1000', departure: { time: sec(FIVE_PM) + 39 * 60 } }] } },
  ] });
  const vehicles = encode({ entity: [{ id: 'v', vehicle: { vehicle: { id: 'BUS7' }, trip: { tripId: 'T1' }, position: { latitude: 46.5, longitude: -81 }, timestamp: sec(FIVE_PM) - 20 } }] });
  const live = createLiveFeed({ fetchImpl: fakeFetch({ vehiclepositions: vehicles, tripupdates: trips, alerts: encode({ entity: [] }) }), now: () => FIVE_PM, log: {} });
  const r = await live.arrivals('1000');
  assert.equal(r.stop.name, 'Downtown Transit Hub');
  assert.deepEqual(r.arrivals.map((a) => a.tripId), ['T1', 'T2'], 'Sunday-only trip and tomorrow-night trip left out');
  const [t1, t2] = r.arrivals;
  assert.equal(t1.delaySec, 240);
  assert.equal(t1.expectedAt - FIVE_PM, 14 * 60_000, '17:10 + 4 min late = 14 min from now');
  assert.deepEqual(t1.bus, { id: 'BUS7', lat: 46.5, lon: -81 });
  assert.equal(t1.route.short, '2');
  assert.equal(t2.delaySec, -60, 'one minute early');
  assert.equal(t2.live, true);
  const buses = await live.buses();
  assert.equal(buses.buses[0].delaySec, 240);
  assert.equal(buses.buses[0].headsign, 'Barry Downe to Cambrian');
});

test('after midnight, last night\'s trips still show', async () => {
  const tenPast = Date.UTC(2026, 11, 29, 5, 10, 0); // 00:10 Tue in Sudbury; T3 is MON's 24:20
  const live = createLiveFeed({ fetchImpl: fakeFetch({}), now: () => tenPast, log: {} });
  const r = await live.arrivals('1000');
  assert.deepEqual(r.arrivals.map((a) => a.tripId), ['T3']);
  assert.equal(r.arrivals[0].expectedAt - tenPast, 10 * 60_000);
  assert.equal(r.liveAvailable, false, 'feed down: timetable only, marked as not live');
  assert.equal(r.arrivals[0].live, false);
});

test('cancelled trips and skipped stops are flagged, and detours reach the stop', async () => {
  const trips = encode({ entity: [
    { id: 'a', tripUpdate: { trip: { tripId: 'T1', scheduleRelationship: 'CANCELED' } } },
    { id: 'b', tripUpdate: { trip: { tripId: 'T5' }, stopTimeUpdate: [{ stopId: '1110', scheduleRelationship: 'SKIPPED' }] } },
  ] });
  const live = createLiveFeed({ fetchImpl: fakeFetch({ tripupdates: trips, alerts: fixture('sudbury-alerts.pb') }), now: () => FIVE_PM, log: {} });
  assert.equal((await live.arrivals('1000')).arrivals.find((a) => a.tripId === 'T1').cancelled, true);
  const paris = await live.arrivals('1110');
  assert.equal(paris.arrivals[0].cancelled, true);
  assert.ok(paris.alerts.some((a) => a.here && a.effect === 'NO_SERVICE'), 'this stop is on the detour');
  assert.ok(paris.alerts.some((a) => a.routes.includes('4')));
  assert.equal(await live.arrivals('nope'), null);
});

test('the feed is fetched at most every 20 s, and a failed fetch keeps the last good copy', async () => {
  let clock = FIVE_PM;
  const feeds = { vehiclepositions: encode({ entity: [{ id: 'v', vehicle: { vehicle: { id: 'B1' }, position: { latitude: 46.49, longitude: -80.99 }, timestamp: sec(FIVE_PM) } }] }) };
  const f = fakeFetch(feeds);
  const live = createLiveFeed({ fetchImpl: f, now: () => clock, log: {} });
  await live.buses(); await live.buses();
  assert.equal(f.calls.filter((u) => u.includes('vehicle')).length, 1);
  clock += 25_000;
  feeds.vehiclepositions = new Error('network down');
  const again = await live.buses();
  assert.equal(again.buses.length, 1, 'still the last good copy');
  assert.equal(f.calls.filter((u) => u.includes('vehicle')).length, 2);
});

test('API: stops, arrivals and buses, with the City attribution; bad input refused', { skip }, async () => {
  const db = await freshDb(); await ensureIndexes(db);
  const live = createLiveFeed({ fetchImpl: fakeFetch({}), now: () => FIVE_PM, log: {} });
  const server = createApp({ db, live }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const stops = await (await fetch(`${base}/api/live/stops`)).json();
    assert.equal(stops.attribution, ATTRIBUTION);
    assert.equal(stops.stops.length, 3);
    const arr = await fetch(`${base}/api/live/stops/1000/arrivals`);
    assert.equal(arr.status, 200);
    assert.equal((await arr.json()).arrivals.length, 2);
    assert.equal((await fetch(`${base}/api/live/stops/123456/arrivals`)).status, 404);
    assert.equal((await fetch(`${base}/api/live/stops/${encodeURIComponent('<script>')}/arrivals`)).status, 400);
    const buses = await fetch(`${base}/api/live/buses`);
    assert.equal(buses.status, 503, 'no live feed at all and nothing cached: say so');
    assert.equal((await buses.json()).code, 'LIVE_DOWN');
  } finally { server.close(); }
  const off = createApp({ db: fakeDb() }).listen(0);
  try {
    const r = await fetch(`http://127.0.0.1:${off.address().port}/api/live/stops`);
    assert.equal(r.status, 503);
  } finally { off.close(); }
});

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, ActivityIndicator, AppState, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import Tap from '../components/Tap';
import BackBar from '../components/BackBar';
import BigButton from '../components/BigButton';
import { api } from '../services/api';
import { colors, space, type } from '../theme';
import { t } from '../lib/i18n';
import { getSavedStops, saveStops } from '../services/session';
import { cleanStops, toggleStop, savedFrom } from '../lib/savedStops';
import { nearestStops, nearbyBuses, searchStops, formatDistance, walkMinutes, delayPhrase, untilPhrase, canMakeIt, distanceM } from '../lib/nearby';

// "Buses near me": the closest stops, when each bus is coming, how late it's running and how far
// away it is. The phone works out which stops are near; only the chosen stop's ID is sent.
const REFRESH_MS = 20_000;

const delayText = (d) => {
  if (!d) return '';
  if (d.kind === 'ok') return t('On time');
  if (d.text === '1 min late') return t('1 min late');
  if (d.text === '{n} min late') return t('{n} min late', { n: d.n });
  if (d.text === '1 min early') return t('1 min early');
  return t('{n} min early', { n: d.n });
};
const untilText = (u) => {
  if (u.text === 'Now') return t('Now');
  if (u.text === '1 min') return t('1 min');
  if (u.text === '{n} min') return t('{n} min', { n: u.n });
  return u.time;
};
const delayColor = (d) => (!d ? colors.muted : d.kind === 'ok' ? colors.accent : d.kind === 'bad' ? colors.danger : colors.warn);
const routeName = (r) => (r ? t('Route {n}', { n: r.short }) : t('Bus'));

export default function LiveScreen({ onClose }) {
  const [stops, setStops] = useState(null);       // every stop, from the City's timetable
  const [attribution, setAttribution] = useState('');
  const [perm, setPerm] = useState('checking');   // checking | ask | granted | denied
  const [here, setHere] = useState(null);         // { lat, lon } — stays on this phone
  const [stopId, setStopId] = useState(null);
  const [board, setBoard] = useState(null);       // arrivals for stopId
  const [buses, setBuses] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [now, setNow] = useState(Date.now());
  const [saved, setSaved] = useState([]);         // starred stop IDs, kept on this phone
  const [savedRead, setSavedRead] = useState(false);
  const active = useRef(true);

  useEffect(() => {
    getSavedStops().then((v) => setSaved(cleanStops(v))).finally(() => setSavedRead(true));
    api.liveStops().then((r) => { setStops(r.stops || []); setAttribution(r.attribution || ''); })
      .catch((e) => setError(e.offline ? t('No connection. Check your signal and try again.') : t('Live bus times are unavailable right now. Try again in a minute.')));
    Location.getForegroundPermissionsAsync()
      .then((p) => setPerm(p.granted ? 'granted' : p.canAskAgain === false ? 'denied' : 'ask'))
      .catch(() => setPerm('denied'));
  }, []);

  const locate = useCallback(async () => {
    try {
      const last = await Location.getLastKnownPositionAsync({ maxAge: 120_000 });
      if (last) setHere({ lat: last.coords.latitude, lon: last.coords.longitude });
      const fix = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setHere({ lat: fix.coords.latitude, lon: fix.coords.longitude });
    } catch { if (!here) setPerm('denied'); }
  }, [here]);

  useEffect(() => { if (perm === 'granted') locate(); }, [perm]); // eslint-disable-line react-hooks/exhaustive-deps

  const askLocation = async () => {
    const p = await Location.requestForegroundPermissionsAsync().catch(() => ({ granted: false }));
    setPerm(p.granted ? 'granted' : 'denied');
  };

  const nearby = useMemo(() => nearestStops(stops, here), [stops, here]);
  const mine = useMemo(() => savedFrom(stops, saved), [stops, saved]);
  // Open on the rider's own stop (the closest of them if we know where they are), else the nearest.
  useEffect(() => {
    if (stopId || !savedRead) return;
    const first = nearestStops(mine, here)[0] || mine[0] || nearby[0];
    if (first) setStopId(first.id);
  }, [nearby, mine, here, stopId, savedRead]);
  const star = (id) => setSaved((list) => { const next = toggleStop(list, id); saveStops(next); return next; });

  // Refresh the board and the buses every 20 s while the screen is open and the app is in front.
  const refresh = useCallback(async () => {
    if (!active.current) return;
    setNow(Date.now());
    if (stopId) {
      api.liveArrivals(stopId).then((r) => { setBoard(r); setError(''); })
        .catch((e) => setError(e.offline ? t('No connection. Check your signal and try again.') : t('Live bus times are unavailable right now. Try again in a minute.')));
    }
    if (here) api.liveBuses().then(setBuses).catch(() => {});
  }, [stopId, here]);
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    const sub = AppState.addEventListener('change', (s) => { active.current = s === 'active'; if (active.current) refresh(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, [refresh]);

  const chosen = board?.stop || nearby.find((s) => s.id === stopId) || stops?.find((s) => s.id === stopId);
  const walk = here && chosen ? walkMinutes(distanceM(here, chosen)) : null;
  const near = useMemo(() => nearbyBuses(buses?.buses, here), [buses, here]);
  const found = searchStops(stops, query);
  const pick = (id) => { setStopId(id); setBoard(null); setQuery(''); };

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: space.xl * 2 }} keyboardShouldPersistTaps="handled">
        <BackBar onBack={onClose} />
        <Text style={type.title} accessibilityRole="header" maxFontSizeMultiplier={1.6}>{t('Buses near me')}</Text>
        <Text style={[type.small, { marginBottom: space.md }]}>{t('Live times, delays and how far each bus is. Your location stays on your phone.')}</Text>

        {error ? <Text style={[styles.card, styles.warnText]} accessibilityLiveRegion="polite">{error}</Text> : null}

        {perm === 'ask' && (
          <View style={styles.card}>
            <Text style={[type.body, { marginBottom: space.sm }]}>{t('Use your location to find the closest stops?')}</Text>
            <BigButton label={t('Use my location')} onPress={askLocation} />
          </View>
        )}
        {perm === 'denied' && (
          <View style={styles.card}>
            <Text style={type.body}>{t('Location is off, so search for your stop instead.')}</Text>
            <Tap onPress={() => Linking.openSettings()} accessibilityRole="button" style={styles.link}>
              <Text style={styles.linkText}>{t('Turn on location in Settings')} ›</Text>
            </Tap>
          </View>
        )}
        {perm === 'granted' && !here && !error && (
          <View style={[styles.card, styles.row]}><ActivityIndicator color={colors.accent} /><Text style={[type.body, { marginLeft: space.sm }]}>{t('Finding stops near you…')}</Text></View>
        )}

        {/* Stops: the nearest ones, or any stop by name. */}
        <TextInput value={query} onChangeText={setQuery} placeholder={t('Search for a stop')} placeholderTextColor={colors.muted}
          style={styles.search} accessibilityLabel={t('Search for a stop')} autoCorrect={false} returnKeyType="search" />
        {!query && mine.length > 0 && <Text style={[type.body, styles.group]} accessibilityRole="header">{t('Your stops')}</Text>}
        {(query ? found : [...mine, ...nearby.filter((s) => !saved.includes(s.id))]).map((s, i) => (
          <View key={s.id}>
          {!query && i === mine.length && mine.length > 0 && <Text style={[type.body, styles.group]} accessibilityRole="header">{t('Close to you')}</Text>}
          <View style={styles.stopRow}>
          <Tap onPress={() => pick(s.id)} accessibilityRole="button" accessibilityState={{ selected: s.id === stopId }}
            style={[styles.stop, { flex: 1 }, s.id === stopId && styles.stopOn]}>
            <Text style={[type.body, { fontWeight: '700' }]} numberOfLines={2}>{s.name}</Text>
            <Text style={type.small}>
              {here ? `${formatDistance(distanceM(here, s))} · ${t('{n} min walk', { n: walkMinutes(distanceM(here, s)) })} · ` : ''}
              {t('Routes {list}', { list: (s.routes || []).join(', ') })}
            </Text>
          </Tap>
          <Tap onPress={() => star(s.id)} accessibilityRole="button" style={styles.star}
            accessibilityState={{ selected: saved.includes(s.id) }}
            accessibilityLabel={`${saved.includes(s.id) ? t('Remove from your stops') : t('Save this stop')}: ${s.name}`}>
            <Text style={{ fontSize: 26, color: saved.includes(s.id) ? colors.warn : colors.muted }}>{saved.includes(s.id) ? '★' : '☆'}</Text>
          </Tap>
          </View>
          </View>
        ))}
        {query && query.trim().length >= 2 && !found.length ? <Text style={type.small}>{t('No stop by that name.')}</Text> : null}

        {/* The board for the chosen stop. */}
        {chosen && (
          <View style={{ marginTop: space.lg }}>
            <Text style={[type.body, { fontWeight: '800' }]} accessibilityRole="header">{t('Next buses at {stop}', { stop: chosen.name })}</Text>
            {board && !board.liveAvailable && <Text style={[type.small, { color: colors.warn }]}>{t('Timetable only: live times are not available right now.')}</Text>}
            {board?.alerts?.map((a) => (
              <View key={a.id} style={[styles.card, styles.alert]} accessibilityRole="alert">
                <Text style={[type.body, { fontWeight: '700', color: colors.warn }]}>{a.here ? t('This stop is affected') : t('Service alert')}</Text>
                <Text style={type.small}>{a.text}</Text>
              </View>
            ))}
            {!board ? <ActivityIndicator color={colors.accent} style={{ marginTop: space.md }} /> : !board.arrivals.length ? (
              <Text style={[type.small, { marginTop: space.sm }]}>{t('No buses at this stop in the next 90 minutes.')}</Text>
            ) : board.arrivals.map((a) => {
              const d = delayPhrase(a.delaySec);
              const u = untilPhrase(a.expectedAt, now);
              const tight = walk != null && !canMakeIt(a.expectedAt, now, walk);
              const busFar = a.bus ? formatDistance(distanceM(a.bus, chosen)) : null;
              return (
                <View key={a.tripId + a.scheduledAt} style={[styles.arrival, a.cancelled && { opacity: 0.55 }]}
                  accessible accessibilityLabel={[routeName(a.route), a.headsign, a.cancelled ? t('Cancelled') : untilText(u), delayText(d), busFar ? t('Bus is {d} from the stop', { d: busFar }) : ''].filter(Boolean).join(', ')}>
                  <View style={styles.badge}><Text style={styles.badgeText}>{a.route?.short || '?'}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={type.body} numberOfLines={2}>{a.headsign || routeName(a.route)}</Text>
                    <Text style={[type.small, { color: delayColor(d) }]}>
                      {a.cancelled ? t('Cancelled') : a.live ? (delayText(d) || t('Live')) : t('Scheduled')}
                      {busFar ? ` · ${t('Bus is {d} from the stop', { d: busFar })}` : ''}
                    </Text>
                    {tight && !a.cancelled ? <Text style={[type.small, { color: colors.warn }]}>{t('Leave now: it is a {n} min walk', { n: walk })}</Text> : null}
                  </View>
                  <Text style={[styles.when, a.cancelled && { textDecorationLine: 'line-through' }]}>{untilText(u)}</Text>
                </View>
              );
            })}
          </View>
        )}

        {/* Buses moving near the rider, with how late each is running when the feed says. */}
        {here && near.length > 0 && (
          <View style={{ marginTop: space.lg }}>
            <Text style={[type.body, { fontWeight: '800' }]} accessibilityRole="header">{t('Buses around you')}</Text>
            {near.map((b) => {
              const d = delayPhrase(b.delaySec);
              return (
                <View key={b.id} style={styles.arrival} accessible>
                  <View style={styles.badge}><Text style={styles.badgeText}>{b.route?.short || '•'}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={type.body} numberOfLines={1}>{b.headsign || routeName(b.route)}</Text>
                    <Text style={[type.small, { color: delayColor(d) }]}>{[t('{d} away', { d: formatDistance(b.distanceM) }), delayText(d)].filter(Boolean).join(' · ')}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        <Text style={[type.small, { marginTop: space.xl }]}>{attribution}</Text>
        <Text style={type.small}>{t('NorthRoute is not run by the City of Greater Sudbury or GOVA. Check GOVA for official times.')}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  card: { backgroundColor: colors.card, borderRadius: 14, padding: space.md, marginBottom: space.md },
  alert: { marginTop: space.sm, marginBottom: 0, borderLeftWidth: 4, borderLeftColor: colors.warn },
  warnText: { color: colors.warn, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center' },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { color: colors.accent, fontWeight: '700', fontSize: 16 },
  search: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: '#2A3A5C', color: colors.text, paddingHorizontal: space.md, fontSize: 17, marginBottom: space.sm },
  stop: { backgroundColor: colors.card, borderRadius: 12, padding: space.md, marginBottom: space.sm, borderWidth: 2, borderColor: 'transparent', minHeight: 44 },
  stopRow: { flexDirection: 'row', alignItems: 'center' },
  star: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  group: { fontWeight: '800', marginTop: space.sm, marginBottom: space.sm },
  stopOn: { borderColor: colors.accent },
  arrival: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#2A3A5C' },
  badge: { minWidth: 44, height: 44, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  badgeText: { color: '#0B1220', fontWeight: '800', fontSize: 17 },
  when: { color: colors.text, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'], minWidth: 64, textAlign: 'right' },
});

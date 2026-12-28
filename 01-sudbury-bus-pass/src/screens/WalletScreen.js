import { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, RefreshControl, ScrollView, Platform } from 'react-native';
import { Alert } from '../lib/alert';
import Tap from '../components/Tap';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import BigButton from '../components/BigButton';
import { api } from '../services/api';
import { firstName } from '../lib/greeting';
import { savePasses, getSavedPasses, clearSession, clearSavedPasses, saveActiveCode, getActiveCode } from '../services/session';
import { syncReminders } from '../services/notify';
import { restoreCode, codeFromPasses } from '../lib/activeCode';
import OfflineTicket from '../components/OfflineTicket';
import { useBrightScreen } from '../lib/useBrightScreen';
import { colors, space, type } from '../theme';
import { t, fare, day, when } from '../lib/i18n';

const QR_LIFETIME_S = 5 * 60;

// The pass IS the home screen. Activate → QR with a live countdown.
// Offline passes older than this need a connection again, so a long-stale list can't be used.
const OFFLINE_MAX_AGE_MS = 3 * 24 * 3600 * 1000;

export default function WalletScreen({ session, initialPasses, onBuy, onWhy, onAccount, onLive, onSignedOut, justPaid = false }) {
  // Passes downloaded during the loading screen show at once; load() below refreshes them.
  const [passes, setPasses] = useState(Array.isArray(initialPasses) ? initialPasses : []);
  const [active, setActive] = useState(null); // { qr, expiresAt }
  const [now, setNow] = useState(Date.now());
  const [loading, setLoading] = useState(false);
  const [notices, setNotices] = useState([]);
  const [offline, setOffline] = useState(null); // { savedAt } when showing saved passes
  const [showing, setShowing] = useState(null); // pass shown as an offline ticket

  const load = useCallback(async () => {
    setLoading(true);
    api.notices().then(setNotices).catch(() => {}); // detours and fare news from the agency
    try {
      const list = await api.passes(session.token);
      setPasses(list);
      // The code from this screen wins; the server's copy fills in if this phone lost it.
      setActive((a) => restoreCode(a, Date.now()) || codeFromPasses(list, Date.now()));
      setOffline(null);
      savePasses(list).catch(() => {});
      syncReminders(list); // pass-ending reminders, if the rider turned them on
    } catch (e) {
      // Signed in on another phone (restore) or the account was deleted: sign out cleanly.
      if (e.status === 401) {
        await clearSavedPasses().catch(() => {});
        await clearSession().catch(() => {});
        Alert.alert(t('Signed out'), t('Your account was opened on another phone, so this one was signed out. Use your email and recovery code to move it back.'));
        onSignedOut?.();
        return;
      }
      // No signal at the stop: open with the passes saved last time instead of an error.
      const saved = await getSavedPasses();
      const age = saved ? Date.now() - saved.savedAt : 0;
      if (saved && age < -5 * 60 * 1000) {
        // The phone's clock is earlier than when the passes were saved: someone moved it back.
        Alert.alert(t("Your phone's clock looks wrong"), t('Set the date and time to automatic, then try again.'));
      } else if (saved && age > OFFLINE_MAX_AGE_MS) {
        Alert.alert(t('Could not load passes'), t('Your saved passes are more than 3 days old. Connect once to refresh them.'));
      } else if (saved) {
        setPasses(saved.passes);
        setOffline({ savedAt: saved.savedAt });
      } else {
        Alert.alert(t('Could not load passes'), t(e.message));
      }
    } finally {
      setLoading(false);
    }
  }, [session.token, onSignedOut]);

  useEffect(() => { load(); }, [load]);
  // Back from Stripe's web checkout: Stripe confirms the payment to the server within seconds,
  // so look again a couple of times for the new pass.
  useEffect(() => {
    if (!justPaid) return undefined;
    const timers = [3000, 8000, 20000].map((ms) => setTimeout(load, ms));
    return () => timers.forEach(clearTimeout);
  }, [justPaid, load]);
  // Back from another screen, or the app was closed: bring the running code back, even offline.
  useEffect(() => {
    getActiveCode().then((saved) => setActive((a) => a || restoreCode(saved, Date.now())));
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const secondsLeft = active ? Math.max(0, Math.round((active.expiresAt - now) / 1000)) : 0;
  useBrightScreen((active && secondsLeft > 0) || !!showing);
  const usable = passes.filter((p) => p.ridesLeft > 0 || p.validUntil > Date.now());

  const activate = (pass) =>
    Alert.alert(t('Is your bus here?'), t('Your code lasts 5 minutes once activated.'), [
      { text: t('Not yet'), style: 'cancel' },
      {
        text: t('Activate'),
        onPress: async () => {
          try {
            const { qr, expiresInSeconds = QR_LIFETIME_S } = await api.activate(session.token, pass.id);
            const code = { qr, expiresAt: Date.now() + expiresInSeconds * 1000 };
            setActive(code);
            saveActiveCode(code);
          } catch (e) {
            Alert.alert(t('Could not activate'), t(e.message));
          }
          load();
        },
      },
    ]);

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
        <Text style={type.title} accessibilityRole="header" numberOfLines={1} ellipsizeMode="tail" maxFontSizeMultiplier={1.6}>
          {firstName(session.name) ? t('Hi {name}', { name: firstName(session.name) }) : t('Hi there')}
        </Text>
        <Text style={[type.small, { marginBottom: space.md }]} numberOfLines={1} ellipsizeMode="tail">{t('{fare} fare', { fare: fare(session.fareType) })} · {t('My pass')}</Text>
        {Platform.OS === 'web' && ( /* browsers have no pull-to-refresh */
          <Tap onPress={load} disabled={loading} accessibilityRole="button" style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: -space.sm, marginBottom: space.sm }}>
            <Text style={[type.small, { textDecorationLine: 'underline' }]}>{loading ? t('Refreshing…') : t('Refresh')}</Text>
          </Tap>
        )}

        {notices.map((n) => (
          <View key={n.id} style={[styles.notice, n.level !== 'info' && styles.noticeWarn]} accessibilityRole="alert">
            <Text style={[type.body, { fontWeight: '700' }]}>{n.title}</Text>
            <Text style={type.small}>{n.body}</Text>
          </View>
        ))}

        {offline && (
          <View style={[styles.notice, styles.noticeWarn]} accessibilityRole="alert">
            <Text style={[type.body, { fontWeight: '700' }]}>{t('No connection')}</Text>
            <Text style={type.small}>
              {t('Showing your passes saved {when}. Day and monthly passes still work. Ride cards need a connection to use a ride.', { when: when(offline.savedAt) })}
            </Text>
          </View>
        )}

        {showing ? (
          <View>
            <OfflineTicket pass={showing} riderName={session.name} />
            <View style={{ height: space.md }} />
            <BigButton label={t('Done')} variant="secondary" onPress={() => setShowing(null)} />
          </View>
        ) : active && secondsLeft > 0 ? (
          <View style={styles.qrCard} accessibilityLabel={t('Pass active, {seconds} seconds left', { seconds: secondsLeft })}>
            <QRCode value={active.qr} size={240} backgroundColor="white" />
            <Text style={[type.body, { color: colors.bg, marginTop: space.md, fontWeight: '700' }]}>
              {t('Scan within {time}', { time: `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}` })}
            </Text>
            <Text style={{ color: colors.danger, fontSize: 12 }}>{t('DEMO — not valid on GOVA buses')}</Text>
          </View>
        ) : usable.length === 0 ? (
          <Text style={[type.body, { marginVertical: space.lg }]}>{t('No passes yet. Buy one below.')}</Text>
        ) : (
          usable.map((p) => (
            <View key={p.id} style={styles.passCard}>
              <Text style={type.body} numberOfLines={2}>{t(p.name)}</Text>
              <Text style={type.small}>
                {p.ridesLeft != null ? t('{n} rides left', { n: p.ridesLeft }) : t('Valid until {date}', { date: day(p.validUntil) })}
              </Text>
              <View style={{ height: space.sm }} />
              {offline ? (
                p.ridesLeft == null ? (
                  <BigButton label={t('Show pass')} onPress={() => setShowing(p)} />
                ) : (
                  <Text style={[type.small, { color: colors.warn }]}>{t('Needs a connection to use a ride. Pull down to try again.')}</Text>
                )
              ) : (
                <BigButton label={t('Activate when bus arrives')} onPress={() => activate(p)} />
              )}
            </View>
          ))
        )}
        {onLive && (
          <Tap onPress={onLive} accessibilityRole="button" style={styles.live}>
            <Text style={{ color: colors.text, fontSize: 17, fontWeight: '800' }}>{t('Buses near me')}</Text>
            <Text style={type.small}>{t('Live times, delays and how far each bus is')} ›</Text>
          </Tap>
        )}
        {onWhy && (
          <Tap onPress={onWhy} accessibilityRole="button" style={{ paddingVertical: space.md }}>
            <Text style={[type.small, { color: colors.accent, textDecorationLine: 'underline' }]}>
              {t('Why NorthRoute · plans · FAQ')}
            </Text>
          </Tap>
        )}
        {onAccount && (
          <Tap onPress={onAccount} accessibilityRole="button" style={{ paddingVertical: space.md }}>
            <Text style={[type.small, { color: colors.accent, textDecorationLine: 'underline' }]}>
              {t('Account · help · sign out · delete account')}
            </Text>
          </Tap>
        )}
      </ScrollView>
      <BigButton label={t('Buy a pass')} variant="secondary" onPress={onBuy} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  live: { backgroundColor: colors.card, borderRadius: 14, padding: space.md, marginTop: space.lg, borderWidth: 1, borderColor: colors.accent, minHeight: 44 },
  root: { flex: 1, backgroundColor: colors.bg, padding: space.lg },
  qrCard: { backgroundColor: 'white', borderRadius: 20, padding: space.lg, alignItems: 'center' },
  passCard: { backgroundColor: colors.card, borderRadius: 16, padding: space.md, marginBottom: space.md },
  notice: { backgroundColor: colors.card, borderRadius: 12, padding: space.md, marginBottom: space.md, borderLeftWidth: 0, borderWidth: 2, borderColor: colors.accent },
  noticeWarn: { borderColor: colors.danger },
});

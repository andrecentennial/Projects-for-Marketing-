import { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, Alert, RefreshControl, ScrollView } from 'react-native';
import Tap from '../components/Tap';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import BigButton from '../components/BigButton';
import { api } from '../services/api';
import { savePasses, getSavedPasses } from '../services/session';
import OfflineTicket from '../components/OfflineTicket';
import { useBrightScreen } from '../lib/useBrightScreen';
import { colors, space, type } from '../theme';
import { t, fare, day, when } from '../lib/i18n';

const QR_LIFETIME_S = 5 * 60;

// The pass IS the home screen. Activate → QR with a live countdown.
export default function WalletScreen({ session, onBuy, onWhy, onAccount }) {
  const [passes, setPasses] = useState([]);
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
      setOffline(null);
      savePasses(list).catch(() => {});
    } catch (e) {
      // No signal at the stop: open with the passes saved last time instead of an error.
      const saved = await getSavedPasses().catch(() => null);
      if (saved) {
        setPasses(saved.passes);
        setOffline({ savedAt: saved.savedAt });
      } else {
        Alert.alert(t('Could not load passes'), t(e.message));
      }
    } finally {
      setLoading(false);
    }
  }, [session.token]);

  useEffect(() => { load(); }, [load]);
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
            setActive({ qr, expiresAt: Date.now() + expiresInSeconds * 1000 });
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
        <Text style={type.small}>{session.name} · {t('{fare} fare', { fare: fare(session.fareType) })}</Text>
        <Text style={[type.title, { marginBottom: space.md }]}>{t('My pass')}</Text>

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
              <Text style={type.body}>{t(p.name)}</Text>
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
        {onWhy && (
          <Tap onPress={onWhy} accessibilityRole="button" style={{ paddingVertical: space.md }}>
            <Text style={[type.small, { color: colors.accent, textDecorationLine: 'underline' }]}>
              {t('Why RideEasy · plans · FAQ')}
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
  root: { flex: 1, backgroundColor: colors.bg, padding: space.lg },
  qrCard: { backgroundColor: 'white', borderRadius: 20, padding: space.lg, alignItems: 'center' },
  passCard: { backgroundColor: colors.card, borderRadius: 16, padding: space.md, marginBottom: space.md },
  notice: { backgroundColor: colors.card, borderRadius: 12, padding: space.md, marginBottom: space.md, borderLeftWidth: 0, borderWidth: 2, borderColor: colors.accent },
  noticeWarn: { borderColor: colors.danger },
});

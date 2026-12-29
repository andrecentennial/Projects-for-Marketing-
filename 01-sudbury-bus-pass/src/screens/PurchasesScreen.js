import { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Tap from '../components/Tap';
import BackBar from '../components/BackBar';
import { colors, space, type } from '../theme';
import { t, getLanguage } from '../lib/i18n';
import { api } from '../services/api';
import { shareText } from '../lib/shareText';

const dollars = (cents) => (cents == null ? '—' : `$${(cents / 100).toFixed(2)}`);
const day = (iso) => {
  try { return new Date(iso).toLocaleDateString(getLanguage(), { year: 'numeric', month: 'long', day: 'numeric' }); }
  catch { return String(iso).slice(0, 10); }
};

// Every pass bought, newest first, with what it cost: passes that ran out leave the wallet
// but stay here. Each one can be shared as a receipt (for an employer or school claim).
export default function PurchasesScreen({ session, onBack }) {
  const [list, setList] = useState(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try { setList(await api.purchases(session.token)); }
    catch { setFailed(true); }
  }, [session.token]);
  useEffect(() => { load(); }, [load]);

  const receipt = (p) => shareText({
    title: t('NorthRoute receipt'),
    filename: `northroute-receipt-${String(p.boughtAt).slice(0, 10)}.txt`,
    message: [
      t('NorthRoute receipt'),
      `${t('Pass')}: ${p.name}`,
      `${t('Date')}: ${day(p.boughtAt)}`,
      `${t('Amount')}: ${dollars(p.priceCents)} CAD`,
      p.paid ? `${t('Reference')}: ${p.receiptRef}` : t('Demo: no payment taken.'),
      `${t('Rider')}: ${session.name || ''}`,
    ].join('\n'),
  }).catch(() => {});

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={{ paddingBottom: space.xl }}>
        <BackBar onBack={onBack} label={t('Account')} />
        <Text style={type.title} accessibilityRole="header">{t('Purchase history')}</Text>
        <Text style={[type.small, { marginBottom: space.md }]}>{t('Card payments also get an emailed receipt from Stripe.')}</Text>
        {list === null && !failed && <ActivityIndicator color={colors.accent} accessibilityLabel={t('Loading')} style={{ marginTop: space.lg }} />}
        {failed && (
          <View style={styles.card}>
            <Text style={type.body}>{t('Could not load your purchases.')}</Text>
            <Tap onPress={load} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ color: colors.accent, fontWeight: '700' }}>{t('Try again')}</Text>
            </Tap>
          </View>
        )}
        {list && list.length === 0 && (
          <View style={styles.card}><Text style={type.body}>{t('No purchases yet. Passes you buy will show here.')}</Text></View>
        )}
        {list && list.map((p) => (
          <View key={p.id} style={styles.card} accessible accessibilityLabel={`${p.name}, ${dollars(p.priceCents)}, ${day(p.boughtAt)}`}>
            <View style={styles.line}>
              <Text style={[type.body, { flex: 1, fontWeight: '700' }]}>{p.name}</Text>
              <Text style={[type.body, { fontVariant: ['tabular-nums'] }]}>{dollars(p.priceCents)}</Text>
            </View>
            <Text style={type.small}>{day(p.boughtAt)}{p.paid ? '' : ` · ${t('Demo: no payment taken.')}`}</Text>
            <Tap onPress={() => receipt(p)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
              <Text style={{ color: colors.accent, fontWeight: '700' }}>{t('Share receipt')}</Text>
            </Tap>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: space.lg },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: space.md, marginBottom: space.sm },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
});

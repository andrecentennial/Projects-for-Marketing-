import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import Tap from '../components/Tap';
import { SafeAreaView } from 'react-native-safe-area-context';
import BigButton from '../components/BigButton';
import { api, PRODUCTS } from '../services/api';
import { buyPass } from '../services/payments';
import { colors, space, type } from '../theme';
import { t, fare, money } from '../lib/i18n';


export default function BuyPassScreen({ session, onClose }) {
  const [products, setProducts] = useState(PRODUCTS);
  const [demo, setDemo] = useState(false);
  const [selected, setSelected] = useState(PRODUCTS[0].id);
  const [busy, setBusy] = useState(false);
  const product = products.find((p) => p.id === selected) || products[0];

  useEffect(() => {
    api.products()
      .then((r) => {
        if (r.products?.length) {
          setProducts(r.products);
          setSelected((cur) => (r.products.some((p) => p.id === cur) ? cur : r.products[0].id));
        }
        setDemo(!!r.demo);
      })
      .catch(() => {}); // offline: keep the built-in list
  }, []);

  const pay = async () => {
    setBusy(true);
    try {
      const result = await buyPass(session.token, selected);
      if (result.paid) {
        Alert.alert(t('Done ✅'), t('{pass} added to your wallet.', { pass: t(product.name) }) + (result.demo ? ` ${t('(Demo: no payment taken.)')}` : ''));
        onClose();
      }
    } catch (e) {
      Alert.alert(t('Payment failed'), t(e.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <Text style={type.title}>{t('Buy a pass')}</Text>
      <Text style={[type.small, { marginBottom: space.lg }]}>{t('{fare} fare', { fare: fare(session.fareType) })} · {t('prices are examples')}{demo ? ` · ${t('demo mode, no payment')}` : ''}</Text>

      {products.map((p) => (
        <Tap key={p.id} onPress={() => setSelected(p.id)}
          accessibilityRole="radio" accessibilityState={{ selected: selected === p.id }}
          style={[styles.option, selected === p.id && styles.optionOn]}>
          <Text style={type.body}>{t(p.name)}</Text>
          <Text style={[type.body, { fontWeight: '700' }]}>{money(p.priceCents)}</Text>
        </Tap>
      ))}

      <View style={{ flex: 1 }} />
      <Text style={[type.small, { textAlign: 'center', marginBottom: space.sm }]}>
        {t('Apple Pay, Google Pay or your saved card')}
      </Text>
      <BigButton label={busy ? t('Processing…') : t('Pay {amount}', { amount: money(product.priceCents) })} onPress={pay} disabled={busy} />
      <View style={{ height: space.sm }} />
      <BigButton label={t('Cancel')} variant="secondary" onPress={onClose} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: space.lg },
  option: {
    flexDirection: 'row', justifyContent: 'space-between', backgroundColor: colors.card,
    padding: space.md, borderRadius: 14, marginBottom: space.sm, borderWidth: 2, borderColor: 'transparent',
  },
  optionOn: { borderColor: colors.accent },
});

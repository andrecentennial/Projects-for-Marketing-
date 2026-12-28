import { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { Alert } from '../lib/alert';
import Tap from '../components/Tap';
import { SafeAreaView } from 'react-native-safe-area-context';
import BackBar from '../components/BackBar';
import BigButton from '../components/BigButton';
import { api, PRODUCTS } from '../services/api';
import { buyPass } from '../services/payments';
import { colors, space, type } from '../theme';
import { t, fare, money } from '../lib/i18n';
import FareAdvisor from '../components/FareAdvisor';


// One key per purchase attempt: the same product bought again after a failure or a double tap
// reuses it, so the server and Stripe treat it as the same purchase. A new key only after success.
const newKey = () => `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export default function BuyPassScreen({ session, onClose }) {
  const [products, setProducts] = useState(PRODUCTS);
  const [demo, setDemo] = useState(false);
  const [selected, setSelected] = useState(PRODUCTS[0].id);
  const [busy, setBusy] = useState(false);
  const paying = useRef(false); // blocks a second tap before the screen has redrawn
  const keys = useRef({}); // productId -> purchase key for this attempt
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
    if (paying.current) return;
    paying.current = true;
    setBusy(true);
    keys.current[selected] = keys.current[selected] || newKey();
    try {
      const result = await buyPass(session.token, selected, keys.current[selected]);
      if (result.paid) {
        delete keys.current[selected];
        Alert.alert(t('Done ✅'), t('{pass} added to your wallet.', { pass: t(product.name) }) + (result.demo ? ` ${t('(Demo: no payment taken.)')}` : ''));
        onClose();
      }
    } catch (e) {
      Alert.alert(t('Payment failed'), e.offline ? t('No connection. You have not been charged twice: try again when you have signal.') : t(e.message));
    } finally {
      paying.current = false;
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
      <BackBar onBack={onClose} />
      <Text style={type.title}>{t('Buy a pass')}</Text>
      <Text style={[type.small, { marginBottom: space.lg }]}>{t('{fare} fare', { fare: fare(session.fareType) })} · {t('prices are examples')}{demo ? ` · ${t('demo mode, no payment')}` : ''}</Text>

      <FareAdvisor products={products} onChoose={setSelected} />

      {products.map((p) => (
        <Tap key={p.id} onPress={() => setSelected(p.id)}
          accessibilityRole="radio" accessibilityState={{ selected: selected === p.id }}
          style={[styles.option, selected === p.id && styles.optionOn]}>
          <Text style={[type.body, { flexShrink: 1 }]}>{t(p.name)}</Text>
          <Text style={[type.body, { fontWeight: '700', marginLeft: space.sm }]}>{money(p.priceCents)}</Text>
        </Tap>
      ))}

      <View style={{ flex: 1 }} />
      <Text style={[type.small, { textAlign: 'center', marginBottom: space.sm }]}>
        {t('Apple Pay, Google Pay or your saved card')}
      </Text>
      </ScrollView>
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

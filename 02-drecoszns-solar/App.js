import { useMemo, useState } from 'react';
import { ScrollView, View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { REGIONS } from './src/lib/regions.js';
import { estimate } from './src/lib/solar.js';
import WhyThisMatters from './src/components/WhyThisMatters';

const C = { bg: '#FFF8E7', sun: '#FFB703', green: '#009B3A', ink: '#1B1B1B', card: '#FFFFFF', muted: '#6B6B6B' };
const fmt = (n, cur) => `${cur} ${Math.round(n).toLocaleString()}`;

export default function App() {
  const [country, setCountry] = useState('JM');
  const [regionId, setRegionId] = useState('JM-Kingston');
  const [monthlyKwh, setMonthlyKwh] = useState('300');
  const [rate, setRate] = useState('');

  const regions = Object.entries(REGIONS).filter(([, r]) => r.country === country);

  const result = useMemo(() => {
    try {
      const overrides = Number(rate) > 0 ? { ratePerKwh: Number(rate) } : {};
      return estimate({ regionId, monthlyKwh: Number(monthlyKwh), overrides });
    } catch {
      return null;
    }
  }, [regionId, monthlyKwh, rate]);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.root}>
        <ScrollView contentContainerStyle={{ padding: 20 }}>
          <Text style={s.brand}>☀️ Drecoszns</Text>
          <Text style={s.muted}>Solar for every season — Jamaica & Canada</Text>

          <View style={s.row}>
            {[['JM', '🇯🇲 Jamaica'], ['CA', '🇨🇦 Canada']].map(([id, label]) => (
              <Pressable key={id} style={[s.chip, country === id && s.chipOn]}
                onPress={() => { setCountry(id); setRegionId(Object.keys(REGIONS).find((k) => REGIONS[k].country === id)); setRate(''); }}>
                <Text style={[s.chipText, country === id && { color: 'white' }]}>{label}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={s.label}>Where's the home?</Text>
          <View style={s.row}>
            {regions.map(([id, r]) => (
              <Pressable key={id} style={[s.chip, regionId === id && s.chipOn]} onPress={() => setRegionId(id)}>
                <Text style={[s.chipText, regionId === id && { color: 'white' }]}>{r.label.split(',')[0]}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={s.label}>Monthly usage (kWh — it's on your bill)</Text>
          <TextInput style={s.input} keyboardType="numeric" value={monthlyKwh} onChangeText={setMonthlyKwh} />

          <Text style={s.label}>Your rate per kWh ({REGIONS[regionId].currency}) — optional</Text>
          <TextInput style={s.input} keyboardType="decimal-pad" value={rate} onChangeText={setRate}
            placeholder={`default ${REGIONS[regionId].ratePerKwh}`} />

          {result && (
            <View style={s.card}>
              <Text style={s.big}>{result.panels} panels · {result.systemKw} kW</Text>
              <Line k="Covers your bill" v={`${result.billCoveredPercent}%`} />
              <Line k="Yearly production" v={`${result.annualProductionKwh.toLocaleString()} kWh`} />
              <Line k="Yearly savings" v={fmt(result.annualSavings, result.currency)} />
              <Line k="Estimated cost" v={fmt(result.systemCost, result.currency)} />
              <Line k="Pays for itself in" v={`${result.paybackYears} years`} />
              <Line k="CO₂ avoided" v={`${result.co2AvoidedKgPerYear.toLocaleString()} kg/yr`} />
              <Text style={[s.muted, { marginTop: 8 }]}>
                Estimates only. Get a quote from a certified installer before buying.
              </Text>
            </View>
          )}

          <WhyThisMatters
            title="Why solar, why now"
            colors={{ text: C.ink, muted: C.muted, accent: C.green, onAccent: '#FFFFFF', card: C.card }}
          />
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const Line = ({ k, v }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
    <Text style={{ color: C.muted }}>{k}</Text><Text style={{ fontWeight: '700', color: C.ink }}>{v}</Text>
  </View>
);

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  brand: { fontSize: 32, fontWeight: '800', color: C.ink },
  muted: { color: C.muted },
  label: { marginTop: 16, marginBottom: 6, fontWeight: '600', color: C.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 2, borderColor: C.green },
  chipOn: { backgroundColor: C.green },
  chipText: { color: C.green, fontWeight: '600' },
  input: { backgroundColor: C.card, borderRadius: 12, padding: 14, fontSize: 18 },
  card: { backgroundColor: C.card, borderRadius: 16, padding: 18, marginTop: 24, borderTopWidth: 6, borderTopColor: C.sun },
  big: { fontSize: 24, fontWeight: '800', marginBottom: 8, color: C.ink },
});

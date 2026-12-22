import { useMemo, useState } from 'react';
import { ScrollView, View, Text, TextInput, StyleSheet, Linking } from 'react-native';
import Tap from './src/components/Tap';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { REGIONS } from './src/lib/regions.js';
import { estimate, checkInput, batteryFor, SHADE, FACING } from './src/lib/solar.js';
import WhyThisMatters from './src/components/WhyThisMatters';
import { SpringPressable, TickerText, Appear } from './src/components/Motion';
import { startMonitoring, withMonitoring } from './src/lib/monitoring';

// Jamaican black, green and gold, in deep tones: emerald, warm gold and charcoal on ivory.
const C = { bg: '#FAF6EE', sun: '#E2A52B', green: '#12704A', deep: '#0B3B2E', ink: '#13201A', card: '#FFFFFF', muted: '#555C56', line: '#E7DFCC', onDeep: '#D5E6DC' };
const SITE = 'https://andrecentennial.github.io/Projects-for-Marketing-/02-drecoszns-solar/website/';
const fmt = (n, cur) => `${cur} ${Math.round(n).toLocaleString()}`;

startMonitoring();

function App() {
  const [country, setCountry] = useState('JM');
  const [regionId, setRegionId] = useState('JM-Kingston');
  const [monthlyKwh, setMonthlyKwh] = useState('300');
  const [rate, setRate] = useState('');
  const [essentialKw, setEssentialKw] = useState(0.5);
  const [hours, setHours] = useState(12);
  const [shade, setShade] = useState('none');
  const [facing, setFacing] = useState('south');
  const [showHow, setShowHow] = useState(false);

  const regions = Object.entries(REGIONS).filter(([, r]) => r.country === country);

  const check = useMemo(() => checkInput({ regionId, monthlyKwh, rate }), [regionId, monthlyKwh, rate]);
  const result = useMemo(() => {
    if (check.errors.length) return null;
    try {
      const overrides = Number(rate) > 0 ? { ratePerKwh: Number(rate) } : {};
      return estimate({ regionId, monthlyKwh: Number(monthlyKwh), overrides, backup: { essentialKw, hours }, shade, facing });
    } catch {
      return null;
    }
  }, [regionId, monthlyKwh, rate, essentialKw, hours, shade, facing, check]);
  const battery = result?.battery ?? batteryFor({ essentialKw, hours });

  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.root}>
        <ScrollView contentContainerStyle={s.content} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
          <View style={s.stripe} accessible={false}>
            <View style={{ flex: 1, backgroundColor: C.ink }} /><View style={{ flex: 1, backgroundColor: C.green }} /><View style={{ flex: 1, backgroundColor: C.sun }} />
          </View>
          <Text style={s.brand}><Text style={{ color: C.sun }}>☀</Text> Drecoszns</Text>
          <Text style={s.muted}>Solar for every season — Jamaica & Canada</Text>

          <View style={s.row}>
            {[['JM', '🇯🇲 Jamaica'], ['CA', '🇨🇦 Canada']].map(([id, label]) => (
              <SpringPressable key={id} style={[s.chip, country === id && s.chipOn]}
                onPress={() => { setCountry(id); setRegionId(Object.keys(REGIONS).find((k) => REGIONS[k].country === id)); setRate(''); }}>
                <Text style={[s.chipText, country === id && { color: 'white' }]}>{label}</Text>
              </SpringPressable>
            ))}
          </View>

          <Text style={s.label}>Where's the home?</Text>
          <View style={s.row}>
            {regions.map(([id, r]) => (
              <SpringPressable key={id} style={[s.chip, regionId === id && s.chipOn]} onPress={() => setRegionId(id)}>
                <Text style={[s.chipText, regionId === id && { color: 'white' }]}>{r.label.split(',')[0]}</Text>
              </SpringPressable>
            ))}
          </View>

          <Text style={s.label}>Monthly usage (kWh — it's on your bill)</Text>
          <TextInput style={s.input} keyboardType="numeric" value={monthlyKwh} onChangeText={setMonthlyKwh} />

          <Text style={s.label}>Your rate per kWh ({REGIONS[regionId].currency}) — optional</Text>
          <TextInput style={s.input} keyboardType="decimal-pad" value={rate} onChangeText={setRate}
            placeholder={`default ${REGIONS[regionId].ratePerKwh}`} />

          <Text style={s.label}>Shade on the roof</Text>
          <View style={s.row}>
            {[['none', 'No shade'], ['some', 'Some'], ['heavy', 'Heavy']].map(([id, label]) => (
              <SpringPressable key={id} style={[s.chip, shade === id && s.chipOn]} onPress={() => setShade(id)}
                accessibilityRole="button" accessibilityState={{ selected: shade === id }} accessibilityHint={SHADE[id].label}>
                <Text style={[s.chipText, shade === id && { color: 'white' }]}>{label}</Text>
              </SpringPressable>
            ))}
          </View>
          <Text style={s.label}>Roof faces</Text>
          <View style={s.row}>
            {Object.entries(FACING).map(([id, f]) => (
              <SpringPressable key={id} style={[s.chip, facing === id && s.chipOn]} onPress={() => setFacing(id)}
                accessibilityRole="button" accessibilityState={{ selected: facing === id }}>
                <Text style={[s.chipText, facing === id && { color: 'white' }]}>{f.label}</Text>
              </SpringPressable>
            ))}
          </View>

          {check.errors.map((m) => <Text key={m} style={s.error} accessibilityRole="alert">{m}</Text>)}
          {check.warnings.map((m) => <Text key={m} style={s.warn} accessibilityLiveRegion="polite">⚠️ {m}</Text>)}

          {result && (
            <Appear><View style={[s.card, s.deepCard]}>
              <TickerText style={[s.big, { color: C.sun }]}>{`${result.panels} panels · ${result.systemKw} kW`}</TickerText>
              <Line dark k="Covers your bill" v={`${result.billCoveredPercent}%`} />
              <Line dark k="Yearly production" v={`${result.annualProductionKwh.toLocaleString()} kWh`} />
              <Line dark k="Yearly savings" v={fmt(result.annualSavings, result.currency)} />
              <Line dark k="Estimated cost" v={fmt(result.systemCost, result.currency)} />
              <Line dark k="Pays for itself in" v={`${result.paybackYears} years`} />
              <Line dark k="CO₂ avoided" v={`${result.co2AvoidedKgPerYear.toLocaleString()} kg/yr`} />
              <Line dark k="Average power per day" v={`${result.dailyProductionKwh} kWh`} />
              <Line dark k="Roof space needed" v={`about ${result.roofAreaSqFt} sq ft (${result.roofAreaM2} m²)`} />
              <Line dark k="Panel tilt" v={`${result.tiltDegrees}°, roof facing ${FACING[result.facing].label.toLowerCase()}`} />
              <Line dark k="Inverter size" v={`${result.inverterKw} kW`} />
              <Text style={{ color: '#FFFFFF', fontWeight: '700', marginTop: 12 }}>
                Realistic range: {fmt(result.range.savingsLow, result.currency)} to {fmt(result.range.savingsHigh, result.currency)} a year,
                paying back in {result.range.paybackLow} to {result.range.paybackHigh} years, depending on the weather and your quotes.
              </Text>
              <SpringPressable style={{ minHeight: 44, justifyContent: 'center' }} onPress={() => setShowHow((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: showHow }}>
                <Text style={{ color: C.sun, fontWeight: '700', marginTop: 12 }}>{showHow ? '▾' : '▸'} How we worked this out</Text>
              </SpringPressable>
              {showHow && [
                `${result.assumptions.peakSunHours} peak sun hours a day, the yearly average for ${result.region}`,
                `${Math.round(result.assumptions.performanceRatio * 100)}% reaches your outlets after heat, wiring and inverter losses`,
                result.siteFactor < 1 ? `${Math.round(result.siteFactor * 100)}% after your shade and roof direction` : 'No loss for shade or roof direction',
                `${result.assumptions.panelWatts} W panels make about ${result.annualProductionKwh.toLocaleString()} kWh a year`,
                `Each kWh you use saves ${result.currency} ${result.assumptions.ratePerKwh}; each one sent to the grid earns ${result.currency} ${result.assumptions.exportRatePerKwh}`,
                `Installed cost about ${result.currency} ${result.assumptions.costPerWatt} per watt`,
              ].map((t) => <Text key={t} style={{ color: C.onDeep, marginTop: 4 }}>• {t}</Text>)}
              <Text style={{ color: C.onDeep, marginTop: 8 }}>
                Estimates only. Get a quote from a certified installer before buying.
              </Text>
            </View></Appear>
          )}

          <Text style={s.label}>Battery backup for outages</Text>
          <Text style={s.muted}>What should keep running?</Text>
          <View style={s.row}>
            {[[0.5, 'Fridge, lights, fans, Wi-Fi'], [1, '+ TV and a few outlets'], [2, '+ well pump or one AC']].map(([kw, label]) => (
              <SpringPressable key={kw} style={[s.chip, essentialKw === kw && s.chipOn]} onPress={() => setEssentialKw(kw)}
                accessibilityRole="button" accessibilityState={{ selected: essentialKw === kw }}>
                <Text style={[s.chipText, essentialKw === kw && { color: 'white' }]}>{label}</Text>
              </SpringPressable>
            ))}
          </View>
          <Text style={[s.muted, { marginTop: 10 }]}>For how long?</Text>
          <View style={s.row}>
            {[4, 8, 12, 24].map((h) => (
              <SpringPressable key={h} style={[s.chip, hours === h && s.chipOn]} onPress={() => setHours(h)}
                accessibilityRole="button" accessibilityState={{ selected: hours === h }}>
                <Text style={[s.chipText, hours === h && { color: 'white' }]}>{h} hours</Text>
              </SpringPressable>
            ))}
          </View>
          {battery && (
            <View style={s.card}>
              <TickerText style={s.big}>{`${battery.modules} × ${battery.moduleKwh} kWh battery`}</TickerText>
              <Line k="Energy needed" v={`${battery.neededKwh} kWh`} />
              <Line k="Runs" v={`${battery.essentialKw} kW for ${battery.hours} hours`} />
              <Text style={[s.muted, { marginTop: 8 }]}>
                Sized for lithium (LFP) batteries and not included in the estimated cost above. A battery only powers your home in an outage if the installer
                sets up a backup panel for these circuits.
              </Text>
            </View>
          )}

          <WhyThisMatters
            title="Why solar, why now"
            colors={{ text: C.ink, muted: C.muted, accent: C.green, onAccent: '#FFFFFF', card: C.card }}
          />
          <View style={s.footer}>
            {[['Help and support', 'support.html'], ['Privacy notice', 'privacy.html']].map(([label, page]) => (
              <Tap key={page} onPress={() => Linking.openURL(SITE + page)} accessibilityRole="link" hitSlop={8}>
                <Text style={s.footLink}>{label}</Text>
              </Tap>
            ))}
          </View>
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const Line = ({ k, v, dark }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: dark ? '#FFFFFF1A' : C.line }}>
    <Text style={{ color: dark ? C.onDeep : C.muted, flexShrink: 1 }}>{k}</Text>
    <TickerText style={{ fontWeight: '700', color: dark ? '#FFFFFF' : C.ink, flexShrink: 1, textAlign: 'right' }}>{v}</TickerText>
  </View>
);

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  content: { padding: 20, width: '100%', maxWidth: 680, alignSelf: 'center' },
  footer: { flexDirection: 'row', gap: 24, justifyContent: 'center', paddingVertical: 24 },
  footLink: { color: C.green, fontWeight: '600', textDecorationLine: 'underline', paddingVertical: 8 },
  stripe: { flexDirection: 'row', height: 4, borderRadius: 2, overflow: 'hidden', marginBottom: 16 },
  brand: { fontSize: 32, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  deepCard: { backgroundColor: C.deep, borderTopColor: C.sun },
  muted: { color: C.muted },
  label: { marginTop: 16, marginBottom: 6, fontWeight: '600', color: C.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 10, minHeight: 44, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: C.green, backgroundColor: C.card },
  chipOn: { backgroundColor: C.green },
  chipText: { color: C.green, fontWeight: '600' },
  input: { backgroundColor: C.card, borderRadius: 12, padding: 14, fontSize: 18, borderWidth: 1.5, borderColor: C.line, color: C.ink },
  card: { backgroundColor: C.card, borderRadius: 20, padding: 18, marginTop: 24, borderTopWidth: 4, borderTopColor: C.sun, borderWidth: 1, borderColor: C.line,
    shadowColor: C.deep, shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 10 }, elevation: 3 },
  error: { marginTop: 12, color: '#B00020', fontWeight: '600' },
  warn: { marginTop: 12, color: '#7A4B00' },
  big: { fontSize: 24, fontWeight: '800', marginBottom: 8, color: C.ink },
});

export default withMonitoring(App);

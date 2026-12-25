import { useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ScrollView, View, Text, TextInput, StyleSheet, Linking, Alert } from 'react-native';
import Tap from './src/components/Tap';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { REGIONS } from './src/lib/regions.js';
import { restoreSettings, SETTINGS_KEY } from './src/lib/settings.js';
import { restoreProfile, firstName, PROFILE_KEY } from './src/lib/profile.js';
import LoadingScreen from './src/components/LoadingScreen';
import WelcomeScreen from './src/screens/WelcomeScreen';
import JumpBar, { ResultsPill } from './src/components/JumpBar';
import { estimate, addOnValue, checkInput, readNumber, batteryFor, SHADE, FACING, USAGE, WIND_TURBINES, WIND_SITES } from './src/lib/solar.js';
import { APPLIANCES, MAX_EACH, backupLoad, loadText } from './src/lib/appliances.js';
import { shareReport } from './src/services/report';
import WhyThisMatters from './src/components/WhyThisMatters';
import { SpringPressable, TickerText, Appear } from './src/components/Motion';
import { startMonitoring, withMonitoring } from './src/lib/monitoring';

// Jamaican black, green and gold, in deep tones: emerald, warm gold and charcoal on ivory.
const C = { bg: '#FAF6EE', sun: '#E2A52B', green: '#12704A', deep: '#0B3B2E', ink: '#13201A', card: '#FFFFFF', muted: '#555C56', line: '#E7DFCC', onDeep: '#D5E6DC' };
const TERMS = 'https://andrecentennial.github.io/Projects-for-Marketing-/legal/terms.html';
const SITE = 'https://andrecentennial.github.io/Projects-for-Marketing-/02-drecoszns-solar/website/';
// Plain verdict on an optional add-on, so cost never hides behind a big savings number.
const verdict = (v, what, lifeYears) => {
  if (!v) return null;
  if (v.paybackYears == null) return what === 'battery'
    ? 'Saves no money here (your utility already credits extra solar at the full rate). Worth it only for backup power or independence.'
    : 'Adds no savings here: it replaces panels that would make the same power for less. Worth it only if you want power on calm nights and cloudy days for its own sake.';
  if (v.paybackYears > lifeYears) return `Pays for itself in about ${v.paybackYears} years, longer than a ${what} usually lasts (about ${lifeYears}). Buy it for reliability, not savings.`;
  return `Pays for itself in about ${v.paybackYears} years on its own.`;
};
const fmt = (n, cur) => `${cur} ${Math.round(n).toLocaleString()}`;

startMonitoring();

function App() {
  const [country, setCountry] = useState('JM');
  const [regionId, setRegionId] = useState('JM-Kingston');
  const [monthlyKwh, setMonthlyKwh] = useState('300');
  const [rate, setRate] = useState('');
  const [essentialKw, setEssentialKw] = useState(0.5);
  const [hours, setHours] = useState(12);
  const [appliances, setAppliances] = useState({}); // picked for backup; empty = use the presets
  const [saving, setSaving] = useState(false); // the PDF is being made
  const [shade, setShade] = useState('none');
  const [facing, setFacing] = useState('south');
  const [showHow, setShowHow] = useState(false);
  const [usage, setUsage] = useState('even');
  const [nightBattery, setNightBattery] = useState(false);
  const [wind, setWind] = useState('none');
  const [windSite, setWindSite] = useState('open');

  // Save is lost / back wipes it: bring back what was typed last time, then keep saving.
  const loaded = useRef(false);
  const [settingsReady, setSettingsReady] = useState(false); // saved settings read: loading can end
  useEffect(() => {
    AsyncStorage.getItem(SETTINGS_KEY).then((raw) => {
      const v = restoreSettings(raw);
      setCountry(v.country); setRegionId(v.regionId); setMonthlyKwh(v.monthlyKwh); setRate(v.rate);
      setShade(v.shade); setFacing(v.facing); setUsage(v.usage); setNightBattery(v.nightBattery);
      setWind(v.wind); setWindSite(v.windSite); setEssentialKw(v.essentialKw); setHours(v.hours); setAppliances(v.appliances);
    }).catch(() => {}).finally(() => { loaded.current = true; setSettingsReady(true); });
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    const timer = setTimeout(() => {
      AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify({ country, regionId, monthlyKwh, rate, shade, facing, usage, nightBattery, wind, windSite, essentialKw, hours, appliances })).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [country, regionId, monthlyKwh, rate, shade, facing, usage, nightBattery, wind, windSite, essentialKw, hours, appliances]);

  const regions = Object.entries(REGIONS).filter(([, r]) => r.country === country);

  const check = useMemo(() => checkInput({ regionId, monthlyKwh, rate }), [regionId, monthlyKwh, rate]);
  const load = useMemo(() => backupLoad(appliances), [appliances]);
  const backupKw = load?.averageKw ?? essentialKw;
  const result = useMemo(() => {
    if (check.errors.length) return null;
    try {
      const overrides = readNumber(rate) > 0 ? { ratePerKwh: readNumber(rate) } : {};
      const input = { regionId, monthlyKwh: readNumber(monthlyKwh), overrides, backup: { essentialKw: backupKw, hours }, shade, facing, usage, windSite };
      return { ...estimate({ ...input, nightBattery, wind }), addOns: addOnValue({ ...input, wind }) };
    } catch {
      return null;
    }
  }, [regionId, monthlyKwh, rate, backupKw, hours, shade, facing, usage, nightBattery, wind, windSite, check]);
  const battery = result?.battery ?? batteryFor({ essentialKw: backupKw, hours });

  // Load-in, then the welcome screen the first time (or after "Change name"), then the calculator.
  const [phase, setPhase] = useState('loading'); // loading | welcome | app
  const [profile, setProfile] = useState(null);   // null until read from the phone
  useEffect(() => {
    AsyncStorage.getItem(PROFILE_KEY).then((raw) => setProfile(restoreProfile(raw)))
      .catch(() => setProfile(restoreProfile(null)));
  }, []);
  const saveProfile = (name) => {
    const next = { name, welcomed: true };
    setProfile(next);
    AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(next)).catch(() => {});
    setPhase('app');
  };
  const hello = firstName(profile?.name);

  const saveReport = async () => {
    if (saving || !result) return;
    setSaving(true);
    try {
      await shareReport({ result, monthlyKwh: readNumber(monthlyKwh), facing: FACING[facing].label, shade: SHADE[shade].label, load, name: hello });
    } catch {
      Alert.alert("Couldn't make the PDF", 'Please try again. Your numbers are still saved.');
    } finally {
      setSaving(false);
    }
  };

  // Jump bar: where each section starts in the page, which one is on screen, and the scroll view.
  const SECTIONS = [['home', 'Home'], ['usage', 'Usage'], ['addons', 'Add-ons'], ['results', 'Results'], ['backup', 'Backup']];
  const page = useRef(null);
  const tops = useRef({});
  const [active, setActive] = useState('home');
  const [scrollY, setScrollY] = useState(0);
  const [viewH, setViewH] = useState(0);
  const mark = (id) => (e) => { tops.current[id] = e.nativeEvent.layout.y; };
  const jump = (id) => page.current?.scrollTo({ y: Math.max(0, (tops.current[id] ?? 0) - 8), animated: true });
  const onScroll = (e) => {
    const y = e.nativeEvent.contentOffset.y;
    setScrollY(y);
    let now = 'home';
    for (const [id] of SECTIONS) if (tops.current[id] !== undefined && tops.current[id] <= y + 120) now = id;
    if (now !== active) setActive(now);
  };
  // The results card is off screen: below the view, or scrolled past above it.
  const resultsTop = tops.current.results;
  const resultsOff = resultsTop !== undefined && viewH > 0 && (resultsTop > scrollY + viewH - 80 || tops.current.backup < scrollY);

  if (phase === 'loading') {
    // Stays up until the saved settings and name are read from the phone (and at least 1.2 s).
    return (
      <SafeAreaProvider>
        <LoadingScreen ready={settingsReady && profile !== null} source={require('./assets/lottie/loading.json')}
          onDone={() => setPhase(profile?.welcomed ? 'app' : 'welcome')}
          title="Drecoszns" tagline="Solar for every season"
          colors={{ bg: '#0B3B2E', text: '#FAF6EE', soft: '#D5E6DC' }} />
      </SafeAreaProvider>
    );
  }
  if (phase === 'welcome') {
    return <SafeAreaProvider><WelcomeScreen initialName={profile?.name ?? ''} onContinue={saveProfile} /></SafeAreaProvider>;
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.root}>
        <JumpBar sections={SECTIONS} active={active} onJump={jump} />
        <ScrollView ref={page} contentContainerStyle={s.content} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled"
          onScroll={onScroll} scrollEventThrottle={64} onLayout={(e) => setViewH(e.nativeEvent.layout.height)}>
          <View onLayout={mark('home')} />
          <View style={s.stripe} accessible={false}>
            <View style={{ flex: 1, backgroundColor: C.ink }} /><View style={{ flex: 1, backgroundColor: C.green }} /><View style={{ flex: 1, backgroundColor: C.sun }} />
          </View>
          <Text style={s.brand}><Text style={{ color: C.sun }}>☀</Text> Drecoszns</Text>
          <View style={s.helloRow}>
            <Text style={s.hello} accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.6}>{hello ? `Hi ${hello}` : 'Hi there'}</Text>
            <Tap onPress={() => setPhase('welcome')} accessibilityRole="button" accessibilityLabel={hello ? 'Change your name' : 'Add your name'} style={{ paddingHorizontal: 8 }}>
              <Text style={s.helloLink}>{hello ? 'Change name' : 'Add your name'}</Text>
            </Tap>
          </View>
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

          <View onLayout={mark('usage')} />
          <Text style={s.label}>Monthly usage (kWh — it's on your bill)</Text>
          <TextInput style={s.input} keyboardType="numeric" value={monthlyKwh} onChangeText={setMonthlyKwh} maxLength={12} accessibilityLabel="Monthly usage in kWh" />

          <Text style={s.label}>Your rate per kWh ({REGIONS[regionId].currency}) — optional</Text>
          <TextInput style={s.input} keyboardType="decimal-pad" value={rate} onChangeText={setRate} maxLength={12} accessibilityLabel="Your rate per kWh"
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

          <Text style={s.label}>When do you use the most power?</Text>
          <View style={s.row}>
            {[['day', 'Daytime'], ['even', 'About even'], ['night', 'Evenings & nights']].map(([id, label]) => (
              <SpringPressable key={id} style={[s.chip, usage === id && s.chipOn]} onPress={() => setUsage(id)}
                accessibilityRole="button" accessibilityState={{ selected: usage === id }}>
                <Text style={[s.chipText, usage === id && { color: 'white' }]}>{label}</Text>
              </SpringPressable>
            ))}
          </View>
          <Text style={s.muted}>Panels make nothing at night. {REGIONS[regionId].exportRatePerKwh < REGIONS[regionId].ratePerKwh
            ? 'Here, power you send to the grid earns less than power you use yourself, so night use lowers your savings.'
            : 'Here, the grid credits extra daytime solar at the full rate, so night use barely changes your savings.'}</Text>

          <View onLayout={mark('addons')} />
          <Text style={[s.label, { marginTop: 18 }]}>Optional add-ons</Text>
          <Text style={s.muted}>They cost more. Each one shows what it adds and how long it takes to pay for itself, so you can skip it.</Text>
          <View style={s.row}>
            <SpringPressable style={[s.chip, nightBattery && s.chipOn]} onPress={() => setNightBattery((v) => !v)}
              accessibilityRole="switch" accessibilityState={{ checked: nightBattery }}>
              <Text style={[s.chipText, nightBattery && { color: 'white' }]}>{nightBattery ? '✓ ' : ''}Battery for nights</Text>
            </SpringPressable>
          </View>
          <Text style={[s.muted, { marginTop: 10 }]}>Small wind turbine (helps at night and on cloudy days)</Text>
          <View style={s.row}>
            {[['none', 'None'], ['small', '1.5 kW'], ['medium', '3 kW'], ['large', '5 kW']].map(([id, label]) => (
              <SpringPressable key={id} style={[s.chip, wind === id && s.chipOn]} onPress={() => setWind(id)}
                accessibilityRole="button" accessibilityState={{ selected: wind === id }}>
                <Text style={[s.chipText, wind === id && { color: 'white' }]}>{label}</Text>
              </SpringPressable>
            ))}
          </View>
          {wind !== 'none' && (<>
            <Text style={[s.muted, { marginTop: 10 }]}>Where would it stand?</Text>
          <View style={s.row}>
            {Object.entries(WIND_SITES).map(([id, w]) => [id, `${w.label.split(' (')[0]} · ${w.speed} m/s`]).map(([id, label]) => (
              <SpringPressable key={id} style={[s.chip, windSite === id && s.chipOn]} onPress={() => setWindSite(id)}
                accessibilityRole="button" accessibilityState={{ selected: windSite === id }}>
                <Text style={[s.chipText, windSite === id && { color: 'white' }]}>{label}</Text>
              </SpringPressable>
            ))}
          </View>
          </>)}

          {check.errors.map((m) => <Text key={m} style={s.error} accessibilityRole="alert">{m}</Text>)}
          {check.warnings.map((m) => <Text key={m} style={s.warn} accessibilityLiveRegion="polite">⚠️ {m}</Text>)}

          <View onLayout={mark('results')} />
          {result && (
            <Appear><View style={[s.card, s.deepCard]}>
              <TickerText style={[s.big, { color: C.sun }]} maxFontSizeMultiplier={1.6}>{`${result.panels} panels · ${result.systemKw} kW`}</TickerText>
              {result.wind && <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>+ {result.wind.label}, about {result.wind.annualKwh.toLocaleString()} kWh a year</Text>}
              {result.nightBattery && <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>+ {result.nightBattery.totalKwh} kWh battery for nights</Text>}
              <Line dark k="Covers your bill" v={`${result.billCoveredPercent}%`} />
              <Line dark k="Yearly production" v={`${result.annualProductionKwh.toLocaleString()} kWh`} />
              <Line dark k="Yearly savings" v={fmt(result.annualSavings, result.currency)} />
              <Line dark k="Estimated cost" v={fmt(result.systemCost, result.currency)} />
              {(result.costParts.wind > 0 || result.costParts.nightBattery > 0) && (
                <Text style={{ color: C.onDeep, marginLeft: 8 }}>
                  Solar {fmt(result.costParts.solar, result.currency)}{result.costParts.wind ? ` · wind ${fmt(result.costParts.wind, result.currency)}` : ''}{result.costParts.nightBattery ? ` · battery ${fmt(result.costParts.nightBattery, result.currency)}` : ''}
                </Text>
              )}
              <Line dark k="Still bought from the grid" v={`${result.fromGridKwh.toLocaleString()} kWh a year`} />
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
                `${Math.round(result.nightShare * 100)}% of your use is at night, when panels make nothing`,
                ...(result.wind ? [`Wind: ${result.wind.speed} m/s average gives about ${result.wind.annualKwh.toLocaleString()} kWh a year (Ontario's estimate formula); half of it at night`, `Wind costs about ${result.currency} ${result.assumptions.windPerKw.toLocaleString()} per kW installed`] : []),
                ...(result.nightBattery ? [`Battery costs about ${result.currency} ${result.assumptions.batteryPerKwh.toLocaleString()} per kWh installed`] : []),
              ].map((t) => <Text key={t} style={{ color: C.onDeep, marginTop: 4 }}>• {t}</Text>)}
              <Text style={{ color: C.onDeep, marginTop: 8 }}>
                Estimates only. Get a quote from a certified installer before buying.
              </Text>
              <SpringPressable onPress={saveReport} disabled={saving} accessibilityRole="button" accessibilityState={{ busy: saving, disabled: saving }}
                accessibilityHint="Makes a one-page PDF you can send or print" style={s.reportButton}>
                <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{saving ? 'Making your PDF…' : 'Save or share as PDF'}</Text>
              </SpringPressable>
              <Tap onPress={() => Linking.openURL(SITE + '#quote')} accessibilityRole="link" hitSlop={8}
                accessibilityHint="Opens the Drecoszns website" style={{ marginTop: 8, minHeight: 44, justifyContent: 'center' }}>
                <Text style={{ color: C.onDeep, fontWeight: '700', textDecorationLine: 'underline' }}>Got a quote? Check if it's fair ›</Text>
              </Tap>
              <Tap onPress={() => Linking.openURL(SITE + '#bill')} accessibilityRole="link" hitSlop={8}
                accessibilityHint="Opens the Drecoszns website" style={{ minHeight: 44, justifyContent: 'center' }}>
                <Text style={{ color: C.onDeep, fontWeight: '700', textDecorationLine: 'underline' }}>Check a JPS bill (PDF) ›</Text>
              </Tap>
            </View></Appear>
          )}

          {result && (nightBattery || wind !== 'none') && (
            <View style={s.card} accessibilityLiveRegion="polite">
              <Text style={s.big}>Is the add-on worth it?</Text>
              {[['Battery for nights', nightBattery && result.addOns.nightBattery, 'battery', 10],
                ['Wind turbine', wind !== 'none' && result.addOns.wind, 'small turbine', 20]].filter(([, v]) => v).map(([name, v, what, life]) => (
                <View key={name} style={{ marginTop: 10 }}>
                  <Text style={{ fontWeight: '800', color: C.ink }}>{name}</Text>
                  <Line k="Adds to the cost" v={fmt(v.extraCost, result.currency)} />
                  <Line k="Adds to yearly savings" v={fmt(Math.max(0, v.extraSavings), result.currency)} />
                  <Text style={[s.muted, { marginTop: 4 }]}>{verdict(v, what, life)}</Text>
                </View>
              ))}
              {result.wind?.belowMinimum && (
                <Text style={[s.warn, { marginTop: 10 }]}>⚠️ {result.wind.speed} m/s is below the 4 m/s Ontario says a small turbine needs. Check your site's wind before buying.</Text>
              )}
            </View>
          )}

          <View onLayout={mark('backup')} />
          <Text style={s.label}>Battery backup for outages</Text>
          <Text style={s.muted}>What should keep running?</Text>
          <View style={s.row}>
            {[[0.5, 'Fridge, lights, fans, Wi-Fi'], [1, '+ TV and a few outlets'], [2, '+ well pump or one AC']].map(([kw, label]) => (
              <SpringPressable key={kw} style={[s.chip, !load && essentialKw === kw && s.chipOn]} onPress={() => { setEssentialKw(kw); setAppliances({}); }}
                accessibilityRole="button" accessibilityState={{ selected: !load && essentialKw === kw }}>
                <Text style={[s.chipText, !load && essentialKw === kw && { color: 'white' }]}>{label}</Text>
              </SpringPressable>
            ))}
          </View>
          <Text style={[s.muted, { marginTop: 10 }]}>Or pick exactly what you have. Tap to add, tap − to remove.</Text>
          <View style={s.row}>
            {Object.entries(APPLIANCES).map(([id, a]) => {
              const n = appliances[id] || 0;
              const set = (count) => setAppliances(({ [id]: _, ...rest }) => (count > 0 ? { ...rest, [id]: count } : rest));
              return (
                <View key={id} style={[s.chip, s.applianceChip, n > 0 && s.chipOn]}>
                  {n > 0 && (
                    <Tap onPress={() => set(n - 1)} accessibilityRole="button" accessibilityLabel={`Remove one ${a.label}`} style={s.minus}>
                      <Text style={{ color: 'white', fontSize: 22, fontWeight: '700' }}>−</Text>
                    </Tap>
                  )}
                  <Tap onPress={() => set(Math.min(MAX_EACH, n + 1))} accessibilityRole="button" accessibilityState={{ selected: n > 0 }}
                    accessibilityLabel={`${a.label}${n ? `, ${n} picked` : ''}`} accessibilityHint="Adds one" style={s.applianceName}>
                    <Text style={[s.chipText, n > 0 && { color: 'white' }]}>{n > 1 ? `${n} × ${a.label}` : a.label}</Text>
                  </Tap>
                </View>
              );
            })}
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
              <TickerText style={s.big} maxFontSizeMultiplier={1.6}>{`${battery.modules} × ${battery.moduleKwh} kWh battery`}</TickerText>
              <Line k="Energy needed" v={`${battery.neededKwh} kWh`} />
              {load ? (<>
                <Text style={[s.muted, { marginBottom: 4 }]}>Keeps running for {battery.hours} hours: {loadText(load.items)}</Text>
                <Line k="Everything on at once" v={`${load.runningW.toLocaleString()} W`} />
                <Line k="When a motor starts" v={`${load.startingW.toLocaleString()} W for a moment`} />
                <Text style={[s.muted, { marginTop: 8 }]}>The backup inverter must handle both numbers. These are typical watts, so check the label on each appliance.</Text>
              </>) : <Line k="Runs" v={`${battery.essentialKw} kW for ${battery.hours} hours`} />}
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
            {[['Help and support', SITE + 'support.html'], ['Privacy notice', SITE + 'privacy.html'], ['Terms of Service', TERMS]].map(([label, page]) => (
              <Tap key={page} onPress={() => Linking.openURL(page)} accessibilityRole="link" hitSlop={8}>
                <Text style={s.footLink}>{label}</Text>
              </Tap>
            ))}
          </View>
        </ScrollView>
        <ResultsPill visible={!!result && resultsOff && active !== 'results'} onPress={() => jump('results')} />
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
  helloRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  hello: { flexShrink: 1, fontSize: 20, fontWeight: '700', color: C.green },
  helloLink: { color: C.green, fontSize: 15, fontWeight: '600', textDecorationLine: 'underline' },
  label: { marginTop: 16, marginBottom: 6, fontWeight: '600', color: C.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 10, minHeight: 44, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: C.green, backgroundColor: C.card },
  applianceChip: { paddingHorizontal: 0, paddingVertical: 0, flexDirection: 'row', alignItems: 'stretch' },
  applianceName: { paddingHorizontal: 14, minHeight: 44, justifyContent: 'center' },
  minus: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRightWidth: 1, borderRightColor: '#FFFFFF55' },
  reportButton: { marginTop: 14, minHeight: 48, borderRadius: 12, backgroundColor: C.sun, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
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

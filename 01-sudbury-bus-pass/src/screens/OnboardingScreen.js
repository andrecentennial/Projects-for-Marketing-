import { useState } from 'react';
import { View, Text, TextInput, StyleSheet, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BigButton from '../components/BigButton';
import { api } from '../services/api';
import { saveSession } from '../services/session';
import { colors, space, type } from '../theme';

const FARE_TYPES = ['Adult', 'Student', 'Senior', 'Concession'];

// One screen, three fields. No card entry here — that happens once, at first purchase.
export default function OnboardingScreen({ onDone }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [fareType, setFareType] = useState('Adult');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      const session = await api.register({ name, email, fareType });
      await saveSession(session);
      onDone(session);
    } catch (e) {
      Alert.alert('Could not create account', e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <Text style={type.title}>Welcome 👋</Text>
      <Text style={[type.small, { marginBottom: space.lg }]}>
        Set up once. After this, Face ID opens your pass.
      </Text>

      <TextInput style={styles.input} placeholder="Full name" placeholderTextColor={colors.muted}
        value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
      <TextInput style={styles.input} placeholder="Email" placeholderTextColor={colors.muted}
        value={email} onChangeText={setEmail} autoComplete="email" keyboardType="email-address"
        autoCapitalize="none" textContentType="emailAddress" />

      <Text style={[type.small, { marginTop: space.md }]}>Fare type</Text>
      <View style={styles.row}>
        {FARE_TYPES.map((f) => (
          <Text key={f} onPress={() => setFareType(f)}
            accessibilityRole="radio" accessibilityState={{ selected: fareType === f }}
            style={[styles.chip, fareType === f && styles.chipOn]}>{f}</Text>
        ))}
      </View>
      {fareType !== 'Adult' && (
        <Text style={[type.small, { color: colors.warn }]}>
          Reduced fares need proof of eligibility — you'll upload it next.
        </Text>
      )}

      <View style={{ flex: 1 }} />
      <BigButton label={busy ? 'Creating…' : 'Continue'} onPress={submit} disabled={busy || !name || !email} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: space.lg },
  input: {
    backgroundColor: colors.card, color: colors.text, fontSize: 17,
    padding: space.md, borderRadius: 12, marginBottom: space.sm,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginVertical: space.sm },
  chip: {
    color: colors.text, backgroundColor: colors.card, paddingHorizontal: space.md,
    paddingVertical: space.sm, borderRadius: 999, overflow: 'hidden',
  },
  chipOn: { backgroundColor: colors.accent, color: colors.bg, fontWeight: '700' },
});

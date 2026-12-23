// First open (or "Change name"): a friendly start that asks what to call the person.
// Nothing is required: "Skip for now" goes straight to the calculator.
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Tap from '../components/Tap';
import { SpringPressable, Appear } from '../components/Motion';
import { cleanName } from '../lib/profile';

const C = { bg: '#FAF6EE', sun: '#E2A52B', green: '#12704A', deep: '#0B3B2E', ink: '#13201A', card: '#FFFFFF', muted: '#555C56', line: '#E7DFCC' };

export default function WelcomeScreen({ initialName = '', onContinue }) {
  const [name, setName] = useState(initialName);
  const ready = cleanName(name).length > 0;
  return (
    <SafeAreaView style={s.root}>
      <KeyboardAvoidingView style={s.body} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Appear><Text style={s.sun} accessible={false}>☀</Text></Appear>
        <Appear delay={80}><Text style={s.title} accessibilityRole="header">Welcome to Drecoszns</Text></Appear>
        <Appear delay={160}>
          <Text style={s.lead}>See what solar could save your home in Jamaica or Canada, and how long a battery keeps the lights on.</Text>
        </Appear>
        <Appear delay={240} style={{ width: '100%' }}>
          <Text style={s.label} nativeID="nameLabel">What should we call you?</Text>
          <TextInput style={s.input} value={name} onChangeText={setName} placeholder="Your first name" placeholderTextColor={C.muted}
            maxLength={40} autoCapitalize="words" autoComplete="given-name" textContentType="givenName" returnKeyType="done"
            accessibilityLabelledBy="nameLabel" accessibilityLabel="Your first name"
            onSubmitEditing={() => ready && onContinue(cleanName(name))} />
          <Text style={s.note}>Saved only on this phone. No password, no email.</Text>
        </Appear>
        <View style={{ flex: 1 }} />
        <SpringPressable style={[s.cta, !ready && s.ctaOff]} haptic="impact" disabled={!ready}
          accessibilityRole="button" accessibilityState={{ disabled: !ready }}
          onPress={() => onContinue(cleanName(name))}>
          <Text style={s.ctaText}>Get started</Text>
        </SpringPressable>
        <Tap onPress={() => onContinue('')} accessibilityRole="button" style={s.skip}>
          <Text style={s.skipText}>Skip for now</Text>
        </Tap>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  body: { flex: 1, padding: 24, alignItems: 'flex-start' },
  sun: { fontSize: 44, color: C.sun, marginTop: 24 },
  title: { fontSize: 32, fontWeight: '800', color: C.ink, letterSpacing: -0.5, marginTop: 8 },
  lead: { fontSize: 17, color: C.muted, marginTop: 8, lineHeight: 24 },
  label: { fontSize: 17, fontWeight: '700', color: C.ink, marginTop: 32, marginBottom: 8 },
  input: { width: '100%', borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card, borderRadius: 14, padding: 14, fontSize: 18, color: C.ink, minHeight: 52 },
  note: { fontSize: 14, color: C.muted, marginTop: 8 },
  cta: { alignSelf: 'stretch', backgroundColor: C.green, borderRadius: 16, paddingVertical: 16, alignItems: 'center', minHeight: 52 },
  ctaOff: { backgroundColor: '#8DA99A' },
  ctaText: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  skip: { alignSelf: 'center', paddingHorizontal: 16, marginTop: 4 },
  skipText: { color: C.green, fontSize: 16, fontWeight: '600', textDecorationLine: 'underline' },
});

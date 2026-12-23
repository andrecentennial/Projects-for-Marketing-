import { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, StyleSheet, Alert, Share, KeyboardAvoidingView, ScrollView, Platform, BackHandler } from 'react-native';
import Tap from '../components/Tap';
import { SafeAreaView } from 'react-native-safe-area-context';
import BackBar from '../components/BackBar';
import BigButton from '../components/BigButton';
import { api } from '../services/api';
import { saveSession, savePendingCode, clearPendingCode } from '../services/session';
import { colors, space, type } from '../theme';
import { t } from '../lib/i18n';

// Scrolls when text is set very large, and lifts above the keyboard on small phones.
function Shell({ children }) {
  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const FARE_TYPES = ['Adult', 'Student', 'Senior', 'Concession'];

// One screen, three fields. No card entry here — that happens once, at first purchase.
// resume: { session, recoveryCode } when the app closed before the rider saved their code.
export default function OnboardingScreen({ onDone, resume = null }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [fareType, setFareType] = useState('Adult');
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState(resume ? 'code' : 'signup'); // signup | restore | code
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(resume); // session waiting for "I've saved my code"
  const sending = useRef(false); // a double tap on Continue must not register twice

  const done = async () => {
    await clearPendingCode();
    onDone(pending.session);
  };

  // Back button: from Restore, go back to sign-up; on the recovery code, check first.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (mode === 'restore') { setMode('signup'); return true; }
      if (mode === 'code') {
        Alert.alert(t('Have you saved your recovery code?'), t('You need it to get your passes back if you lose this phone.'), [
          { text: t('Not yet'), style: 'cancel' },
          { text: t("I've saved it"), onPress: done },
        ]);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  });

  // The recovery code is only on the server as a hash, so the rider must keep it now.
  const finish = async ({ recoveryCode, ...fromServer }) => {
    const session = { ...fromServer, email: email.trim().toLowerCase() };
    await saveSession(session);
    await savePendingCode(recoveryCode).catch(() => {}); // kept until "I've saved it"
    setPending({ session, recoveryCode });
    setMode('code');
  };

  const submit = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      await finish(await api.register({ name, email, fareType }));
    } catch (e) {
      if (/already registered/i.test(e.message || '')) {
        // This email already has an account (made on this or another phone). Don't leave the
        // rider stuck: offer the recovery code, which is the only safe way back in.
        Alert.alert(t('You already have an account'),
          t('Sign in with the 12-character recovery code NorthRoute gave you when you signed up.'), [
            { text: t('Use another email'), style: 'cancel' },
            { text: t('Sign in with my code'), onPress: () => setMode('restore') },
          ]);
      } else {
        Alert.alert(t('Could not create account'), t(e.message));
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const restore = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      await finish(await api.restore(email, code));
    } catch (e) {
      Alert.alert(t('Could not restore'), t(e.message));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  if (mode === 'code' && pending) {
    return (
      <Shell>
        <Text style={type.title}>{t('Save your recovery code')}</Text>
        <Text style={[type.small, { marginBottom: space.lg }]}>
          {t("If your phone is lost, broken or out of battery for good, this code and your email bring your passes back on a new phone. We can't show it again.")}
        </Text>
        <Text selectable accessibilityLabel={t('Recovery code {code}', { code: pending.recoveryCode.split('').join(' ') })} style={styles.code} maxFontSizeMultiplier={1.6} adjustsFontSizeToFit numberOfLines={1}>
          {pending.recoveryCode}
        </Text>
        <BigButton label={t('Save it somewhere safe')} variant="secondary"
          onPress={() => Share.share({ message: t('NorthRoute recovery code for {email}: {code}', { email, code: pending.recoveryCode }) }).catch(() => {})} />
        <View style={{ flex: 1 }} />
        <BigButton label={t("I've saved it")} onPress={done} />
      </Shell>
    );
  }

  if (mode === 'restore') {
    return (
      <Shell>
        <BackBar onBack={() => setMode('signup')} label={t('Sign up')} />
        <Text style={type.title}>{t('Sign in to your account')}</Text>
        <Text style={[type.small, { marginBottom: space.lg }]}>
          {t('Use the email you signed up with and the recovery code you saved. Your old phone will be signed out.')}
        </Text>
        <TextInput style={styles.input} placeholder={t('Email')} placeholderTextColor={colors.muted} maxLength={200}
          value={email} onChangeText={setEmail} autoComplete="email" keyboardType="email-address"
          autoCapitalize="none" textContentType="emailAddress" />
        <TextInput style={styles.input} placeholder={t('Recovery code, like K7PM-2XQF-9WRT')} placeholderTextColor={colors.muted} maxLength={20}
          value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} />
        <Tap onPress={() => setMode('signup')} accessibilityRole="button" style={{ paddingVertical: space.md }}>
          <Text style={[type.small, { color: colors.accent, textDecorationLine: 'underline' }]}>{t("I'm new: create an account")}</Text>
        </Tap>
        <View style={{ flex: 1 }} />
        <BigButton label={busy ? t('Restoring…') : t('Restore')} onPress={restore} disabled={busy || !email || code.replace(/[^A-Za-z0-9]/g, '').length < 12} />
      </Shell>
    );
  }

  return (
    <Shell>
      <Text style={type.title}>{t('Welcome 👋')}</Text>
      <Text style={[type.small, { marginBottom: space.lg }]}>
        {t('Set up once. After this, Face ID opens your pass.')}
      </Text>

      <TextInput style={styles.input} placeholder={t('Full name')} placeholderTextColor={colors.muted} maxLength={80}
        value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
      <TextInput style={styles.input} placeholder={t('Email')} placeholderTextColor={colors.muted} maxLength={200}
        value={email} onChangeText={setEmail} autoComplete="email" keyboardType="email-address"
        autoCapitalize="none" textContentType="emailAddress" />

      <Text style={[type.small, { marginTop: space.md }]}>{t('Fare type')}</Text>
      <View style={styles.row}>
        {FARE_TYPES.map((f) => (
          <Tap key={f} onPress={() => setFareType(f)}
            accessibilityRole="radio" accessibilityState={{ selected: fareType === f }}
            style={[styles.chip, fareType === f && styles.chipOn]}><Text style={[styles.chipText, fareType === f && styles.chipTextOn]}>{t(f)}</Text></Tap>
        ))}
      </View>
      {fareType !== 'Adult' && (
        <Text style={[type.small, { color: colors.warn }]}>
          {t('Reduced fares need proof of eligibility. Your fare shows as pending until the transit agency checks it.')}
        </Text>
      )}

      <Tap onPress={() => setMode('restore')} accessibilityRole="button" style={{ paddingVertical: space.md }}>
        <Text style={[type.small, { color: colors.accent, textDecorationLine: 'underline' }]}>{t('Already have an account? Sign in')}</Text>
      </Tap>
      <View style={{ flex: 1 }} />
      <BigButton label={busy ? t('Creating…') : t('Continue')} onPress={submit} disabled={busy || !name || !email} />
    </Shell>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, padding: space.lg },
  input: {
    backgroundColor: colors.card, color: colors.text, fontSize: 17,
    padding: space.md, borderRadius: 12, marginBottom: space.sm,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginVertical: space.sm },
  chip: { backgroundColor: colors.card, paddingHorizontal: space.md, borderRadius: 999, overflow: 'hidden' },
  chipOn: { backgroundColor: colors.accent },
  chipText: { color: colors.text, fontSize: 16 },
  chipTextOn: { color: colors.bg, fontWeight: '700' },
  code: {
    color: colors.text, fontSize: 30, fontWeight: '800', letterSpacing: 2, textAlign: 'center',
    backgroundColor: colors.card, borderRadius: 16, padding: space.lg, marginBottom: space.md, fontVariant: ['tabular-nums'],
  },
});

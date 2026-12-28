import { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, StyleSheet, KeyboardAvoidingView, ScrollView, Platform, BackHandler } from 'react-native';
import { shareText } from '../lib/shareText';
import { useWebHistory } from '../lib/webHistory';
import { Alert } from '../lib/alert';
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

// Password box with Show/Hide. isNew tells the phone's password manager to suggest a strong
// one (iOS) and to save it; otherwise it offers the saved one.
function PasswordField({ value, onChangeText, placeholder, isNew, testID }) {
  const [shown, setShown] = useState(false);
  return (
    <View style={styles.pwRow}>
      <TextInput testID={testID} style={[styles.input, styles.pwInput]} placeholder={placeholder} placeholderTextColor={colors.muted}
        value={value} onChangeText={onChangeText} secureTextEntry={!shown} maxLength={200}
        autoCapitalize="none" autoCorrect={false} accessibilityLabel={placeholder}
        textContentType={isNew ? 'newPassword' : 'password'} autoComplete={isNew ? 'new-password' : 'current-password'}
        passwordRules={isNew ? 'minlength: 8;' : undefined} />
      <Tap onPress={() => setShown((v) => !v)} accessibilityRole="button"
        accessibilityLabel={shown ? t('Hide password') : t('Show password')} style={styles.pwToggle}>
        <Text style={{ color: colors.accent, fontWeight: '700' }}>{shown ? t('Hide') : t('Show')}</Text>
      </Tap>
    </View>
  );
}

// One screen, three fields. No card entry here — that happens once, at first purchase.
// resume: { session, recoveryCode } when the app closed before the rider saved their code.
export default function OnboardingScreen({ onDone, resume = null }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [fareType, setFareType] = useState('Adult');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState(''); // new password typed twice when resetting (OWASP)
  const [busy, setBusy] = useState(false);
  // signup | login | forgot (ask for an emailed code) | reset (code + new password)
  // | restore (recovery code + new password) | code (show the new recovery code)
  const [mode, setMode] = useState(resume ? 'code' : 'signup');
  const [code, setCode] = useState('');
  const [note, setNote] = useState(''); // a short line explaining why this screen opened
  const [pending, setPending] = useState(resume); // session waiting for "I've saved my code"
  const sending = useRef(false); // a double tap on Continue must not register twice

  const done = async () => {
    await clearPendingCode();
    if (pending.thenSignIn) { setPending(null); go('login', t('Password changed. Sign in with your new password.')); return; }
    onDone(pending.session);
  };

  // After a reset the rider signs in the usual way (no automatic sign-in, per OWASP). If the
  // recovery code was used, it was replaced: show the new one first.
  const afterReset = ({ recoveryCode }) => {
    if (recoveryCode) { setPending({ session: null, recoveryCode, thenSignIn: true }); setMode('code'); return; }
    go('login', t('Password changed. Sign in with your new password.'));
  };

  const go = (next, why = '') => { setNote(why); setCode(''); setPassword(''); setPassword2(''); setMode(next); };

  // Back button: each sign-in screen goes back one step; on the recovery code, check first.
  const BACK = { login: 'signup', forgot: 'login', reset: 'forgot', restore: 'login' };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (BACK[mode]) { go(BACK[mode]); return true; }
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
  // In a web browser, its Back and Forward buttons step through the same screens.
  const DEPTH = { signup: 0, code: 0, login: 1, forgot: 2, restore: 2, reset: 3 };
  useWebHistory(mode, DEPTH[mode] ?? 0, () => { if (BACK[mode]) go(BACK[mode]); }, (next) => { if (next in DEPTH && next !== 'code') go(next); });

  // A session from the server. When it carries a new recovery code (sign-up, or a used
  // recovery code was replaced), the rider must see and keep it; otherwise go straight in.
  const finish = async ({ recoveryCode, ...fromServer }) => {
    const session = { ...fromServer, email: email.trim().toLowerCase() };
    await saveSession(session);
    if (!recoveryCode) { onDone(session); return; }
    await savePendingCode(recoveryCode).catch(() => {}); // kept until "I've saved it"
    setPending({ session, recoveryCode });
    setMode('code');
  };

  // One request at a time: a double tap must not send twice.
  const run = async (title, work) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      await work();
    } catch (e) {
      if (!handled(e)) Alert.alert(t(title), e.offline ? t('No connection. Check your signal and try again.') : t(e.message));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  // Errors that have a next step get one instead of a dead end.
  const handled = (e) => {
    if (e.status === 409) {
      Alert.alert(t('You already have an account'), t('Sign in with your email and password.'), [
        { text: t('Use another email'), style: 'cancel' },
        { text: t('Sign in'), onPress: () => go('login') },
      ]);
      return true;
    }
    if (e.code === 'NO_PASSWORD') { go('forgot', t('Your account was made before passwords. Get a code by email to set one.')); return true; }
    if (e.code === 'NO_EMAIL') { go('restore', t('Email codes are not switched on yet. Use the recovery code you saved at sign-up.')); return true; }
    return false;
  };

  const submit = () => run('Could not create account', async () => finish(await api.register({ name, email, fareType, password })));
  const signIn = () => run('Could not sign in', async () => finish(await api.login(email, password)));
  const sendCode = () => run('Could not send the code', async () => {
    await api.forgotPassword(email);
    go('reset', t('If {email} has an account, a 6-digit code is on its way. Check your junk folder too.', { email: email.trim() }));
  });
  const reset = () => run('Could not change your password', async () => afterReset(await api.resetPassword({ email, code, newPassword: password })));
  const restore = () => run('Could not change your password', async () => afterReset(await api.resetPassword({ email, recoveryCode: code, newPassword: password })));

  const Note = () => (note ? <Text style={[type.small, { color: colors.text, marginBottom: space.md }]}>{note}</Text> : null);
  const Link = ({ label, onPress }) => (
    <Tap onPress={onPress} accessibilityRole="button" style={{ paddingVertical: space.sm }}>
      <Text style={[type.small, { color: colors.accent, textDecorationLine: 'underline' }]}>{label}</Text>
    </Tap>
  );
  const emailField = (
    <TextInput testID="email" style={styles.input} placeholder={t('Email')} placeholderTextColor={colors.muted} maxLength={200}
      value={email} onChangeText={setEmail} autoComplete="email" keyboardType="email-address"
      autoCapitalize="none" autoCorrect={false} textContentType="username" accessibilityLabel={t('Email')} />
  );
  const passwordField = (isNew) => (
    <PasswordField testID="password" value={password} onChangeText={setPassword} isNew={isNew}
      placeholder={isNew ? t('New password (8+ characters)') : t('Password')} />
  );
  const strongEnough = password.length >= 8;
  const matches = password === password2;
  const confirmField = (
    <>
      <TextInput testID="password2" style={styles.input} placeholder={t('Type the new password again')} placeholderTextColor={colors.muted}
        value={password2} onChangeText={setPassword2} secureTextEntry maxLength={200} autoCapitalize="none" autoCorrect={false}
        textContentType="newPassword" autoComplete="new-password" accessibilityLabel={t('Type the new password again')} />
      {password2 && !matches ? <Text style={[type.small, { color: colors.warn, marginBottom: space.sm }]}>{t("The two passwords don't match.")}</Text> : null}
    </>
  );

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
          onPress={() => shareText({ message: t('NorthRoute recovery code for {email}: {code}', { email, code: pending.recoveryCode }), filename: 'northroute-recovery-code.txt' }).catch(() => {})} />
        <View style={{ flex: 1 }} />
        <BigButton testID="saved-code" label={t("I've saved it")} onPress={done} />
      </Shell>
    );
  }

  if (mode === 'login') {
    return (
      <Shell>
        <BackBar onBack={() => go('signup')} label={t('Sign up')} />
        <Text style={type.title}>{t('Sign in')}</Text>
        <Text style={[type.small, { marginBottom: space.lg }]}>{t('Welcome back. Signing in here signs out your other phone.')}</Text>
        <Note />
        {emailField}
        {passwordField(false)}
        <Link label={t('Forgot password?')} onPress={() => go('forgot')} />
        <Link label={t('New here? Create an account')} onPress={() => go('signup')} />
        <View style={{ flex: 1 }} />
        <BigButton testID="sign-in" label={busy ? t('Signing in…') : t('Sign in')} onPress={signIn} disabled={busy || !email || !password} />
      </Shell>
    );
  }

  if (mode === 'forgot') {
    return (
      <Shell>
        <BackBar onBack={() => go('login')} label={t('Sign in')} />
        <Text style={type.title}>{t('Forgot password')}</Text>
        <Text style={[type.small, { marginBottom: space.lg }]}>{t("We'll email you a link and a 6-digit code to choose a new password.")}</Text>
        <Note />
        {emailField}
        <Link label={t('Use my recovery code instead')} onPress={() => go('restore')} />
        <View style={{ flex: 1 }} />
        <BigButton testID="send-code" label={busy ? t('Sending…') : t('Email me a code')} onPress={sendCode} disabled={busy || !email} />
      </Shell>
    );
  }

  if (mode === 'reset') {
    return (
      <Shell>
        <BackBar onBack={() => go('forgot')} label={t('Forgot password')} />
        <Text style={type.title}>{t('Choose a new password')}</Text>
        <Note />
        <TextInput testID="reset-code" style={[styles.input, styles.otp]} placeholder="123456" placeholderTextColor={colors.muted} maxLength={6}
          value={code} onChangeText={(v) => setCode(v.replace(/\D/g, ''))} keyboardType="number-pad"
          textContentType="oneTimeCode" autoComplete="one-time-code" accessibilityLabel={t('6-digit code we sent you')} />
        {passwordField(true)}
        {confirmField}
        <Link label={t('Send a new code')} onPress={sendCode} />
        <View style={{ flex: 1 }} />
        <BigButton label={busy ? t('Saving…') : t('Save new password')} onPress={reset} disabled={busy || code.length !== 6 || !strongEnough || !matches} />
      </Shell>
    );
  }

  if (mode === 'restore') {
    return (
      <Shell>
        <BackBar onBack={() => go('login')} label={t('Sign in')} />
        <Text style={type.title}>{t('Sign in with your recovery code')}</Text>
        <Text style={[type.small, { marginBottom: space.lg }]}>
          {t('Use the email you signed up with and the recovery code you saved, then choose a password. Your old phone will be signed out.')}
        </Text>
        <Note />
        {emailField}
        <TextInput style={styles.input} placeholder={t('Recovery code, like K7PM-2XQF-9WRT')} placeholderTextColor={colors.muted} maxLength={20}
          value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} accessibilityLabel={t('Recovery code')} />
        {passwordField(true)}
        {confirmField}
        <Link label={t('Lost your recovery code? Reset by email')} onPress={() => go('forgot')} />
        <View style={{ flex: 1 }} />
        <BigButton label={busy ? t('Saving…') : t('Save new password')} onPress={restore}
          disabled={busy || !email || code.replace(/[^A-Za-z0-9]/g, '').length < 12 || !strongEnough || !matches} />
      </Shell>
    );
  }

  return (
    <Shell>
      <Text style={type.title}>{t('Welcome 👋')}</Text>
      <Text style={[type.small, { marginBottom: space.lg }]}>
        {Platform.OS === 'web' ? t('Create your account once. After this, your pass opens straight away on this browser.') : t('Create your account once. After this, Face ID opens your pass.')}
      </Text>

      <TextInput testID="name" style={styles.input} placeholder={t('Full name')} placeholderTextColor={colors.muted} maxLength={80}
        value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
      <TextInput testID="email" style={styles.input} placeholder={t('Email')} placeholderTextColor={colors.muted} maxLength={200}
        value={email} onChangeText={setEmail} autoComplete="email" keyboardType="email-address"
        autoCapitalize="none" autoCorrect={false} textContentType="username" />
      {passwordField(true)}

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

      <Link label={t('Already have an account? Sign in')} onPress={() => go('login')} />
      <View style={{ flex: 1 }} />
      <BigButton testID="create-account" label={busy ? t('Creating…') : t('Create account')} onPress={submit} disabled={busy || !name || !email || !strongEnough} />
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
  pwRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pwInput: { flex: 1 },
  pwToggle: { minWidth: 64, alignItems: 'center', marginBottom: space.sm },
  otp: { fontSize: 26, letterSpacing: 8, fontVariant: ['tabular-nums'] },
  chip: { backgroundColor: colors.card, paddingHorizontal: space.md, borderRadius: 999, overflow: 'hidden' },
  chipOn: { backgroundColor: colors.accent },
  chipText: { color: colors.text, fontSize: 16 },
  chipTextOn: { color: colors.bg, fontWeight: '700' },
  code: {
    color: colors.text, fontSize: 30, fontWeight: '800', letterSpacing: 2, textAlign: 'center',
    backgroundColor: colors.card, borderRadius: 16, padding: space.lg, marginBottom: space.md, fontVariant: ['tabular-nums'],
  },
});

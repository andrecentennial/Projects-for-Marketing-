import { useState } from 'react';
import { Text, StyleSheet, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BackBar from '../components/BackBar';
import BigButton from '../components/BigButton';
import PasswordField from '../components/PasswordField';
import { colors, space, type } from '../theme';
import { t } from '../lib/i18n';
import { Alert } from '../lib/alert';
import { api } from '../services/api';

// Change password while signed in: current password, then the new one twice. This phone stays
// signed in, and the rider gets an email saying the password changed (in case it wasn't them).
export default function ChangePasswordScreen({ session, onBack, onDone }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const ready = current.length > 0 && next.length >= 8 && next === again && next !== current;
  const hint = next.length > 0 && next.length < 8 ? t('Use at least 8 characters.')
    : again.length > 0 && next !== again ? t('The two new passwords are different.')
      : next.length > 0 && next === current ? t('Pick a password different from your current one.') : '';

  const save = async () => {
    if (!ready || busy) return;
    setBusy(true); setProblem('');
    try {
      await api.setPassword(session.token, current, next);
      Alert.alert(t('Password changed'), t('Use your new password next time you sign in.'), [{ text: t('Done'), onPress: onDone }]);
    } catch (e) {
      setProblem(e?.status === 401 ? t('Your current password is wrong.') : t('{error}. Check your connection and try again.', { error: e.message }));
    } finally { setBusy(false); }
  };

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled">
          <BackBar onBack={onBack} label={t('Account')} />
          <Text style={type.title} accessibilityRole="header">{t('Change password')}</Text>
          <PasswordField testID="pw-current" value={current} onChangeText={setCurrent} placeholder={t('Current password')} />
          <PasswordField testID="pw-new" value={next} onChangeText={setNext} placeholder={t('New password (8+ characters)')} isNew />
          <PasswordField testID="pw-again" value={again} onChangeText={setAgain} placeholder={t('New password again')} isNew />
          {hint ? <Text style={type.small} accessibilityLiveRegion="polite">{hint}</Text> : null}
          {problem ? <Text style={[type.small, { color: colors.danger }]} accessibilityLiveRegion="assertive" accessibilityRole="alert">{problem}</Text> : null}
        </ScrollView>
        <BigButton label={busy ? t('Saving…') : t('Save new password')} onPress={save} disabled={!ready || busy} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: space.lg },
});

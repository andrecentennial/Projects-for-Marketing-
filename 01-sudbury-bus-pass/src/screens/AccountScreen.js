import { useEffect, useState } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Alert } from '../lib/alert';
import Tap from '../components/Tap';
import { SafeAreaView } from 'react-native-safe-area-context';
import BackBar from '../components/BackBar';
import BigButton from '../components/BigButton';
import { api } from '../services/api';
import { clearSavedPasses, clearSession, clearPendingCode, getRemindersOn, setRemindersOn, getSavedPasses } from '../services/session';
import { askToRemind, syncReminders } from '../services/notify';
import { shareText } from '../lib/shareText';
import appConfig from '../../app.json';

const APP_VERSION = appConfig.expo.version; // shown in Account, so support knows which version you have
import { colors, space, type } from '../theme';
import { t, fare, LANGUAGES, getLanguage } from '../lib/i18n';

const TERMS = 'https://dreco-projects.vercel.app/legal/terms.html';
const SITE = 'https://dreco-projects.vercel.app/01-sudbury-bus-pass/website/';

// Account settings. Apple (guideline 5.1.1(v)) and Google Play both require that anyone
// who can make an account in the app can also delete it from inside the app.
export default function AccountScreen({ session, onClose, onSignedOut, onLanguage, onPurchases, onPassword }) {
  const [busy, setBusy] = useState(false);
  const [remind, setRemind] = useState(false);
  useEffect(() => { getRemindersOn().then(setRemind); }, []);

  // Reminders before a day or monthly pass ends: off until turned on here.
  const toggleRemind = async () => {
    if (remind) {
      await setRemindersOn(false); setRemind(false);
      await syncReminders([]);
      return;
    }
    if (!(await askToRemind().catch(() => false))) {
      Alert.alert(t('Notifications are off'), t('To get reminders, allow notifications for NorthRoute in your phone settings.'), [
        { text: t('Cancel'), style: 'cancel' },
        { text: t('Open settings'), onPress: () => Linking.openSettings() },
      ]);
      return;
    }
    await setRemindersOn(true); setRemind(true);
    const saved = await getSavedPasses().catch(() => null);
    await syncReminders(saved?.passes || []);
  };

  // Download my data: everything NorthRoute holds about this rider, shared as a file of text.
  const exportData = async () => {
    setBusy(true);
    try {
      const data = await api.exportData(session.token);
      await shareText({ title: t('My NorthRoute data'), message: JSON.stringify(data, null, 2), filename: 'my-northroute-data.json' });
    } catch (e) {
      Alert.alert(t('Could not get your data'), t('{error}. Check your connection and try again.', { error: t(e.message) }));
    } finally {
      setBusy(false);
    }
  };

  const forget = async () => {
    await clearSavedPasses();
    await clearPendingCode();
    await clearSession();
    onSignedOut();
  };

  const signOut = () =>
    Alert.alert(t('Sign out?'), t('To sign back in, use your email and password.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Sign out'), onPress: forget },
    ]);

  const remove = async () => {
    setBusy(true);
    try {
      await api.deleteAccount(session.token);
      await forget();
      Alert.alert(t('Account deleted'), t('Your account, passes and saved cards have been removed.'));
    } catch (e) {
      setBusy(false);
      Alert.alert(t('Could not delete your account'), t('{error}. Check your connection and try again.', { error: t(e.message) }));
    }
  };

  // Lost the recovery code? Make a new one (the old one stops working) and offer to save it.
  const newCode = async () => {
    setBusy(true);
    try {
      const { recoveryCode } = await api.newRecoveryCode(session.token);
      Alert.alert(t('Your new recovery code'), `${recoveryCode}\n\n${t('Your old code no longer works. Save this one somewhere safe.')}`, [
        { text: t('Save it somewhere safe'), onPress: () => shareText({ message: t('NorthRoute recovery code for {email}: {code}', { email: session.email || '', code: recoveryCode }), filename: 'northroute-recovery-code.txt' }).catch(() => {}) },
        { text: t('Done') },
      ]);
    } catch (e) {
      Alert.alert(t('Could not make a new code'), t(e.message));
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = () =>
    Alert.alert(
      t('Delete your account?'),
      t('This removes your account, every pass on it (including unused rides and days left) and your saved cards. It cannot be undone. Passes are not refunded.'),
      [
        { text: t('Cancel'), style: 'cancel' },
        { text: t('Delete account'), style: 'destructive', onPress: remove },
      ],
    );

  const link = (label, url) => (
    <Tap onPress={() => Linking.openURL(url)} accessibilityRole="link" style={styles.row}>
      <Text style={[type.body, { color: colors.accent }]}>{label}</Text>
    </Tap>
  );

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView>
        <BackBar onBack={onClose} />
        <Text style={type.title} accessibilityRole="header">{t('Account')}</Text>
        <View style={styles.card}>
          <Text style={type.body} numberOfLines={2} ellipsizeMode="tail">{session?.name}</Text>
          {session?.email ? <Text style={type.small} numberOfLines={1} ellipsizeMode="middle">{session.email}</Text> : null}
          <Text style={type.small}>{t('{fare} fare', { fare: fare(session?.fareType) })}</Text>
        </View>
        <Tap onPress={onPurchases} accessibilityRole="button" style={styles.row} disabled={busy || !onPurchases}>
          <Text style={type.body}>{t('Purchase history')}</Text>
        </Tap>
        <Tap onPress={onPassword} accessibilityRole="button" style={styles.row} disabled={busy || !onPassword}>
          <Text style={type.body}>{t('Change password')}</Text>
        </Tap>
        <Tap onPress={onLanguage} accessibilityRole="button" style={styles.row} disabled={busy || !onLanguage}>
          <Text style={type.body}>{t('Language')}: {LANGUAGES.find((l) => l.code === getLanguage())?.name}</Text>
        </Tap>
        {Platform.OS !== 'web' && ( /* reminders are scheduled on the phone */
          <Tap onPress={toggleRemind} accessibilityRole="switch" accessibilityState={{ checked: remind }} style={styles.row} disabled={busy}>
            <Text style={type.body}>{t('Remind me before a pass ends')}: {remind ? t('On') : t('Off')}</Text>
          </Tap>
        )}
        <Tap onPress={exportData} accessibilityRole="button" style={styles.row} disabled={busy}>
          <Text style={type.body}>{t('Download my data')}</Text>
        </Tap>
        <Tap onPress={newCode} accessibilityRole="button" style={styles.row} disabled={busy}>
          <Text style={type.body}>{t('Get a new recovery code')}</Text>
        </Tap>
        {link(t('Help and support'), `${SITE}support.html`)}
        {link(t('Privacy notice'), `${SITE}privacy.html`)}
        {link(t('Terms of Service'), TERMS)}
        <Tap onPress={signOut} accessibilityRole="button" style={styles.row} disabled={busy}>
          <Text style={type.body}>{t('Sign out')}</Text>
        </Tap>
        <Tap onPress={confirmDelete} accessibilityRole="button" style={styles.row} disabled={busy}
          accessibilityHint={t('Permanently deletes your account and passes')}>
          <Text style={[type.body, { color: colors.danger, fontWeight: '700' }]}>{busy ? t('Deleting…') : t('Delete account')}</Text>
        </Tap>
        <Text style={[type.small, { marginTop: space.md }]} selectable>{t('NorthRoute version {v}', { v: APP_VERSION })}</Text>
      </ScrollView>
      <BigButton label={t('Back to my pass')} variant="secondary" onPress={onClose} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: space.lg },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: space.md, marginVertical: space.md },
  row: { paddingVertical: space.md, minHeight: 48, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.muted },
});

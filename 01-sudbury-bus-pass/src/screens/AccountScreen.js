import { useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BigButton from '../components/BigButton';
import { api } from '../services/api';
import { clearSavedPasses, clearSession } from '../services/session';
import { colors, space, type } from '../theme';
import { t, fare } from '../lib/i18n';

const SITE = 'https://andrecentennial.github.io/Projects-for-Marketing-/01-sudbury-bus-pass/website/';

// Account settings. Apple (guideline 5.1.1(v)) and Google Play both require that anyone
// who can make an account in the app can also delete it from inside the app.
export default function AccountScreen({ session, onClose, onSignedOut }) {
  const [busy, setBusy] = useState(false);

  const forget = async () => {
    await clearSavedPasses();
    await clearSession();
    onSignedOut();
  };

  const signOut = () =>
    Alert.alert(t('Sign out?'), t('To sign back in on this phone you will need your email and recovery code.'), [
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
    <Pressable onPress={() => Linking.openURL(url)} accessibilityRole="link" style={styles.row}>
      <Text style={[type.body, { color: colors.accent }]}>{label}</Text>
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView>
        <Text style={type.title} accessibilityRole="header">{t('Account')}</Text>
        <View style={styles.card}>
          <Text style={type.body}>{session?.name}</Text>
          <Text style={type.small}>{t('{fare} fare', { fare: fare(session?.fareType) })}</Text>
        </View>
        {link(t('Help and support'), `${SITE}support.html`)}
        {link(t('Privacy notice'), `${SITE}privacy.html`)}
        <Pressable onPress={signOut} accessibilityRole="button" style={styles.row} disabled={busy}>
          <Text style={type.body}>{t('Sign out')}</Text>
        </Pressable>
        <Pressable onPress={confirmDelete} accessibilityRole="button" style={styles.row} disabled={busy}
          accessibilityHint={t('Permanently deletes your account and passes')}>
          <Text style={[type.body, { color: colors.danger, fontWeight: '700' }]}>{busy ? t('Deleting…') : t('Delete account')}</Text>
        </Pressable>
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

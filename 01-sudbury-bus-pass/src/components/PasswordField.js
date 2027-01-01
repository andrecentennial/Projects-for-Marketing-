import { useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import Tap from './Tap';
import { colors, space } from '../theme';
import { t } from '../lib/i18n';

// Password box with Show/Hide. isNew tells the phone's password manager to suggest a strong
// one (iOS) and to save it; otherwise it offers the saved one.
export default function PasswordField({ value, onChangeText, placeholder, isNew, testID }) {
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

const styles = StyleSheet.create({
  input: {
    backgroundColor: colors.card, color: colors.text, fontSize: 17,
    padding: space.md, borderRadius: 12, marginBottom: space.sm,
  },
  pwRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pwInput: { flex: 1 },
  pwToggle: { minWidth: 64, alignItems: 'center', marginBottom: space.sm },
});

import { View, Text, StyleSheet } from 'react-native';
import Tap from './Tap';
import { colors, space } from '../theme';
import { t } from '../lib/i18n';

// The on-screen back button at the top left of every screen that isn't the wallet.
// iPhones have no back key, so without this the only way back was a button at the very bottom.
// Android's back key does the same thing (see App.js).
export default function BackBar({ onBack, label = t('My pass') }) {
  return (
    <View style={styles.bar}>
      <Tap onPress={onBack} accessibilityRole="button" accessibilityLabel={t('Back to {where}', { where: label })}
        style={styles.btn} hitSlop={12}>
        <Text style={styles.arrow} maxFontSizeMultiplier={1.6}>‹</Text>
        <Text style={styles.label} numberOfLines={1} maxFontSizeMultiplier={1.6}>{label}</Text>
      </Tap>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', marginBottom: space.sm },
  btn: { flexDirection: 'row', alignItems: 'center', paddingRight: space.md, minWidth: 44 },
  arrow: { color: colors.accent, fontSize: 34, lineHeight: 36, marginRight: space.xs, marginTop: -4 },
  label: { color: colors.accent, fontSize: 17, fontWeight: '600' },
});

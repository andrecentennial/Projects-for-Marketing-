import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BackBar from '../components/BackBar';
import BigButton from '../components/BigButton';
import WhyThisMatters from '../components/WhyThisMatters';
import { colors, space } from '../theme';
import { t } from '../lib/i18n';

export default function WhyScreen({ onClose }) {
  return (
    <SafeAreaView style={styles.root}>
      <ScrollView>
        <BackBar onBack={onClose} />
        <WhyThisMatters
          title={t('Why NorthRoute')}
          colors={{ text: colors.text, muted: colors.muted, accent: colors.accent, onAccent: colors.bg, card: colors.card }}
        />
      </ScrollView>
      <BigButton label={t('Back to my pass')} variant="secondary" onPress={onClose} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.bg, padding: space.lg } });

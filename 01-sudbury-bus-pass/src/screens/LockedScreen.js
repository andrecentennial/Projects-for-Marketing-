import { Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BigButton from '../components/BigButton';
import { colors, space, type } from '../theme';

export default function LockedScreen({ onUnlock }) {
  return (
    <SafeAreaView style={styles.root}>
      <Text style={[type.title, { textAlign: 'center' }]}>🔒</Text>
      <Text style={[type.body, { textAlign: 'center', marginBottom: space.xl }]}>Your pass is locked</Text>
      <BigButton label="Unlock with Face ID" onPress={onUnlock} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: space.lg, justifyContent: 'center' },
});

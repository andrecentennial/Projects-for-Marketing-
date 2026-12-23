import { useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Tap from '../components/Tap';
import BigButton from '../components/BigButton';
import BackBar from '../components/BackBar';
import { colors, space, type } from '../theme';
import { LANGUAGES, getLanguage, setLanguage, t } from '../lib/i18n';
import { saveLanguage } from '../services/session';

// First thing a new rider sees: pick a language. Names are in their own language so anyone
// can find theirs. The screen switches as soon as one is tapped, so the rider can tell it's right.
export default function LanguageScreen({ onDone, onBack = null }) {
  const [picked, setPicked] = useState(getLanguage());

  const choose = (code) => { setLanguage(code); setPicked(code); };
  const done = async () => { await saveLanguage(picked); onDone(picked); };

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {onBack ? <BackBar onBack={onBack} label={t('Account')} /> : null}
        <Text style={type.title} accessibilityRole="header">{t('Choose your language')}</Text>
        <Text style={[type.small, { marginBottom: space.lg }]}>{t('You can change it any time in Account.')}</Text>
        <View accessibilityRole="radiogroup">
          {LANGUAGES.map((l) => {
            const on = picked === l.code;
            return (
              <Tap key={l.code} testID={`lang-${l.code}`} onPress={() => choose(l.code)} accessibilityRole="radio"
                accessibilityState={{ selected: on }} accessibilityLabel={l.code === 'en' ? l.name : `${l.name}, ${l.english}`}
                style={[styles.option, on && styles.optionOn]}>
                <Text style={[styles.name, on && styles.nameOn]} maxFontSizeMultiplier={1.8}>{l.name}</Text>
                {l.code !== 'en' ? <Text style={[type.small, on && { color: colors.bg }]}>{l.english}</Text> : null}
              </Tap>
            );
          })}
        </View>
        {!['en', 'fr'].includes(picked) ? (
          <Text style={[type.small, { marginTop: space.md }]}>
            {t('Translations were made with care but may not be perfect. Tell us if something reads wrong.')}
          </Text>
        ) : null}
      </ScrollView>
      <BigButton testID="language-continue" label={t('Continue')} onPress={done} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.lg, paddingBottom: space.md },
  scroll: { flexGrow: 1, paddingTop: space.lg },
  option: { backgroundColor: colors.card, borderRadius: 14, paddingHorizontal: space.md, paddingVertical: space.sm, marginBottom: space.sm, minHeight: 56 },
  optionOn: { backgroundColor: colors.accent },
  name: { color: colors.text, fontSize: 19, fontWeight: '700' },
  nameOn: { color: colors.bg },
});

import { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Tap from './Tap';
import { colors, space, type } from '../theme';
import { t, money } from '../lib/i18n';
import { adviseFare, PERIOD_DAYS } from '../lib/fareAdvisor';

// "Which pass saves you money?" on the buy screen: two steppers and the cheapest way to ride.
function Stepper({ label, value, min, max, onChange, lessLabel, moreLabel }) {
  return (
    <View style={styles.stepRow}>
      <Text style={[type.body, { flex: 1 }]} maxFontSizeMultiplier={1.6}>{label}</Text>
      <Tap onPress={() => onChange(Math.max(min, value - 1))} disabled={value <= min} accessibilityRole="button"
        accessibilityLabel={lessLabel} hitSlop={6} style={[styles.stepBtn, value <= min && styles.off]}>
        <Text style={styles.stepTxt}>−</Text>
      </Tap>
      <Text style={styles.value} accessibilityLiveRegion="polite" accessibilityLabel={`${label}: ${value}`}>{value}</Text>
      <Tap onPress={() => onChange(Math.min(max, value + 1))} disabled={value >= max} accessibilityRole="button"
        accessibilityLabel={moreLabel} hitSlop={6} style={[styles.stepBtn, value >= max && styles.off]}>
        <Text style={styles.stepTxt}>+</Text>
      </Tap>
    </View>
  );
}

export default function FareAdvisor({ products, onChoose }) {
  const [days, setDays] = useState(5);
  const [rides, setRides] = useState(2);
  const advice = useMemo(() => adviseFare(products, { daysPerWeek: days, ridesPerDay: rides }), [products, days, rides]);
  const best = advice.best;
  const what = best ? best.parts.map((x) => `${x.count} × ${t(x.name)}`).join(' + ') : '';

  return (
    <View style={styles.card} accessibilityRole="summary">
      <Text style={[type.body, { fontWeight: '800', marginBottom: space.sm }]}>{t('Which pass saves you money?')}</Text>
      <Stepper label={t('Days a week you ride')} value={days} min={0} max={7} onChange={setDays}
        lessLabel={t('Fewer days')} moreLabel={t('More days')} />
      <Stepper label={t('Rides a day')} value={rides} min={1} max={6} onChange={setRides}
        lessLabel={t('Fewer rides')} moreLabel={t('More rides')} />
      {!best || advice.ridesPerPeriod === 0 ? (
        <Text style={[type.small, { marginTop: space.sm }]}>{t('No bus rides: nothing to buy.')}</Text>
      ) : (
        <View style={{ marginTop: space.sm }} accessibilityLiveRegion="polite">
          <Text style={[type.body, { fontWeight: '700' }]}>{t('Best for you: {what}', { what })}</Text>
          <Text style={type.small}>{t('{cost} for {days} days', { cost: money(best.costCents), days: PERIOD_DAYS })}
            {advice.savingCents > 0 ? ` · ${t('Saves {amount} over paying each ride.', { amount: money(advice.savingCents) })}` : ''}</Text>
          {best.count > 0 ? (
            <Tap onPress={() => onChoose(best.id)} accessibilityRole="button" hitSlop={6} style={styles.choose}>
              <Text style={{ color: colors.accent, fontWeight: '700' }}>{t('Choose it')} ›</Text>
            </Tap>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 14, padding: space.md, marginBottom: space.lg },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.xs ?? 4 },
  stepBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.accent },
  stepTxt: { color: colors.accent, fontSize: 22, fontWeight: '800' },
  off: { opacity: 0.35 },
  value: { minWidth: 28, textAlign: 'center', fontSize: 20, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  choose: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
});

import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Text, View, StyleSheet, AccessibilityInfo } from 'react-native';
import { colors, space, type } from '../theme';
import { t, day, clock } from '../lib/i18n';

// A pass that works with no signal: the driver checks it by eye, the way many agencies'
// "visual validation" tickets work. Two things a screenshot can't fake: a clock that
// ticks every second and a band that keeps moving. The band's colour changes every day,
// so a driver can also check "today's colour".
const DAY_COLOURS = ['#2EC4B6', '#FFB703', '#EF476F', '#8AC926', '#A78BFA', '#FF8C42', '#4CC9F0'];
export const colourForDay = (date) => DAY_COLOURS[Math.floor(date.getTime() / 86_400_000) % DAY_COLOURS.length];

export default function OfflineTicket({ pass, riderName }) {
  const [now, setNow] = useState(new Date());
  const slide = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (reduceMotion) return undefined;
    const loop = Animated.loop(Animated.timing(slide, { toValue: 1, duration: 2400, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, slide]);

  const colour = colourForDay(now);
  const shift = slide.interpolate({ inputRange: [0, 1], outputRange: [-120, 120] });
  const valid = pass.validUntil > now.getTime();

  return (
    <View style={[styles.card, { borderColor: colour }]}
      accessibilityLabel={t(valid ? '{pass}, valid, shown offline' : '{pass}, expired, shown offline', { pass: t(pass.name) })}>
      <View style={[styles.band, { backgroundColor: colour }]}>
        <Animated.View style={[styles.stripe, { transform: [{ translateX: shift }] }]} />
      </View>
      <Text style={styles.name} numberOfLines={2} maxFontSizeMultiplier={1.5}>{t(pass.name)}</Text>
      <Text style={styles.rider} numberOfLines={2} ellipsizeMode="tail" maxFontSizeMultiplier={1.5}>{riderName}</Text>
      <Text style={styles.clock} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.4}>{clock(now)}</Text>
      <Text style={[type.small, { color: '#333' }]}>
        {valid ? t('Valid until {date}', { date: day(pass.validUntil) }) : t('This pass has expired')}
      </Text>
      <Text style={styles.note}>{t('Shown without a connection · DEMO, not valid on GOVA buses')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: 'white', borderRadius: 20, borderWidth: 6, padding: space.lg, alignItems: 'center' },
  band: { width: '100%', height: 56, borderRadius: 12, overflow: 'hidden', marginBottom: space.md, justifyContent: 'center' },
  stripe: { width: 60, height: 56, backgroundColor: 'rgba(255,255,255,0.55)', alignSelf: 'center' },
  name: { fontSize: 24, fontWeight: '800', color: colors.bg },
  rider: { fontSize: 17, color: '#333', marginBottom: space.sm },
  clock: { fontSize: 40, fontWeight: '800', color: colors.bg, fontVariant: ['tabular-nums'], marginVertical: space.sm },
  note: { fontSize: 12, color: colors.danger, marginTop: space.sm, textAlign: 'center' },
});
